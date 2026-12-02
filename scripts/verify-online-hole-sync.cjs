const { gamePoint } = require("./game-screen.cjs");
const assert = require("node:assert/strict");
const { mkdir } = require("node:fs/promises");
const path = require("node:path");
const { io } = require("socket.io-client");
const { chromium } = require("playwright");

const serverUrl = process.env.SOCKET_URL ?? "http://127.0.0.1:3015";
const allowedOrigin = process.env.CLIENT_ORIGIN ?? "http://127.0.0.1:8087";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:8087";
const audioCaptures = process.env.STAGE05_CAPTURES;
const stageMap = process.env.STAGE06_MAP;
const { maps } = require("../server/compiled/game/maps.js");
const { obstacleContact } = require("../server/compiled/game/obstacles.js");
const map = maps[stageMap ?? "royal-navy"];
const audioLog = (page) => page.evaluate(() => window.stage05Audio);
const clients = [];
const sideClients = [];
const latestStates = [];
const snapshotCounts = [];
const browserContexts = [];
let browser;

function emitAck(socket, event, payload, timeoutMs = 15000) {
  if (socket.evaluate) {
    return socket.evaluate(async ({ event, payload, timeoutMs }) => {
      const { connectNetwork } = await window.importAppSocket();
      return connectNetwork().timeout(timeoutMs).emitWithAck(event, payload);
    }, { event, payload, timeoutMs }).then(async (response) => {
      assert.equal(response?.ok, true, `${event}: ${response?.error}`);
      if (event === "room:request-shot") {
        const deadline = Date.now() + 5000;
        while (!latestStates.every((state) =>
          state?.matchId === payload.matchId &&
          state.stateRevision === response.stateRevision &&
          !state.simulationInProgress
        )) {
          assert.ok(Date.now() < deadline, "All four clients must receive the final shot");
          await new Promise((resolve) => setTimeout(resolve, 20));
        }
      }
      return response;
    });
  }
  return new Promise((resolve, reject) => {
    socket.timeout(timeoutMs).emit(event, payload, (error, response) => {
      if (error) {
        reject(new Error(`${event} acknowledgement timed out`));
      } else if (!response?.ok) {
        reject(new Error(`${event} rejected: ${response?.error ?? "unknown error"}`));
      } else {
        resolve(response);
      }
    });
  });
}

function connectClient(index) {
  const socket = io(serverUrl, {
    reconnection: false,
    timeout: 5000,
    extraHeaders: { Origin: allowedOrigin },
  });
  clients.push(socket);
  latestStates.push(undefined);
  snapshotCounts.push(0);
  socket.on("room:game-state", (state) => {
    latestStates[index] = state;
    snapshotCounts[index] += 1;
  });
  return new Promise((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("connect_error", reject);
  });
}

function routeTarget(start, goal) {
  const clear = (from, to) => map.obstacles.every((obstacle) => !obstacleContact(obstacle, from, to, 25));
  if (clear(start, goal)) return goal;
  let best;
  let length = Infinity;
  for (let x = 80; x <= 640; x += 40) {
    for (let y = 170; y <= 1190; y += 40) {
      const waypoint = { x, y };
      const distance = Math.hypot(x - start.x, y - start.y);
      const total = distance + Math.hypot(x - goal.x, y - goal.y);
      if (distance > 65 && total < length && clear(start, waypoint) && clear(waypoint, goal)) {
        best = waypoint;
        length = total;
      }
    }
  }
  assert.ok(best, "Expected a clear two-leg route around fixed obstacles");
  return best;
}

function makeShot(state, player, marbleId) {
  const marble = state.marbles[marbleId];
  let targetX = marble.x + 6;
  let targetY = marble.y;

  if (marbleId === 0 && !marble.lion) {
    const hole = routeTarget(marble, state.holes[marble.hole]);
    const dx = hole.x - marble.x;
    const dy = hole.y - marble.y;
    const distance = Math.hypot(dx, dy);
    if (distance > 0) {
      const pullDistance = Math.sqrt(Math.max(8, distance - 15) * 112.5);
      targetX = marble.x + (dx / distance) * pullDistance;
      targetY = marble.y + (dy / distance) * pullDistance;
    }
  }

  return {
    roomCode: state.roomCode,
    matchId: state.matchId,
    playerId: player.playerId,
    marbleId,
    currentTurn: state.currentTurn,
    stateRevision: state.stateRevision,
    targetX,
    targetY,
  };
}

function makeShotIntoLion(state, player, marbleId) {
  const activeMarble = state.marbles[marbleId];
  const target = state.marbles.find((marble) =>
    marble.alive && marble.id !== marbleId && (activeMarble.lion || marble.lion)
  );
  if (!target) {
    throw new Error("No living collision target is available");
  }
  const approach = routeTarget(activeMarble, target);
  const dx = approach.x - activeMarble.x;
  const dy = approach.y - activeMarble.y;
  const distance = Math.hypot(dx, dy);
  const pullDistance = Math.sqrt(Math.max(8, distance - 18) * 112.5);
  return {
    roomCode: state.roomCode,
    matchId: state.matchId,
    playerId: player.playerId,
    marbleId,
    currentTurn: state.currentTurn,
    stateRevision: state.stateRevision,
    targetX: activeMarble.x + (dx / distance) * pullDistance,
    targetY: activeMarble.y + (dy / distance) * pullDistance,
  };
}

async function expectRejected(page, event, payload, expectedError) {
  const response = await page.evaluate(async ({ event, payload }) => {
    const { connectNetwork } = await window.importAppSocket();
    return connectNetwork().timeout(5000).emitWithAck(event, payload);
  }, { event, payload });
  assert.deepEqual(response, { ok: false, error: expectedError });
}

async function pointOnCanvas(page, x, y) {
  const [screenX, screenY] = await gamePoint(page, x, y);
  return { x: screenX, y: screenY };
}

async function main() {
  browser = await chromium.launch({ channel: "msedge", headless: true });
  await Promise.all(Array.from({ length: 4 }, (_, index) => connectClient(index)));

  const created = await emitAck(clients[0], "room:create", {
    playerName: "HoleSyncHost",
    playerColor: 0x8000ff,
  });
  const roomCode = created.room.code;
  const players = [created.player];

  for (let index = 1; index < 4; index += 1) {
    const joined = await emitAck(clients[index], "room:join", {
      code: roomCode,
      playerName: `HoleSyncP${index + 1}`,
    });
    players.push(joined.player);
  }

  if (stageMap) await emitAck(clients[0], "room:set-map", { mapId: stageMap });
  await Promise.all(clients.map((client) => emitAck(client, "room:set-ready", { ready: true })));
  const { gameState } = await emitAck(clients[0], "room:request-start", {});
  let sideSnapshots = 0;
  if (stageMap) {
    assert.equal(gameState.mapId, stageMap);
    assert.deepEqual(gameState.holes, map.holes);
    if (stageMap !== "royal-navy") {
      for (let i = 0; i < 4; i++) {
        const socket = io(serverUrl, { reconnection: false, extraHeaders: { Origin: allowedOrigin } });
        sideClients.push(socket);
        await new Promise((resolve, reject) => {
          socket.once("connect", resolve);
          socket.once("connect_error", reject);
        });
        socket.on("room:game-state", () => sideSnapshots++);
      }
      const other = await emitAck(sideClients[0], "room:create", { playerName: "Other Map" });
      for (const socket of sideClients.slice(1)) await emitAck(socket, "room:join", { code: other.room.code });
      for (const socket of sideClients) await emitAck(socket, "room:set-ready", { ready: true, mapId: "royal-navy" });
      const { gameState: otherMatch } = await emitAck(sideClients[0], "room:request-start", {});
      assert.equal(otherMatch.mapId, "royal-navy");
      assert.notEqual(otherMatch.matchId, gameState.matchId);
    }
  }
  const pages = [];
  for (let index = 0; index < 4; index += 1) {
    const context = await browser.newContext({
      viewport: { width: 900, height: 900 },
    });
    browserContexts.push(context);
    const page = await context.newPage();
    pages.push(page);
    if (audioCaptures) {
      await page.addInitScript(() => {
        window.stage05Audio = [];
        const start = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function (...args) {
          window.stage05Audio.push(this.loop ? "loop" : Math.round(this.buffer.duration * 1000));
          return start.apply(this, args);
        };
      });
    }
    await page.addInitScript((session) => {
      sessionStorage.setItem("liongame.online-room-session", JSON.stringify(session));
    }, { code: roomCode, ...players[index] });
    await page.addInitScript(() => {
      // Reuse the application module, including Vite's HMR query if present.
      window.importAppSocket = () => {
        const entry = performance.getEntriesByType("resource").find(({ name }) =>
          new URL(name).pathname === "/src/network/socket.ts");
        if (!entry) throw new Error("The app has not loaded its Socket.IO module");
        return import(entry.name);
      };
    });

    await page.exposeFunction("recordRoomSnapshot", (state) => {
      latestStates[index] = state;
      snapshotCounts[index] += 1;
    });
    await page.goto(gameUrl, { waitUntil: "networkidle" });
    await page.waitForFunction((matchId) =>
      window.__lionGameTestHarness?.renderer?.inspect().matchId === matchId, gameState.matchId);
    if (stageMap) assert.equal(await page.evaluate(() => window.__lionGameTestHarness.renderer.inspect().mapId), stageMap);
    if (audioCaptures) {
      // Game HUD controls are in canvas space.
      const hud = await require("./game-screen.cjs").gamePoint(page, 604, 24, "hud");
      await page.mouse.click(...hud);
      const dialog = page.getByRole("dialog", { name: "사운드 설정" });
      await dialog.waitFor();
      if (index === 0) {
        await dialog.locator('[name="music"]').check();
        await dialog.locator('[name="effectsVolume"]').fill("47");
        await page.waitForFunction(() => window.stage05Audio.includes("loop"));
        await mkdir(audioCaptures, { recursive: true });
        await page.screenshot({ path: path.join(audioCaptures, "audio-settings.png") });
      } else {
        assert.equal(await dialog.locator('[name="music"]').isChecked(), false);
      }
      await dialog.getByRole("button", { name: "닫기" }).click();
    }
    await page.evaluate(async () => {
      const { onRoomGameState } = await window.importAppSocket();
      onRoomGameState((state) => window.recordRoomSnapshot(state));
    });
  }
  await expectRejected(pages[0], "room:request-rematch", { matchId: gameState.matchId }, "GAME_NOT_FINISHED");
  let shotCount = 0;

  while ((latestStates[0]?.marbles?.[0]?.hole ?? 0) < gameState.holes.length) {
    if (shotCount >= 100) {
      throw new Error("Hole progression exceeded the 100-shot safety limit");
    }

    const state = latestStates[0] ?? gameState;
    if (state.simulationInProgress) {
      throw new Error("A previous simulation was still active after its acknowledgement");
    }

    const marbleId = state.currentTurn;
    const player = players.find((candidate) => candidate.marbleId === marbleId);
    if (!player) {
      throw new Error(`No player owns marble ${marbleId}`);
    }

    await emitAck(
      pages[marbleId],
      "room:request-shot",
      makeShot(state, player, marbleId)
    );
    shotCount += 1;
    if (stageMap && latestStates[0].marbles[0].hole > state.marbles[0].hole) {
      const reached = latestStates[0].marbles[0];
      const pocket = map.holes[state.marbles[0].hole];
      assert.equal(reached.hole, state.marbles[0].hole + 1);
      assert.deepEqual([reached.x, reached.y], [pocket.x, pocket.y]);
    }
    if (audioCaptures && marbleId === 0 && latestStates[0].marbles[0].hole > state.marbles[0].hole) {
      const reached = latestStates[0].marbles[0].hole;
      if (reached === 1 || reached === gameState.holes.length) {
        await pages[0].screenshot({ path: path.join(audioCaptures, reached === 1 ? "pocket.png" : "lion.png") });
      }
    }
  }

  while (latestStates[0].currentTurn !== 0) {
    const state = latestStates[0];
    const marbleId = state.currentTurn;
    if (marbleId === 0 || shotCount >= 110) {
      throw new Error("Could not return the turn to the lion marble");
    }
    const player = players.find((candidate) => candidate.marbleId === marbleId);
    await emitAck(
      pages[marbleId],
      "room:request-shot",
      makeShot(state, player, marbleId)
    );
    shotCount += 1;
  }

  const lionState = latestStates[0];
  const lion = lionState.marbles[0];
  const targetMarble = routeTarget(lion, lionState.marbles[1]);
  const dx = targetMarble.x - lion.x;
  const dy = targetMarble.y - lion.y;
  const distance = Math.hypot(dx, dy);
  const pullDistance = Math.sqrt(Math.max(8, distance - 15) * 112.5);
  await emitAck(pages[0], "room:request-shot", {
    roomCode,
    matchId: gameState.matchId,
    playerId: players[0].playerId,
    marbleId: 0,
    currentTurn: lionState.currentTurn,
    stateRevision: lionState.stateRevision,
    targetX: lion.x + (dx / distance) * pullDistance,
    targetY: lion.y + (dy / distance) * pullDistance,
  });
  shotCount += 1;

  while (latestStates[0].marbles.filter((marble) => marble.alive).length > 1) {
    if (shotCount >= 120) {
      throw new Error("Winner progression exceeded the 120-shot safety limit");
    }
    const state = latestStates[0];
    const marbleId = state.currentTurn;
    const player = players.find((candidate) => candidate.marbleId === marbleId);
    if (!player) {
      throw new Error(`No player owns marble ${marbleId}`);
    }
    await emitAck(
      pages[marbleId],
      "room:request-shot",
      makeShotIntoLion(state, player, marbleId)
    );
    shotCount += 1;
  }

  const finalStates = latestStates.map((state) => ({
    roomCode: state?.roomCode,
    matchId: state?.matchId,
    stateRevision: state?.stateRevision,
    snapshotSequence: state?.snapshotSequence,
    currentTurn: state?.currentTurn,
    winnerPlayerId: state?.winnerPlayerId,
    simulationInProgress: state?.simulationInProgress,
    marbles: state?.marbles?.map(
      ({ id, x, y, hole, lion, alive, inHole }) => ({
        id,
        x,
        y,
        hole,
        lion,
        alive,
        inHole,
      })
    ),
  }));
  const expected = JSON.stringify(finalStates[0]);
  const allFinalStatesMatch = finalStates.every(
    (state) => JSON.stringify(state) === expected
  );
  const lionReachedLastHole =
    finalStates[0]?.marbles?.[0]?.lion === true &&
    finalStates[0]?.marbles?.[0]?.hole === gameState.holes.length;
  const eliminationSynchronized = finalStates.every(
    (state) =>
      state?.marbles?.[1]?.alive === false &&
      state.marbles.filter((marble) => marble.alive).length === 1
  );
  const winnerSynchronized = finalStates.every(
    (state) =>
      state?.winnerPlayerId === players[0].playerId &&
      state.currentTurn === 0
  );
  const allClientsReceivedStates = snapshotCounts.every((count) => count > 0);
  const passed =
    allFinalStatesMatch &&
    lionReachedLastHole &&
    eliminationSynchronized &&
    winnerSynchronized &&
    allClientsReceivedStates;
  if (winnerSynchronized) {
    await expectRejected(
      pages[0],
      "room:request-shot",
      makeShot(finalStates[0], players[0], 0),
      "GAME_FINISHED"
    );
  }
  const authoritativeFinalState = latestStates[0];
  if (stageMap) {
    assert.deepEqual(authoritativeFinalState.holes, map.holes);
    assert.ok(latestStates.every((state) => state.mapId === stageMap));
    assert.equal(sideSnapshots, 0);
  }
  await Promise.all(
    pages.map((page) =>
      page.waitForFunction((sequence) => {
        const rendered = window.__lionGameTestHarness.renderer.inspect();
        return rendered.snapshotSequence === sequence && rendered.victoryVisible;
      }, authoritativeFinalState.snapshotSequence)
    )
  ).catch(async (error) => {
    const rendered = await Promise.all(pages.map((page) =>
      page.evaluate(() => window.__lionGameTestHarness?.renderer?.inspect()).catch(() => undefined)
    ));
    console.error(JSON.stringify({
      roomCode, finals: finalStates.map(({ stateRevision, snapshotSequence, winnerPlayerId }) =>
        ({ stateRevision, snapshotSequence, winnerPlayerId })),
      rendered: rendered.map((view) => view && {
        revision: view.stateRevision, sequence: view.snapshotSequence,
        victoryVisible: view.victoryVisible, onlineNotice: view.onlineNotice,
      }),
    }));
    throw error;
  });
  const renderedFinalStates = await Promise.all(
    pages.map((page) =>
      page.evaluate(() => window.__lionGameTestHarness.renderer.inspect())
    )
  );
  const renderedScreenCoordinates = await Promise.all(
    pages.map((page) =>
      page.evaluate(() => {
        const canvas = document.querySelector("#game-container canvas");
        if (!(canvas instanceof HTMLCanvasElement)) {
          throw new Error("Phaser canvas is unavailable");
        }
        const bounds = canvas.getBoundingClientRect();
        return {
          canvas: {
            left: bounds.left,
            top: bounds.top,
            width: bounds.width,
            height: bounds.height,
          },
          marbles: window.__lionGameTestHarness.renderer.inspect().marbles.map(
            ({ x, y }) => ({
              x: bounds.left + (x * bounds.width) / 720,
              y: bounds.top + ((y + window.__lionGameTestHarness.renderer.inspect().layout.gameViewOffset) * bounds.height) / canvas.height,
            })
          ),
        };
      })
    )
  );
  const expectedScreenCoordinates = JSON.stringify(renderedScreenCoordinates[0]);
  const allScreenCoordinatesMatch = renderedScreenCoordinates.every(
    (coordinates) => JSON.stringify(coordinates) === expectedScreenCoordinates
  );
  const allFinalRendersMatch =
    renderedFinalStates.length === 4 &&
    allScreenCoordinatesMatch &&
    renderedFinalStates.every(
      (state) =>
        state.roomCode === roomCode &&
        state.matchId === gameState.matchId &&
        state.snapshotSequence === authoritativeFinalState.snapshotSequence &&
        state.stateRevision === authoritativeFinalState.stateRevision &&
        state.marbles[0].x === authoritativeFinalState.marbles[0].x &&
        state.marbles[0].y === authoritativeFinalState.marbles[0].y &&
        state.marbles[0].texture === "table-glass-lion" &&
        state.marbles[0].lionVisible &&
        state.marbles.slice(1).every((marble) => !marble.imageVisible) &&
        state.victoryVisible &&
        state.victoryText === "1번 구슬 · HoleSyncHost 승리!"
    );
  const passedWithRendering = passed && allFinalRendersMatch;
  assert.ok(passedWithRendering, "Four live clients must agree on winner, lion, and eliminated marbles");

  const rematchRequest = { matchId: gameState.matchId };
  if (audioCaptures) {
    const logs = await Promise.all(pages.map(audioLog));
    for (const [index, log] of logs.entries()) {
      assert.equal(log.filter((value) => value === 70).length, shotCount);
      assert.equal(log.filter((value) => value === 400).length, 5);
      assert.equal(log.filter((value) => value === 550).length, 1);
      assert.equal(log.filter((value) => value === 170).length, 3);
      assert.equal(log.filter((value) => value === (index === 0 ? 620 : 460)).length, 1);
      assert.equal(log.filter((value) => value === "loop").length, index === 0 ? 1 : 0);
      assert.ok(log.includes(210) && log.includes(120));
    }
    console.log("PASS: four audio logs agree on launch, pocket, lion and elimination counts, with one victory/defeat cue per browser");
  }
  await expectRejected(pages[1], "room:request-rematch", rematchRequest, "HOST_ONLY");
  await expectRejected(pages[0], "room:request-rematch", { matchId: "old-match" }, "MATCH_MISMATCH");
  renderedFinalStates.forEach((state, index) => {
    assert.equal(state.victoryContext, index === 0 ? "내가 이겼습니다" : "상대 플레이어가 이겼습니다");
    assert.equal(state.victoryColor, "table-glass-8388863");
    assert.equal(state.victoryRestartEnabled, index === 0);
  });
  if (process.env.STAGE04_CAPTURES) {
    const stats = authoritativeFinalState.stats;
    assert.equal(stats.reduce((total, row) => total + row.shots, 0), shotCount);
    assert.equal(stats[0].holes, 6);
    assert.equal(stats[0].eliminations, 3);
    assert.equal(stats[0].becameLion, true);
    for (const state of renderedFinalStates) assert.deepEqual(state.matchStats, stats);
    const button = await pointOnCanvas(pages[0], 360, 832);
    await pages[0].mouse.click(button.x, button.y);
    const dialog = pages[0].getByRole("dialog", { name: "경기 결과 통계" });
    await dialog.waitFor();
    assert.equal(await dialog.locator("tbody tr").count(), 4);
    await pages[0].screenshot({ path: path.join(process.env.STAGE04_CAPTURES, "06-match-stats.png") });
    await dialog.getByRole("button", { name: "닫기" }).click();
  }
  if (process.env.VICTORY_CAPTURES) {
    const directory = process.env.VICTORY_CAPTURES;
    await mkdir(directory, { recursive: true });
    await pages[0].screenshot({ path: path.join(directory, "victory-host.png") });
    await pages[1].screenshot({ path: path.join(directory, "victory-guest.png") });
  }
  const rematchButton = await pointOnCanvas(pages[0], 485, 782);
  await pages[0].evaluate(async () => {
    const { connectNetwork } = await window.importAppSocket();
    const socket = connectNetwork();
    socket.on("room:updated", (room) => {
      window.rematchPlayersConnected = room.players.every((player) => player.connected);
    });
  });
  const setConnection = (page, connected) => page.evaluate(async (connected) => {
    const { connectNetwork } = await window.importAppSocket();
    const socket = connectNetwork();
    if (connected) {
      socket.connect();
    } else {
      socket.disconnect();
    }
  }, connected);
  await setConnection(pages[3], false);
  await pages[0].waitForFunction(() => window.rematchPlayersConnected === false);
  await pages[0].mouse.click(rematchButton.x, rematchButton.y);
  await pages[0].waitForFunction(() =>
    window.__lionGameTestHarness.renderer.inspect().rematchError.includes("다시 접속")
  );
  await setConnection(pages[3], true);
  await pages[0].waitForFunction(() => window.rematchPlayersConnected === true);
  if (stageMap) {
    await pages[3].reload({ waitUntil: "networkidle" });
    await pages[3].waitForFunction(({ matchId, mapId }) => {
      const view = window.__lionGameTestHarness?.renderer?.inspect();
      return view?.matchId === matchId && view.mapId === mapId && view.victoryVisible;
    }, { matchId: gameState.matchId, mapId: stageMap });
    await pages[3].evaluate(async () => {
      const { onRoomGameState } = await window.importAppSocket();
      onRoomGameState((state) => window.recordRoomSnapshot(state));
    });
  }
  if (process.env.STAGE04_CAPTURES) {
    assert.deepEqual(await pages[3].evaluate(() =>
      window.__lionGameTestHarness.renderer.inspect().matchStats), authoritativeFinalState.stats);
  }
  await pages[0].mouse.click(rematchButton.x, rematchButton.y);
  await Promise.all(pages.map((page) => page.waitForFunction((oldMatchId) => {
    const state = window.__lionGameTestHarness?.renderer?.inspect();
    return state?.matchId && state.matchId !== oldMatchId;
  }, gameState.matchId)));
  const rematchStates = await Promise.all(pages.map((page) => page.evaluate(() =>
    window.__lionGameTestHarness.renderer.inspect()
  )));
  const rematchId = rematchStates[0].matchId;
  for (const state of rematchStates) {
    assert.equal(state.roomCode, roomCode);
    assert.equal(state.matchId, rematchId);
    if (stageMap) {
      assert.equal(state.mapId, stageMap);
      assert.deepEqual(state.pockets.map(({ x, y }, id) => ({ id, x, y })), map.holes);
    }
    assert.equal(state.stateRevision, 0);
    assert.equal(state.snapshotSequence, 0);
    assert.equal(state.currentTurn, 0);
    assert.equal(state.victoryVisible, false);
    if (process.env.STAGE04_CAPTURES) assert.ok(state.matchStats.every((row) =>
      row.shots === 0 && row.holes === 0 && row.bonuses === 0 && row.eliminations === 0 && !row.becameLion));
    assert.deepEqual(state.marbles.map(({ x, y, imageVisible, lionVisible }) =>
      ({ x, y, imageVisible, lionVisible })), gameState.marbles.map(({ x, y }) =>
      ({ x, y, imageVisible: true, lionVisible: false })));
  }
  await expectRejected(pages[0], "room:request-rematch", rematchRequest, "GAME_NOT_FINISHED");
  const rematchShot = makeShot({ ...gameState, matchId: rematchId }, players[0], 0);
  await expectRejected(pages[0], "room:request-shot",
    { ...rematchShot, matchId: gameState.matchId }, "MATCH_MISMATCH");
  const firstRematchShot = await emitAck(pages[0], "room:request-shot", rematchShot);
  if (audioCaptures) {
    const log = await audioLog(pages[0]);
    assert.equal(log.filter((value) => value === 70).length, shotCount + 1);
    assert.equal(log.filter((value) => value === 620).length, 1);
    assert.equal(log.filter((value) => value === "loop").length, 1);
  }
  assert.equal(firstRematchShot.stateRevision, 1);
  await emitAck(pages[0], "room:leave", {});

  console.log(
    JSON.stringify(
      {
        result: passedWithRendering ? "PASS" : "FAIL",
        roomCode,
        matchId: gameState.matchId,
        shots: shotCount,
        rematchId,
        firstRematchShot,
        clients: snapshotCounts.map((snapshots, index) => ({
          playerId: players[index].playerId,
          marbleId: players[index].marbleId,
          snapshots,
        })),
        allFinalStatesMatch,
        lionReachedLastHole,
        eliminationSynchronized,
        winnerSynchronized,
        allFourFinalRendersMatch: allFinalRendersMatch,
        allFourScreenPixelCoordinatesMatch: allScreenCoordinatesMatch,
        renderedScreenCoordinates,
        renderedPages: renderedFinalStates.map((state) => ({
          roomCode: state.roomCode,
          matchId: state.matchId,
          stateRevision: state.stateRevision,
          snapshotSequence: state.snapshotSequence,
          lion: {
            x: state.marbles[0].x,
            y: state.marbles[0].y,
            texture: state.marbles[0].texture,
            visible: state.marbles[0].lionVisible,
          },
          eliminatedMarblesHidden: state.marbles.slice(1).every(
            (marble) => !marble.imageVisible
          ),
          victoryVisible: state.victoryVisible,
          victoryText: state.victoryText,
        })),
        finalState: finalStates[0],
      },
      null,
      2
    )
  );

  if (!passedWithRendering) {
    process.exitCode = 1;
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await Promise.all(browserContexts.map((context) => context.close()));
    await browser?.close();
    clients.forEach((client) => client.disconnect());
    sideClients.forEach((client) => client.disconnect());
  });
