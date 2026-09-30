import { DeviceStatus, FutureSample } from "../../types";
export interface FutureService {
  getStatus(): DeviceStatus;
  getSamples(): Promise<FutureSample[]>;
}
// REPLACE HERE: pose landmarks from a future pose model. Keep video-relative tSec on every sample.
// No integration or fabricated sensor output is implemented in this placeholder.
export const poseEstimationService: FutureService = {
  getStatus: () => ({
    connected: false,
    available: false,
    message: "Coming soon",
  }),
  getSamples: async () => [],
};
