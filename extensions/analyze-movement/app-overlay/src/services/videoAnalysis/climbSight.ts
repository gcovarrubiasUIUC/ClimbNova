const limbLabels = {
  left_hand: "Left hand",
  right_hand: "Right hand",
  left_foot: "Left foot",
  right_foot: "Right foot",
};

type Limb = keyof typeof limbLabels;

export type ClimbSightReport = {
  videoName: string;
  durationSec: number;
  poseCoverage: number;
  quality: "good" | "fair" | "poor";
  warnings: string[];
  moves: { limb: Limb; startSec: number; endSec: number }[];
};

export const climbSightLimbLabel = (limb: Limb) => limbLabels[limb];

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

const isLimb = (value: unknown): value is Limb =>
  typeof value === "string" && Object.hasOwn(limbLabels, value);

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
      throw new Error("Movement analysis returned a move with an invalid timestamp.");
    }
    return { limb: move.limb, startSec: move.startSec, endSec: move.endSec };
  });
  return {
    videoName: value.videoName,
    durationSec,
    poseCoverage: value.poseCoverage,
    quality: value.quality,
    warnings: value.warnings,
    moves,
  };
}
