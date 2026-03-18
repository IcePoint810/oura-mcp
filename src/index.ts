import { createServer } from "node:http";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { randomUUID } from "node:crypto";
import { registerSleepTool } from "./tools/sleep.js";
import { registerReadinessTool } from "./tools/readiness.js";
import { registerActivityTool } from "./tools/activity.js";
import { registerHeartRateTool } from "./tools/heart-rate.js";
import { registerSummaryTool } from "./tools/summary.js";

// Fail fast if token is missing
if (!process.env.OURA_TOKEN) {
  console.error("[oura-mcp] OURA_TOKEN environment variable is required. Get one at https://cloud.ouraring.com/personal-access-tokens");
  process.exit(1);
}

function createMcpServer(): McpServer {
  const server = new McpServer({
    name: "oura-mcp",
    version: "1.0.0",
  });

  registerSleepTool(server);
  registerReadinessTool(server);
  registerActivityTool(server);
  registerHeartRateTool(server);
  registerSummaryTool(server);

  return server;
}

// Use stdio transport when --stdio flag is passed, otherwise use HTTP
const useStdio = process.argv.includes("--stdio");

if (useStdio) {
  const server = createMcpServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("[oura-mcp] Server started (stdio transport)");
} else {
  const PORT = parseInt(process.env.PORT ?? "3333", 10);

  // Track transports by session ID for routing
  const transports = new Map<string, StreamableHTTPServerTransport>();

  const httpServer = createServer(async (req, res) => {
    const url = new URL(req.url ?? "/", `http://localhost:${PORT}`);

    if (url.pathname === "/mcp") {
      // Check for existing session
      const sessionId = req.headers["mcp-session-id"];
      if (typeof sessionId === "string" && transports.has(sessionId)) {
        const transport = transports.get(sessionId)!;
        await transport.handleRequest(req, res);
        return;
      }

      // New session — create transport and server instance
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
        onsessioninitialized: (sid) => {
          transports.set(sid, transport);
        },
      });

      transport.onclose = () => {
        const sid = transport.sessionId;
        if (sid) {
          transports.delete(sid);
        }
      };

      const mcpServer = createMcpServer();
      await mcpServer.connect(transport);
      await transport.handleRequest(req, res);
    } else if (url.pathname === "/health") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ status: "ok" }));
    } else {
      res.writeHead(404);
      res.end("Not found");
    }
  });

  httpServer.listen(PORT, () => {
    console.error(`[oura-mcp] Server started on port ${PORT}`);
    console.error(`[oura-mcp] MCP endpoint: http://localhost:${PORT}/mcp`);
  });
}
