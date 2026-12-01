import { DeviceStatus, FutureSample } from "../../types";
export interface FutureService {
  getStatus(): DeviceStatus;
  getSamples(): Promise<FutureSample[]>;
}
// REPLACE HERE: heart-rate samples from a future wearable. Keep video-relative tSec on every sample.
// No integration or fabricated sensor output is implemented in this placeholder.
export const heartRateWearableService: FutureService = {
  getStatus: () => ({
    connected: false,
    available: false,
    message: "Coming soon",
  }),
  getSamples: async () => [],
};

export { createHeartRateClient } from "./api";
export type { HeartRateReport, HeartRateSession, HeartRateSummary } from "./api";
