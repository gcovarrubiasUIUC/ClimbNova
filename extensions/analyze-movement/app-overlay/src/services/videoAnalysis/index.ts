import { AnalysisInput, Session } from "../../types";
import { makeSession } from "../../data/mock/sessions";
export interface VideoAnalysisService {
  analyze(input: AnalysisInput): Promise<Session>;
}
// Sample and YouTube previews use fixtures. Local clips go through localAnalysis.
export const videoAnalysisService: VideoAnalysisService = {
  async analyze(input) {
    if (input.video.kind === "local")
      throw new Error("Open the Analyze tab and select Analyze movement for this clip.");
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
