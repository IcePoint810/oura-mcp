import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { getSleep, getReadiness, getActivity } from "../oura-client.js";
import { resolveDate, nextDay } from "../utils/date.js";

const inputSchema = {
  date: z.string().optional().describe("Date to summarize: 'today', 'yesterday', or 'YYYY-MM-DD'. Defaults to yesterday."),
};

export function registerSummaryTool(server: McpServer): void {
  server.registerTool(
    "get_daily_summary",
    {
      description: `Fetch a combined daily health summary from Oura Ring including sleep, readiness, and activity highlights.
Returns readiness score with top contributing factor, sleep score with duration and HRV,
steps and active calories, plus notable flags (low readiness, poor sleep efficiency, high body temp deviation).
This is the primary tool for morning briefing use cases — one call gives the full picture.
Defaults to yesterday if no date is provided.`,
      inputSchema,
    },
    async (args) => {
      try {
        const date = resolveDate(args.date);
        const end = nextDay(date);

        const [sleepRes, readinessRes, activityRes] = await Promise.all([
          getSleep(date, end),
          getReadiness(date, end),
          getActivity(date, end),
        ]);

        const summary: Record<string, unknown> = { date };
        const flags: string[] = [];

        // Readiness
        if (readinessRes.data.length > 0) {
          const r = readinessRes.data[0];
          const contributors = r.contributors;
          const contributorEntries = Object.entries(contributors)
            .filter((entry): entry is [string, number] => typeof entry[1] === "number");
          const topContributor = contributorEntries.length > 0
            ? contributorEntries.reduce((best, current) => current[1] > best[1] ? current : best)
            : null;
          summary.readiness = {
            score: r.score,
            top_contributor: topContributor ? { name: topContributor[0], score: topContributor[1] } : null,
          };
          if (r.score < 70) flags.push(`Low readiness score (${r.score})`);
          if (typeof contributors.body_temperature === "number" && contributors.body_temperature < 60) {
            flags.push(`High body temperature deviation (contributor score: ${contributors.body_temperature})`);
          }
        } else {
          summary.readiness = null;
        }

        // Sleep
        if (sleepRes.data.length > 0) {
          const longSleep = sleepRes.data.find((s) => s.type === "long_sleep") ?? sleepRes.data[0];
          summary.sleep = {
            score: longSleep.readiness?.score ?? null,
            total_sleep_minutes: Math.round(longSleep.total_sleep_duration / 60),
            efficiency_percent: longSleep.efficiency,
            average_hrv: longSleep.average_hrv,
          };
          if (longSleep.efficiency < 80) flags.push(`Poor sleep efficiency (${longSleep.efficiency}%)`);
        } else {
          summary.sleep = null;
        }

        // Activity
        if (activityRes.data.length > 0) {
          const a = activityRes.data[0];
          summary.activity = {
            steps: a.steps,
            active_calories: a.active_calories,
            activity_score: a.score,
          };
        } else {
          summary.activity = null;
        }

        if (flags.length > 0) {
          summary.notable_flags = flags;
        }

        return {
          content: [{ type: "text", text: JSON.stringify(summary, null, 2) }],
        };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        return { content: [{ type: "text", text: message }], isError: true };
      }
    },
  );
}
