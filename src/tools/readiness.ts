import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { getReadiness } from "../oura-client.js";
import { resolveDate, nextDay } from "../utils/date.js";

const inputSchema = {
  date: z.string().optional().describe("Single date: 'today', 'yesterday', or 'YYYY-MM-DD'. Defaults to yesterday."),
  start_date: z.string().optional().describe("Range start date: 'today', 'yesterday', or 'YYYY-MM-DD'."),
  end_date: z.string().optional().describe("Range end date: 'today', 'yesterday', or 'YYYY-MM-DD'."),
};

export function registerReadinessTool(server: McpServer): void {
  server.registerTool(
    "get_readiness",
    {
      description: `Fetch Oura Ring daily readiness score and all contributing factors.
Returns overall readiness score plus individual scores for: HRV balance, body temperature deviation,
resting heart rate, recovery index, sleep balance, activity balance, previous day activity, and previous night.
Use this when the user asks how ready they are for the day, recovery status, or body readiness.
Defaults to yesterday if no date is provided.`,
      inputSchema,
    },
    async (args) => {
      try {
        const startDate = resolveDate(args.start_date ?? args.date);
        const endDate = resolveDate(args.end_date ?? args.date);
        const response = await getReadiness(startDate, nextDay(endDate));

        if (response.data.length === 0) {
          return {
            content: [{ type: "text", text: `No readiness data available for ${startDate}. Make sure your Oura ring was worn and synced.` }],
          };
        }

        const records = response.data.map((r) => ({
          day: r.day,
          readiness_score: r.score,
          contributors: {
            hrv_balance: r.contributors.hrv_balance,
            body_temperature: r.contributors.body_temperature,
            resting_heart_rate: r.contributors.resting_heart_rate,
            recovery_index: r.contributors.recovery_index,
            sleep_balance: r.contributors.sleep_balance,
            activity_balance: r.contributors.activity_balance,
            previous_day_activity: r.contributors.previous_day_activity,
            previous_night: r.contributors.previous_night,
          },
        }));

        return {
          content: [{ type: "text", text: JSON.stringify(records.length === 1 ? records[0] : records, null, 2) }],
        };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        return { content: [{ type: "text", text: message }], isError: true };
      }
    },
  );
}
