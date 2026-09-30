import { DeviceStatus, FutureSample } from "../../types";
export interface FutureService {
  getStatus(): DeviceStatus;
  getSamples(): Promise<FutureSample[]>;
}
// REPLACE HERE: multimodal clock-offset alignment. Keep video-relative tSec on every sample.
// No integration or fabricated sensor output is implemented in this placeholder.
export const syncService: FutureService = {
  getStatus: () => ({
    connected: false,
    available: false,
    message: "Coming soon",
  }),
  getSamples: async () => [],
};
