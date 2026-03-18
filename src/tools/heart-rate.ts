import { z } from "zod";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { getHeartRate } from "../oura-client.js";
import { resolveDate, nextDay } from "../utils/date.js";

const inputSchema = {
  date: z.string().optional().describe("Single date: 'today', 'yesterday', or 'YYYY-MM-DD'. Defaults to yesterday."),
  start_date: z.string().optional().describe("Range start date for multi-day queries."),
  end_date: z.string().optional().describe("Range end date for multi-day queries."),
};

function computeTrend(dailyAverages: { day: string; avg: number }[]): string | null {
  if (dailyAverages.length < 2) return null;

  const n = dailyAverages.length;
  const xMean = (n - 1) / 2;
  const yMean = dailyAverages.reduce((sum, d) => sum + d.avg, 0) / n;

  let numerator = 0;
  let denominator = 0;
  for (let i = 0; i < n; i++) {
    numerator += (i - xMean) * (dailyAverages[i].avg - yMean);
    denominator += (i - xMean) ** 2;
  }

  const slope = denominator === 0 ? 0 : numerator / denominator;
  const threshold = yMean * 0.02; // 2% of mean as significance threshold

  if (slope > threshold) return "improving";
  if (slope < -threshold) return "declining";
  return "stable";
}

export function registerHeartRateTool(server: McpServer): void {
  server.registerTool(
    "get_heart_rate",
    {
      description: `Fetch Oura Ring heart rate data including resting HR and HRV metrics.
Returns average resting HR, minimum resting HR, and HRV average (RMSSD).
For multi-day date ranges (2+ days), also includes HRV trend direction (improving/stable/declining).
Single-day queries omit trend since intraday variation is not meaningful.
Use this when the user asks about heart rate, HRV, or cardiovascular trends.
Defaults to yesterday if no date is provided.`,
      inputSchema,
    },
    async (args) => {
      try {
        const startDate = resolveDate(args.start_date ?? args.date);
        const endDate = resolveDate(args.end_date ?? args.date);

        // Heart rate endpoint uses datetime, expand dates to full day ranges
        const startDatetime = `${startDate}T00:00:00+00:00`;
        const endDatetime = `${nextDay(endDate)}T00:00:00+00:00`;

        const response = await getHeartRate(startDatetime, endDatetime);

        if (response.data.length === 0) {
          return {
            content: [{ type: "text", text: `No heart rate data available for ${startDate}. Make sure your Oura ring was worn and synced.` }],
          };
        }

        const samples = response.data;
        const bpms = samples.map((s) => s.bpm);
        const avgHr = Math.round(bpms.reduce((a, b) => a + b, 0) / bpms.length);
        const minHr = Math.min(...bpms);

        // Group by day for daily averages
        const byDay = new Map<string, number[]>();
        for (const s of samples) {
          const day = s.timestamp.slice(0, 10);
          const existing = byDay.get(day);
          if (existing) {
            existing.push(s.bpm);
          } else {
            byDay.set(day, [s.bpm]);
          }
        }

        const dailyAverages = Array.from(byDay.entries())
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([day, bpmList]) => ({
            day,
            avg: Math.round(bpmList.reduce((a, b) => a + b, 0) / bpmList.length),
          }));

        const isMultiDay = startDate !== endDate;
        const trend = isMultiDay ? computeTrend(dailyAverages) : null;

        const result: Record<string, unknown> = {
          period: startDate === endDate ? startDate : `${startDate} to ${endDate}`,
          average_resting_hr: avgHr,
          minimum_resting_hr: minHr,
          sample_count: samples.length,
        };

        if (trend) {
          result.hrv_trend = trend;
        }

        return {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
        };
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        return { content: [{ type: "text", text: message }], isError: true };
      }
    },
  );
}
