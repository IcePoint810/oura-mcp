const BASE_URL = "https://api.ouraring.com/v2";

export interface OuraSleepResponse {
  data: OuraSleepSession[];
}

export interface OuraSleepSession {
  id: string;
  day: string;
  bedtime_start: string;
  bedtime_end: string;
  total_sleep_duration: number;
  time_in_bed: number;
  efficiency: number;
  rem_sleep_duration: number;
  deep_sleep_duration: number;
  light_sleep_duration: number;
  awake_time: number;
  average_hrv: number;
  average_breath: number;
  lowest_heart_rate: number;
  readiness: {
    score: number;
    temperature_deviation: number;
    temperature_trend_deviation: number;
  };
  type: string;
}

export interface OuraReadinessResponse {
  data: OuraReadinessRecord[];
}

export interface OuraReadinessRecord {
  id: string;
  day: string;
  score: number;
  contributors: {
    hrv_balance: number | null;
    body_temperature: number | null;
    resting_heart_rate: number | null;
    recovery_index: number | null;
    sleep_balance: number | null;
    activity_balance: number | null;
    previous_day_activity: number | null;
    previous_night: number | null;
  };
}

export interface OuraActivityResponse {
  data: OuraActivityRecord[];
}

export interface OuraActivityRecord {
  id: string;
  day: string;
  steps: number;
  total_calories: number;
  active_calories: number;
  equivalent_walking_distance: number;
  high_activity_time: number;
  medium_activity_time: number;
  low_activity_time: number;
  inactivity_alerts: number;
  score: number;
  target_calories: number;
  target_meters: number;
}

export interface OuraHeartRateResponse {
  data: OuraHeartRateSample[];
}

export interface OuraHeartRateSample {
  bpm: number;
  source: string;
  timestamp: string;
}

class OuraApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "OuraApiError";
  }
}

function getToken(): string {
  const token = process.env.OURA_TOKEN;
  if (!token) {
    console.error("[oura-mcp] OURA_TOKEN environment variable is not set.");
    process.exit(1);
  }
  return token;
}

async function request<T>(path: string, params: Record<string, string>): Promise<T> {
  const token = getToken();
  const url = new URL(`${BASE_URL}${path}`);
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }

  let response: Response;
  try {
    response = await fetch(url.toString(), {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[oura-mcp] Network error on GET ${path}: ${message}`);
    throw new OuraApiError(0, `Network error: ${message}`);
  }

  if (!response.ok) {
    const body = await response.text().catch(() => "");
    console.error(`[oura-mcp] GET ${path} returned ${response.status}: ${body}`);

    if (response.status === 401) {
      throw new OuraApiError(401, "Invalid or expired Oura token. Generate a new one at cloud.ouraring.com/personal-access-tokens");
    }
    if (response.status === 429) {
      throw new OuraApiError(429, "Oura API rate limit reached. Please wait before retrying.");
    }
    throw new OuraApiError(response.status, `Oura API error (${response.status}): ${body}`);
  }

  return response.json() as Promise<T>;
}

export async function getSleep(startDate: string, endDate: string): Promise<OuraSleepResponse> {
  return request<OuraSleepResponse>("/usercollection/sleep", {
    start_date: startDate,
    end_date: endDate,
  });
}

export async function getReadiness(startDate: string, endDate: string): Promise<OuraReadinessResponse> {
  return request<OuraReadinessResponse>("/usercollection/daily_readiness", {
    start_date: startDate,
    end_date: endDate,
  });
}

export async function getActivity(startDate: string, endDate: string): Promise<OuraActivityResponse> {
  return request<OuraActivityResponse>("/usercollection/daily_activity", {
    start_date: startDate,
    end_date: endDate,
  });
}

export async function getHeartRate(startDatetime: string, endDatetime: string): Promise<OuraHeartRateResponse> {
  return request<OuraHeartRateResponse>("/usercollection/heartrate", {
    start_datetime: startDatetime,
    end_datetime: endDatetime,
  });
}
