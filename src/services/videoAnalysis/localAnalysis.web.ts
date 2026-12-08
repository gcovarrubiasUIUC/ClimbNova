import { VideoInput } from "../../types";
import { parseHandHoldReport } from "./handHolds";
import {
  analysisRequest,
  parseAnalysisResponse,
  type AnalysisTarget,
} from "./localAnalysisRequest";
import { parseClimbSightReport } from "./climbSight";
import { parseReference, type AnalysisRoute } from "./wallRoute";

async function submit(
  uri: string,
  name: string,
  signal: AbortSignal,
  target?: AnalysisTarget,
  heightCm?: number,
  multiPerson = false,
) {
  const file = await (await fetch(uri, { signal })).blob();
  const video = Boolean(target);
  const limit = video ? 150 : 16;
  if (file.size > limit * 1024 * 1024) {
    throw new Error(
      `Choose a ${video ? "video" : "photo"} smaller than ${limit} MB.`,
    );
  }
  const { url, headers } = analysisRequest(
    name,
    process.env.EXPO_PUBLIC_CLIMBNOVA_ANALYSIS_URL,
    target,
    heightCm,
    multiPerson,
  );
  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers,
      body: file,
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new Error(
      "Could not reach the analyzer. Start ClimbNova with the desktop launcher.",
    );
  }
  return parseAnalysisResponse(await response.text(), response.status);
}

export async function analyzeLocalVideo(
  video: VideoInput,
  signal: AbortSignal,
  route: AnalysisRoute,
) {
  if (!video.uri) throw new Error("Choose a local video.");
  return parseHandHoldReport(
    await submit(video.uri, video.name, signal, route),
  );
}

export async function prepareWallPhoto(
  uri: string,
  name: string,
  signal: AbortSignal,
) {
  return parseReference(await submit(uri, name, signal));
}

export async function prepareWallVideoFrame(
  video: VideoInput,
  signal: AbortSignal,
) {
  if (!video.uri) throw new Error("Choose a local video.");
  return parseReference(
    await submit(video.uri, video.name, signal, "video-frame"),
  );
}

export async function analyzeClimbSight(
  video: VideoInput,
  signal: AbortSignal,
  heightCm?: number,
  multiPerson = false,
) {
  if (!video.uri) throw new Error("Choose a local video.");
  return parseClimbSightReport(
    await submit(
      video.uri,
      video.name,
      signal,
      "climbsight",
      heightCm,
      multiPerson,
    ),
  );
}
