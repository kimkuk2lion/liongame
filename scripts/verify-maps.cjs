const assert = require("node:assert/strict");
const { mkdir } = require("node:fs/promises");
const { chromium } = require("playwright");
const { maps } = require("../server/compiled/game/maps.js");
const { obstacleDistance } = require("../server/compiled/game/obstacles.js");
const { gamePoint } = require("./game-screen.cjs");
const { reboundDrag } = require("./obstacle-test-shots.cjs");

const url = process.env.GAME_URL ?? "http://127.0.0.1:18129";
const output = "test-results/obstacle-reference";
const inspect = (page) => page.evaluate(() => window.__lionGameTestHarness.renderer.inspect());

async function main() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1000 } });
    for (const [id, map] of Object.entries(maps)) {
      if (process.env.STAGE06_MAP && process.env.STAGE06_MAP !== id) continue;
      await page.goto(url, { waitUntil: "networkidle" });
      await page.locator('input[aria-label="1번 플레이어 이름"]').waitFor();
      await page.mouse.click(...await gamePoint(page, 360, 1111));
      const dialog = page.getByRole("dialog", { name: "맵 선택" });
      await dialog.waitFor();
      assert.equal(await dialog.locator("canvas").count(), 3);
      const card = dialog.locator(`[data-map-id="${id}"]`);
      const centers = map.holes.map(({ x, y }) => ({
        x: Math.floor((x - 3) * 142 / 714), y: Math.floor((y - 103) * 238 / 1194),
      }));
      const centersDark = await card.locator("canvas").evaluate((canvas, points) => points.every(({ x, y }) => {
        const context = canvas.getContext("2d");
        const [r, g, b] = context.getImageData(x, y, 1, 1).data;
        return r + g + b < 92;
      }), centers);
      assert.ok(centersDark, `${id} preview must draw pocket interiors at the declared coordinates`);
      const obstaclePixels = map.obstacles.map(({ x, y }) => ({
        x: Math.floor((x - 3) * 142 / 714), y: Math.floor((y - 103) * 238 / 1194),
      }));
      assert.ok(await card.locator("canvas").evaluate((canvas, points) => points.every(({ x, y }) => {
        const pixels = canvas.getContext("2d").getImageData(x - 4, y - 4, 9, 9).data;
        for (let i = 0; i < pixels.length; i += 4) {
          if (pixels[i] > 80 && pixels[i] > pixels[i + 2] + 12) return true;
        }
        return false;
      }), obstaclePixels), `${id} preview should paint the obstacle centers`);
      await card.click();
      await page.waitForFunction((key) =>
        document.querySelector(`[data-map-id="${key}"]`).getAttribute("aria-pressed") === "true", id);
      if (id === "emerald-club") await page.screenshot({ path: `${output}/local-picker.png` });
      await dialog.getByRole("button", { name: "닫기" }).click();
      await page.mouse.click(...await gamePoint(page, 360, 1010));
      await page.waitForFunction(() => window.__lionGameTestHarness?.renderer?.inspect().pockets.length === 6);
      const first = await inspect(page);
      assert.equal(first.mapId, id);
      assert.deepEqual(first.pockets.map(({ x, y }) => ({ x, y })), map.holes.map(({ x, y }) => ({ x, y })));
      assert.equal(first.pockets[0].texture, "pocket-target");
      assert.deepEqual(first.targetMarker, { x: map.holes[0].x, y: map.holes[0].y - 26 });
      assert.equal(first.layout.hud.left, first.layout.board.left);
      assert.equal(first.layout.hud.right, first.layout.board.right);
      await page.screenshot({ path: `${output}/${id}.png` });
      const marble = first.marbles[0];
      await page.mouse.move(...await gamePoint(page, marble.x, marble.y));
      await page.mouse.down();
      const firstPocket = map.holes[0];
      const firstDistance = Math.hypot(marble.x - firstPocket.x, marble.y - firstPocket.y);
      const firstPull = id === "royal-navy" ? 101 : 99;
      await page.mouse.move(...await gamePoint(page,
        marble.x + (marble.x - firstPocket.x) * firstPull / firstDistance,
        marble.y + (marble.y - firstPocket.y) * firstPull / firstDistance), { steps: 5 });
      await page.waitForFunction(() => window.__lionGameTestHarness.renderer.inspect().powerVisible);
      if (id !== "royal-navy") await page.screenshot({ path: `${output}/${id}-aim.png` });
      await page.mouse.up();
      await page.waitForFunction(({ x, y }) => {
        const marble = window.__lionGameTestHarness.renderer.inspect().marbles[0];
        return Math.hypot(marble.x - x, marble.y - y) > 10;
      }, marble);
      // Use actual hit areas through the first pass and a subsequent obstacle rebound.
      for (let shot = 0; shot < (id === "royal-navy" ? 8 : 4); shot++) {
        const turn = (shot + 1) % 4;
        await page.waitForFunction((turn) => window.__lionGameTestHarness.renderer.inspect().currentTurn === turn,
          turn);
        const before = await inspect(page);
        const ball = before.marbles[turn];
        const passed = before.matchStats[0].holes === 1;
        let dx = turn % 2 ? 35 : -35;
        let dy = 70;
        if (turn === 0 && passed) {
          ({ dx, dy } = reboundDrag(map, ball));
        } else if (turn === 0) {
          const target = map.holes[0];
          const distance = Math.hypot(ball.x - target.x, ball.y - target.y);
          const pull = 155;
          dx = (ball.x - target.x) / distance * pull;
          dy = (ball.y - target.y) / distance * pull;
        }
        await page.mouse.move(...await gamePoint(page, ball.x, ball.y));
        await page.mouse.down();
        await page.mouse.move(...await gamePoint(page, ball.x + dx, ball.y + dy), { steps: 5 });
        await page.waitForFunction(() => window.__lionGameTestHarness.renderer.inspect().powerVisible);
        await page.mouse.up();
        await page.waitForFunction((turn) =>
          window.__lionGameTestHarness.renderer.inspect().currentTurn === (turn + 1) % 4, turn);
        const after = await inspect(page);
        assert.ok(after.marbles.every(({ x, y }) =>
          map.obstacles.every((obstacle) => obstacleDistance(obstacle, x, y) >= 17 - 1e-5)));
        if (turn === 0) assert.equal(after.matchStats[0].holes, 1);
        if (turn === 0 && passed) assert.ok(Math.hypot(after.marbles[0].x - ball.x, after.marbles[0].y - ball.y) > 1);
      }
      const afterRebound = await inspect(page);
      const next = afterRebound.marbles[afterRebound.currentTurn];
      await page.mouse.move(...await gamePoint(page, next.x, next.y));
      await page.mouse.down();
      await page.mouse.move(...await gamePoint(page, next.x - 15, next.y + 25));
      await page.waitForFunction(() => window.__lionGameTestHarness.renderer.inspect().powerVisible);
      await page.keyboard.press("Escape");
      await page.mouse.up();
      assert.equal((await inspect(page)).powerVisible, false);
      assert.equal((await inspect(page)).currentTurn, afterRebound.currentTurn);
      console.log(`PASS local ${id}: preview, six rendered pockets, target, HUD alignment and actual drag`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
