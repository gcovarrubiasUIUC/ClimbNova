import { AnalysisInput, Session } from "../../types";
import { makeSession } from "../../data/mock/sessions";
import { cameraVitalsService } from "../cameraVitals";
import { recommendationsService } from "../recommendations";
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
    const session = makeSession(
      input,
      `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      new Date().toISOString(),
      12,
    );
    session.vitals = input.cameraVitals
      ? await cameraVitalsService.estimate(session.durationSec)
      : [];
    session.insights = await recommendationsService.getInsights(
      session.durationSec,
      input.cameraVitals,
    );
    return session;
  },
};
