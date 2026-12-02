import initialState from "./initialState.json";

export type InitialHole = {
  id: number;
  x: number;
  y: number;
};

export const INITIAL_MARBLE_Y = initialState.marbleY;

export function createInitialHoles(gameWidth: number): InitialHole[] {
  return initialState.holes.map(({ id, xOffsetThirds, y }) => ({
    id,
    x: gameWidth / 2 + (gameWidth / 3) * xOffsetThirds,
    y,
  }));
}

export function createInitialMarblePosition(
  id: number,
  marbleCount: number,
  gameWidth: number
): { x: number; y: number } {
  return {
    x: gameWidth / 2 + (id - (marbleCount - 1) / 2) * initialState.marbleSpacing,
    y: INITIAL_MARBLE_Y,
  };
}
