export type Hold = { x: number; y: number; kind: "hand" | "foot" | "both" };
export type WallStill = {
  image: string;
  width: number;
  height: number;
  wallHeightM: number;
  calibrationCm: number;
  heightAssumed: boolean;
  holds: Hold[];
  colors: Record<string, number[][]>;
};
export type PlanSettings = {
  heightCm: number;
  holds: Hold[];
  start: number;
  finish: number;
  source: string;
};
export type Reach = {
  from: number;
  to: number;
  foot: number | null;
  distanceCm: number;
};

const object = (v: unknown): v is Record<string, unknown> =>
  !!v && typeof v === "object";
const finite = (v: unknown): v is number =>
  typeof v === "number" && Number.isFinite(v);
const unit = (v: unknown): v is number => finite(v) && v >= 0 && v <= 1;

export function parseWallStill(v: unknown): WallStill | undefined {
  if (v == null) return undefined;
  if (
    !object(v) ||
    typeof v.image !== "string" ||
    !v.image.startsWith("data:image/jpeg;base64,") ||
    v.image.length > 1000000 ||
    !finite(v.width) ||
    v.width <= 0 ||
    !finite(v.height) ||
    v.height <= 0 ||
    !finite(v.wallHeightM) ||
    v.wallHeightM <= 0 ||
    !finite(v.calibrationCm) ||
    typeof v.heightAssumed !== "boolean" ||
    !Array.isArray(v.holds) ||
    v.holds.length > 40 ||
    !object(v.colors)
  )
    throw Error("Invalid route still.");
  const holds = v.holds.map((h: unknown): Hold => {
    if (
      !object(h) ||
      !unit(h.x) ||
      !unit(h.y) ||
      !(h.kind === "hand" || h.kind === "foot" || h.kind === "both")
    )
      throw Error("Invalid wall marker.");
    return { x: h.x, y: h.y, kind: h.kind };
  });
  const colors: WallStill["colors"] = {};
  for (const [key, pts] of Object.entries(v.colors)) {
    if (
      ![
        "green",
        "blue",
        "purple",
        "pink",
        "red",
        "yellow",
        "orange",
        "black",
      ].includes(key) ||
      !Array.isArray(pts) ||
      pts.length > 36 ||
      !pts.every((p) => Array.isArray(p) && p.length === 3 && p.every(unit))
    )
      throw Error("Invalid wall colors.");
    colors[key] = pts;
  }
  return {
    image: v.image,
    width: v.width,
    height: v.height,
    wallHeightM: v.wallHeightM,
    calibrationCm: v.calibrationCm,
    heightAssumed: v.heightAssumed,
    holds,
    colors,
  };
}

export function initialRoute(
  wall: WallStill,
  heightCm: number,
  source = "Contacts",
): PlanSettings {
  const holds: Hold[] =
    source === "Contacts"
      ? wall.holds
      : (wall.colors[source] ?? []).map(([x, y]) => ({ x, y, kind: "both" }));
  const eligible = holds
    .map((_, i) => i)
    .filter((i) => holds[i].kind !== "foot");
  // Contacts are ordered by first use; color candidates are ordered bottom to top.
  const start = eligible[0] ?? -1;
  const finish =
    eligible
      .filter((i) => i !== start)
      .sort((a, b) => holds[a].y - holds[b].y)[0] ?? -1;
  return { holds, start, finish, heightCm, source };
}

export function planReaches(wall: WallStill, settings: PlanSettings): Reach[] {
  const { holds, start, finish, heightCm } = settings;
  if (
    !holds[start] ||
    !holds[finish] ||
    start === finish ||
    heightCm < 80 ||
    heightCm > 250
  )
    return [];
  const width = (wall.wallHeightM * wall.width) / wall.height,
    height = heightCm / 100;
  const dist = (a: Hold, b: Hold) =>
    Math.hypot((a.x - b.x) * width, (a.y - b.y) * wall.wallHeightM);
  // Model cost favours short sequences, moderate reach and a foothold below both hands.
  const costs = holds.map(() => Infinity),
    visited = new Set<number>(),
    previous = new Map<number, Reach>();
  costs[start] = 0;
  while (true) {
    let from = -1;
    for (let i = 0; i < holds.length; i++)
      if (
        !visited.has(i) &&
        Number.isFinite(costs[i]) &&
        (from < 0 || costs[i] < costs[from])
      )
        from = i;
    if (from < 0 || from === finish) break;
    visited.add(from);
    for (let to = 0; to < holds.length; to++) {
      if (visited.has(to) || holds[to].kind === "foot") continue;
      const a = holds[from],
        b = holds[to],
        length = dist(a, b);
      if (length < 0.01 || length > 0.58 * height) continue;
      let foot: number | null = null,
        best = Infinity;
      holds.forEach((f, i) => {
        if (
          i === to ||
          i === from ||
          f.kind === "hand" ||
          f.y <= Math.max(a.y, b.y)
        )
          return;
        const gap = ((f.y - (a.y + b.y) / 2) * wall.wallHeightM) / height;
        if (gap < 0.16 || Math.max(dist(f, a), dist(f, b)) > 0.92 * height)
          return;
        const offset = (Math.abs(f.x - (a.x + b.x) / 2) * width) / height;
        const cost = Math.abs(gap - 0.5) + offset;
        if (cost < best) {
          foot = i;
          best = cost;
        }
      });
      const cost =
        costs[from] +
        1 +
        3 * (length / height) ** 2 +
        (foot === null ? 1.4 : best) +
        Math.max(0, ((b.y - a.y) * wall.wallHeightM) / height);
      if (cost < costs[to]) {
        costs[to] = cost;
        previous.set(to, {
          from,
          to,
          foot,
          distanceCm: Math.round(length * 100),
        });
      }
    }
  }
  const result: Reach[] = [];
  for (let i = finish; i !== start;) {
    const step = previous.get(i);
    if (!step) return [];
    result.push(step);
    i = step.from;
  }
  return result.reverse();
}
