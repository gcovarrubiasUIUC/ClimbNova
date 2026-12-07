export const routeColors = [
  "green",
  "blue",
  "purple",
  "pink",
  "red",
  "yellow",
  "orange",
  "black",
] as const;
export type RouteColor = (typeof routeColors)[number];
export type WallPoint = readonly [x: number, y: number, radius: number];

export type AnalysisRoute =
  | { kind: "demo" }
  | {
      kind: "custom";
      referenceId: string;
      points: WallPoint[];
      finishIndex: number;
      name: string;
    };

export interface WallReference {
  id: string;
  preview: string;
  width: number;
  height: number;
  suggestions: Record<RouteColor, WallPoint[]>;
}

export const wallPointLimit = 36;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isWallPoint(value: unknown): value is WallPoint {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    value.every(
      (point) => typeof point === "number" && Number.isFinite(point),
    ) &&
    value[0] >= 0 &&
    value[0] <= 1 &&
    value[1] >= 0 &&
    value[1] <= 1 &&
    value[2] >= 0.01 &&
    value[2] <= 0.1
  );
}

export function parseReference(value: unknown): WallReference {
  if (
    !isRecord(value) ||
    typeof value.id !== "string" ||
    typeof value.preview !== "string" ||
    !value.preview.startsWith("data:image/jpeg;base64,") ||
    typeof value.width !== "number" ||
    typeof value.height !== "number" ||
    value.width <= 0 ||
    value.height <= 0 ||
    !isRecord(value.suggestions)
  ) {
    throw new Error("The analyzer could not prepare this wall photo.");
  }
  const suggestions = {} as Record<RouteColor, WallPoint[]>;
  for (const color of routeColors) {
    const points = value.suggestions[color];
    suggestions[color] = Array.isArray(points)
      ? points.filter(isWallPoint).slice(0, wallPointLimit)
      : [];
  }
  return {
    id: value.id,
    preview: value.preview,
    width: value.width,
    height: value.height,
    suggestions,
  };
}
