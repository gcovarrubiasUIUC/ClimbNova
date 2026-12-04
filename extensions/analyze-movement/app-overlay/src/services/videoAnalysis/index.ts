import { AnalysisInput, Session } from "../../types";
import { makeSession } from "../../data/mock/sessions";
export interface VideoAnalysisService {
  analyze(input: AnalysisInput): Promise<Session>;
}
// REPLACE HERE: submit an authorized video to your future model. Currently nothing is uploaded or analyzed.
export const videoAnalysisService: VideoAnalysisService = {
  async analyze(input) {
    if (input.climbType !== "Bouldering")
      throw new Error(
        "Only bouldering analysis is available. Top Rope and Lead are coming later.",
      );
    return makeSession(
      { ...input, cameraVitals: false },
      `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      new Date().toISOString(),
      12,
    );
  },
};
