import { io, type Socket } from "socket.io-client";
import type { SystemInitialState, SystemSnapshot } from "../system";
import type { MapId } from "../game/maps";

export async function setRoomMap(mapId: MapId): Promise<void> {
  const result = await connectNetwork().timeout(5000).emitWithAck("room:set-map", { mapId });
  if (!result?.ok) {
    throw new Error(result?.error === "ROOM_NOT_WAITING"
      ? "경기가 시작되어 맵을 변경할 수 없습니다." : "맵을 변경할 수 없습니다.");
  }
}

type TestReply = {
  message: string;
  receivedAt: string;
};

export type CreatedRoom = {
  mapId?: MapId;
  code: string;
  host: {
    playerId: string;
    name: string;
    color: number;
    marbleId: number;
    connected?: boolean;
  };
  players: RoomPlayer[];
  participantCount: number;
  maxParticipants: number;
  createdAt: string;
  status: "waiting" | "in_progress" | "finished";
};

export type RoomPlayer = {
  playerId: string;
  name: string;
  color: number;
  marbleId: number;
  ready: boolean;
  connected?: boolean;
};

export type GameStartState = SystemInitialState & {
  mapId?: MapId;
  roomCode: string;
  matchId: string;
  hostPlayerId: string;
  stateRevision: number;
  snapshotSequence: number;
  currentTurn: number;
  simulationInProgress?: boolean;
  serverTime?: number;
  winnerPlayerId?: string;
  players: (RoomPlayer & { ready: boolean })[];
};

export type RoomResumeEvent = {
  room: CreatedRoom;
  player: {
    playerId: string;
    marbleId: number;
    resumeToken: string;
  };
  gameState?: GameStartState;
};

export type RoomGameSnapshot = Omit<SystemSnapshot, "stats"> & Pick<SystemInitialState, "stats"> & {
  mapId?: MapId;
  roomCode: string;
  matchId: string;
  stateRevision: number;
  snapshotSequence: number;
  serverTime: number;
  currentTurn: number;
  simulationInProgress: boolean;
  succeeded: boolean;
  winnerPlayerId?: string;
};

export type RoomShotRequest = {
  roomCode: string;
  matchId: string;
  playerId: string;
  marbleId: number;
  currentTurn: number;
  stateRevision: number;
  targetX: number;
  targetY: number;
};

export type JoinedRoom = {
  room: CreatedRoom;
  player: {
    playerId: string;
    marbleId: number;
    resumeToken?: string;
  };
};

type CreateRoomResponse = {
  ok: boolean;
  duplicate?: boolean;
  room?: CreatedRoom;
  error?: string;
  player?: JoinedRoom["player"];
};

type ProfileUpdateResponse = {
  ok: boolean;
  room?: CreatedRoom;
  error?: string;
};

type RoomActionResponse = {
  ok: boolean;
  room?: CreatedRoom;
  startAllowed?: boolean;
  gameState?: GameStartState;
  error?: string;
};

type RoomShotResponse = {
  ok: boolean;
  stateRevision?: number;
  currentTurn?: number;
  error?: string;
};

export class RoomShotRejectedError extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
    this.name = "RoomShotRejectedError";
  }
}

const ROOM_ERROR_MESSAGES: Record<string, string> = {
  ALREADY_IN_ROOM: "이미 다른 온라인 방에 참가 중입니다.",
  INVALID_ROOM_CODE: "방 코드는 영문 대문자와 숫자로 된 6자리여야 합니다.",
  ROOM_ALREADY_STARTED: "이미 게임이 시작되어 참가할 수 없는 방입니다.",
  ROOM_CODE_UNAVAILABLE: "방 코드를 발급하지 못했습니다. 잠시 후 다시 시도해 주세요.",
  ROOM_FULL: "방 인원이 가득 찼습니다. 다른 방을 이용해 주세요.",
  ROOM_NOT_FOUND: "해당 방을 찾을 수 없습니다. 방 코드를 확인해 주세요.",
  COLOR_ALREADY_TAKEN: "이미 다른 플레이어가 선택한 색상입니다. 다른 색상을 선택해 주세요.",
  INVALID_PLAYER_COLOR: "선택할 수 없는 구슬 색상입니다.",
  INVALID_PLAYER_PROFILE: "닉네임 또는 플레이어 정보가 올바르지 않습니다.",
  PLAYER_NOT_IN_ROOM: "현재 방 참가 정보를 확인할 수 없습니다. 시작 화면으로 이동합니다.",
  PLAYER_DISCONNECTED: "연결이 끊긴 플레이어가 있습니다. 다시 접속할 때까지 기다려 주세요.",
  ROOM_SESSION_EXPIRED: "재접속 가능한 방 정보가 만료되었거나 올바르지 않습니다.",
  PLAYER_ALREADY_READY: "준비 완료 상태에서는 플레이어 정보를 변경할 수 없습니다. 먼저 준비를 취소해 주세요.",
  PROFILE_UPDATE_FAILED: "서버에서 플레이어 정보 변경을 처리하지 못했습니다. 다시 시도해 주세요.",
  PLAYER_READY_FAILED: "준비 상태를 변경하지 못했습니다. 다시 시도해 주세요.",
  MAP_CHANGED: "맵이 변경되었습니다. 새 맵을 확인하고 다시 준비해 주세요.",
  HOST_ONLY: "방장만 게임 시작을 요청할 수 있습니다.",
  PLAYERS_NOT_READY: "4명 모두 참가하고 준비 완료해야 게임을 시작할 수 있습니다.",
  ROOM_NOT_WAITING: "대기 중인 방에서만 이 작업을 할 수 있습니다.",
  ROOM_NOT_FULL: "플레이어 4명이 모두 참가해야 게임을 시작할 수 있습니다.",
  INVALID_READY_STATE: "준비 상태 요청이 올바르지 않습니다.",
  START_CHECK_FAILED: "게임 시작 가능 여부를 확인하지 못했습니다. 다시 시도해 주세요.",
  GAME_ALREADY_STARTED: "이미 게임이 시작된 방입니다.",
  SIMULATION_IN_PROGRESS: "구슬이 움직이는 중입니다. 계산이 끝난 뒤 다시 시도해 주세요.",
  STALE_GAME_STATE: "화면의 게임 상태가 오래되어 발사할 수 없습니다. 화면 동기화가 필요합니다.",
  GAME_NOT_IN_PROGRESS: "진행 중인 게임에서만 발사할 수 있습니다.",
  MATCH_MISMATCH: "경기 정보가 일치하지 않습니다. 다시 접속해 주세요.",
  NOT_PLAYER_TURN: "현재 차례가 아니므로 발사할 수 없습니다.",
  MARBLE_NOT_OWNED: "현재 플레이어가 조작할 수 없는 구슬입니다.",
  MARBLE_NOT_AVAILABLE: "해당 구슬은 더 이상 조작할 수 없습니다.",
  INVALID_SHOT_INPUT: "발사 위치가 올바르지 않습니다. 다시 조준해 주세요.",
  PHYSICS_SIMULATION_FAILED: "서버 물리 계산에 실패했습니다. 다시 시도해 주세요.",
  GAME_FINISHED: "이미 승부가 결정된 경기입니다.",
  GAME_NOT_FINISHED: "승부가 결정된 뒤에만 재경기를 시작할 수 있습니다.",
};

let socket: Socket | undefined;
const ROOM_SESSION_STORAGE_KEY = "liongame.online-room-session";
let lastRoomResume: RoomResumeEvent | undefined;
let latestRoomGameState: RoomGameSnapshot | undefined;

type StoredRoomSession = {
  code: string;
  playerId: string;
  resumeToken: string;
};

function saveRoomSession(code: string, player: JoinedRoom["player"]): void {
  if (!player.resumeToken) {
    console.error("[room] server did not provide a resume token; reconnect will be unavailable");
    return;
  }
  try {
    sessionStorage.setItem(
      ROOM_SESSION_STORAGE_KEY,
      JSON.stringify({ code, playerId: player.playerId, resumeToken: player.resumeToken })
    );
  } catch (error) {
    console.error("[room] failed to save reconnect credentials:", error);
  }
}

function clearRoomSession(code?: string): void {
  try {
    const stored = sessionStorage.getItem(ROOM_SESSION_STORAGE_KEY);
    if (!stored) {
      return;
    }
    const session = JSON.parse(stored) as StoredRoomSession;
    if (!code || session.code === code) {
      sessionStorage.removeItem(ROOM_SESSION_STORAGE_KEY);
    }
  } catch (error) {
    console.error("[room] failed to clear reconnect credentials:", error);
  }
}

function getStoredRoomSession(): StoredRoomSession | undefined {
  try {
    const stored = sessionStorage.getItem(ROOM_SESSION_STORAGE_KEY);
    if (!stored) {
      return undefined;
    }
    const session = JSON.parse(stored) as Partial<StoredRoomSession>;
    if (
      typeof session.code === "string" &&
      typeof session.playerId === "string" &&
      typeof session.resumeToken === "string"
    ) {
      return session as StoredRoomSession;
    }
    clearRoomSession();
  } catch (error) {
    console.error("[room] failed to read reconnect credentials:", error);
    clearRoomSession();
  }
  return undefined;
}

function resumeStoredRoom(activeSocket: Socket): void {
  const session = getStoredRoomSession();
  if (!session) {
    return;
  }
  activeSocket.timeout(5000).emit(
    "room:resume",
    session,
    (timeoutError: Error | null, response: CreateRoomResponse & { gameState?: GameStartState }) => {
      if (timeoutError) {
        console.error("[room] reconnect request timed out:", timeoutError);
        return;
      }
      const player = response?.player;
      if (
        !response?.ok ||
        !response.room ||
        !player ||
        typeof player.resumeToken !== "string"
      ) {
        console.error("[room] reconnect request rejected:", response?.error ?? "unknown error");
        if (response?.error === "ROOM_SESSION_EXPIRED" || response?.error === "ROOM_NOT_FOUND") {
          clearRoomSession(session.code);
        }
        return;
      }
      const resumedRoom: RoomResumeEvent = {
        room: response.room,
        player: {
          playerId: player.playerId,
          marbleId: player.marbleId,
          resumeToken: player.resumeToken,
        },
        gameState: response.gameState,
      };
      saveRoomSession(response.room.code, resumedRoom.player);
      lastRoomResume = resumedRoom;
      console.info(`[room] reconnected to ${response.room.code}`);
      notifyRoomResumeListeners(resumedRoom);
    }
  );
}

const roomResumeListeners = new Set<(event: RoomResumeEvent) => void>();

function notifyRoomResumeListeners(event: RoomResumeEvent): void {
  roomResumeListeners.forEach((listener) => listener(event));
}

function getServerUrl(): string {
  const configuredUrl = import.meta.env.VITE_SOCKET_URL?.trim();
  if (configuredUrl) {
    return configuredUrl;
  }

  const protocol = window.location.protocol === "https:" ? "https:" : "http:";
  return `${protocol}//${window.location.hostname}:3001`;
}

export function connectNetwork(): Socket {
  if (socket) {
    return socket;
  }

  const serverUrl = getServerUrl();
  socket = io(serverUrl, { autoConnect: false });

  // The transport can receive the first shot while Phaser is still loading the table.
  socket.on("room:game-state", (state: RoomGameSnapshot) => {
    if (!state || typeof state.roomCode !== "string" || typeof state.matchId !== "string" ||
      !Number.isInteger(state.snapshotSequence) || !Number.isInteger(state.stateRevision)) {
      return;
    }
    const previous = latestRoomGameState;
    if (previous?.roomCode === state.roomCode && previous.matchId === state.matchId &&
      (state.snapshotSequence <= previous.snapshotSequence || state.stateRevision < previous.stateRevision)) {
      return;
    }
    latestRoomGameState = state;
  });
  socket.on("room:game-started", () => { latestRoomGameState = undefined; });
  socket.on("room:closed", () => { latestRoomGameState = undefined; });
  socket.on("connect", () => {
    const activeSocket = socket;
    if (!activeSocket) {
      return;
    }
    console.info(`[network] connected to ${serverUrl} (id: ${activeSocket.id})`);
    resumeStoredRoom(activeSocket);
    activeSocket.emit("test:message", { message: "Hello from the Phaser client" });
  });
  socket.on("connect_error", (error: Error) => {
    console.error(`[network] connection failed (${serverUrl}):`, error.message);
  });
  socket.on("disconnect", (reason: string) => {
    console.warn(`[network] disconnected (${reason})`);
  });
  socket.on("test:reply", (reply: TestReply) => {
    console.info("[network] test reply received:", reply);
  });
  socket.on("test:error", (error: { message: string }) => {
    console.error("[network] test message rejected:", error.message);
  });

  socket.connect();
  return socket;
}

export function createRoom(playerName: string, playerColor: number): Promise<CreatedRoom> {
  const activeSocket = connectNetwork();
  if (!activeSocket.connected) {
    return Promise.reject(new Error("온라인 서버에 연결되지 않았습니다. 서버 연결을 확인한 뒤 다시 시도해 주세요."));
  }

  return new Promise((resolve, reject) => {
    activeSocket.timeout(5000).emit(
      "room:create",
      { playerName, playerColor },
      (timeoutError: Error | null, response: CreateRoomResponse) => {
        if (timeoutError) {
          reject(new Error("방 생성 응답이 없습니다. 잠시 후 다시 시도해 주세요."));
          return;
        }
        if (!response?.ok || !response.room) {
          reject(
            new Error(
              (response?.error && ROOM_ERROR_MESSAGES[response.error]) ??
                "방 생성에 실패했습니다. 다시 시도해 주세요."
            )
          );
          return;
        }
        if (response.player) {
          saveRoomSession(response.room.code, response.player);
        }
        resolve(response.room);
      }
    );
  });
}

export function joinRoom(
  code: string,
  playerName: string,
  playerColor: number
): Promise<JoinedRoom> {
  const normalizedCode = code.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(normalizedCode)) {
    return Promise.reject(new Error(ROOM_ERROR_MESSAGES.INVALID_ROOM_CODE));
  }

  const activeSocket = connectNetwork();
  if (!activeSocket.connected) {
    return Promise.reject(new Error("온라인 서버에 연결되지 않았습니다. 서버 연결을 확인한 뒤 다시 시도해 주세요."));
  }

  return new Promise((resolve, reject) => {
    activeSocket.timeout(5000).emit(
      "room:join",
      { code: normalizedCode, playerName, playerColor },
      (timeoutError: Error | null, response: CreateRoomResponse) => {
        if (timeoutError) {
          reject(new Error("방 참가 응답이 없습니다. 서버 연결을 확인한 뒤 다시 시도해 주세요."));
          return;
        }
        if (!response?.ok || !response.room || !response.player) {
          reject(
            new Error(
              (response?.error && ROOM_ERROR_MESSAGES[response.error]) ??
                "방 참가에 실패했습니다. 방 코드를 확인한 뒤 다시 시도해 주세요."
            )
          );
          return;
        }
        saveRoomSession(response.room.code, response.player);
        resolve({ room: response.room, player: response.player });
      }
    );
  });
}

export function leaveRoom(): Promise<void> {
  const activeSocket = connectNetwork();
  if (!activeSocket.connected) {
    return Promise.reject(new Error("온라인 서버 연결이 끊겼습니다. 다시 연결한 뒤 시도해 주세요."));
  }

  return new Promise((resolve, reject) => {
    activeSocket.timeout(5000).emit(
      "room:leave",
      {},
      (timeoutError: Error | null, response: { ok: boolean; error?: string }) => {
        if (timeoutError) {
          reject(new Error("방 나가기 응답이 없습니다. 연결 상태를 확인해 주세요."));
          return;
        }
        if (!response?.ok) {
          reject(
            new Error(
              (response?.error && ROOM_ERROR_MESSAGES[response.error]) ??
                "방에서 나가지 못했습니다. 다시 시도해 주세요."
            )
          );
          return;
        }
        clearRoomSession();
        lastRoomResume = undefined;
        latestRoomGameState = undefined;
        resolve();
      }
    );
  });
}

export function updateRoomProfile(name: string, color: number): Promise<CreatedRoom> {
  const activeSocket = connectNetwork();
  if (!activeSocket.connected) {
    return Promise.reject(new Error("온라인 서버 연결이 끊겼습니다. 다시 연결한 뒤 시도해 주세요."));
  }

  return new Promise((resolve, reject) => {
    console.info(`[room] sending room:update-profile (socket: ${activeSocket.id})`);
    activeSocket.timeout(5000).emit(
      "room:update-profile",
      { name, color },
      (timeoutError: Error | null, response: ProfileUpdateResponse) => {
        if (timeoutError) {
          console.error(
            `[room] room:update-profile acknowledgement timed out (socket: ${activeSocket.id}, connected: ${activeSocket.connected})`,
            timeoutError
          );
          reject(new Error("플레이어 정보 변경 응답이 없습니다. 연결 상태를 확인해 주세요."));
          return;
        }
        console.info("[room] room:update-profile acknowledgement:", response);
        if (!response?.ok || !response.room) {
          const errorMessage =
            (response?.error && ROOM_ERROR_MESSAGES[response.error]) ??
            "플레이어 정보를 변경하지 못했습니다. 다시 시도해 주세요.";
          console.error("[room] profile update rejected by server:", response?.error ?? response);
          reject(new Error(errorMessage));
          return;
        }
        resolve(response.room);
      }
    );
  });
}

export function setRoomReady(ready: boolean, mapId?: MapId): Promise<CreatedRoom> {
  const activeSocket = connectNetwork();
  if (!activeSocket.connected) {
    return Promise.reject(new Error("온라인 서버 연결이 끊겼습니다. 다시 연결한 뒤 시도해 주세요."));
  }

  return new Promise((resolve, reject) => {
    console.info(`[room] sending room:set-ready (socket: ${activeSocket.id}, ready: ${ready})`);
    activeSocket.timeout(5000).emit(
      "room:set-ready",
      { ready, mapId },
      (timeoutError: Error | null, response: RoomActionResponse) => {
        if (timeoutError) {
          console.error("[room] room:set-ready acknowledgement timed out:", timeoutError);
          reject(new Error("준비 상태 응답이 없습니다. 연결 상태를 확인해 주세요."));
          return;
        }
        console.info("[room] room:set-ready acknowledgement:", response);
        if (!response?.ok || !response.room) {
          const errorMessage =
            (response?.error && ROOM_ERROR_MESSAGES[response.error]) ??
            ROOM_ERROR_MESSAGES.PLAYER_READY_FAILED;
          console.error("[room] ready state rejected by server:", response?.error ?? response);
          reject(new Error(errorMessage));
          return;
        }
        resolve(response.room);
      }
    );
  });
}

export function requestRoomStart(): Promise<GameStartState> {
  const activeSocket = connectNetwork();
  if (!activeSocket.connected) {
    return Promise.reject(new Error("온라인 서버 연결이 끊겼습니다. 다시 연결한 뒤 시도해 주세요."));
  }

  return new Promise((resolve, reject) => {
    console.info(`[room] sending room:request-start (socket: ${activeSocket.id})`);
    activeSocket.timeout(5000).emit(
      "room:request-start",
      {},
      (timeoutError: Error | null, response: RoomActionResponse) => {
        if (timeoutError) {
          console.error("[room] room:request-start acknowledgement timed out:", timeoutError);
          reject(new Error("게임 시작 확인 응답이 없습니다. 연결 상태를 확인해 주세요."));
          return;
        }
        console.info("[room] room:request-start acknowledgement:", response);
        if (!response?.ok || !response.gameState) {
          const errorMessage =
            (response?.error && ROOM_ERROR_MESSAGES[response.error]) ??
            "게임 시작 조건을 확인할 수 없습니다.";
          console.error("[room] start request rejected by server:", response?.error ?? response);
          reject(new Error(errorMessage));
          return;
        }
        resolve(response.gameState);
      }
    );
  });
}

export function requestRoomRematch(matchId: string): Promise<GameStartState> {
  const activeSocket = connectNetwork();
  if (!activeSocket.connected) {
    return Promise.reject(new Error("온라인 서버 연결이 끊겼습니다. 다시 연결한 뒤 시도해 주세요."));
  }

  return new Promise((resolve, reject) => {
    activeSocket.timeout(5000).emit(
      "room:request-rematch",
      { matchId },
      (timeoutError: Error | null, response: RoomActionResponse) => {
        if (timeoutError) {
          reject(new Error("재경기 요청 응답이 없습니다. 연결 상태를 확인해 주세요."));
          return;
        }
        if (!response?.ok || !response.gameState) {
          reject(
            new Error(
              (response?.error && ROOM_ERROR_MESSAGES[response.error]) ??
                "재경기를 시작하지 못했습니다. 다시 시도해 주세요."
            )
          );
          return;
        }
        resolve(response.gameState);
      }
    );
  });
}

export function requestRoomShot(request: RoomShotRequest): Promise<RoomShotResponse> {
  const activeSocket = connectNetwork();
  if (!activeSocket.connected) {
    return Promise.reject(new Error("온라인 서버 연결이 끊겼습니다. 다시 연결한 뒤 시도해 주세요."));
  }

  return new Promise((resolve, reject) => {
    activeSocket.timeout(15000).emit(
      "room:request-shot",
      request,
      (timeoutError: Error | null, response: RoomShotResponse) => {
        if (timeoutError) {
          reject(new Error("서버 물리 계산 응답이 없습니다. 연결 상태를 확인해 주세요."));
          return;
        }
        if (!response?.ok) {
          const code = response?.error ?? "SHOT_REQUEST_FAILED";
          const errorMessage =
            ROOM_ERROR_MESSAGES[code] ??
            "서버가 발사 요청을 처리하지 못했습니다. 다시 시도해 주세요.";
          reject(new RoomShotRejectedError(code, errorMessage));
          return;
        }
        resolve(response);
      }
    );
  });
}

export function onRoomGameState(listener: (state: RoomGameSnapshot) => void): () => void {
  const activeSocket = connectNetwork();
  activeSocket.on("room:game-state", listener);
  return () => activeSocket.off("room:game-state", listener);
}

export function onRoomShotSound(
  listener: (event: { matchId: string; revision: number; speed: number }) => void
): () => void {
  const activeSocket = connectNetwork();
  activeSocket.on("room:shot-sound", listener);
  return () => activeSocket.off("room:shot-sound", listener);
}

export function onRoomImpactSound(
  listener: (event: {
    matchId: string; revision: number; sequence: number; kind: "glass" | "cushion"; speed: number;
  }) => void
): () => void {
  const activeSocket = connectNetwork();
  activeSocket.on("room:impact-sound", listener);
  return () => activeSocket.off("room:impact-sound", listener);
}

export function getLatestRoomGameState(roomCode: string, matchId: string): RoomGameSnapshot | undefined {
  const state = latestRoomGameState;
  return socket?.connected && state?.roomCode === roomCode && state.matchId === matchId ? state : undefined;
}

export function onNetworkStatus(listener: (connected: boolean) => void): () => void {
  const activeSocket = connectNetwork();
  const onConnect = () => listener(true);
  const onDisconnect = () => listener(false);
  activeSocket.on("connect", onConnect);
  activeSocket.on("disconnect", onDisconnect);
  listener(activeSocket.connected);
  return () => {
    activeSocket.off("connect", onConnect);
    activeSocket.off("disconnect", onDisconnect);
  };
}

export function onRoomGameStarted(listener: (state: GameStartState) => void): () => void {
  const activeSocket = connectNetwork();
  activeSocket.on("room:game-started", listener);
  return () => activeSocket.off("room:game-started", listener);
}

export function onRoomUpdated(listener: (room: CreatedRoom) => void): () => void {
  const activeSocket = connectNetwork();
  activeSocket.on("room:updated", listener);
  return () => activeSocket.off("room:updated", listener);
}

export function onRoomClosed(listener: (code: string) => void): () => void {
  const activeSocket = connectNetwork();
  const handler = (event: { code: string }) => {
    clearRoomSession(event.code);
    if (lastRoomResume?.room.code === event.code) {
      lastRoomResume = undefined;
    }
    listener(event.code);
  };
  activeSocket.on("room:closed", handler);
  return () => activeSocket.off("room:closed", handler);
}

export function onRoomResumed(
  listener: (event: RoomResumeEvent) => void,
  replayLatest = true
): () => void {
  roomResumeListeners.add(listener);
  if (replayLatest && lastRoomResume) {
    const resumedRoom = lastRoomResume;
    queueMicrotask(() => {
      if (roomResumeListeners.has(listener)) {
        listener(resumedRoom);
      }
    });
  }
  return () => roomResumeListeners.delete(listener);
}

export function disconnectNetwork(): void {
  socket?.disconnect();
  socket = undefined;
  latestRoomGameState = undefined;
}
