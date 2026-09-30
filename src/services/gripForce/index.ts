import { DeviceStatus, FutureSample } from "../../types";
export interface FutureService {
  getStatus(): DeviceStatus;
  getSamples(): Promise<FutureSample[]>;
}
// REPLACE HERE: calibrated grip-force samples from the future glove. Keep video-relative tSec on every sample.
// No integration or fabricated sensor output is implemented in this placeholder.
export const gripForceService: FutureService = {
  getStatus: () => ({
    connected: false,
    available: false,
    message: "Coming soon",
  }),
  getSamples: async () => [],
};
