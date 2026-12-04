import type { WallPoint } from "./wallRoute";

export const limbs = ["LH", "RH", "LF", "RF"] as const;
export type Limb = (typeof limbs)[number];
export type Pose = Record<Limb, WallPoint>;
export const limbNames = {
  LH: "Left hand",
  RH: "Right hand",
  LF: "Left foot",
  RF: "Right foot",
} satisfies Record<Limb, string>;

export interface PreviewMove {
  limb: Limb;
  staying: Limb[];
  from: WallPoint;
  to: WallPoint;
  pose: Pose;
}

export interface RoutePreview {
  moves: PreviewMove[];
}

export function samePoint(a: WallPoint, b: WallPoint) {
  return a[0] === b[0] && a[1] === b[1];
}

export function uniquePoints(points: readonly WallPoint[]) {
  const distinct = new Map<string, WallPoint>();
  for (const point of points) {
    const key = `${point[0]},${point[1]}`;
    if (!distinct.has(key)) distinct.set(key, point);
  }
  return [...distinct.values()];
}

export function readyPose(points: Partial<Pose>): Pose | null {
  const { LH, RH, LF, RF } = points;
  return LH && RH && LF && RF ? { LH, RH, LF, RF } : null;
}

type Contacts = [number, number, number, number];

interface PlanState {
  contacts: Contacts;
  nextLimb: number;
  cost: number;
  rank: number;
  previous?: PlanState;
  limb?: number;
}

export function buildRoutePreview(
  start: Pose,
  finish: WallPoint,
  handholds: readonly WallPoint[],
  aspect: number,
  footholds: readonly WallPoint[] = [],
): RoutePreview | null {
  if (samePoint(finish, start.LH) || samePoint(finish, start.RH)) return null;

  const hands = uniquePoints([start.LH, start.RH, ...handholds, finish]);
  const points = uniquePoints([...hands, start.LF, start.RF, ...footholds]);
  const indexOf = (point: WallPoint) =>
    points.findIndex((p) => samePoint(p, point));
  const finishId = indexOf(finish);
  const initial: Contacts = [
    indexOf(start.LH),
    indexOf(start.RH),
    indexOf(start.LF),
    indexOf(start.RF),
  ];
  const xs = points.map(([x]) => x * aspect);
  const ys = points.map(([, y]) => y);
  const distances = points.map((_, i) =>
    points.map((_, j) => Math.hypot(xs[i] - xs[j], ys[i] - ys[j])),
  );
  const [lh, rh, lf, rf] = initial;
  const startHandX = (xs[lh] + xs[rh]) / 2;
  const startHandY = (ys[lh] + ys[rh]) / 2;
  const span = Math.max(0.08, (ys[lf] + ys[rf]) / 2 - startHandY);
  const handReach = Math.min(0.185, 0.142 + span * 0.33);
  const footReach = Math.min(0.165, 0.13 + span * 0.31);
  const handSpread = Math.max(handReach * 1.25, distances[lh][rh] + 0.015);
  const footSpread = Math.max(footReach * 1.38, distances[lf][rf] + 0.015);
  const handCross = Math.max(0.04, xs[lh] - xs[rh]);
  const footCross = Math.max(0.04, xs[lf] - xs[rf]);
  const startFootDistance = Math.max(
    Math.hypot(xs[lf] - startHandX, ys[lf] - startHandY),
    Math.hypot(xs[rf] - startHandX, ys[rf] - startHandY),
  );
  const bodyReach = Math.max(
    Math.min(0.3, span * 1.25 + 0.16),
    startFootDistance + 0.035,
  );
  const footTargets = points
    .map((_, index) => index)
    .filter((index) => index !== finishId);

  // Distances are in units of photo height. These are 2D layout limits, not measured reach.
  function validStance([left, right, leftFoot, rightFoot]: Contacts) {
    const handX = (xs[left] + xs[right]) / 2;
    const handY = (ys[left] + ys[right]) / 2;
    return (
      distances[left][right] <= handSpread &&
      distances[leftFoot][rightFoot] <= footSpread &&
      xs[left] - xs[right] <= handCross &&
      xs[leftFoot] - xs[rightFoot] <= footCross &&
      [leftFoot, rightFoot].every(
        (foot) =>
          ys[foot] >= handY - 0.025 &&
          Math.hypot(xs[foot] - handX, ys[foot] - handY) <= bodyReach,
      )
    );
  }

  const stateKey = (contacts: Contacts, nextLimb: number) =>
    `${contacts.join(",")}:${nextLimb}`;

  function makeMoves(
    state: PlanState,
    next: Map<string, PlanState>,
    seen: Set<string>,
    maxSkips: number,
  ) {
    for (let skips = 0; skips <= maxSkips; skips++) {
      const limb = (state.nextLimb + skips) % limbs.length;
      const nextLimb = (limb + 1) % limbs.length;
      const from = state.contacts[limb];
      const isHand = limb < 2;
      const targets = isHand ? hands.keys() : footTargets;
      for (const to of targets) {
        const length = distances[from][to];
        const drop = ys[to] - ys[from];
        if (
          length < 0.018 ||
          length > (isHand ? handReach : footReach) ||
          drop > 0.075
        )
          continue;

        const [left, right, leftFoot, rightFoot] = state.contacts;
        if (
          isHand
            ? to === leftFoot || to === rightFoot
            : to === left ||
              to === right ||
              to === state.contacts[limb === 2 ? 3 : 2]
        )
          continue;
        const contacts: Contacts = [...state.contacts];
        contacts[limb] = to;
        if (!validStance(contacts)) continue;

        const key = stateKey(contacts, nextLimb);
        if (seen.has(key)) continue;
        const [newLeft, newRight, newLF, newRF] = contacts;
        const handX = (xs[newLeft] + xs[newRight]) / 2;
        const handY = (ys[newLeft] + ys[newRight]) / 2;
        const footY = (ys[newLF] + ys[newRF]) / 2;
        const footX = (xs[newLF] + xs[newRF]) / 2;
        const crosses =
          Math.max(0, xs[newLeft] - xs[newRight]) +
          Math.max(0, xs[newLF] - xs[newRF]);
        const cost =
          state.cost +
          0.16 +
          20 * length * length +
          2.2 * Math.max(0, drop) +
          crosses +
          0.55 * skips;
        const remaining = Math.min(
          distances[newLeft][finishId],
          distances[newRight][finishId],
        );
        const stance =
          0.45 * Math.abs(footX - handX) +
          Math.max(0, footY - handY - span - 0.035);
        const rank = cost + 4.7 * remaining + stance;
        const existing = next.get(key);
        if (!existing || rank < existing.rank)
          next.set(key, {
            contacts,
            nextLimb,
            cost,
            rank,
            previous: state,
            limb,
          });
      }
    }
  }

  const reached = ({ contacts }: PlanState) =>
    contacts[0] === finishId || contacts[1] === finishId;

  function findPlan(maxSkips: number) {
    let frontier: PlanState[] = [
      { contacts: initial, nextLimb: 0, cost: 0, rank: 0 },
    ];
    const seen = new Set([stateKey(initial, 0)]);
    let maxSteps = Math.min(48, points.length * 4);
    let bestGoal: PlanState | undefined;
    for (let step = 0; step < maxSteps && frontier.length; step++) {
      const next = new Map<string, PlanState>();
      for (const state of frontier) makeMoves(state, next, seen, maxSkips);
      const ranked = [...next.values()].sort((a, b) => a.rank - b.rank);
      const goal = ranked.find(reached);
      if (goal && (!bestGoal || goal.rank < bestGoal.rank)) {
        if (!bestGoal) maxSteps = Math.min(maxSteps, step + 5);
        bestGoal = goal;
      }
      frontier = ranked
        .filter(
          (state) =>
            !reached(state) && (!bestGoal || state.cost < bestGoal.rank),
        )
        .slice(0, 160);
      for (const state of frontier)
        seen.add(stateKey(state.contacts, state.nextLimb));
    }
    return bestGoal;
  }
  const bestGoal = findPlan(0) ?? findPlan(3);
  if (!bestGoal) return null;
  const moves: PreviewMove[] = [];
  for (
    let state = bestGoal;
    state.previous && state.limb !== undefined;
    state = state.previous
  ) {
    const previous = state.previous;
    const limb = limbs[state.limb];
    const [left, right, leftFoot, rightFoot] = state.contacts;
    moves.push({
      limb,
      staying: Array.from(
        {
          length:
            (state.limb - previous.nextLimb + limbs.length) % limbs.length,
        },
        (_, offset) => limbs[(previous.nextLimb + offset) % limbs.length],
      ),
      from: points[previous.contacts[state.limb]],
      to: points[state.contacts[state.limb]],
      pose: {
        LH: points[left],
        RH: points[right],
        LF: points[leftFoot],
        RF: points[rightFoot],
      },
    });
  }
  return { moves: moves.reverse() };
}
