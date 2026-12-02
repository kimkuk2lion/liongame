const { createServer } = require("node:http");
const { randomInt, randomUUID } = require("node:crypto");
const { Server } = require("socket.io");
const { createInitialMarblePosition } = require("./compiled/game/initialState.js");
const { DEFAULT_MAP_ID, isMapId, maps, tableBounds } = require("./compiled/game/maps.js");
const {
  System,
  createMatchStats,
  calculateLaunchVelocity,
  NETWORK_SNAPSHOT_HZ,
} = require("./compiled/system.js");
const { GAME_HEIGHT, GAME_WIDTH } = require("./compiled/constants.js");

const ROOM_CODE_CHARACTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
const ROOM_CODE_LENGTH = 6;
const MAX_ROOM_PLAYERS = 4;
const ROOM_RESUME_GRACE_MS = 120000;
const PLAYER_COLORS = [
  0x8000ff, 0x0000ff, 0x00ff00, 0xffff00, 0xff8800,
  0xff69b4, 0x00bfff, 0x00d6a0, 0x008b8b, 0xc000c0,
];
const DEFAULT_PLAYER_COLORS = [0x8000ff, 0x0000ff, 0x00ff00, 0xffff00];
const rooms = new Map();

function createInitialGameState(room) {
  const players = room.players
    .map(({ playerId, name, color, marbleId, ready }) => ({
      playerId,
      name,
      color,
      marbleId,
      ready,
    }))
    .sort((first, second) => first.marbleId - second.marbleId);
  const marbles = players.map((player) => ({
    id: player.marbleId,
    playerId: player.playerId,
    ...createInitialMarblePosition(player.marbleId, room.maxParticipants, GAME_WIDTH),
    velocityX: 0,
    velocityY: 0,
    hole: 0,
    lion: false,
    alive: true,
    inHole: false,
  }));

  return {
    roomCode: room.code,
    mapId: room.mapId,
    matchId: randomUUID(),
    hostPlayerId: room.host.playerId,
    stateRevision: 0,
    stats: createMatchStats(room.maxParticipants),
    players,
    marbles,
    holes: maps[room.mapId].holes.map((hole) => ({ ...hole })),
    turn: 0,
    currentTurn: 0,
    bonusStatus: "none",
    bonusShot: {
      cushionSinceLastHit: false,
      bonusReserved: false,
      bonusShotReady: false,
      bonusShotUsed: false,
    },
  };
}

function validatePlayerControlRequest(room, socket, request) {
  if (!room || room.code !== socket.data.roomCode) {
    return { ok: false, error: "PLAYER_NOT_IN_ROOM" };
  }
  if (!room.gameState) {
    return { ok: false, error: "GAME_NOT_IN_PROGRESS" };
  }
  if (room.gameState.winnerPlayerId) {
    return { ok: false, error: "GAME_FINISHED" };
  }
  if (room.status !== "in_progress") {
    return { ok: false, error: "GAME_NOT_IN_PROGRESS" };
  }

  const player = room.players.find(
    (currentPlayer) =>
      currentPlayer.playerId === socket.data.playerId &&
      currentPlayer.socketId === socket.id
  );
  if (
    !player ||
    request?.roomCode !== room.code ||
    request.playerId !== player.playerId
  ) {
    return { ok: false, error: "PLAYER_NOT_IN_ROOM" };
  }

  const { gameState } = room;
  if (request.stateRevision !== gameState.stateRevision) {
    return { ok: false, error: "STALE_GAME_STATE" };
  }
  if (request.matchId !== gameState.matchId) {
    return { ok: false, error: "MATCH_MISMATCH" };
  }
  if (
    !Number.isInteger(gameState.currentTurn) ||
    request.currentTurn !== gameState.currentTurn ||
    gameState.currentTurn !== player.marbleId
  ) {
    return { ok: false, error: "NOT_PLAYER_TURN" };
  }

  const marble = gameState.marbles.find(
    (currentMarble) => currentMarble.id === request.marbleId
  );
  if (!marble || marble.playerId !== player.playerId || marble.id !== gameState.currentTurn) {
    return { ok: false, error: "MARBLE_NOT_OWNED" };
  }
  // A marble in a hole remains playable when its turn returns; System clears inHole on launch.
  if (!marble.alive) {
    return { ok: false, error: "MARBLE_NOT_AVAILABLE" };
  }
  return { ok: true, player, marble };
}

function publishRoomState(room, snapshot, simulationInProgress, succeeded = true) {
  room.snapshotSequence += 1;
  const gameState = room.gameState;
  if (gameState) {
    gameState.snapshotSequence = room.snapshotSequence;
  }
  const state = {
    ...snapshot,
    roomCode: room.code,
    matchId: gameState.matchId,
    mapId: gameState.mapId,
    stateRevision: gameState.stateRevision,
    winnerPlayerId: gameState.winnerPlayerId,
    currentTurn: snapshot.currentTurn ?? snapshot.turn,
    snapshotSequence: room.snapshotSequence,
    serverTime: Date.now(),
    simulationInProgress,
    succeeded,
  };
  io.to(room.code).emit("room:game-state", state);
  return state;
}

function simulateRoomShot(room, targetX, targetY, onSnapshot, onComplete, onError) {
  const gameState = room.gameState;
  const system = new System(
    room.maxParticipants,
    () => undefined,
    tableBounds,
    gameState,
    gameState.mapId
  );
  const run = {
    system,
    cancel() {
      system.cancelSimulation();
      onError(new Error("Room physics simulation was cancelled."));
    },
  };
  room.physics = run;

  let impactSequence = 0;
  let lastImpactAt = -Infinity;
  system.moveMarble(targetX, targetY, {
    onLaunch(speed) {
      io.to(room.code).emit("room:shot-sound", {
        matchId: gameState.matchId,
        revision: gameState.stateRevision,
        speed,
      });
    },
    onImpact(kind, speed) {
      const now = performance.now();
      if (speed < 18 || now - lastImpactAt < 45) return;
      lastImpactAt = now;
      io.to(room.code).emit("room:impact-sound", {
        matchId: gameState.matchId,
        revision: gameState.stateRevision,
        sequence: ++impactSequence,
        kind,
        speed,
      });
    },
    onSnapshot,
    onComplete(snapshot) {
      if (room.physics !== run) {
        return;
      }
      room.physics = null;
      onComplete(snapshot);
    },
    onError(error) {
      if (room.physics !== run) {
        return;
      }
      room.physics = null;
      onError(error);
    },
  });
}

function cancelRoomPhysics(room) {
  room.physics?.cancel();
  room.physics = null;
}

function sanitizePlayerName(value, defaultName) {
  if (typeof value !== "string") {
    return defaultName;
  }
  return Array.from(value.trim()).slice(0, 12).join("").trim() || defaultName;
}

function createRoomCode() {
  const maxAttempts = 100;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    let code = "";
    for (let index = 0; index < ROOM_CODE_LENGTH; index += 1) {
      code += ROOM_CODE_CHARACTERS[randomInt(ROOM_CODE_CHARACTERS.length)];
    }
    if (!rooms.has(code)) {
      return code;
    }
  }
  throw new Error("Unable to allocate a unique room code.");
}

function getRoomSnapshot(room) {
  return {
    code: room.code,
    mapId: room.mapId,
    host: {
      playerId: room.host.playerId,
      name: room.host.name,
      color: room.host.color,
      marbleId: room.host.marbleId,
      connected: room.host.connected,
    },
    players: room.players.map(({ playerId, name, color, marbleId, ready, connected }) => ({
      playerId,
      name,
      color,
      marbleId,
      ready,
      connected,
    })),
    participantCount: room.players.length,
    maxParticipants: room.maxParticipants,
    createdAt: room.createdAt,
    status: room.status,
  };
}

function scheduleDisconnectedPlayerExpiry(room, player) {
  const existingTimer = room.resumeTimers.get(player.playerId);
  if (existingTimer) {
    clearTimeout(existingTimer);
  }
  player.connected = false;
  player.socketId = null;
  const timer = setTimeout(() => {
    room.resumeTimers.delete(player.playerId);
    if (rooms.get(room.code) !== room || player.connected) {
      return;
    }
    if (room.status !== "waiting") {
      console.warn(
        `[room] reconnect grace elapsed for ${player.playerId} in ${room.code}; preserving the active match and player seat`
      );
      return;
    }
    if (room.host.playerId === player.playerId) {
      cancelRoomPhysics(room);
      clearRoomResumeTimers(room);
      rooms.delete(room.code);
      io.to(room.code).emit("room:closed", {
        code: room.code,
        reason: "HOST_RESUME_EXPIRED",
      });
      console.info(`[room] deleted ${room.code} after host reconnect grace expired`);
      return;
    }
    room.players = room.players.filter(
      (currentPlayer) => currentPlayer.playerId !== player.playerId
    );
    emitRoomUpdate(room);
    console.info(
      `[room] removed disconnected player ${player.playerId} from ${room.code} after grace expired`
    );
  }, ROOM_RESUME_GRACE_MS);
  timer.unref?.();
  room.resumeTimers.set(player.playerId, timer);
}

function clearDisconnectedPlayerExpiry(room, playerId) {
  const timer = room.resumeTimers.get(playerId);
  if (timer) {
    clearTimeout(timer);
    room.resumeTimers.delete(playerId);
  }
}

function clearRoomResumeTimers(room) {
  for (const timer of room.resumeTimers.values()) {
    clearTimeout(timer);
  }
  room.resumeTimers.clear();
}

function emitRoomUpdate(room) {
  const snapshot = getRoomSnapshot(room);
  io.to(room.code).emit("room:updated", snapshot);
  return snapshot;
}

const isProduction = process.env.NODE_ENV === "production";
const configuredOrigins = (process.env.CLIENT_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

for (const origin of configuredOrigins) {
  let parsedOrigin;
  try {
    parsedOrigin = new URL(origin);
  } catch {
    throw new Error(`Invalid origin in CLIENT_ORIGINS: ${origin}`);
  }
  if (
    origin === "*" ||
    !["http:", "https:"].includes(parsedOrigin.protocol) ||
    parsedOrigin.origin !== origin
  ) {
    throw new Error(`CLIENT_ORIGINS must contain exact HTTP(S) origins: ${origin}`);
  }
}

if (isProduction && configuredOrigins.length === 0) {
  throw new Error("CLIENT_ORIGINS must contain allowed origins in production.");
}

const allowedOrigins =
  configuredOrigins.length > 0
    ? configuredOrigins
    : ["http://localhost:8080", "http://127.0.0.1:8080"];
const port = Number(process.env.PORT ?? 3001);

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}

const httpServer = createServer();
const io = new Server(httpServer, {
  cors: {
    origin: isProduction || configuredOrigins.length > 0 ? allowedOrigins : true,
    methods: ["GET", "POST"],
  },
  allowRequest: (request, callback) => {
    const origin = request.headers.origin;
    const originAllowed =
      !isProduction && configuredOrigins.length === 0
        ? true
        : typeof origin === "string" && allowedOrigins.includes(origin);
    callback(originAllowed ? null : "Origin not allowed", originAllowed);
  },
});

io.on("connection", (socket) => {
  console.info(`[socket] client connected: ${socket.id}`);

  socket.on("room:create", (payload, acknowledge) => {
    if (typeof acknowledge !== "function") {
      console.warn(`[room] create request without acknowledgement from ${socket.id}`);
      return;
    }

    if (socket.data.roomCode) {
      const existingRoom = rooms.get(socket.data.roomCode);
      if (existingRoom) {
        if (existingRoom.host.socketId !== socket.id) {
          acknowledge({ ok: false, error: "ALREADY_IN_ROOM" });
          return;
        }
        console.info(`[room] duplicate create request from ${socket.id}: ${existingRoom.code}`);
        acknowledge({
          ok: true,
          duplicate: true,
          room: getRoomSnapshot(existingRoom),
          player: {
            playerId: existingRoom.host.playerId,
            marbleId: existingRoom.host.marbleId,
            resumeToken: existingRoom.host.resumeToken,
          },
        });
        return;
      }
      delete socket.data.roomCode;
    }

    const playerName = sanitizePlayerName(payload?.playerName, "플레이어 1");
    const playerColor = PLAYER_COLORS.includes(payload?.playerColor)
      ? payload.playerColor
      : DEFAULT_PLAYER_COLORS[0];

    let code;
    try {
      code = createRoomCode();
    } catch (error) {
      console.error("[room] failed to allocate a unique code:", error);
      acknowledge({ ok: false, error: "ROOM_CODE_UNAVAILABLE" });
      return;
    }

    const playerId = randomUUID();
    const host = {
      playerId,
      socketId: socket.id,
      resumeToken: randomUUID(),
      name: playerName,
      color: playerColor,
      marbleId: 0,
      ready: false,
      connected: true,
    };
    const room = {
      mapId: DEFAULT_MAP_ID,
      code,
      host,
      players: [host],
      maxParticipants: MAX_ROOM_PLAYERS,
      createdAt: new Date().toISOString(),
      status: "waiting",
      gameState: null,
      physics: null,
      snapshotSequence: 0,
      resumeTimers: new Map(),
    };
    rooms.set(code, room);
    socket.data.roomCode = code;
    socket.data.playerId = playerId;
    socket.join(code);

    console.info(`[room] created ${code} by ${socket.id} (${playerName})`);
    acknowledge({
      ok: true,
      duplicate: false,
      room: getRoomSnapshot(room),
      player: {
        playerId: host.playerId,
        marbleId: host.marbleId,
        resumeToken: host.resumeToken,
      },
    });
  });

  socket.on("room:join", (payload, acknowledge) => {
    if (typeof acknowledge !== "function") {
      console.warn(`[room] join request without acknowledgement from ${socket.id}`);
      return;
    }

    const code = typeof payload?.code === "string" ? payload.code.trim().toUpperCase() : "";
    if (!/^[A-Z0-9]{6}$/.test(code)) {
      acknowledge({ ok: false, error: "INVALID_ROOM_CODE" });
      return;
    }

    const room = rooms.get(code);
    if (!room) {
      acknowledge({ ok: false, error: "ROOM_NOT_FOUND" });
      return;
    }

    if (socket.data.roomCode) {
      const currentRoom = rooms.get(socket.data.roomCode);
      if (currentRoom && currentRoom.code === code) {
        const existingPlayer = currentRoom.players.find(
          (player) => player.playerId === socket.data.playerId
        );
        if (existingPlayer) {
          console.info(`[room] duplicate join request from ${socket.id}: ${code}`);
          acknowledge({
            ok: true,
            duplicate: true,
            room: getRoomSnapshot(currentRoom),
            player: {
              playerId: existingPlayer.playerId,
              marbleId: existingPlayer.marbleId,
              resumeToken: existingPlayer.resumeToken,
            },
          });
          return;
        }
      }
      if (currentRoom) {
        acknowledge({ ok: false, error: "ALREADY_IN_ROOM" });
        return;
      }
      delete socket.data.roomCode;
      delete socket.data.playerId;
    }

    if (room.status !== "waiting") {
      acknowledge({ ok: false, error: "ROOM_ALREADY_STARTED" });
      return;
    }
    if (room.players.length >= room.maxParticipants) {
      acknowledge({ ok: false, error: "ROOM_FULL" });
      return;
    }

    const playerId = randomUUID();
    const usedMarbleIds = new Set(room.players.map((player) => player.marbleId));
    const marbleId = Array.from({ length: room.maxParticipants }, (_, index) => index).find(
      (id) => !usedMarbleIds.has(id)
    );
    if (marbleId === undefined) {
      acknowledge({ ok: false, error: "ROOM_FULL" });
      return;
    }

    const usedColors = new Set(room.players.map((existingPlayer) => existingPlayer.color));
    const playerColor = DEFAULT_PLAYER_COLORS.find((color) => !usedColors.has(color));
    if (playerColor === undefined) {
      acknowledge({ ok: false, error: "ROOM_FULL" });
      return;
    }

    const player = {
      playerId,
      socketId: socket.id,
      resumeToken: randomUUID(),
      name: sanitizePlayerName(payload?.playerName, `플레이어 ${marbleId + 1}`),
      color: playerColor,
      marbleId,
      ready: false,
      connected: true,
    };
    room.players.push(player);
    socket.data.roomCode = code;
    socket.data.playerId = playerId;
    socket.join(code);

    const snapshot = emitRoomUpdate(room);
    console.info(`[room] ${socket.id} joined ${code} as marble ${marbleId}`);
    acknowledge({
      ok: true,
      duplicate: false,
      room: snapshot,
      player: { playerId, marbleId, resumeToken: player.resumeToken },
    });
  });

  socket.on("room:resume", (payload, acknowledge) => {
    if (typeof acknowledge !== "function") {
      console.warn(`[room] resume request without acknowledgement from ${socket.id}`);
      return;
    }

    const code = typeof payload?.code === "string" ? payload.code.toUpperCase() : "";
    const playerId = typeof payload?.playerId === "string" ? payload.playerId : "";
    const resumeToken = typeof payload?.resumeToken === "string" ? payload.resumeToken : "";
    const room = rooms.get(code);
    const player = room?.players.find(
      (currentPlayer) =>
        currentPlayer.playerId === playerId &&
        currentPlayer.resumeToken === resumeToken
    );
    if (!room || !player || !resumeToken) {
      acknowledge({ ok: false, error: "ROOM_SESSION_EXPIRED" });
      return;
    }
    if (player.connected && player.socketId !== socket.id) {
      io.sockets.sockets.get(player.socketId)?.disconnect(true);
    }

    clearDisconnectedPlayerExpiry(room, player.playerId);
    player.socketId = socket.id;
    player.connected = true;
    socket.data.roomCode = room.code;
    socket.data.playerId = player.playerId;
    socket.join(room.code);

    if (room.gameState) {
      publishRoomState(
        room,
        { ...room.gameState, state: room.physics ? "moving" : "wait_move" },
        Boolean(room.physics)
      );
    }
    const roomSnapshot = emitRoomUpdate(room);
    const gameState = room.gameState
      ? {
          ...room.gameState,
          state: room.physics ? "moving" : "wait_move",
          snapshotSequence: room.snapshotSequence,
          serverTime: Date.now(),
          simulationInProgress: Boolean(room.physics),
          succeeded: true,
        }
      : undefined;
    console.info(`[room] resumed ${room.code} for player ${player.playerId}`);
    acknowledge({
      ok: true,
      room: roomSnapshot,
      player: {
        playerId: player.playerId,
        marbleId: player.marbleId,
        resumeToken: player.resumeToken,
      },
      gameState,
    });
  });

  socket.on("room:update-profile", (payload, acknowledge) => {
    if (typeof acknowledge !== "function") {
      console.warn(`[room] profile update without acknowledgement from ${socket.id}`);
      return;
    }

    const respond = (response) => {
      try {
        acknowledge(response);
      } catch (error) {
        console.error(`[room] failed to acknowledge profile update for ${socket.id}:`, error);
      }
    };

    const requestedRoomCode = socket.data.roomCode;
    console.info(
      `[room] profile update received from ${socket.id} (room: ${requestedRoomCode ?? "none"}, player: ${socket.data.playerId ?? "none"})`
    );

    try {
      const room = rooms.get(requestedRoomCode);
      const player = room?.players.find(
        (currentPlayer) =>
          currentPlayer.playerId === socket.data.playerId &&
          currentPlayer.socketId === socket.id
      );
      if (!room || !player) {
        console.warn(
          `[room] profile update rejected for ${socket.id}: player membership not found`
        );
        respond({ ok: false, error: "PLAYER_NOT_IN_ROOM" });
        return;
      }
      if (room.status !== "waiting") {
        console.warn(`[room] profile update rejected for ${socket.id}: room ${room.code} is ${room.status}`);
        respond({ ok: false, error: "ROOM_NOT_WAITING" });
        return;
      }
      if (player.ready) {
        console.warn(`[room] profile update rejected for ${socket.id}: player is ready`);
        respond({ ok: false, error: "PLAYER_ALREADY_READY" });
        return;
      }
      if (!payload || typeof payload !== "object" || typeof payload.name !== "string") {
        console.warn(`[room] profile update rejected for ${socket.id}: invalid name payload`);
        respond({ ok: false, error: "INVALID_PLAYER_PROFILE" });
        return;
      }
      if (!PLAYER_COLORS.includes(payload.color)) {
        console.warn(`[room] profile update rejected for ${socket.id}: invalid color`);
        respond({ ok: false, error: "INVALID_PLAYER_COLOR" });
        return;
      }

      const colorTaken = room.players.some(
        (otherPlayer) => otherPlayer !== player && otherPlayer.color === payload.color
      );
      if (colorTaken) {
        console.warn(
          `[room] profile update rejected for ${socket.id} in ${room.code}: color ${payload.color} is already taken`
        );
        respond({ ok: false, error: "COLOR_ALREADY_TAKEN" });
        return;
      }

      const nextName = sanitizePlayerName(payload.name, `플레이어 ${player.marbleId + 1}`);
      const changed = player.name !== nextName || player.color !== payload.color;
      player.name = nextName;
      player.color = payload.color;

      const snapshot = changed ? emitRoomUpdate(room) : getRoomSnapshot(room);
      console.info(
        `[room] profile update accepted for ${socket.id} in ${room.code}${changed ? "" : " (unchanged)"}`
      );
      respond({ ok: true, room: snapshot });
    } catch (error) {
      console.error(
        `[room] profile update failed for ${socket.id} in ${requestedRoomCode ?? "unknown room"}:`,
        error
      );
      respond({ ok: false, error: "PROFILE_UPDATE_FAILED" });
    }
  });

  socket.on("room:set-map", (payload, acknowledge) => {
    if (typeof acknowledge !== "function") return;
    const room = rooms.get(socket.data.roomCode);
    if (!room || !room.players.some((player) =>
      player.playerId === socket.data.playerId && player.socketId === socket.id)) {
      return acknowledge({ ok: false, error: "PLAYER_NOT_IN_ROOM" });
    }
    if (room.host.playerId !== socket.data.playerId) return acknowledge({ ok: false, error: "HOST_ONLY" });
    if (room.status !== "waiting") return acknowledge({ ok: false, error: "ROOM_NOT_WAITING" });
    if (!isMapId(payload?.mapId)) return acknowledge({ ok: false, error: "INVALID_MAP" });
    if (room.mapId !== payload.mapId) {
      room.mapId = payload.mapId;
      room.players.forEach((player) => { player.ready = false; });
      return acknowledge({ ok: true, room: emitRoomUpdate(room) });
    }
    return acknowledge({ ok: true, room: getRoomSnapshot(room) });
  });

  socket.on("room:set-ready", (payload, acknowledge) => {
    if (typeof acknowledge !== "function") {
      console.warn(`[room] ready request without acknowledgement from ${socket.id}`);
      return;
    }

    const respond = (response) => {
      try {
        acknowledge(response);
      } catch (error) {
        console.error(`[room] failed to acknowledge ready request for ${socket.id}:`, error);
      }
    };
    const roomCode = socket.data.roomCode;
    console.info(
      `[room] ready request received from ${socket.id} (room: ${roomCode ?? "none"}, player: ${socket.data.playerId ?? "none"})`
    );

    try {
      const room = rooms.get(roomCode);
      const player = room?.players.find(
        (currentPlayer) =>
          currentPlayer.playerId === socket.data.playerId &&
          currentPlayer.socketId === socket.id
      );
      if (!room || !player) {
        console.warn(`[room] ready request rejected for ${socket.id}: player membership not found`);
        respond({ ok: false, error: "PLAYER_NOT_IN_ROOM" });
        return;
      }
      if (room.status !== "waiting") {
        console.warn(`[room] ready request rejected for ${socket.id}: room ${room.code} is ${room.status}`);
        respond({ ok: false, error: "ROOM_NOT_WAITING" });
        return;
      }
      if (typeof payload?.ready !== "boolean") {
        console.warn(`[room] ready request rejected for ${socket.id}: invalid ready value`);
        respond({ ok: false, error: "INVALID_READY_STATE" });
        return;
      }
      if (payload.mapId !== undefined && payload.mapId !== room.mapId) {
        return respond({ ok: false, error: "MAP_CHANGED" });
      }

      const changed = player.ready !== payload.ready;
      player.ready = payload.ready;
      const snapshot = changed ? emitRoomUpdate(room) : getRoomSnapshot(room);
      console.info(
        `[room] ${socket.id} is ${player.ready ? "ready" : "not ready"} in ${room.code}${changed ? "" : " (unchanged)"}`
      );
      respond({ ok: true, room: snapshot });
    } catch (error) {
      console.error(`[room] ready request failed for ${socket.id}:`, error);
      respond({ ok: false, error: "PLAYER_READY_FAILED" });
    }
  });

  socket.on("room:request-start", (_payload, acknowledge) => {
    if (typeof acknowledge !== "function") {
      console.warn(`[room] start request without acknowledgement from ${socket.id}`);
      return;
    }

    const respond = (response) => {
      try {
        acknowledge(response);
      } catch (error) {
        console.error(`[room] failed to acknowledge start request for ${socket.id}:`, error);
      }
    };
    const roomCode = socket.data.roomCode;
    console.info(
      `[room] start eligibility requested by ${socket.id} (room: ${roomCode ?? "none"}, player: ${socket.data.playerId ?? "none"})`
    );

    try {
      const room = rooms.get(roomCode);
      const player = room?.players.find(
        (currentPlayer) =>
          currentPlayer.playerId === socket.data.playerId &&
          currentPlayer.socketId === socket.id
      );
      if (!room || !player) {
        console.warn(`[room] start request rejected for ${socket.id}: player membership not found`);
        respond({ ok: false, error: "PLAYER_NOT_IN_ROOM" });
        return;
      }
      if (room.host.playerId !== player.playerId || room.host.socketId !== socket.id) {
        console.warn(`[room] start request rejected for ${socket.id}: requester is not host`);
        respond({ ok: false, error: "HOST_ONLY" });
        return;
      }
      if (room.status === "in_progress" || room.gameState) {
        console.warn(`[room] duplicate start request rejected for ${socket.id} in ${room.code}`);
        respond({ ok: false, error: "GAME_ALREADY_STARTED" });
        return;
      }
      if (room.status !== "waiting") {
        console.warn(`[room] start request rejected for ${socket.id}: room ${room.code} is ${room.status}`);
        respond({ ok: false, error: "ROOM_NOT_WAITING" });
        return;
      }
      if (room.players.length !== room.maxParticipants) {
        console.warn(
          `[room] start request rejected for ${socket.id}: ${room.players.length}/${room.maxParticipants} players`
        );
        respond({ ok: false, error: "ROOM_NOT_FULL" });
        return;
      }
      if (!room.players.every((roomPlayer) => roomPlayer.ready)) {
        console.warn(`[room] start request rejected for ${socket.id}: not all players are ready`);
        respond({ ok: false, error: "PLAYERS_NOT_READY" });
        return;
      }
      if (!room.players.every((roomPlayer) => roomPlayer.connected)) {
        console.warn(`[room] start request rejected for ${socket.id}: a player is disconnected`);
        respond({ ok: false, error: "PLAYER_DISCONNECTED" });
        return;
      }

      const gameState = createInitialGameState(room);
      room.snapshotSequence = 0;
      gameState.snapshotSequence = room.snapshotSequence;
      room.status = "in_progress";
      room.gameState = gameState;
      io.to(room.code).emit("room:game-started", gameState);
      console.info(`[room] game ${gameState.matchId} started in ${room.code}`);
      respond({ ok: true, gameState });
    } catch (error) {
      console.error(`[room] start eligibility check failed for ${socket.id}:`, error);
      respond({ ok: false, error: "START_CHECK_FAILED" });
    }
  });

  socket.on("room:request-rematch", (payload, acknowledge) => {
    if (typeof acknowledge !== "function") {
      console.warn(`[room] rematch request without acknowledgement from ${socket.id}`);
      return;
    }

    const room = rooms.get(socket.data.roomCode);
    const player = room?.players.find(
      (currentPlayer) =>
        currentPlayer.playerId === socket.data.playerId &&
        currentPlayer.socketId === socket.id
    );
    if (!room || !player) {
      acknowledge({ ok: false, error: "PLAYER_NOT_IN_ROOM" });
      return;
    }
    if (room.host.playerId !== player.playerId || room.host.socketId !== socket.id) {
      acknowledge({ ok: false, error: "HOST_ONLY" });
      return;
    }
    if (room.status !== "finished" || !room.gameState?.winnerPlayerId) {
      acknowledge({ ok: false, error: "GAME_NOT_FINISHED" });
      return;
    }
    if (payload?.matchId !== room.gameState.matchId) {
      acknowledge({ ok: false, error: "MATCH_MISMATCH" });
      return;
    }
    if (room.players.length !== room.maxParticipants) {
      acknowledge({ ok: false, error: "ROOM_NOT_FULL" });
      return;
    }
    if (!room.players.every((roomPlayer) => roomPlayer.connected)) {
      acknowledge({ ok: false, error: "PLAYER_DISCONNECTED" });
      return;
    }

    const gameState = createInitialGameState(room);
    room.snapshotSequence = 0;
    gameState.snapshotSequence = room.snapshotSequence;
    room.status = "in_progress";
    room.gameState = gameState;
    emitRoomUpdate(room);
    io.to(room.code).emit("room:game-started", gameState);
    console.info(`[room] rematch ${gameState.matchId} started in ${room.code}`);
    acknowledge({ ok: true, gameState });
  });

  socket.on("room:request-shot", (payload, acknowledge) => {
    if (typeof acknowledge !== "function") {
      console.warn(`[game] shot request without acknowledgement from ${socket.id}`);
      return;
    }

    let acknowledged = false;
    const respond = (response) => {
      if (acknowledged) {
        return;
      }
      acknowledged = true;
      try {
        acknowledge(response);
      } catch (error) {
        console.error(`[game] failed to acknowledge shot request for ${socket.id}:`, error);
      }
    };

    const room = rooms.get(socket.data.roomCode);
    if (!room) {
      respond({ ok: false, error: "PLAYER_NOT_IN_ROOM" });
      return;
    }
    if (room.physics) {
      respond({ ok: false, error: "SIMULATION_IN_PROGRESS" });
      return;
    }

    const validation = validatePlayerControlRequest(room, socket, payload);
    if (!validation.ok) {
      console.warn(
        `[game] shot rejected in ${room.code} for ${socket.id}: ${validation.error}`
      );
      respond({ ok: false, error: validation.error });
      return;
    }

    const { targetX, targetY } = payload;
    if (
      !Number.isFinite(targetX) ||
      !Number.isFinite(targetY) ||
      targetX < 0 ||
      targetX > GAME_WIDTH ||
      targetY < 0 ||
      targetY > GAME_HEIGHT
    ) {
      respond({ ok: false, error: "INVALID_SHOT_INPUT" });
      return;
    }

    const initialVelocity = calculateLaunchVelocity(
      validation.marble.x,
      validation.marble.y,
      targetX,
      targetY
    );
    if (initialVelocity.speed === 0) {
      respond({ ok: false, error: "INVALID_SHOT_INPUT" });
      return;
    }

    console.info(
      `[physics] start room=${room.code} match=${room.gameState.matchId} marble=${validation.marble.id} speed=${initialVelocity.speed.toFixed(2)} velocity=(${initialVelocity.x.toFixed(2)}, ${initialVelocity.y.toFixed(2)})`
    );

    try {
      publishRoomState(
        room,
        { ...room.gameState, state: "moving" },
        true
      );
      console.info(
        `[physics] sync start room=${room.code} match=${room.gameState.matchId} rate=${NETWORK_SNAPSHOT_HZ}Hz`
      );
      simulateRoomShot(
        room,
        targetX,
        targetY,
        (snapshot) => {
          if (rooms.get(room.code) !== room || !room.physics) {
            return;
          }
          room.gameState = {
            ...room.gameState,
            turn: snapshot.turn,
            currentTurn: snapshot.turn,
            marbles: snapshot.marbles,
            holes: snapshot.holes,
            stats: snapshot.stats,
            bonusStatus: snapshot.bonusStatus,
            bonusShot: snapshot.bonusShot,
          };
          publishRoomState(room, snapshot, true);
        },
        (snapshot) => {
          if (rooms.get(room.code) !== room) {
            return;
          }
          room.gameState = {
            ...room.gameState,
            turn: snapshot.turn,
            currentTurn: snapshot.turn,
            marbles: snapshot.marbles,
            holes: snapshot.holes,
            stats: snapshot.stats,
            bonusStatus: snapshot.bonusStatus,
            bonusShot: snapshot.bonusShot,
            winnerPlayerId:
              snapshot.marbles.filter((marble) => marble.alive).length === 1
                ? snapshot.marbles.find((marble) => marble.alive)?.playerId
                : undefined,
            stateRevision: room.gameState.stateRevision + 1,
          };
          if (room.gameState.winnerPlayerId) {
            room.status = "finished";
          }
          const finalState = publishRoomState(room, snapshot, false);
          console.info(
            `[physics] sync complete room=${room.code} match=${room.gameState.matchId} revision=${finalState.stateRevision} sequence=${finalState.snapshotSequence} success=true positions=${JSON.stringify(room.gameState.marbles.map(({ id, x, y, velocityX, velocityY, alive, inHole }) => ({ id, x: Number(x.toFixed(2)), y: Number(y.toFixed(2)), velocityX, velocityY, alive, inHole })))}`
          );
          respond({
            ok: true,
            stateRevision: room.gameState.stateRevision,
            currentTurn: room.gameState.currentTurn,
          });
        },
        (error) => {
          if (rooms.get(room.code) !== room) {
            return;
          }
          const reason = error instanceof Error ? error.message : String(error);
          const failedState = {
            ...room.gameState,
            state: "wait_move",
          };
          publishRoomState(room, failedState, false, false);
          console.error(
            `[physics] complete room=${room.code} match=${room.gameState.matchId} marble=${validation.marble.id} success=false error=${reason}`
          );
          respond({ ok: false, error: "PHYSICS_SIMULATION_FAILED" });
        }
      );
    } catch (error) {
      cancelRoomPhysics(room);
      const reason = error instanceof Error ? error.message : String(error);
      console.error(
        `[physics] start room=${room.code} match=${room.gameState.matchId} marble=${validation.marble.id} success=false error=${reason}`
      );
      respond({ ok: false, error: "PHYSICS_SIMULATION_FAILED" });
    }
  });

  socket.on("room:leave", (_payload, acknowledge) => {
    if (typeof acknowledge !== "function") {
      console.warn(`[room] leave request without acknowledgement from ${socket.id}`);
      return;
    }

    const room = rooms.get(socket.data.roomCode);
    if (!room) {
      delete socket.data.roomCode;
      delete socket.data.playerId;
      acknowledge({ ok: true, duplicate: true });
      return;
    }

    const hostLeaving = room.host.playerId === socket.data.playerId;
    if (hostLeaving || room.status === "in_progress") {
      cancelRoomPhysics(room);
      clearRoomResumeTimers(room);
      rooms.delete(room.code);
      socket.to(room.code).emit("room:closed", {
        code: room.code,
        reason: hostLeaving ? "HOST_LEFT" : "PLAYER_LEFT",
      });
      socket.leave(room.code);
      delete socket.data.roomCode;
      delete socket.data.playerId;
      console.info(`[room] deleted ${room.code} after an explicit departure`);
      acknowledge({ ok: true });
      return;
    }

    clearDisconnectedPlayerExpiry(room, socket.data.playerId);
    room.players = room.players.filter((player) => player.playerId !== socket.data.playerId);
    socket.leave(room.code);
    delete socket.data.roomCode;
    delete socket.data.playerId;
    emitRoomUpdate(room);
    console.info(`[room] ${socket.id} left ${room.code}`);
    acknowledge({ ok: true });
  });

  socket.on("test:message", (payload) => {
    if (
      typeof payload !== "object" ||
      payload === null ||
      typeof payload.message !== "string" ||
      payload.message.length > 256
    ) {
      console.warn(`[socket] invalid test message from ${socket.id}`);
      socket.emit("test:error", { message: "Invalid test message." });
      return;
    }

    console.info(`[socket] test message from ${socket.id}: ${payload.message}`);
    socket.emit("test:reply", {
      message: payload.message,
      receivedAt: new Date().toISOString(),
    });
  });

  socket.on("disconnect", (reason) => {
    const room = rooms.get(socket.data.roomCode);
    if (room) {
      const player = room.players.find(
        (currentPlayer) =>
          currentPlayer.playerId === socket.data.playerId &&
          currentPlayer.socketId === socket.id
      );
      if (player) {
        scheduleDisconnectedPlayerExpiry(room, player);
        emitRoomUpdate(room);
      }
    }
    console.info(`[socket] client disconnected: ${socket.id} (${reason})`);
  });
});

httpServer.listen(port, "0.0.0.0", () => {
  console.info(`[socket] server listening on 0.0.0.0:${port}`);
  if (!isProduction && configuredOrigins.length === 0) {
    console.info("[socket] development mode accepts browser origins for LAN testing.");
  } else {
    console.info(`[socket] allowed origins: ${allowedOrigins.join(", ")}`);
  }
});
