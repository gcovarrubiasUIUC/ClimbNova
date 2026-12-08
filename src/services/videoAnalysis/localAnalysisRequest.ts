import type { AnalysisRoute } from "./wallRoute";

export type AnalysisTarget = AnalysisRoute | "video-frame" | "climbsight";

export function analysisRequest(
  name: string,
  base = "",
  target?: AnalysisTarget,
  heightCm?: number,
  multiPerson = false,
) {
  const query = new URLSearchParams({ name });
  if (target === "climbsight" && multiPerson) query.set("multiPerson", "1");
  const route = typeof target === "object" ? target : undefined;
  if (target === "video-frame") query.set("from", "video");
  if (target === "climbsight" && heightCm !== undefined)
    query.set("heightCm", String(heightCm));
  if (route?.kind === "demo") query.set("route", "route-04");
  if (route?.kind === "custom") {
    query.set("route", "custom");
    query.set("reference", route.referenceId);
    query.set("holds", JSON.stringify(route.points));
    query.set("finishIndex", String(route.finishIndex));
  }
  const token = process.env.EXPO_PUBLIC_CLIMBNOVA_ANALYSIS_TOKEN;
  const resource =
    target === "climbsight"
      ? "/api/climbsight"
      : route
        ? "/api/hand-holds"
        : "/api/hand-holds/reference";
  return {
    url: `${base.replace(/\/+$/, "")}${resource}?${query}`,
    headers: {
      "Content-Type": "application/octet-stream",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  };
}

export class WallAlignmentError extends Error {}

export function parseAnalysisResponse(text: string, status: number): unknown {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    throw new Error(
      "The analyzer did not respond. Start ClimbNova with the desktop launcher.",
    );
  }
  if (status >= 200 && status < 300) return value;
  if (
    typeof value === "object" &&
    value &&
    "error" in value &&
    typeof value.error === "string"
  ) {
    if (status === 422 && value.error.startsWith("Could not align this clip")) {
      throw new WallAlignmentError(value.error);
    }
    throw new Error(value.error);
  }
  throw new Error("The analyzer could not finish this video.");
}
