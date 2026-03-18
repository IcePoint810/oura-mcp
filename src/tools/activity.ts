import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { getActivity } from "../oura-client.js";
import { resolveDate, nextDay } from "../utils/date.js";

const inputSchema = {
  date: z.string().optional().describe("Single date: 'today', 'yesterday', or 'YYYY-MM-DD'. Defaults to yesterday."),
  start_date: z.string().optional().describe("Range start date: 'today', 'yesterday', or 'YYYY-MM-DD'."),
  end_date: z.string().optional().describe("Range end date: 'today', 'yesterday', or 'YYYY-MM-DD'."),
};

export function registerActivityTool(server: McpServer): void {
  server.registerTool(
    "get_activity",
    {
      description: `Fetch Oura Ring daily activity metrics.
Returns steps, total and active calories, equivalent walking distance (meters),
high/medium/low activity minutes, inactivity alerts count, activity score, target calories and target distance.
Use this when the user asks about their daily movement, steps, calories, or exercise levels.
Defaults to yesterday if no date is provided.`,
      inputSchema,
    },
    async (args) => {
      try {
        const startDate = resolveDate(args.start_date ?? args.date);
        const endDate = resolveDate(args.end_date ?? args.date);
        const response = await getActivity(startDate, nextDay(endDate));

        if (response.data.length === 0) {
          return {
            content: [{ type: "text", text: `No activity data available for ${startDate}. Make sure your Oura ring was worn and synced.` }],
          };
        }

        const records = response.data.map((a) => ({
          day: a.day,
          activity_score: a.score,
          steps: a.steps,
          total_calories: a.total_calories,
          active_calories: a.active_calories,
          equivalent_walking_distance_meters: a.equivalent_walking_distance,
          high_activity_minutes: Math.round(a.high_activity_time / 60),
          medium_activity_minutes: Math.round(a.medium_activity_time / 60),
          low_activity_minutes: Math.round(a.low_activity_time / 60),
          inactivity_alerts: a.inactivity_alerts,
          target_calories: a.target_calories,
          target_meters: a.target_meters,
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
