import { GAME_HEIGHT, GAME_WIDTH } from "../constants";
import { Game as MainGame } from "./scenes/Game";
import { OnlineLobby } from "./scenes/OnlineLobby";
import { Start as StartScene } from "./scenes/Start";
import { AUTO, Game, Scale, Types } from "phaser";
import type { GameStartState } from "../network/socket";
import type { GameRendererTestApi } from "./devTestHarness";

// Find out more information about the Game Config at:
// https://docs.phaser.io/api-documentation/typedef/types-core#gameconfig
const config: Types.Core.GameConfig = {
  type: AUTO,
  width: GAME_WIDTH,
  height: GAME_HEIGHT,
  parent: "game-container",
  backgroundColor: "#ffffdd",
  scale: {
    mode: Scale.FIT,
    autoCenter: Scale.CENTER_BOTH,
  },
  scene: [StartScene, OnlineLobby, MainGame],
};

const StartGame = (parent: string) => {
  return new Game({ ...config, parent });
};

function exposeDevTestHarness(game: Game) {
  if (!import.meta.env.DEV) {
    return;
  }

  window.__lionGameTestHarness = {
    launchOnlineGame(state: GameStartState, playerId?: string) {
      game.scene.stop("Start");
      game.scene.start("Game", {
        startImmediately: true,
        online: true,
        playerId:
          playerId ??
          state.players.find((player) => player.marbleId === 0)?.playerId ??
          "",
        gameState: state,
      });
    },
    attachRenderer(renderer?: GameRendererTestApi) {
      this.renderer = renderer;
    },
  };
}

export { exposeDevTestHarness };
export default StartGame;
