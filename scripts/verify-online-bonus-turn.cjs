const assert = require("node:assert/strict");
const { chromium } = require("playwright");
const { io } = require("socket.io-client");

const socketUrl = process.env.SOCKET_URL ?? "http://127.0.0.1:3015";
const allowedOrigin = process.env.CLIENT_ORIGIN ?? "http://127.0.0.1:8087";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:8087";
const clients = [];

function emitAck(socket, event, payload, timeoutMs = 10000) {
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

function connectClient() {
  const socket = io(socketUrl, {
    reconnection: false,
    timeout: 5000,
    extraHeaders: { Origin: allowedOrigin },
  });
  clients.push(socket);
  socket.states = [];
  socket.on("room:game-state", (state) => socket.states.push(state));
  return new Promise((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("connect_error", reject);
  }).then(() => socket);
}

async function waitForRoomSnapshot(sockets, afterSequence, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const latest = sockets.map((socket) => socket.states.at(-1));
    if (
      latest.every(
        (state) =>
          state &&
          state.snapshotSequence > afterSequence &&
          state.simulationInProgress === false
      )
    ) {
      const signature = (state) => JSON.stringify({
          roomCode: state.roomCode,
          matchId: state.matchId,
          stateRevision: state.stateRevision,
          snapshotSequence: state.snapshotSequence,
          currentTurn: state.currentTurn,
          bonusStatus: state.bonusStatus,
          bonusShot: state.bonusShot,
          marbles: state.marbles.map(({ id, x, y, alive }) => ({ id, x, y, alive })),
        });
      assert.ok(latest.every((state) => signature(state) === signature(latest[0])),
        "all four room clients should receive an identical final snapshot");
      return latest[0];
    }
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error("Timed out waiting for all four room clients to receive the final snapshot");
}

async function applyToAllPages(pages, state) {
  await Promise.all(
    pages.map((page) =>
      page.evaluate(
        (snapshot) => window.__lionGameTestHarness.renderer.applySnapshot(snapshot),
        state
      )
    )
  );
}

async function requestShot(socket, state, player) {
  const marble = state.marbles[player.marbleId];
  const earnsBonusShot = player.marbleId === 0 && !state.bonusShot.bonusShotReady;
  const targetX = earnsBonusShot ? 326 : marble.x + 6;
  const targetY = earnsBonusShot ? 1280 : marble.y;
  return emitAck(socket, "room:request-shot", {
    roomCode: state.roomCode,
    matchId: state.matchId,
    playerId: player.playerId,
    marbleId: player.marbleId,
    currentTurn: state.currentTurn,
    stateRevision: state.stateRevision,
    targetX,
    targetY,
  }, 20000);
}

async function main() {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
  const contexts = [];
  try {
    const sockets = await Promise.all(Array.from({ length: 4 }, () => connectClient()));
    const created = await emitAck(sockets[0], "room:create", {
      playerName: "BonusHost",
      playerColor: 0x8000ff,
    });
    const roomCode = created.room.code;
    const players = [created.room.host];
    for (let index = 1; index < 4; index += 1) {
      const joined = await emitAck(sockets[index], "room:join", {
        code: roomCode,
        playerName: `BonusP${index + 1}`,
      });
      players.push(
        joined.room.players.find(
          (player) => player.playerId === joined.player.playerId
        )
      );
    }
    await Promise.all(
      sockets.map((socket) => emitAck(socket, "room:set-ready", { ready: true }))
    );
    const { gameState } = await emitAck(sockets[0], "room:request-start", {});

    for (let index = 0; index < 4; index += 1) {
      const context = await browser.newContext({
        viewport: { width: 900, height: 900 },
      });
      contexts.push(context);
      const page = await context.newPage();
      await page.goto(gameUrl, { waitUntil: "networkidle" });
      await page.waitForFunction(() => window.__lionGameTestHarness?.launchOnlineGame);
      await page.evaluate(
        ({ state, playerId }) =>
          window.__lionGameTestHarness.launchOnlineGame(state, playerId),
        { state: gameState, playerId: players[index].playerId }
      );
      await page.waitForFunction(() => window.__lionGameTestHarness?.renderer);
    }
    const pages = contexts.map((context) => context.pages()[0]);

    const initialRendered = await Promise.all(
      pages.map((page) =>
        page.evaluate(() => window.__lionGameTestHarness.renderer.inspect())
      )
    );
    assert.ok(initialRendered.every((state) => state.roomCode === roomCode));
    assert.ok(
      initialRendered.every(
        (state) =>
          state.marbles.every(
            (marble, index) =>
              marble.x === gameState.marbles[index].x &&
              marble.y === gameState.marbles[index].y
          )
      ),
      "each independent renderer should start from the server's initial coordinates"
    );

    await requestShot(sockets[0], gameState, players[0]);
    const bonusState = await waitForRoomSnapshot(sockets, gameState.snapshotSequence);
    assert.equal(bonusState.currentTurn, 0);
    assert.equal(bonusState.bonusStatus, "ready");
    assert.equal(bonusState.bonusShot.bonusShotReady, true);
    await applyToAllPages(pages, bonusState);
    const renderedBonus = await Promise.all(
      pages.map((page) =>
        page.evaluate(() => window.__lionGameTestHarness.renderer.inspect())
      )
    );
    assert.ok(
      renderedBonus.every(
        (state) =>
          state.currentTurn === 0 &&
          state.turnText === "1번  ·  BonusHost" &&
          state.turnOwnershipText ===
            (state.onlineMarbleId === 0 ? "내 차례입니다" : "상대방 차례입니다") &&
          state.onlineNotice === "보너스샷 — 한 번 더 발사할 수 있습니다."
      )
    );
    assert.deepEqual(
      renderedBonus.map((state) =>
        state.marbles.map(({ x, y }) => [x, y])
      ),
      renderedBonus.map(() =>
        bonusState.marbles.map(({ x, y }) => [x, y])
      )
    );

    await requestShot(sockets[0], bonusState, players[0]);
    const turnState = await waitForRoomSnapshot(sockets, bonusState.snapshotSequence);
    assert.equal(turnState.currentTurn, 1);
    assert.equal(turnState.bonusStatus, "none");
    assert.equal(turnState.bonusShot.bonusShotReady, false);
    await applyToAllPages(pages, turnState);
    const renderedTurn = await Promise.all(
      pages.map((page) =>
        page.evaluate(() => window.__lionGameTestHarness.renderer.inspect())
      )
    );
    assert.ok(
      renderedTurn.every(
        (state) =>
          state.currentTurn === 1 &&
          state.turnText === "2번  ·  BonusP2" &&
          state.turnOwnershipText ===
            (state.onlineMarbleId === 1 ? "내 차례입니다" : "상대방 차례입니다")
      )
    );

    console.log(JSON.stringify({
      result: "PASS",
      roomCode,
      matchId: gameState.matchId,
      initial: {
        browserPages: initialRendered.length,
        coordinatesMatch: true,
      },
      bonusShot: {
        stateRevision: bonusState.stateRevision,
        snapshotSequence: bonusState.snapshotSequence,
        currentTurn: bonusState.currentTurn,
        bonusStatus: bonusState.bonusStatus,
        broadcastRecipients: bonusState.snapshotSequence - gameState.snapshotSequence,
        pageHud: renderedBonus.map(({ currentTurn, turnOwnershipText, onlineNotice }) => ({
          currentTurn,
          turnOwnershipText,
          onlineNotice,
        })),
      },
      nextTurn: {
        stateRevision: turnState.stateRevision,
        snapshotSequence: turnState.snapshotSequence,
        currentTurn: turnState.currentTurn,
        pageHud: renderedTurn.map(({ turnText, turnOwnershipText }) => ({
          turnText,
          turnOwnershipText,
        })),
      },
      finalCoordinatesMatch: renderedTurn.every((state) =>
        state.marbles.every(
          (marble, index) =>
            marble.x === turnState.marbles[index].x &&
            marble.y === turnState.marbles[index].y
        )
      ),
    }, null, 2));
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
    clients.forEach((socket) => socket.disconnect());
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
