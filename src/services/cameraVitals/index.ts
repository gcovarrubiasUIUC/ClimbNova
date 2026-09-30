import { VitalsSample } from "../../types";
import { makeVitals } from "../../data/mock/sessions";
export interface CameraVitalsService {
  estimate(durationSec: number): Promise<VitalsSample[]>;
}
// REPLACE HERE: camera rPPG + respiration model output, with tSec and signalQuality per sample.
export const cameraVitalsService: CameraVitalsService = {
  estimate: async (duration) => makeVitals(duration),
};
