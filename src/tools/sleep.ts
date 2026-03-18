import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { getSleep } from "../oura-client.js";
import { resolveDate, nextDay } from "../utils/date.js";

const inputSchema = {
  date: z.string().optional().describe("Single date: 'today', 'yesterday', or 'YYYY-MM-DD'. Defaults to yesterday."),
  start_date: z.string().optional().describe("Range start date: 'today', 'yesterday', or 'YYYY-MM-DD'."),
  end_date: z.string().optional().describe("Range end date: 'today', 'yesterday', or 'YYYY-MM-DD'."),
};

export function registerSleepTool(server: McpServer): void {
  server.registerTool(
    "get_sleep",
    {
      description: `Fetch Oura Ring sleep data for a specific date or date range.
Returns sleep score, duration, sleep stages (REM/deep/light/awake in minutes),
HRV average, breath rate, lowest resting HR, and bedtime start/end.
Use this when the user asks about their sleep quality, sleep stages, or overnight HRV.
Defaults to yesterday if no date is provided.`,
      inputSchema,
    },
    async (args) => {
      try {
        const startDate = resolveDate(args.start_date ?? args.date);
        const endDate = resolveDate(args.end_date ?? args.date);
        const response = await getSleep(startDate, nextDay(endDate));

        if (response.data.length === 0) {
          return {
            content: [{ type: "text", text: `No sleep data available for ${startDate}. Make sure your Oura ring was worn and synced.` }],
          };
        }

        const sessions = response.data
          .filter((s) => s.type === "long_sleep")
          .map((s) => ({
            day: s.day,
            sleep_score: s.readiness?.score ?? null,
            total_sleep_minutes: Math.round(s.total_sleep_duration / 60),
            efficiency_percent: s.efficiency,
            rem_minutes: Math.round(s.rem_sleep_duration / 60),
            deep_minutes: Math.round(s.deep_sleep_duration / 60),
            light_minutes: Math.round(s.light_sleep_duration / 60),
            awake_minutes: Math.round(s.awake_time / 60),
            average_hrv: s.average_hrv,
            average_breath_rate: s.average_breath,
            lowest_resting_hr: s.lowest_heart_rate,
            bedtime_start: s.bedtime_start,
            bedtime_end: s.bedtime_end,
          }));

        return {
          content: [{ type: "text", text: JSON.stringify(sessions.length === 1 ? sessions[0] : sessions, null, 2) }],
        };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        return { content: [{ type: "text", text: message }], isError: true };
      }
    },
  );
}
