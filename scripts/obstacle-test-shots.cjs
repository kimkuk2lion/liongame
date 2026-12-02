const assert = require("node:assert/strict");
const { obstacleContact } = require("../server/compiled/game/obstacles.js");

function reboundDrag(map, ball) {
  let best;
  for (let angle = 0; angle < 360; angle += 3) {
    const x = Math.cos(angle * Math.PI / 180);
    const y = Math.sin(angle * Math.PI / 180);
    for (let pull = 90; pull <= 345; pull += 5) {
      const dx = -x * pull;
      const dy = -y * pull;
      if (ball.x + dx < 3 || ball.x + dx > 717 || ball.y + dy < 3 || ball.y + dy > 1297 ||
          ball.x - dx < 10 || ball.x - dx > 710 || ball.y - dy < 10 || ball.y - dy > 1290) continue;
      const travel = pull * pull / 112.5;
      const end = { x: ball.x + x * travel, y: ball.y + y * travel };
      const hit = map.obstacles.map((obstacle) => obstacleContact(obstacle, ball, end, 17))
        .filter(Boolean).sort((a, b) => a.time - b.time)[0];
      if (!hit || hit.time > 0.7 || hit.time * travel < 25) continue;
      const alignment = -(hit.nx * x + hit.ny * y);
      const score = pull + (1 - alignment) * 100;
      if (alignment > 0.72 && (!best || score < best.score)) best = { dx, dy, hit, score };
    }
  }
  assert.ok(best, "Expected a reachable obstacle rebound");
  return best;
}

module.exports = { reboundDrag };
