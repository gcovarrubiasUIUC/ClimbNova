import { Insight } from "../../types";
import { makeInsights } from "../../data/mock/sessions";
export interface RecommendationsService {
  getInsights(durationSec: number, includeVitals: boolean): Promise<Insight[]>;
}
// REPLACE HERE: validated AI observations with timestamps. Avoid fabricated confidence scores.
export const recommendationsService: RecommendationsService = {
  getInsights: async (duration, includeVitals) =>
    makeInsights(duration).filter(
      (i) => includeVitals || i.kind === "movement",
    ),
};
