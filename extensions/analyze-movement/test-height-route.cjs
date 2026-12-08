const assert = require("node:assert/strict");
const test = require("node:test");
const { initialRoute, planReaches } = require("../../src/services/videoAnalysis/heightRoute.ts");

const wall = {
  width: 400, height: 400, wallHeightM: 2,
  holds: [
    { x: 0.2, y: 0.5, kind: "hand" },
    { x: 0.45, y: 0.5, kind: "hand" },
    { x: 0.7, y: 0.48, kind: "hand" },
    { x: 0.45, y: 0.83, kind: "foot" },
  ],
  colors: {},
};

test("changing the target height changes the suggested sequence on the same wall", () => {
  const short = planReaches(wall, initialRoute(wall, 150));
  const tall = planReaches(wall, initialRoute(wall, 195));
  assert.deepEqual(short.map(s => s.to), [1, 2]);
  assert.deepEqual(tall.map(s => s.to), [2]);
  assert(short.every(s => s.foot === 3));
  assert.equal(tall[0].distanceCm, 100);
});

test("a disconnected finish stays disconnected and a high foothold is excluded", () => {
  const route = initialRoute(wall, 150);
  const two = [wall.holds[0], wall.holds[2]];
  assert.deepEqual(planReaches(wall, {...route, holds: two, finish: 1}), []);
  const holds = [...two, {x: .45, y: .2, kind: "foot"}];
  assert.equal(planReaches(wall, {...route, holds, heightCm: 195, finish: 1})[0].foot, null);
});
