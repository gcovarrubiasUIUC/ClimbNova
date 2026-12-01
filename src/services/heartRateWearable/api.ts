export interface HeartRateSummary {
  firstSampleAt: string;
  lastSampleAt: string;
  durationSec: number;
  sampleCount: number;
  meanBpm: number;
  maxBpm: number;
}

export type HeartRateSession = HeartRateSummary & { id: string };

export interface HeartRateReport {
  id: string;
  summary: HeartRateSummary;
  samples: {
    date: string;
    /** Seconds from the first watch reading. */
    tSec: number;
    heartRateBpm: number;
    smoothedBpm: number;
  }[];
  minutes: {
    date: string;
    hr_mean_bpm: number;
    hr_max_bpm: number;
    hr_sd_bpm: number | null;
    hr_sample_count: number;
  }[];
}

/** Supply the local API address and bearer token at runtime. */
export function createHeartRateClient(baseUrl: string, token: string) {
  const root = baseUrl.replace(/\/+$/, "") + "/v1/heart-rate/sessions";

  async function request(path: string, method = "GET", body?: string) {
    const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
    if (body !== undefined) headers["Content-Type"] = "application/json";
    const response = await fetch(root + path, { method, headers, body });
    if (!response.ok) {
      const payload = await response.json().catch(() => null);
      const message =
        typeof payload?.detail === "string" ? payload.detail : response.statusText;
      throw new Error(`Heart-rate API (${response.status}): ${message}`);
    }
    return response;
  }

  const pathFor = (id: string) => "/" + encodeURIComponent(id);
  return {
    async importExport(id: string, exportJson: string): Promise<HeartRateSession> {
      return (await request(pathFor(id), "PUT", exportJson)).json();
    },
    async list(): Promise<HeartRateSession[]> {
      return (await request("")).json();
    },
    async get(id: string): Promise<HeartRateReport> {
      return (await request(pathFor(id))).json();
    },
    async minutesCsv(id: string): Promise<string> {
      return (await request(pathFor(id) + "/minutes.csv")).text();
    },
    async remove(id: string): Promise<void> {
      await request(pathFor(id), "DELETE");
    },
  };
}
