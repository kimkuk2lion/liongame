import StartGame from "./game/main";
import { connectNetwork } from "./network/socket";
import { exposeDevTestHarness } from "./game/main";
import { unlockMatchAudio } from "./game/matchAudio";

document.addEventListener("DOMContentLoaded", () => {
  const game = StartGame("game-container");
  exposeDevTestHarness(game);
  document.addEventListener("pointerdown", unlockMatchAudio, { capture: true });
  document.addEventListener("keydown", unlockMatchAudio, { capture: true });
  connectNetwork();
});
