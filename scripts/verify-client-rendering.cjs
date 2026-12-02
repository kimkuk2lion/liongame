const { canvasView, gamePoint } = require("./game-screen.cjs");
const assert = require("node:assert/strict");
const { mkdir } = require("node:fs/promises");
const path = require("node:path");
const { chromium } = require("playwright");
const initialState = require("../src/game/initialState.json");

const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:8087";
const captureDir = process.env.GAME_CAPTURES;
const verifySettings = process.env.VERIFY_AUDIO_SETTINGS === "1";
async function capture(page, name) {
  if (!captureDir) return;
  await mkdir(captureDir, { recursive: true });
  await page.screenshot({ path: path.join(captureDir, `${name}.png`) });
}
const holeCount = initialState.holes.length;
const holes = initialState.holes.map(({ id, xOffsetThirds, y }) => ({
  id,
  x: 720 / 2 + (720 / 3) * xOffsetThirds,
  y,
}));
const players = Array.from({ length: 4 }, (_, marbleId) => ({
  playerId: `render-test-player-${marbleId}`,
  name: `RenderTest${marbleId + 1}`,
  color: [0x8000ff, 0x0000ff, 0x00ff00, 0xffff00][marbleId],
  marbleId,
  ready: true,
}));
const initialStateForGame = {
  roomCode: "RND123",
  matchId: "render-test-match",
  hostPlayerId: players[0].playerId,
  stateRevision: 0,
  snapshotSequence: 0,
  currentTurn: 0,
  turn: 0,
  marbles: players.map((player) => ({
    id: player.marbleId,
    playerId: player.playerId,
    x: 720 / 2 + (player.marbleId - 1.5) * initialState.marbleSpacing,
    y: initialState.marbleY,
    velocityX: 0,
    velocityY: 0,
    hole: 0,
    lion: false,
    alive: true,
    inHole: false,
  })),
  holes,
  bonusStatus: "none",
  bonusShot: {
    cushionSinceLastHit: false,
    bonusReserved: false,
    bonusShotReady: false,
    bonusShotUsed: false,
  },
  players,
};

function makeSnapshot(overrides = {}) {
  return {
    ...initialStateForGame,
    state: "wait_move",
    serverTime: Date.now(),
    simulationInProgress: false,
    succeeded: true,
    stateRevision: 1,
    snapshotSequence: 1,
    currentTurn: 2,
    turn: 2,
    bonusStatus: "ready",
    marbles: initialStateForGame.marbles.map((marble, id) => ({
      ...marble,
      x: 320 + id * 45,
      y: 240 + id * 55,
      velocityX: 0,
      velocityY: 0,
      inHole: false,
    })),
    ...overrides,
  };
}

async function main() {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
    await page.goto(gameUrl, { waitUntil: "networkidle" });
    await page.waitForFunction(() => window.__lionGameTestHarness?.launchOnlineGame);
    await page.evaluate((state) => {
      window.__lionGameTestHarness.launchOnlineGame(state);
    }, initialStateForGame);
    await page.waitForFunction(() => window.__lionGameTestHarness?.renderer);
    const initialProgress = await page.evaluate(() => window.__lionGameTestHarness.renderer.inspect());
    assert.deepEqual(initialProgress.pocketProgress, ["1", "2", "3", "4", "5", "6"]);
    assert.deepEqual(initialProgress.targetMarker, { x: holes[0].x, y: holes[0].y - 26 });

    const finalSnapshot = makeSnapshot({
      marbles: makeSnapshot().marbles.map((marble, id) => ({
        ...marble,
        x: 360 + id * 45,
        y: 150 + id * 55,
        hole: id === 0 ? holeCount : id === 2 ? 2 : 0,
        lion: id === 0,
        alive: id !== 1,
        inHole: id === 0,
      })),
    });
    await page.evaluate((snapshot) => {
      window.__lionGameTestHarness.renderer.applySnapshot(snapshot);
    }, finalSnapshot);

    const rendered = await page.evaluate(() =>
      window.__lionGameTestHarness.renderer.inspect()
    );
    assert.equal(rendered.roomCode, "RND123");
    assert.equal(rendered.stateRevision, 1);
    assert.equal(rendered.snapshotSequence, 1);
    assert.deepEqual(rendered.pocketProgress, ["✓", "✓", "3", "4", "5", "6"]);
    assert.deepEqual(rendered.targetMarker, { x: holes[2].x, y: holes[2].y - 26 });
    assert.equal(rendered.marbles[0].x, finalSnapshot.marbles[0].x);
    assert.equal(rendered.marbles[0].y, finalSnapshot.marbles[0].y);
    assert.equal(rendered.marbles[0].texture, "table-glass-lion");
    assert.equal(rendered.marbles[0].lionVisible, true);
    assert.equal(rendered.marbles[1].imageVisible, false);
    assert.equal(rendered.marbles[1].imageAlpha, 0);
    assert.equal(rendered.marbles[1].lionVisible, false);
    assert.equal(rendered.marbles[1].shadowVisible, false);
    assert.match(rendered.seatTexts[1], /탈락/);
    assert.equal(rendered.turnText, "3번  ·  RenderTest3");
    assert.equal(rendered.turnOwnershipText, "상대방 차례입니다");
    assert.equal(rendered.onlineNotice, "보너스샷 — 한 번 더 발사할 수 있습니다.");
    await capture(page, "10-pocket-progress");
    await capture(page, "06-lion");
    await capture(page, "07-bonus-ready");
    await capture(page, "08-eliminated");

    const staleSnapshot = {
      ...finalSnapshot,
      marbles: finalSnapshot.marbles.map((marble, id) => ({
        ...marble,
        x: id === 0 ? 99 : marble.x,
      })),
    };
    const malformedSnapshot = {
      ...finalSnapshot,
      snapshotSequence: 2,
      stateRevision: 2,
      marbles: finalSnapshot.marbles.map((marble, id) => ({
        ...marble,
        x: id === 0 ? Number.NaN : marble.x,
      })),
    };
    const staleRevisionSnapshot = {
      ...finalSnapshot,
      snapshotSequence: 2,
      stateRevision: 0,
    };
    const wrongMatchSnapshot = {
      ...finalSnapshot,
      matchId: "old-match",
      snapshotSequence: 2,
      stateRevision: 2,
    };
    await page.evaluate(
      ({ stale, malformed, staleRevision, wrongMatch }) => {
        const renderer = window.__lionGameTestHarness.renderer;
        renderer.applySnapshot(stale);
        renderer.applySnapshot(malformed);
        renderer.applySnapshot(staleRevision);
        renderer.applySnapshot(wrongMatch);
        const candidate = { ...wrongMatch, matchId: malformed.matchId };
        renderer.applySnapshot({ ...candidate, mapId: "emerald-club" });
        renderer.applySnapshot({
          ...candidate,
          holes: candidate.holes.map((hole, index) => index === 1
            ? { ...candidate.holes[0], id: hole.id } : hole),
        });
      },
      {
        stale: staleSnapshot,
        malformed: malformedSnapshot,
        staleRevision: staleRevisionSnapshot,
        wrongMatch: wrongMatchSnapshot,
      }
    );

    const afterInvalidSnapshots = await page.evaluate(() =>
      window.__lionGameTestHarness.renderer.inspect()
    );
    assert.equal(afterInvalidSnapshots.stateRevision, 1);
    assert.equal(afterInvalidSnapshots.snapshotSequence, 1);
    assert.equal(afterInvalidSnapshots.marbles[0].x, finalSnapshot.marbles[0].x);
    assert.equal(afterInvalidSnapshots.marbles[0].lionVisible, true);
    assert.equal(afterInvalidSnapshots.marbles[1].imageVisible, false);

    await page.evaluate((snapshot) => {
      window.__lionGameTestHarness.renderer.applySnapshot(snapshot);
    }, {
      ...finalSnapshot,
      snapshotSequence: 2,
      stateRevision: 2,
      state: "moving",
      simulationInProgress: true,
      bonusStatus: "earned",
    });
    await page.waitForTimeout(50);
    await page.evaluate((snapshot) => {
      window.__lionGameTestHarness.renderer.applySnapshot(snapshot);
    }, {
      ...finalSnapshot,
      snapshotSequence: 3,
      stateRevision: 2,
      state: "moving",
      simulationInProgress: true,
      bonusStatus: "earned",
    });
    await page.waitForTimeout(200);
    const duringBonusShot = await page.evaluate(() =>
      window.__lionGameTestHarness.renderer.inspect()
    );
    assert.equal(duringBonusShot.simulationInProgress, true);
    assert.equal(duringBonusShot.onlineNotice, "쿠션 성공! 보너스샷을 확보했습니다.");

    await page.evaluate((snapshot) => {
      window.__lionGameTestHarness.renderer.applySnapshot(snapshot);
    }, {
      ...finalSnapshot,
      snapshotSequence: 4,
      stateRevision: 3,
      currentTurn: 0,
      turn: 0,
      bonusStatus: "none",
    });
    const afterTurnChange = await page.evaluate(() =>
      window.__lionGameTestHarness.renderer.inspect()
    );
    assert.equal(afterTurnChange.currentTurn, 0);
    assert.equal(afterTurnChange.stateRevision, 3);
    assert.equal(afterTurnChange.turnText, "1번  ·  RenderTest1");
    assert.equal(afterTurnChange.turnOwnershipText, "내 차례입니다");
    assert.equal(afterTurnChange.lionProgressVisible, true);
    assert.equal(afterTurnChange.targetMarker, undefined);
    assert.deepEqual(afterTurnChange.pocketProgress, []);
    await capture(page, "11-active-lion");

    await page.evaluate((snapshot) => {
      window.__lionGameTestHarness.renderer.applySnapshot(snapshot);
    }, {
      ...finalSnapshot,
      snapshotSequence: 5,
      stateRevision: 4,
      currentTurn: 0,
      turn: 0,
      winnerPlayerId: players[0].playerId,
      marbles: finalSnapshot.marbles.map((marble, id) => ({
        ...marble,
        alive: id === 0,
        lion: id === 0,
      })),
    });
    const afterWinner = await page.evaluate(() =>
      window.__lionGameTestHarness.renderer.inspect()
    );
    assert.equal(afterWinner.victoryVisible, true);
    assert.equal(afterWinner.victoryText, "1번 구슬 · RenderTest1 승리!");
    if (verifySettings) await capture(page, "victory-transition");

    const localPage = await browser.newPage({ viewport: { width: 900, height: 900 } });
    if (verifySettings) {
      await localPage.addInitScript(() => {
        window.audioStarts = { loops: 0, shots: 0 };
        const start = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function (...args) {
          if (this.loop) window.audioStarts.loops++;
          if (Math.round((this.buffer?.duration ?? 0) * 1000) === 70) window.audioStarts.shots++;
          return start.apply(this, args);
        };
      });
    }
    await localPage.goto(gameUrl, { waitUntil: "networkidle" });
    const soundDialog = localPage.getByRole("dialog", { name: "사운드 설정" });
    if (verifySettings) {
      await localPage.mouse.click(...await gamePoint(localPage, 600, 48, "hud"));
      await soundDialog.waitFor();
      assert.equal(await soundDialog.locator('input[name="music"]').isChecked(), false);
      await soundDialog.locator('input[name="music"]').check();
      await soundDialog.locator('input[name="musicVolume"]').fill("36");
      await localPage.waitForFunction(() => window.audioStarts.loops === 1);
      await soundDialog.getByRole("button", { name: "닫기" }).click();
    }
    await localPage.mouse.click(...await gamePoint(localPage, 360, 1010));
    await localPage.waitForFunction(() =>
      window.__lionGameTestHarness?.renderer?.inspect().marbles.length === 4
    );
    const localStart = await localPage.evaluate(() => window.__lionGameTestHarness.renderer.inspect());
    assert.equal(localStart.roomCode, "");
    assert.equal(localStart.currentTurn, 0);
    assert.equal(localStart.targetHole, 0);
    assert.ok(localStart.marbles.every(({ imageVisible, shadowVisible, diameter }) =>
      imageVisible && shadowVisible && diameter === 34));
    await capture(localPage, "02-four-marbles");
    await capture(localPage, "05-target-pocket");
    const firstMarble = localStart.marbles[0];
    await localPage.mouse.move(...await gamePoint(localPage, firstMarble.x, firstMarble.y));
    await localPage.mouse.down();
    await localPage.mouse.move(...await gamePoint(localPage, firstMarble.x - 14, firstMarble.y + 20));
    await capture(localPage, "03-aim");
    await localPage.mouse.move(...await gamePoint(localPage, firstMarble.x - 40, firstMarble.y + 90), { steps: 8 });
    const aim = await localPage.evaluate(() => window.__lionGameTestHarness.renderer.inspect());
    assert.equal(aim.powerVisible, true);
    assert.equal(aim.pocketProgressVisible, false);
    assert.ok(Math.abs(aim.powerRatio - Math.hypot(40, 90) * 4 / 1800) < 0.015);
    await capture(localPage, "04-power");
    await localPage.mouse.up();
    await localPage.waitForFunction(() => window.__lionGameTestHarness.renderer.inspect().currentTurn === 1);
    const localEnd = await localPage.evaluate(() => window.__lionGameTestHarness.renderer.inspect());
    assert.ok(localEnd.marbles[0].y < firstMarble.y);
    assert.match(localEnd.turnText, /^2/);
    assert.equal(localEnd.powerVisible, false);
    assert.equal(localEnd.pocketProgressVisible, true);
    await capture(localPage, "01-gameplay");
    if (verifySettings) {
      assert.deepEqual(await localPage.evaluate(() => window.audioStarts), { loops: 1, shots: 1 });
      await localPage.mouse.click(...await gamePoint(localPage, 604, 24, "hud"));
      await soundDialog.locator('input[name="mute"]').check();
      await soundDialog.getByRole("button", { name: "닫기" }).click();
      const second = localEnd.marbles[1];
      await localPage.mouse.move(...await gamePoint(localPage, second.x, second.y));
      await localPage.mouse.down();
      await localPage.mouse.move(...await gamePoint(localPage, second.x + 35, second.y + 70));
      await localPage.mouse.up();
      await localPage.waitForFunction(() => window.__lionGameTestHarness.renderer.inspect().currentTurn === 2);
      assert.deepEqual(await localPage.evaluate(() => window.audioStarts), { loops: 1, shots: 1 });
      await localPage.reload({ waitUntil: "networkidle" });
      assert.deepEqual(await localPage.evaluate(() => window.audioStarts), { loops: 0, shots: 0 });
      await localPage.mouse.click(...await gamePoint(localPage, 600, 48, "hud"));
      assert.equal(await soundDialog.locator('input[name="mute"]').isChecked(), true);
      assert.equal(await soundDialog.locator('input[name="music"]').isChecked(), true);
      assert.equal(await soundDialog.locator('input[name="musicVolume"]').inputValue(), "36");
      await soundDialog.locator('input[name="mute"]').uncheck();
      await localPage.waitForFunction(() => window.audioStarts.loops === 1);
      await soundDialog.getByRole("button", { name: "닫기" }).click();
      await localPage.mouse.click(...await gamePoint(localPage, 360, 1010));
      await localPage.waitForFunction(() => window.__lionGameTestHarness?.renderer);
    }
    if (captureDir) {
      for (const [width, height] of [[1920, 1080], [1366, 768], [740, 740]]) {
        await localPage.setViewportSize({ width, height });
        await localPage.waitForFunction(({ width, height }) => {
          const canvas = document.querySelector("canvas").getBoundingClientRect();
          return canvas.right <= width + 1 && canvas.bottom <= height + 1 &&
            Math.abs(canvas.height - height) < 2;
        }, { width, height });
        const view = await canvasView(localPage);
        const { hud, board } = view.layout;
        assert.equal(hud.left, board.left);
        assert.equal(hud.right, board.right);
        assert.equal(board.top - hud.bottom, 21);
        assert.ok(board.bottom < view.logicalHeight);
        console.log(JSON.stringify({ viewport: [width, height],
          left: view.x + hud.left * view.width / view.logicalWidth,
          right: view.x + hud.right * view.width / view.logicalWidth,
          gap: (board.top - hud.bottom) * view.height / view.logicalHeight }));
        await capture(localPage, `layout-${width}x${height}`);
      }
      const compact = await browser.newPage({ viewport: { width: 740, height: 740 } });
      await compact.goto(gameUrl, { waitUntil: "networkidle" });
      await compact.locator('input[aria-label="1번 플레이어 이름"]').fill("가나다라마바사아자차카타");
      await compact.mouse.click(...await gamePoint(compact, 360, 1010));
      await compact.waitForFunction(() => window.__lionGameTestHarness?.renderer?.inspect().targetMarker);
      await capture(compact, "12-small-pc-window");
      for (const [x, hint] of [[642, "홈으로"], [680, "⛶ 전체 화면"]]) {
        await compact.mouse.move(...await gamePoint(compact, x, 24, "hud"));
        await compact.waitForFunction((hint) => window.__lionLoungeScene.game.scene.getScene("Game")
          .children.list.some((object) => object.visible && object.text === hint), hint);
      }
      await compact.mouse.click(...await gamePoint(compact, 680, 24, "hud"));
      await compact.waitForFunction(() => !!document.fullscreenElement);
      const full = await canvasView(compact);
      assert.equal(full.layout.hud.left, full.layout.board.left);
      assert.equal(full.layout.hud.right, full.layout.board.right);
      assert.equal(full.layout.board.top - full.layout.hud.bottom, 21);
      await compact.mouse.move(...await gamePoint(compact, 165, 1200));
      await compact.mouse.down();
      await compact.mouse.move(...await gamePoint(compact, 125, 1270), { steps: 4 });
      await compact.waitForFunction(() => window.__lionGameTestHarness.renderer.inspect().powerVisible);
      await capture(compact, "13-fullscreen-aim");
      await compact.keyboard.press("Escape");
      await compact.mouse.up();
      if (await compact.evaluate(() => !!document.fullscreenElement)) {
        await compact.mouse.click(...await gamePoint(compact, 680, 24, "hud"));
      }
      await compact.waitForFunction(() => !document.fullscreenElement);
      await compact.mouse.click(...await gamePoint(compact, 642, 24, "hud"));
      await compact.locator('input[aria-label="1번 플레이어 이름"]').waitFor();
      assert.equal((await canvasView(compact)).logicalHeight, 1300);
    }

    console.log(
      JSON.stringify(
        {
          result: "PASS",
          localPlay: { firstMarble, finalMarble: localEnd.marbles[0], turnText: localEnd.turnText },
          gameUrl,
          renderedLion: {
            x: rendered.marbles[0].x,
            y: rendered.marbles[0].y,
            visible: rendered.marbles[0].lionVisible,
            texture: rendered.marbles[0].texture,
          },
          eliminatedMarble: {
            alpha: rendered.marbles[1].imageAlpha,
            visible: rendered.marbles[1].imageVisible,
            lionVisible: rendered.marbles[1].lionVisible,
          },
          bonusStatus: rendered.onlineNotice,
          earnedBonusStatus: duringBonusShot.onlineNotice,
          turnTransition: {
            from: rendered.currentTurn,
            to: afterTurnChange.currentTurn,
            activeText: afterTurnChange.turnOwnershipText,
          },
          serverWinner: {
            visible: afterWinner.victoryVisible,
            text: afterWinner.victoryText,
          },
          invalidSnapshotsRejected: [
            "stale sequence", "non-finite coordinate", "wrong match", "wrong map", "duplicate pocket coordinates",
          ],
        },
        null,
        2
      )
    );
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
