const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { mkdir } = require("node:fs/promises");

const url = process.env.GAME_URL ?? "http://localhost:8080";
const slowGuests = process.env.SLOW_GAME_GUESTS === "1";
const bonusOpening = process.env.BONUS_OPENING === "1";
const stage04 = process.env.STAGE04_CAPTURES;
const verifyAudio = process.env.VERIFY_SHOT_AUDIO === "1";
const firstBankOnly = bonusOpening && process.env.FIRST_BANK_ONLY === "1";
const stageMap = process.env.STAGE06_MAP;
const map = stageMap && require("../server/compiled/game/maps.js").maps[stageMap];
const mapOutput = process.env.STAGE06_CAPTURES;
const { reboundDrag } = require("./obstacle-test-shots.cjs");

function request(page, event, payload) {
  return page.evaluate(async ({ event, payload }) => {
    const src = performance.getEntriesByType("resource").find(({ name }) =>
      new URL(name).pathname === "/src/network/socket.ts").name;
    const { connectNetwork } = await import(src);
    return connectNetwork().timeout(5000).emitWithAck(event, payload);
  }, { event, payload });
}
async function trackAudio(page) {
  if (!verifyAudio) return;
  await page.addInitScript(() => {
    window.playedShotSounds = 0;
    window.playedImpacts = { glass: 0, cushion: 0 };
    window.playedBonus = 0;
    window.musicLoops = 0;
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      const duration = this.buffer?.duration ?? 0;
      if (Math.abs(duration - 0.07) < 0.0001) window.playedShotSounds++;
      if (Math.abs(duration - 0.065) < 0.0001) window.playedImpacts.glass++;
      if (Math.abs(duration - 0.055) < 0.0001) window.playedImpacts.cushion++;
      if (Math.round(duration * 1000) === 430) window.playedBonus++;
      if (this.loop) window.musicLoops++;
      return start.apply(this, args);
    };
  });
}

const { gamePoint: point } = require("./game-screen.cjs");

async function click(page, x, y, space) {
  await page.mouse.click(...await point(page, x, y, space));
}

async function textOnScene(page, text) {
  await page.waitForFunction((text) => window.__lionLoungeScene?.children.list.some(
    (object) => object.visible && object.text?.includes(text)), text, { timeout: 15000 });
}

const inspect = (page) => page.evaluate(() => window.__lionGameTestHarness.renderer.inspect());

async function drag(page, x, y, dx, dy) {
  await page.mouse.move(...await point(page, x, y));
  await page.mouse.down();
  await page.mouse.move(...await point(page, x + dx, y + dy), { steps: 8 });
  await page.mouse.up();
}

async function main() {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const players = [];
  let host;
  try {
    for (let index = 0; index < 4; index++) {
      const context = await browser.newContext({
        viewport: { width: 1000, height: 1050 },
        permissions: ["clipboard-read", "clipboard-write"],
      });
      const page = await context.newPage();
      await trackAudio(page);
      if (slowGuests && index > 0) {
        await page.route(/\/assets\/lounge\/table-materials\.png$/, async (route) => {
          await new Promise((resolve) => setTimeout(resolve, 3800));
          await route.continue();
        });
      }
      const evidence = { urls: new Set(), sent: [], states: [], faults: [], acknowledgements: [] };
      players.push({ page, evidence });
      page.on("request", (request) => {
        const requestUrl = request.url();
        if (requestUrl.includes("/socket.io/")) evidence.urls.add(new URL(requestUrl).origin);
      });
      page.on("websocket", (socket) => {
        if (!socket.url().includes("/socket.io/")) return;
        evidence.urls.add(new URL(socket.url()).origin);
        socket.on("framesent", ({ payload }) => {
          if (typeof payload === "string" && payload.includes('"room:request-shot"')) {
            evidence.sent.push(payload.slice(0, payload.indexOf("[")));
          }
        });
        socket.on("framereceived", ({ payload }) => {
          if (typeof payload !== "string") return;
          if (payload.startsWith("43")) evidence.acknowledgements.push(payload);
          if (payload.startsWith('42["room:game-state",')) {
            evidence.states.push(JSON.parse(payload.slice(2))[1]);
          }
        });
      });
      page.on("pageerror", (error) => evidence.faults.push(error.message));
      page.on("dialog", async (dialog) => {
        evidence.faults.push(dialog.message());
        await dialog.dismiss();
      });
      await page.goto(url, { waitUntil: "networkidle" });
      await textOnScene(page, "LION GAME");
      if (stage04 && index === 0) {
        await mkdir(stage04, { recursive: true });
        const names = page.locator('input[aria-label$="플레이어 이름"]');
        assert.deepEqual(await names.evaluateAll((items) => items.map((input) => input.value)),
          ["플레이어 1", "플레이어 2", "플레이어 3", "플레이어 4"]);
        await page.screenshot({ path: `${stage04}/01-start.png` });
        await click(page, 360, 1204);
        const help = page.getByRole("dialog", { name: "게임 방법" });
        await help.waitFor();
        await page.screenshot({ path: `${stage04}/02-instructions.png` });
        await page.keyboard.press("Escape");
        await help.waitFor({ state: "hidden" });
        await click(page, 360, 1204);
        await help.getByRole("button", { name: "닫기" }).click();
        await click(page, 666, 48);
        await page.waitForFunction(() => !!document.fullscreenElement);
        assert.ok(await names.first().isVisible());
        await click(page, 666, 48);
        await page.waitForFunction(() => !document.fullscreenElement);
        await names.first().fill("로컬 이름");
        await click(page, 510, 433);
        assert.equal(await names.first().inputValue(), "");
        await names.first().fill("온라인 이름");
        await click(page, 210, 433);
        assert.equal(await names.first().inputValue(), "로컬 이름");
      }
      await click(page, 510, 433);
    }
    host = players[0].page;
    await click(host, 245, 1010);
    await textOnScene(host, "1 / 4");
    if (firstBankOnly) {
      await click(host, 600, 48);
      const settings = host.getByRole("dialog", { name: "사운드 설정" });
      await settings.locator('[name="music"]').check();
      await host.waitForFunction(() => window.musicLoops === 1);
      await settings.getByRole("button", { name: "닫기" }).click();
    }
    if (stage04) {
      await click(host, 666, 48);
      await host.waitForFunction(() => !!document.fullscreenElement);
      await click(host, 666, 48);
      await host.waitForFunction(() => !document.fullscreenElement);
    }
    await click(host, 394, 393);
    await textOnScene(host, "복사 완료");
    const code = await host.evaluate(() => navigator.clipboard.readText());
    assert.match(code, /^[A-Z0-9]{6}$/);
    for (const { page } of players.slice(1)) {
      await click(page, 500, 1010);
      await page.locator('input[aria-label="6자리 방 코드"]').fill(code);
      await click(page, 245, 762);
      await textOnScene(page, "멀티플레이 대기방");
    }
    for (const { page } of players) {
      await click(page, 190, 1100);
      await textOnScene(page, "준비 취소");
    }
    if (stageMap) {
      assert.deepEqual(await request(players[1].page, "room:set-map", { mapId: stageMap }),
        { ok: false, error: "HOST_ONLY" });
      assert.deepEqual(await request(host, "room:set-map", { mapId: "__proto__" }),
        { ok: false, error: "INVALID_MAP" });
      await click(host, 360, 1247);
      const picker = host.getByRole("dialog", { name: "맵 선택" });
      const card = picker.locator(`[data-map-id="${stageMap}"]`);
      await card.click();
      await host.waitForFunction((key) =>
        document.querySelector(`[data-map-id="${key}"]`)?.getAttribute("aria-pressed") === "true", stageMap);
      if (mapOutput) {
        await mkdir(mapOutput, { recursive: true });
        await host.screenshot({ path: `${mapOutput}/online-${stageMap}-picker.png` });
      }
      await picker.getByRole("button", { name: "닫기" }).click();
      if (stageMap !== "royal-navy") {
        assert.deepEqual(await request(players[1].page, "room:set-ready", { ready: true, mapId: "royal-navy" }),
          { ok: false, error: "MAP_CHANGED" });
      }
      for (const { page } of players) {
        await textOnScene(page, map.koreanName);
        await click(page, 360, 1247);
        const viewer = page.getByRole("dialog", { name: "맵 선택" });
        const selected = viewer.locator(`[data-map-id="${stageMap}"]`);
        assert.equal(await selected.getAttribute("aria-pressed"), "true");
        assert.equal(await selected.isDisabled(), page !== host);
        await viewer.getByRole("button", { name: "닫기" }).click();
        if (stageMap !== "royal-navy") {
          await textOnScene(page, "준비 완료");
          await click(page, 190, 1100);
          await textOnScene(page, "준비 취소");
        }
      }
    }
    await textOnScene(host, "모든 플레이어가");
    await click(host, 510, 1100);
    for (const { page } of (slowGuests ? players.slice(0, 1) : players)) {
      await page.waitForFunction(() => window.__lionGameTestHarness?.renderer?.inspect().matchId,
        undefined, { timeout: 7000 });
    }
    console.log("connected", url, [...new Set(players.flatMap(({ evidence }) => [...evidence.urls]))], code);
    if (stageMap) assert.deepEqual(await request(host, "room:set-map", { mapId: "royal-navy" }),
      { ok: false, error: "ROOM_NOT_WAITING" });
    if (stage04) {
      const view = await inspect(host);
      assert.deepEqual(view.pocketProgress, ["1", "2", "3", "4", "5", "6"]);
      assert.deepEqual(view.seatNames, ["온라인 이름", "플레이어 2", "플레이어 3", "플레이어 4"]);
      await host.screenshot({ path: `${stage04}/03-hud.png` });
      await host.screenshot({ path: `${stage04}/04-pocket-order.png` });
      await click(host, 680, 24, "hud");
      await host.waitForFunction(() => !!document.fullscreenElement);
      const initial = view.marbles[0];
      for (const cancel of ["escape", "right"]) {
        await host.mouse.move(...await point(host, initial.x, initial.y));
        await host.mouse.down();
        await host.mouse.move(...await point(host, initial.x - 30, initial.y + 60));
        assert.equal((await inspect(host)).powerVisible, true);
        assert.ok(Math.abs((await inspect(host)).powerRatio - Math.hypot(30, 60) * 4 / 1800) < 0.02);
        if (cancel === "escape") {
          await host.screenshot({ path: `${stage04}/05-aim-power.png` });
          await host.keyboard.press("Escape");
        } else {
          await host.mouse.down({ button: "right" });
          await host.mouse.up({ button: "right" });
        }
        await host.mouse.up();
        assert.equal((await inspect(host)).powerVisible, false);
        assert.equal((await inspect(host)).currentTurn, 0);
        assert.equal(players[0].evidence.sent.length, 0);
      }
      if (!(await host.evaluate(() => !!document.fullscreenElement))) {
        await click(host, 680, 24, "hud");
        await host.waitForFunction(() => !!document.fullscreenElement);
      }
    }
    const shooters = new Set();
    for (let index = 0; index < (firstBankOnly ? 1 : stageMap ? (stageMap === "royal-navy" ? 9 : 5) : 8); index++) {
      const before = await inspect(host);
      const turn = before.currentTurn;
      const { x, y } = before.marbles[turn];
      const actor = players[turn];
      shooters.add(turn);
      const allMoved = players.map(({ page }) => page.waitForFunction(({ turn, x, y }) => {
        const view = window.__lionGameTestHarness?.renderer?.inspect();
        if (!view) return false;
        const marble = view.marbles[turn];
        return view.simulationInProgress && Math.hypot(marble.x - x, marble.y - y) > 1;
      }, { turn, x, y }, { timeout: 5000 }).then(() => true, () => false));
      const bankShot = bonusOpening && index === 0;
      const mapOpening = map && stageMap !== "royal-navy" && index === 0;
      const royalPocket = stageMap === "royal-navy" && turn === 0 && index < 5;
      const obstacleShot = map && turn === 0 && before.matchStats[0].holes === 1;
      const rebound = obstacleShot ? reboundDrag(map, { x, y }) : undefined;
      const target = (mapOpening || royalPocket) && !rebound && map.holes[0];
      const distance = target ? Math.hypot(x - target.x, y - target.y) : 1;
      const pull = mapOpening ? 99 : royalPocket ? (index === 0 ? 101 : 155) : 0;
      await drag(actor.page, x, y,
        rebound?.dx ?? (target ? (x - target.x) / distance * pull : bankShot ? x - 326 : turn % 2 ? 35 : -35),
        rebound?.dy ?? (target ? (y - target.y) / distance * pull : bankShot ? y - 1280 : 70));
      const moved = await Promise.all(allMoved);
      console.log("rendered movement", index + 1, moved);
      await Promise.all(players.map(({ page }) => page.waitForFunction((revision) => {
        const view = window.__lionGameTestHarness?.renderer?.inspect();
        return view && view.stateRevision > revision && !view.simulationInProgress;
      }, before.stateRevision, { timeout: 6500 })));
      const views = await Promise.all(players.map(({ page }) => inspect(page)));
      const final = actor.evidence.states.at(-1);
      if (stageMap) {
        assert.equal(final.mapId, stageMap);
        assert.deepEqual(final.holes, map.holes);
        if (mapOpening) assert.equal(final.marbles[0].hole, 1);
        if (rebound) {
          for (const { evidence } of players) {
            const moving = evidence.states.filter((state) =>
              state.simulationInProgress && state.stateRevision === before.stateRevision);
            assert.ok(moving.some(({ marbles }) => {
              const ball = marbles[turn];
              return Math.hypot(ball.x - rebound.hit.x, ball.y - rebound.hit.y) < 70 &&
                ball.velocityX * rebound.hit.nx + ball.velocityY * rebound.hit.ny > 1;
            }), `Expected ${stageMap} obstacle to reverse normal velocity`);
          }
          assert.equal(final.marbles[turn].hole, 1);
        }
      }
      assert.ok(final?.succeeded);
      assert.ok(actor.evidence.sent.length);
      const ackPrefix = `43${actor.evidence.sent.at(-1).slice(2)}[`;
      const ackDeadline = Date.now() + 2000;
      while (!actor.evidence.acknowledgements.some((ack) =>
        ack.startsWith(ackPrefix) && ack.includes('"ok":true'))) {
        assert.ok(Date.now() < ackDeadline, "Shooter must receive a successful acknowledgement");
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
      assert.deepEqual(moved, slowGuests && index === 0 ? [true, false, false, false] : [true, true, true, true]);
      if (verifyAudio) {
        for (const [seat, { page }] of players.entries()) {
          assert.equal(await page.evaluate(() => window.playedShotSounds),
            slowGuests && seat !== 0 ? index : index + 1);
        }
      }
      if (bankShot) {
        if (verifyAudio) {
          const impacts = await Promise.all(players.map(({ page }) =>
            page.evaluate(() => window.playedImpacts)));
          assert.ok(impacts[0].glass > 0 && impacts[0].cushion > 0);
          assert.ok(impacts.every(({ glass, cushion }) =>
            glass === impacts[0].glass && cushion === impacts[0].cushion));
          assert.deepEqual(await Promise.all(players.map(({ page }) => page.evaluate(() => window.playedBonus))),
            [1, 1, 1, 1]);
        }
        assert.equal(final.bonusStatus, "ready");
        assert.equal(final.currentTurn, turn);
        assert.ok(views.every(({ onlineNotice }) => onlineNotice.includes("보너스샷")));
        assert.ok(final.marbles.some((marble, seat) => seat !== turn &&
          Math.hypot(marble.x - before.marbles[seat].x, marble.y - before.marbles[seat].y) > 1));
        for (const { evidence } of players) {
          const moving = evidence.states.filter((state) => state.simulationInProgress);
          assert.ok(moving.some((state) => state.marbles[turn].velocityY > 0));
          assert.ok(moving.some((state) => state.marbles[turn].velocityY < 0));
        }
        console.log("Verified bank/collision: all sockets observed the vertical rebound and four Phaser HUDs displayed bonus ready");
        if (firstBankOnly && stage04) await host.screenshot({ path: `${stage04}/bonus-ready.png` });
      }
      for (const [seat, view] of views.entries()) {
        if (stageMap) {
          assert.equal(view.mapId, stageMap);
          assert.deepEqual(view.pockets.map(({ x, y }, id) => ({ id, x, y })), map.holes);
          const target = map.holes[final.marbles[final.currentTurn].hole];
          assert.deepEqual(view.targetMarker, { x: target.x, y: target.y - 26 });
          assert.equal(view.pockets[target.id].texture, "pocket-target");
        }
        assert.equal(view.currentTurn, final.currentTurn);
        assert.equal(view.snapshotSequence, final.snapshotSequence);
        assert.deepEqual(view.marbles.map(({ x, y }) => [x, y]), final.marbles.map(({ x, y }) => [x, y]));
        assert.ok(view.marbles.every(({ x, y, shadowVisible, shadowX, shadowY }) =>
          shadowVisible && shadowX === x + 2 && shadowY === y + 9));
        assert.deepEqual(players[seat].evidence.states.at(-1), final);
        if (stage04) assert.deepEqual(view.matchStats, final.stats);
      }
      if (stage04 && index === 0) {
        assert.equal(final.stats[turn].shots, 1);
        await click(host, 680, 24, "hud");
        await host.waitForFunction(() => !document.fullscreenElement);
      }
      console.log(JSON.stringify({ shot: index + 1, turn, moved, next: final.currentTurn,
        revision: final.stateRevision, sequence: final.snapshotSequence,
        position: [final.marbles[turn].x, final.marbles[turn].y] }));
    }
    if (firstBankOnly) {
      assert.equal(await host.evaluate(() => window.musicLoops), 1);
      for (const { evidence } of players) assert.deepEqual(evidence.faults, []);
      console.log("PASS: one real bank shot, matching impact and bonus cues, and one music loop from lobby through Game");
      return;
    }
    assert.equal(shooters.size, 4);
    if (stageMap) {
      if (stageMap === "royal-navy") assert.equal((await inspect(host)).matchStats[0].holes, 1);
      const beforeResume = await inspect(host);
      const guest = players[3].page;
      await guest.reload({ waitUntil: "networkidle" });
      await guest.waitForFunction(({ matchId, revision }) => {
        const view = window.__lionGameTestHarness?.renderer?.inspect();
        return view?.matchId === matchId && view.stateRevision === revision;
      }, { matchId: beforeResume.matchId, revision: beforeResume.stateRevision });
      const resumed = await inspect(guest);
      assert.equal(resumed.mapId, stageMap);
      assert.equal(resumed.currentTurn, beforeResume.currentTurn);
      assert.deepEqual(resumed.marbles.map(({ x, y }) => [x, y]),
        beforeResume.marbles.map(({ x, y }) => [x, y]));
      for (const { evidence } of players) assert.deepEqual(evidence.faults, []);
      console.log(`PASS ${stageMap}: actual four-context shots, authoritative geometry and a pocket pass`);
      return;
    }
    for (const { evidence } of players) assert.deepEqual(evidence.faults, []);
    const local = await browser.newPage({ viewport: { width: 1000, height: 1050 } });
    await trackAudio(local);
    await local.goto(url, { waitUntil: "networkidle" });
    await textOnScene(local, "LION GAME");
    await click(local, 360, 1010);
    await local.waitForFunction(() => window.__lionGameTestHarness?.renderer?.inspect().marbles.length === 4);
    const first = (await inspect(local)).marbles[0];
    await drag(local, first.x, first.y, -35, 70);
    await local.waitForFunction(() => window.__lionGameTestHarness.renderer.inspect().currentTurn === 1);
    assert.ok((await inspect(local)).marbles[0].y < first.y);
    if (stage04) assert.equal((await inspect(local)).matchStats[0].shots, 1);
    if (verifyAudio) assert.equal(await local.evaluate(() => window.playedShotSounds), 1);
    console.log("PASS: actual UI room, eight real online drags in four contexts, and local drag");
  } catch (error) {
    console.error(JSON.stringify(await Promise.all(players.map(async ({ page, evidence }) => ({
      urls: [...evidence.urls], sent: evidence.sent, count: evidence.states.length,
      last: evidence.states.at(-1) && {
        revision: evidence.states.at(-1).stateRevision, sequence: evidence.states.at(-1).snapshotSequence,
        moving: evidence.states.at(-1).simulationInProgress, turn: evidence.states.at(-1).currentTurn,
      }, faults: evidence.faults,
      rendered: await inspect(page).then(({ stateRevision, currentTurn, snapshotSequence }) =>
        ({ stateRevision, currentTurn, snapshotSequence })).catch(() => undefined),
    })))));
    throw error;
  } finally {
    if (host) {
      await host.evaluate(async () => {
        const entry = performance.getEntriesByType("resource").find(({ name }) =>
          new URL(name).pathname === "/src/network/socket.ts");
        if (!entry) return;
        const { leaveRoom } = await import(entry.name);
        await leaveRoom();
      }).catch(() => undefined);
    }
    await browser.close();
  }
}

main().catch((error) => { console.error(error); process.exitCode = 1; });
