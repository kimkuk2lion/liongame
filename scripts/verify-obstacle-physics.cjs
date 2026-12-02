const assert = require("node:assert/strict");
const { System, MAX_LAUNCH_SPEED } = require("../server/compiled/system.js");
const { maps, tableBounds } = require("../server/compiled/game/maps.js");
const { createInitialMarblePosition } = require("../server/compiled/game/initialState.js");
const { obstacleContact, obstacleDistance } = require("../server/compiled/game/obstacles.js");

const radius = 17;
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function shot(mapId, map, ball, target, seat) {
  const queue = [];
  const schedule = global.setTimeout;
  let final;
  const impacts = [];
  let launchSpeed;
  const marbles = Array.from({ length: 4 }, (_, id) => ({
    id, ...createInitialMarblePosition(id, 4, 720), alive: true, lion: false, hole: 0,
    velocityX: 0, velocityY: 0, inHole: true,
  }));
  marbles[seat] = { ...marbles[seat], ...ball, inHole: false };
  const system = new System(4, ({ marbles }) => {
    const moving = marbles[seat];
    assert.ok(map.obstacles.every((obstacle) => obstacleDistance(obstacle, moving.x, moving.y) >= radius - 1e-5));
  }, tableBounds, {
    marbles, holes: map.holes, turn: seat, bonusStatus: "none",
    bonusShot: { cushionSinceLastHit: false, bonusReserved: false, bonusShotReady: false, bonusShotUsed: false },
  }, mapId);
  try {
    global.setTimeout = (callback) => { queue.push(callback); return queue.length; };
    system.moveMarble(target.x, target.y, {
      onLaunch(speed) { launchSpeed = speed; },
      onImpact(kind, speed) { impacts.push({ kind, speed }); },
      onComplete(snapshot) { final = snapshot; },
    });
    for (let i = 0; i < queue.length; i++) queue[i]();
  } finally {
    global.setTimeout = schedule;
  }
  assert.ok(final);
  return { ball: final.marbles[seat], impacts, launchSpeed, final };
}

function aim(start, destination) {
  const length = distance(start, destination);
  const pull = Math.sqrt(length * 112.5);
  return { x: start.x + (destination.x - start.x) * pull / length,
    y: start.y + (destination.y - start.y) * pull / length };
}

function findLeg(map, start, goal, otherStarts) {
  const nodes = [goal, start];
  for (let x = 52; x <= 669; x += 35) {
    for (let y = 152; y <= 1250; y += 35) {
      if (map.obstacles.every((o) => obstacleDistance(o, x, y) > 23)) nodes.push({ x, y });
    }
  }
  const seen = new Set([1]);
  const queue = [{ index: 1, first: null }];
  for (const { index, first } of queue) {
    const from = nodes[index];
    for (let i = 0; i < nodes.length; i++) {
      if (seen.has(i)) continue;
      const to = nodes[i];
      const length = distance(from, to);
      if (length < 22 || length > 625) continue;
      const target = aim(from, to);
      if (target.x < 10 || target.x > 710 || target.y < 10 || target.y > 1290 ||
          map.obstacles.some((o) => obstacleContact(o, from, to, 20))) continue;
      if (otherStarts.some((other) => obstacleContact({
        ...other, half: 0, crossHalf: 0, radius, angle: 0,
      }, from, to, 19))) continue;
      if (i === 0) return first ?? to;
      seen.add(i);
      queue.push({ index: i, first: first ?? to });
    }
  }
  throw new Error("No bounded shot route was found");
}

function navigate(mapId, map, start, seat, otherStarts = []) {
  let ball = start;
  const goal = map.holes[ball.hole];
  for (let count = 1; count <= 6; count++) {
    const leg = findLeg(map, ball, goal, otherStarts);
    const next = shot(mapId, map, ball, aim(ball, leg), seat).ball;
    if (next.hole === ball.hole + 1) return count;
    assert.ok(distance(ball, next) > 10);
    ball = next;
  }
  throw new Error("Pocket not reached in six launches");
}

for (const [mapId, map] of Object.entries(maps)) {
  const startingPoints = Array.from({ length: 4 }, (_, seat) => createInitialMarblePosition(seat, 4, 720));
  const openings = startingPoints.map((ball, seat) =>
    navigate(mapId, map, { ...ball, hole: 0 }, seat, startingPoints.filter((_, index) => index !== seat)));
  const course = map.holes.slice(0, -1).map((ball, i) =>
    navigate(mapId, map, { x: ball.x, y: ball.y, hole: i + 1 }, 0));
  for (const obstacle of map.obstacles) {
    const { angle, x, y, half, crossHalf } = obstacle;
    const point = (u, v) => ({ x: x + u * Math.cos(angle) - v * Math.sin(angle),
      y: y + u * Math.sin(angle) + v * Math.cos(angle) });
    for (const [u, v] of [[0, crossHalf + 70], [half + 55, 0], [half + 50, crossHalf + 50]]) {
      const from = point(u, v);
      const hit = obstacleContact(obstacle, from, point(0, 0), radius);
      assert.ok(hit && Math.abs(obstacleDistance(obstacle, hit.x, hit.y) - radius) < 1e-6);
      assert.equal(obstacleContact(obstacle, hit, from, radius), undefined);
    }
  }
  console.log(mapId, "opening shots", openings, "remaining legs", course);
}

const targetMap = maps["emerald-club"];
const topRail = targetMap.obstacles[0];
const weak = shot("emerald-club", targetMap, { x: topRail.x, y: topRail.y + 35, hole: 0 },
  { x: topRail.x, y: topRail.y + 35 - 48 }, 0);
assert.ok(weak.impacts.some(({ kind }) => kind === "cushion"));
assert.equal(weak.final.bonusStatus, "none");
const fast = shot("emerald-club", targetMap, { x: topRail.x, y: topRail.y + 166, hole: 0 },
  { x: topRail.x, y: 10 }, 0);
assert.equal(fast.launchSpeed, MAX_LAUNCH_SPEED);
assert.ok(fast.impacts.some(({ kind, speed }) => kind === "cushion" && speed > 1500));
console.log("PASS swept contacts, weak/max impacts, non-penetration and physical paths");
