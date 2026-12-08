import * as FileSystem from "expo-file-system/legacy";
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
  const address = process.env.EXPO_PUBLIC_CLIMBNOVA_ANALYSIS_URL;
  if (!address) {
    throw new Error(
      "On your computer, run npm run movement:phone from the ClimbNova folder, then scan its QR code in Expo Go.",
    );
  }
  const { url, headers } = analysisRequest(
    name,
    address,
    target,
    heightCm,
    multiPerson,
  );
  const task = FileSystem.createUploadTask(url, uri, {
    httpMethod: "POST",
    uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
    headers,
  });
  const cancel = () => {
    void task.cancelAsync().catch(() => {});
  };
  if (signal.aborted) throw new Error("Analysis canceled.");
  signal.addEventListener("abort", cancel, { once: true });
  try {
    const response = await task.uploadAsync();
    if (signal.aborted) throw new Error("Analysis canceled.");
    if (!response) throw new Error("The file upload did not finish.");
    return parseAnalysisResponse(response.body, response.status);
  } finally {
    signal.removeEventListener("abort", cancel);
  }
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
