import type { GameStartState } from "../network/socket";

export type RenderedMarbleState = {
  x: number;
  y: number;
  imageAlpha: number;
  imageVisible: boolean;
  texture: string;
  lionVisible: boolean;
  labelAlpha: number;
  shadowVisible: boolean;
  shadowX: number;
  shadowY: number;
  diameter: number;
};

export type GameRendererTestApi = {
  applySnapshot: (snapshot: unknown) => void;
  inspect: () => {
    roomCode: string;
    mapId: string;
    pockets: { x: number; y: number; texture: string }[];
    matchId: string;
    stateRevision: number;
    snapshotSequence: number;
    currentTurn: number;
    simulationInProgress: boolean;
    onlineMarbleId: number;
    turnText: string;
    turnOwnershipText: string;
    onlineNotice: string;
    victoryVisible: boolean;
    victoryText: string;
    victoryContext: string;
    victoryColor: string;
    victoryRestartEnabled: boolean;
    rematchError: string;
    powerVisible: boolean;
    powerRatio: number;
    targetHole: number;
    seatTexts: string[];
    seatNames: string[];
    pocketProgress: string[];
    pocketProgressVisible: boolean;
    layout: {
      hud: { left: number; right: number; bottom: number };
      board: { left: number; right: number; top: number; bottom: number };
      gameViewOffset: number;
    };
    lionProgressVisible: boolean;
    targetMarker?: { x: number; y: number };
    matchStats?: readonly import("../system").PlayerMatchStats[];
    marbles: RenderedMarbleState[];
  };
};

declare global {
  interface Window {
    __lionGameTestHarness?: {
      launchOnlineGame: (state: GameStartState, playerId?: string) => void;
      attachRenderer: (renderer?: GameRendererTestApi) => void;
      renderer?: GameRendererTestApi;
    };
  }
}

export {};
