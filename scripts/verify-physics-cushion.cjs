const assert = require("node:assert/strict");
const initialState = require("../src/game/initialState.json");
const { System } = require("../server/compiled/system.js");

const holes = initialState.holes.map(({ id, xOffsetThirds, y }) => ({
  id,
  x: 720 / 2 + (720 / 3) * xOffsetThirds,
  y,
}));
function createMarbles(secondX = 300, secondY = 300) {
  return [
  [670, 600],
  [secondX, secondY],
  [500, 700],
  [600, 1100],
  ].map(([x, y], id) => ({
    id,
    x,
    y,
    velocityX: 0,
    velocityY: 0,
    lion: false,
    hole: 0,
    alive: true,
    inHole: false,
  }));
}

function runSystemShot(startMarbles, targetX, targetY) {
  return new Promise((resolve, reject) => {
    const snapshots = [];
    const system = new System(
      4,
      () => undefined,
      { left: 20, right: 700, top: 118, bottom: 1282 },
      {
        turn: 0,
        marbles: startMarbles,
        holes,
        bonusStatus: "none",
        bonusShot: {
          cushionSinceLastHit: false,
          bonusReserved: false,
          bonusShotReady: false,
          bonusShotUsed: false,
        },
      }
    );
    system.moveMarble(targetX, targetY, {
      onSnapshot(snapshot) {
        snapshots.push(snapshot);
      },
      onComplete(snapshot) {
        resolve({ snapshots, final: snapshot });
      },
      onError: reject,
    });
  });
}

async function main() {
  const { snapshots, final } = await runSystemShot(createMarbles(), 710, 600);
  const maxCenterX = 700 - 34 / 2;
  const reflectedSnapshot = snapshots.find(
    ({ marbles: current }) =>
      current[0].x <= maxCenterX + 1e-6 && current[0].velocityX < 0
  );
  assert.ok(reflectedSnapshot, "expected an authoritative snapshot after right-cushion reflection");
  assert.ok(final.marbles[0].x < maxCenterX, "expected final x coordinate to move away from the cushion");
  assert.equal(final.marbles[0].velocityX, 0);
  assert.equal(final.marbles[0].velocityY, 0);

  const bonusRun = await runSystemShot(createMarbles(650, 1060), 710, 1000);
  const earnedBonusSnapshot = bonusRun.snapshots.find(
    (snapshot) => snapshot.bonusStatus === "earned"
  );
  assert.ok(earnedBonusSnapshot, "expected a cushion followed by a hit to earn a bonus shot");
  assert.equal(bonusRun.final.bonusStatus, "ready");
  assert.equal(bonusRun.final.bonusShot.bonusShotReady, true);
  assert.equal(bonusRun.final.stats[0].shots, 1);
  assert.equal(bonusRun.final.stats[0].bonuses, 1);
  assert.equal(bonusRun.final.turn, 0);

  console.log(
    JSON.stringify(
      {
        result: "PASS",
        cushionSnapshot: {
          x: reflectedSnapshot.marbles[0].x,
          y: reflectedSnapshot.marbles[0].y,
          velocityX: reflectedSnapshot.marbles[0].velocityX,
          velocityY: reflectedSnapshot.marbles[0].velocityY,
        },
        finalPosition: {
          x: final.marbles[0].x,
          y: final.marbles[0].y,
          velocityX: final.marbles[0].velocityX,
          velocityY: final.marbles[0].velocityY,
        },
        bonusShot: {
          earnedInSnapshot: earnedBonusSnapshot.bonusStatus,
          finalStatus: bonusRun.final.bonusStatus,
          currentTurn: bonusRun.final.turn,
        },
      },
      null,
      2
    )
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
