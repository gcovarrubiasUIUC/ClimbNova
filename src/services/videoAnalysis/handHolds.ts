export interface HandHoldEvent {
  hand: "L" | "R";
  holdId: string;
  startSec: number;
  endSec: number;
}

export interface HandHoldReport {
  schemaVersion: 1;
  trialId: string;
  videoName: string;
  videoDurationSec: number;
  source: "model";
  finishHoldId?: string;
  events: HandHoldEvent[];
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isName(value: unknown): value is string {
  return (
    typeof value === "string" && value.trim().length > 0 && value.length <= 150
  );
}

export function parseHandHoldReport(value: unknown): HandHoldReport {
  if (
    !isObject(value) ||
    value.schemaVersion !== 1 ||
    value.source !== "model" ||
    !isName(value.trialId) ||
    !isName(value.videoName) ||
    typeof value.videoDurationSec !== "number" ||
    !Number.isFinite(value.videoDurationSec) ||
    value.videoDurationSec <= 0 ||
    value.videoDurationSec > 300 ||
    (value.finishHoldId !== undefined && !isName(value.finishHoldId)) ||
    !Array.isArray(value.events) ||
    value.events.length > 4000
  ) {
    throw new Error("This is not a supported ClimbNova hand-hold report.");
  }
  const duration = value.videoDurationSec;
  const events: HandHoldEvent[] = value.events.map((event: unknown) => {
    if (
      !isObject(event) ||
      (event.hand !== "L" && event.hand !== "R") ||
      !isName(event.holdId) ||
      typeof event.startSec !== "number" ||
      typeof event.endSec !== "number" ||
      !Number.isFinite(event.startSec) ||
      !Number.isFinite(event.endSec) ||
      event.startSec < 0 ||
      event.endSec < event.startSec ||
      event.endSec > duration
    ) {
      throw new Error("A hand-hold event has invalid fields or timestamps.");
    }
    return {
      hand: event.hand,
      holdId: event.holdId,
      startSec: event.startSec,
      endSec: event.endSec,
    };
  });
  events.sort(
    (a, b) => a.startSec - b.startSec || a.hand.localeCompare(b.hand),
  );
  const lastEnd = { L: -1, R: -1 };
  for (const event of events) {
    if (event.startSec <= lastEnd[event.hand])
      throw new Error("Two events overlap for the same hand.");
    lastEnd[event.hand] = event.endSec;
  }
  return {
    schemaVersion: 1,
    trialId: value.trialId,
    videoName: value.videoName,
    videoDurationSec: duration,
    source: "model",
    ...(isName(value.finishHoldId) ? { finishHoldId: value.finishHoldId } : {}),
    events,
  };
}

export function matchReportVideo(
  report: HandHoldReport,
  video: { name: string; durationSec: number },
): "match" | "confirm-name" | "duration-mismatch" {
  if (
    !Number.isFinite(video.durationSec) ||
    Math.abs(report.videoDurationSec - video.durationSec) > 0.75 ||
    report.events.some((event) => event.endSec > video.durationSec + 0.1)
  ) {
    return "duration-mismatch";
  }
  const stem = (name: string) =>
    name
      .trim()
      .replace(/\.[^.]+$/, "")
      .toLowerCase();
  return stem(report.videoName) === stem(video.name) ? "match" : "confirm-name";
}

export function findMatchedHolds(events: readonly HandHoldEvent[]) {
  const left = events.filter((event) => event.hand === "L");
  const right = events.filter((event) => event.hand === "R");
  const matches: { holdId: string; startSec: number; endSec: number }[] = [];
  let l = 0;
  let r = 0;
  while (l < left.length && r < right.length) {
    const a = left[l];
    const b = right[r];
    const startSec = Math.max(a.startSec, b.startSec);
    const endSec = Math.min(a.endSec, b.endSec);
    if (a.holdId === b.holdId && endSec - startSec >= 0.15) {
      const last = matches.at(-1);
      if (last?.holdId === a.holdId && startSec - last.endSec <= 0.35) {
        last.endSec = endSec;
      } else {
        matches.push({ holdId: a.holdId, startSec, endSec });
      }
    }
    if (a.endSec <= b.endSec) l += 1;
    if (b.endSec <= a.endSec) r += 1;
  }
  return matches;
}
