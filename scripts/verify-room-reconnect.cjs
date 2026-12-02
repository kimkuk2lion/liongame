const { gamePoint } = require("./game-screen.cjs");
const assert = require("node:assert/strict");
const { setTimeout: delay } = require("node:timers/promises");
const { io } = require("socket.io-client");
const { chromium } = require("playwright");

const serverUrl = process.env.SOCKET_URL ?? "http://127.0.0.1:3021";
const allowedOrigin = process.env.CLIENT_ORIGIN ?? "http://127.0.0.1:8087";
const gameUrl = process.env.GAME_URL ?? "http://127.0.0.1:8089";
const clients = [];

function connectClient() {
  const socket = io(serverUrl, {
    transports: ["websocket"],
    reconnection: false,
    timeout: 5000,
    extraHeaders: { Origin: allowedOrigin },
  });
  clients.push(socket);
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Socket connection timed out.")), 6000);
    socket.once("connect", () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.once("connect_error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

function emitAck(socket, event, payload) {
  return new Promise((resolve, reject) => {
    socket.timeout(10000).emit(event, payload, (timeoutError, response) => {
      if (timeoutError) {
        reject(timeoutError);
        return;
      }
      if (!response?.ok) {
        reject(new Error(`${event} failed: ${response?.error ?? "unknown error"}`));
        return;
      }
      resolve(response);
    });
  });
}

function waitForEvent(socket, event, predicate = () => true) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for ${event}.`));
    }, 6000);
    const handler = (payload) => {
      if (!predicate(payload)) {
        return;
      }
      clearTimeout(timer);
      socket.off(event, handler);
      resolve(payload);
    };
    socket.on(event, handler);
  });
}

async function verifyConcurrentRooms(primary, primaryState) {
  const otherHost = await connectClient();
  const created = await emitAck(otherHost, "room:create", { playerName: "IsolationHost" });
  const other = [{ socket: otherHost, player: created.player }];
  try {
    for (let index = 1; index < 4; index += 1) {
      const socket = await connectClient();
      const joined = await emitAck(socket, "room:join", {
        code: created.room.code,
        playerName: `Isolation${index + 1}`,
      });
      other.push({ socket, player: joined.player });
    }
    await Promise.all(other.map(({ socket }) => emitAck(socket, "room:set-ready", { ready: true })));
    const { gameState: otherState } = await emitAck(otherHost, "room:request-start", {});
    assert.notEqual(otherState.matchId, primaryState.matchId);
    const unexpectedStates = [];
    for (const [members, ownRoom] of [[primary, primaryState.roomCode], [other, otherState.roomCode]]) {
      for (const { socket } of members) {
        socket.on("room:game-state", (state) => {
          if (state.roomCode !== ownRoom) {
            unexpectedStates.push(state.roomCode);
          }
        });
      }
    }
    const shot = (state, members, targetX, targetY) => {
      const { socket, player } = members[state.currentTurn];
      return emitAck(socket, "room:request-shot", {
        roomCode: state.roomCode,
        matchId: state.matchId,
        playerId: player.playerId,
        marbleId: state.currentTurn,
        currentTurn: state.currentTurn,
        stateRevision: state.stateRevision,
        targetX,
        targetY,
      });
    };
    const waitForFinal = (members, state) => Promise.all(members.map(({ socket }) =>
      waitForEvent(socket, "room:game-state", (snapshot) =>
        snapshot.matchId === state.matchId && snapshot.stateRevision === state.stateRevision + 1 &&
        !snapshot.simulationInProgress
      )
    ));
    const interrupted = primary[primaryState.currentTurn];
    const moving = waitForEvent(primary[0].socket, "room:game-state", (state) =>
      state.matchId === primaryState.matchId && state.simulationInProgress);
    const primaryFinal = waitForFinal(primary.filter((member) => member !== interrupted), primaryState);
    const interruptedShot = shot(primaryState, primary, 455, 780).catch(() => undefined);
    await moving;
    interrupted.socket.disconnect();
    void interruptedShot;
    const primarySnapshots = await primaryFinal;
    primarySnapshots.forEach((state) => assert.deepEqual(state, primarySnapshots[0]));

    const startedAt = Date.now();
    let state = otherState;
    do {
      const final = waitForFinal(other, state);
      const { x, y } = state.marbles[state.currentTurn];
      const [snapshots] = await Promise.all([final, shot(state, other, x + 12, y - 36)]);
      snapshots.forEach((snapshot) => assert.deepEqual(snapshot, snapshots[0]));
      state = snapshots[0];
      await delay(4000);
    } while (Date.now() - startedAt < 125000);

    const replacement = await connectClient();
    const resumed = await emitAck(replacement, "room:resume", {
      code: primaryState.roomCode,
      playerId: interrupted.player.playerId,
      resumeToken: interrupted.player.resumeToken,
    });
    assert.equal(resumed.gameState.matchId, primaryState.matchId);
    assert.equal(resumed.gameState.stateRevision, primarySnapshots[0].stateRevision);
    assert.deepEqual(resumed.gameState.marbles, primarySnapshots[0].marbles);
    assert.deepEqual(unexpectedStates, []);
    replacement.disconnect();
    console.info(`[pass] two independent four-player rooms; shot resolved during disconnect, seat resumed after grace, ${state.stateRevision} shots across ${Math.round((Date.now() - startedAt) / 1000)}s without cross-room snapshots`);
  } finally {
    await emitAck(otherHost, "room:leave", {});
  }
}

async function main() {
  let roomCode;
  let host;
  let browser;
  try {
    host = await connectClient();
    const created = await emitAck(host, "room:create", {
      playerName: "ReconnectHost",
      playerColor: 0x8000ff,
    });
    roomCode = created.room.code;
    const players = [{ socket: host, player: created.player }];

    for (let index = 1; index < 4; index += 1) {
      const socket = await connectClient();
      const joined = await emitAck(socket, "room:join", {
        code: roomCode,
        playerName: `Reconnect${index + 1}`,
      });
      players.push({ socket, player: joined.player });
    }

    for (const { socket } of players) {
      await emitAck(socket, "room:set-ready", { ready: true });
    }
    const gameStarted = await emitAck(host, "room:request-start", {});
    const gameState = gameStarted.gameState;
    const finalSnapshotReceived = waitForEvent(host, "room:game-state", (state) =>
      state.stateRevision === 1 && !state.simulationInProgress
    );
    const shot = await emitAck(host, "room:request-shot", {
      roomCode,
      matchId: gameState.matchId,
      playerId: players[0].player.playerId,
      marbleId: 0,
      currentTurn: 0,
      stateRevision: 0,
      targetX: 410,
      targetY: 900,
    });
    assert.equal(shot.stateRevision, 1);
    const finalSnapshot = await finalSnapshotReceived;

    const droppedPlayer = players[1];
    const disconnectedRoomUpdate = waitForEvent(host, "room:updated", (room) =>
      room.players.some(
        (player) => player.playerId === droppedPlayer.player.playerId && !player.connected
      )
    );
    droppedPlayer.socket.disconnect();
    await disconnectedRoomUpdate;

    const replacementSocket = await connectClient();
    const resumed = await emitAck(replacementSocket, "room:resume", {
      code: roomCode,
      playerId: droppedPlayer.player.playerId,
      resumeToken: droppedPlayer.player.resumeToken,
    });
    players[1] = { socket: replacementSocket, player: resumed.player };

    assert.equal(resumed.player.playerId, droppedPlayer.player.playerId);
    assert.equal(resumed.room.status, "in_progress");
    assert.equal(resumed.gameState.matchId, gameState.matchId);
    assert.equal(resumed.gameState.stateRevision, 1);
    assert.equal(resumed.gameState.simulationInProgress, false);
    assert.equal(
      resumed.room.players.find((player) => player.playerId === droppedPlayer.player.playerId)
        .connected,
      true
    );
    assert.deepEqual(
      resumed.gameState.marbles.map(({ id, x, y, alive }) => ({ id, x, y, alive })),
      finalSnapshot.marbles.map(({ id, x, y, alive }) => ({ id, x, y, alive }))
    );

    const browserSnapshotReceived = waitForEvent(host, "room:game-state", (state) =>
      state.matchId === gameState.matchId &&
      state.snapshotSequence > resumed.gameState.snapshotSequence
    );
    browser = await chromium.launch({ channel: "msedge", headless: true });
    const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
    await page.addInitScript(
      ({ code, playerId, resumeToken }) => {
        sessionStorage.setItem(
          "liongame.online-room-session",
          JSON.stringify({ code, playerId, resumeToken })
        );
      },
      {
        code: roomCode,
        playerId: resumed.player.playerId,
        resumeToken: resumed.player.resumeToken,
      }
    );
    await page.goto(gameUrl, { waitUntil: "networkidle" });
    await page.waitForFunction(
      () => window.__lionGameTestHarness?.renderer,
      undefined,
      { timeout: 15000 }
    );
    const rendered = await page.evaluate(() =>
      window.__lionGameTestHarness.renderer.inspect()
    );
    const browserResumeSnapshot = await browserSnapshotReceived;
    assert.equal(rendered.roomCode, roomCode);
    assert.equal(rendered.matchId, gameState.matchId);
    assert.equal(rendered.stateRevision, resumed.gameState.stateRevision);
    assert.equal(rendered.snapshotSequence, browserResumeSnapshot.snapshotSequence);
    for (const marble of browserResumeSnapshot.marbles) {
      assert.equal(rendered.marbles[marble.id].x, marble.x);
      assert.equal(rendered.marbles[marble.id].y, marble.y);
    }

    console.info(
      `[pass] player ${resumed.player.playerId} resumed ${roomCode} at revision ${browserResumeSnapshot.stateRevision}, sequence ${browserResumeSnapshot.snapshotSequence}; Phaser positions match the server state`
    );
    if (process.argv.includes("--departure")) {
      const closedEvents = Promise.all(players.filter((_, index) => index !== 1).map(({ socket }) =>
        waitForEvent(socket, "room:closed", ({ code }) => code === roomCode)
      ));
      const canvas = await page.locator("#game-container canvas").boundingBox();
      assert.ok(canvas);
      page.once("dialog", (dialog) => dialog.accept());
      await page.mouse.click(...await gamePoint(page, 642, 24, "hud"));
      for (const event of await closedEvents) {
        assert.equal(event.reason, "PLAYER_LEFT");
      }
      await page.waitForFunction(() => !window.__lionGameTestHarness?.renderer);
      console.info("[pass] an explicit non-host departure closed the active room for all other players");
    }
    if (process.argv.includes("--matrix")) {
      await browser.close();
      browser = undefined;
      players[1].socket = await connectClient();
      const restored = await emitAck(players[1].socket, "room:resume", {
        code: roomCode,
        playerId: resumed.player.playerId,
        resumeToken: resumed.player.resumeToken,
      });
      await verifyConcurrentRooms(players, restored.gameState);
    }
  } finally {
    await browser?.close();
    if (roomCode && host?.connected) {
      try {
        await emitAck(host, "room:leave", {});
      } catch (error) {
        console.error("[cleanup] failed to leave test room:", error.message);
      }
    }
    clients.forEach((socket) => socket.disconnect());
  }
}

main().catch((error) => {
  console.error("[fail] reconnect verification:", error);
  process.exitCode = 1;
});
