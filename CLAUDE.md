# CLAUDE.md — oura-mcp

This file is read automatically by Claude Code. Follow these instructions throughout the entire session.

---

## Project Overview

A TypeScript MCP server that wraps the Oura Ring v2 REST API. Supports both stdio and Streamable HTTP transports. See `README.md` for user-facing docs.

---

## Code Conventions

**Language:** TypeScript, strict mode enabled

**File structure:** One tool per file under `src/tools/`. Do not put multiple tools in one file.

**HTTP:** All Oura API calls go through `src/oura-client.ts`. Tools import the client. Tools never call `fetch` directly.

**Date logic:** All date resolution (`"today"`, `"yesterday"`, `"YYYY-MM-DD"`) lives in `src/utils/date.ts`. Never duplicate date logic across tool files. Note: the Oura API treats `end_date` as exclusive — always use `nextDay()` when passing end dates.

**Validation:** Every tool input validated with Zod. Define the schema in the same file as the tool.

**Naming:**
- Files: `kebab-case.ts`
- Functions and variables: `camelCase`
- Types and interfaces: `PascalCase`
- Constants: `UPPER_SNAKE_CASE`

**Exports:** Named exports only. No default exports.

---

## Logging Rules

- **stdout** is reserved for the MCP protocol. Never write anything to stdout except MCP messages.
- **stderr** is for logs. Use `console.error()` for all logging.
- Log format: `[oura-mcp] <message>`
- Log on startup: server started + transport type
- Log on Oura API errors: method + status code + message

---

## Error Handling Rules

- Never let an unhandled error crash the MCP server process
- Tool errors must be returned as MCP error responses, not thrown
- Startup errors (missing token) are the only acceptable crash — fail fast with `process.exit(1)` and a clear message
- Every Oura API error must produce a human-readable message suitable for the end user

---

## Docker Rules

- Multi-stage Dockerfile: `builder` (compiles TS) → `production` (runs JS only)
- Base image: `node:20-alpine`
- Production stage runs as a non-root user
- `docker-compose.yml` reads `OURA_TOKEN` from `.env`
- `.env.example` must be committed, `.env` must be gitignored

---

## What Not To Do

- Do not install unnecessary dependencies
- Do not add a logging library — `console.error` is sufficient
- Do not add a web framework — the MCP SDK handles transport
- Do not hardcode any dates, tokens, or URLs
- Do not put business logic in `index.ts` — keep it as a thin entrypoint
- Do not write tests unless explicitly asked
- Do not use `any` type — use `unknown` and narrow properly

---

## Build & Verify

- Run `npm run build` before considering any change complete
- All 5 tools must appear when an MCP client connects
- Missing token must cause clean startup failure with clear message
