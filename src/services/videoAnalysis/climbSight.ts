import { parseWallStill, type WallStill } from "./heightRoute";
const limbLabels = {
  left_hand: "Left hand",
  right_hand: "Right hand",
  left_foot: "Left foot",
  right_foot: "Right foot",
};

type Limb = keyof typeof limbLabels;

export const joints = [
  "shoulder",
  "elbow",
  "wrist",
  "hip",
  "knee",
  "ankle",
] as const;
type Joint = `${"left" | "right"}_${(typeof joints)[number]}`;

export type MovementSample = {
  tSec: number;
  x: number | null;
  y: number | null;
  bodySpeed: number | null;
  intensity: number | null;
};

export type MovementDetails = {
  samples: MovementSample[];
  intervalSec: number;
  heightM: number | null;
  jointRanges: Partial<Record<Joint, [number, number]>>;
};

export type PlacementSuggestion = {
  reason?: "readjustment" | "indirect" | "placement";
  limb: Limb;
  startSec: number;
  endSec: number;
  observation: string;
  suggestion: string;
};

export type ClimbSightReport = {
  routeStill?: WallStill;
  multiPerson?: boolean;
  efficiencySection?: { ratio: number; startSec: number; endSec: number };
  frames?: number;
  sampleFps?: number;
  suggestions: PlacementSuggestion[];
  videoName: string;
  durationSec: number;
  poseCoverage: number;
  pathEfficiency: number | null;
  quality: "good" | "fair" | "poor";
  warnings: string[];
  moves: { limb: Limb; startSec: number; endSec: number; meanSpeed?: number }[];
  details?: MovementDetails;
};

export const climbSightLimbLabel = (limb: Limb) => limbLabels[limb];

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

const isLimb = (value: unknown): value is Limb =>
  typeof value === "string" && Object.hasOwn(limbLabels, value);

function parseDetails(value: unknown, duration: number): MovementDetails {
  const invalid = () =>
    new Error("Movement analysis returned invalid chart data.");
  if (
    !isObject(value) ||
    !isNumber(value.intervalSec) ||
    value.intervalSec <= 0 ||
    !(
      value.heightM === null ||
      (isNumber(value.heightM) && value.heightM >= 0.8 && value.heightM <= 2.5)
    ) ||
    !Array.isArray(value.samples) ||
    value.samples.length > 350 ||
    !isObject(value.jointRanges)
  )
    throw invalid();

  let previous = -1;
  const samples = value.samples.map((sample: unknown) => {
    if (
      !isObject(sample) ||
      !isNumber(sample.tSec) ||
      sample.tSec <= previous ||
      sample.tSec < 0 ||
      sample.tSec > duration ||
      !(sample.x === null || isNumber(sample.x)) ||
      !(sample.y === null || isNumber(sample.y)) ||
      !(
        sample.bodySpeed === null ||
        (isNumber(sample.bodySpeed) && sample.bodySpeed >= 0)
      ) ||
      !(
        sample.intensity === null ||
        (isNumber(sample.intensity) &&
          sample.intensity >= 0 &&
          sample.intensity <= 100)
      )
    )
      throw invalid();
    previous = sample.tSec;
    return {
      tSec: sample.tSec,
      x: sample.x,
      y: sample.y,
      bodySpeed: sample.bodySpeed,
      intensity: sample.intensity,
    };
  });

  const jointRanges: MovementDetails["jointRanges"] = {};
  for (const joint of joints) {
    for (const side of ["left", "right"] as const) {
      const key = `${side}_${joint}` as const;
      const range = value.jointRanges[key];
      if (range === undefined) continue;
      if (
        !Array.isArray(range) ||
        range.length !== 2 ||
        !isNumber(range[0]) ||
        !isNumber(range[1]) ||
        range[0] < 0 ||
        range[1] > 180 ||
        range[0] > range[1]
      )
        throw invalid();
      jointRanges[key] = [range[0], range[1]];
    }
  }
  return {
    samples,
    intervalSec: value.intervalSec,
    heightM: value.heightM,
    jointRanges,
  };
}

export function parseClimbSightReport(value: unknown): ClimbSightReport {
  if (
    !isObject(value) ||
    value.source !== "climbsight" ||
    typeof value.videoName !== "string" ||
    !value.videoName ||
    !isNumber(value.durationSec) ||
    value.durationSec <= 0 ||
    value.durationSec > 300 ||
    !isNumber(value.poseCoverage) ||
    value.poseCoverage < 0 ||
    value.poseCoverage > 1 ||
    (value.quality !== "good" &&
      value.quality !== "fair" &&
      value.quality !== "poor") ||
    (value.pathEfficiency != null &&
      (!isNumber(value.pathEfficiency) ||
        value.pathEfficiency < 0 ||
        value.pathEfficiency > 1)) ||
    !Array.isArray(value.warnings) ||
    !value.warnings.every((warning) => typeof warning === "string") ||
    !Array.isArray(value.moves) ||
    value.moves.length > 4000
  )
    throw new Error("Movement analysis returned an invalid report.");

  const durationSec = value.durationSec;
  const moves = value.moves.map((move: unknown) => {
    if (
      !isObject(move) ||
      !isLimb(move.limb) ||
      !isNumber(move.startSec) ||
      !isNumber(move.endSec) ||
      move.startSec < 0 ||
      move.endSec <= move.startSec ||
      move.endSec > durationSec
    ) {
      throw new Error(
        "Movement analysis returned a move with an invalid timestamp.",
      );
    }
    return {
      limb: move.limb,
      startSec: move.startSec,
      endSec: move.endSec,
      meanSpeed:
        isNumber(move.meanSpeed) && move.meanSpeed >= 0
          ? move.meanSpeed
          : undefined,
    };
  });
  const cues = value.suggestions === undefined ? [] : value.suggestions;
  if (!Array.isArray(cues) || cues.length > 4)
    throw new Error("Movement analysis returned invalid suggestions.");
  const suggestions = cues.map((cue: unknown): PlacementSuggestion => {
    if (
      !isObject(cue) ||
      !isLimb(cue.limb) ||
      !isNumber(cue.startSec) ||
      !isNumber(cue.endSec) ||
      cue.startSec < 0 ||
      cue.endSec <= cue.startSec ||
      cue.endSec > durationSec ||
      typeof cue.observation !== "string" ||
      typeof cue.suggestion !== "string"
    )
      throw new Error("Invalid placement suggestion.");
    return {
      limb: cue.limb,
      startSec: cue.startSec,
      endSec: cue.endSec,
      reason:
        cue.reason === "readjustment" ||
        cue.reason === "indirect" ||
        cue.reason === "placement"
          ? cue.reason
          : undefined,
      observation: cue.observation,
      suggestion: cue.suggestion,
    };
  });
  const section = value.efficiencySection;
  let efficiencySection: ClimbSightReport["efficiencySection"];
  if (section != null) {
    if (
      !isObject(section) ||
      !isNumber(section.ratio) ||
      section.ratio < 0 ||
      section.ratio > 1 ||
      !isNumber(section.startSec) ||
      !isNumber(section.endSec) ||
      section.startSec < 0 ||
      section.endSec <= section.startSec ||
      section.endSec > durationSec
    )
      throw Error("Invalid efficiency interval.");
    efficiencySection = {
      ratio: section.ratio,
      startSec: section.startSec,
      endSec: section.endSec,
    };
  }
  return {
    suggestions,
    efficiencySection,
    routeStill: parseWallStill(value.routeStill),
    multiPerson: value.multiPerson === true,
    frames:
      isNumber(value.frames) &&
      Number.isInteger(value.frames) &&
      value.frames > 0
        ? value.frames
        : undefined,
    sampleFps:
      isNumber(value.sampleFps) && value.sampleFps > 0
        ? value.sampleFps
        : undefined,
    videoName: value.videoName,
    durationSec,
    poseCoverage: value.poseCoverage,
    pathEfficiency: value.pathEfficiency ?? null,
    quality: value.quality,
    warnings: value.warnings,
    moves,
    details:
      value.details === undefined
        ? undefined
        : parseDetails(value.details, durationSec),
  };
}
