import { GAME_HEIGHT, GAME_WIDTH, MARBLE_SIZE, MOVE_RANDOM } from "./constants";
import {
  createInitialMarblePosition,
  INITIAL_MARBLE_Y,
} from "./game/initialState";
import { DEFAULT_MAP_ID, maps, POCKET_DIAMETER, type MapId } from "./game/maps";
import { obstacleContact } from "./game/obstacles";

type Hole = {
  id: number;
  x: number;
  y: number;
};

type Marble = {
  id: number;
  playerId?: string;
  x: number;
  y: number;
  lion: boolean;
  hole: number;
  alive: boolean;
  inHole: boolean;
};

export type PlayerMatchStats = {
  shots: number;
  holes: number;
  bonuses: number;
  eliminations: number;
  becameLion: boolean;
};

export function createMatchStats(count: number): PlayerMatchStats[] {
  return Array.from({ length: count }, () => ({
    shots: 0, holes: 0, bonuses: 0, eliminations: 0, becameLion: false,
  }));
}

type RenderArgs = {
  stats: readonly PlayerMatchStats[];
  turn: number;
  marbles: Marble[];
  holes: Hole[];
  state: State;
  bonusStatus: BonusStatus;
  eatenMarbles: {
    eaterId: number;
    eatenId: number;
    eaterX: number;
    eaterY: number;
    eatenX: number;
    eatenY: number;
  }[];
};

type RenderFunction = (args: RenderArgs) => void;
export type State = "wait_move" | "moving";
type BonusStatus = "none" | "earned" | "ready";
export type InitialHoleState = Hole;
export type InitialMarbleState = Marble & {
  velocityX: number;
  velocityY: number;
};
export type SystemInitialState = {
  stats?: readonly PlayerMatchStats[];
  turn: number;
  marbles: InitialMarbleState[];
  holes: InitialHoleState[];
  bonusStatus: BonusStatus;
  bonusShot: {
    cushionSinceLastHit: boolean;
    bonusReserved: boolean;
    bonusShotReady: boolean;
    bonusShotUsed: boolean;
  };
};
export type SystemSnapshot = SystemInitialState & { state: State; stats: readonly PlayerMatchStats[] };
export type MoveCallbacks = {
  onLaunch?: (speed: number) => void;
  onImpact?: (kind: "glass" | "cushion", speed: number) => void;
  onSnapshot?: (snapshot: SystemSnapshot) => void;
  onComplete?: (snapshot: SystemSnapshot) => void;
  onError?: (error: unknown) => void;
};
export type LaunchVelocity = { x: number; y: number; speed: number };
type BoardBounds = {
  left: number;
  right: number;
  top: number;
  bottom: number;
};

const MARBLE_RADIUS = MARBLE_SIZE / 2;
const HOLE_RADIUS = POCKET_DIAMETER / 2;
export const PHYSICS_HZ = 120;
export const NETWORK_SNAPSHOT_HZ = 20;
const PHYSICS_STEP = 1 / PHYSICS_HZ;
const PHYSICS_INTERVAL = 8;
const FRICTION = 900;
const RESTITUTION = 0.82;
export const MAX_LAUNCH_SPEED = 1800;
const STOP_SPEED = 10;
const MAX_SIMULATION_STEPS = 720;
const NETWORK_SNAPSHOT_STEP_INTERVAL = Math.round(PHYSICS_HZ / NETWORK_SNAPSHOT_HZ);

export class System {
  private readonly stats: PlayerMatchStats[];
  private turn: number = 0;
  private marbles: Marble[];
  private holes: Hole[];
  private state: State = "wait_move";
  private eatenMarbles: RenderArgs["eatenMarbles"] = [];
  private cushionSinceLastHit = false;
  private bonusReserved = false;
  private bonusShotReady = false;
  private bonusShotUsed = false;
  private bonusStatus: BonusStatus = "none";
  private simulationTimer?: ReturnType<typeof setTimeout>;
  private simulationId = 0;
  debugInfo: string;

  constructor(
    private marbleCount: number,
    private renderFunction: RenderFunction,
    private boardBounds: BoardBounds,
    initialState?: SystemInitialState,
    private readonly mapId?: MapId
  ) {
    this.stats = initialState?.stats?.map((row) => ({ ...row })) ?? createMatchStats(this.marbleCount);
    this.holes = (initialState?.holes ?? maps[mapId ?? DEFAULT_MAP_ID].holes).map((hole) => ({ ...hole }));
    if (initialState) {
      this.turn = initialState.turn;
      this.bonusStatus = initialState.bonusStatus;
      this.cushionSinceLastHit = initialState.bonusShot.cushionSinceLastHit;
      this.bonusReserved = initialState.bonusShot.bonusReserved;
      this.bonusShotReady = initialState.bonusShot.bonusShotReady;
      this.bonusShotUsed = initialState.bonusShot.bonusShotUsed;
      this.marbles = initialState.marbles.map(
        ({ id, playerId, x, y, lion, hole, alive, inHole }) => ({
          id,
          playerId,
          x,
          y,
          lion,
          hole,
          alive,
          inHole,
        })
      );
    } else {
      this.marbles = [];
      for (let i = 0; i < marbleCount; i += 1) {
        const position = createInitialMarblePosition(i, marbleCount, GAME_WIDTH);
        this.marbles.push({
          id: i,
          hole: 0,
          lion: false,
          x: position.x,
          y: INITIAL_MARBLE_Y,
          alive: true,
          inHole: false,
        });
      }
    }
    this.debugInfo = `r:${MOVE_RANDOM}`;
  }

  moveMarble(x: number, y: number, callbacks?: MoveCallbacks) {
    x = clamp(x, 10, GAME_WIDTH - 10);
    y = clamp(y, 10, GAME_HEIGHT - 10);
    if (this.state !== "wait_move") {
      throw Error("not wait_move");
    }
    const marble = this.marbles[this.turn];
    const velocityX = new Array<number>(this.marbleCount).fill(0);
    const velocityY = new Array<number>(this.marbleCount).fill(0);
    const launchX = x - marble.x;
    const launchY = y - marble.y;
    const launchDistance = Math.hypot(launchX, launchY);
    if (launchDistance === 0) {
      return;
    }
    this.stats[marble.id].shots += 1;
    const isBonusShot = this.bonusShotReady;
    if (isBonusShot) {
      this.bonusShotReady = false;
      this.bonusShotUsed = true;
      this.bonusStatus = "none";
    }
    this.cushionSinceLastHit = false;
    marble.inHole = false;
    this.state = "moving";
    const initialVelocity = calculateLaunchVelocity(marble.x, marble.y, x, y);
    velocityX[marble.id] = initialVelocity.x;
    velocityY[marble.id] = initialVelocity.y;
    callbacks?.onLaunch?.(initialVelocity.speed);

    const simulationId = ++this.simulationId;
    let steps = 0;
    const simulate = () => {
      if (simulationId !== this.simulationId) {
        return;
      }
      this.simulationTimer = undefined;
      try {
        steps += 1;
        const moving = this.marbles.map((ball) => {
          if (!ball.alive || ball.inHole) {
            velocityX[ball.id] = 0;
            velocityY[ball.id] = 0;
            return false;
          }
          return Math.hypot(velocityX[ball.id], velocityY[ball.id]) >= STOP_SPEED;
        });

        for (const ball of this.marbles) {
          if (!moving[ball.id]) {
            continue;
          }
          const previous = { x: ball.x, y: ball.y };
          ball.x += velocityX[ball.id] * PHYSICS_STEP;
          ball.y += velocityY[ball.id] * PHYSICS_STEP;

          this.resolveObstacle(ball, previous, velocityX, velocityY, callbacks?.onImpact);
          const beforeX = velocityX[ball.id];
          const beforeY = velocityY[ball.id];
          this.checkWallCollision(ball, velocityX, velocityY);
          if (callbacks?.onImpact) {
            const impact = Math.hypot(
              beforeX === velocityX[ball.id] ? 0 : beforeX,
              beforeY === velocityY[ball.id] ? 0 : beforeY
            );
            if (impact > 0) callbacks.onImpact("cushion", impact);
          }
          if (this.checkHoleCollision(ball)) {
            velocityX[ball.id] = 0;
            velocityY[ball.id] = 0;
          }
        }

        for (let i = 0; i < this.marbles.length; i += 1) {
          const first = this.marbles[i];
          if (!first.alive || first.inHole) {
            continue;
          }
          for (let j = i + 1; j < this.marbles.length; j += 1) {
            const second = this.marbles[j];
            if (!second.alive || second.inHole) {
              continue;
            }
            this.resolveMarbleCollision(first, second, marble, velocityX, velocityY, callbacks?.onImpact);
            if (first.alive) this.resolveObstacle(first, first, velocityX, velocityY, callbacks?.onImpact);
            if (second.alive) this.resolveObstacle(second, second, velocityX, velocityY, callbacks?.onImpact);
          }
        }

        let anyMoving = false;
        for (const ball of this.marbles) {
          if (!ball.alive || ball.inHole) {
            velocityX[ball.id] = 0;
            velocityY[ball.id] = 0;
            continue;
          }
          const speed = Math.hypot(velocityX[ball.id], velocityY[ball.id]);
          if (speed > 0) {
            const reducedSpeed = Math.max(0, speed - FRICTION * PHYSICS_STEP);
            const scale = reducedSpeed / speed;
            velocityX[ball.id] *= scale;
            velocityY[ball.id] *= scale;
          }
          if (Math.hypot(velocityX[ball.id], velocityY[ball.id]) < STOP_SPEED) {
            velocityX[ball.id] = 0;
            velocityY[ball.id] = 0;
          } else {
            anyMoving = true;
          }
        }

        if (anyMoving && steps < MAX_SIMULATION_STEPS) {
          this.render();
          if (steps % NETWORK_SNAPSHOT_STEP_INTERVAL === 0) {
            callbacks?.onSnapshot?.(this.snapshot(velocityX, velocityY));
          }
          this.simulationTimer = setTimeout(simulate, PHYSICS_INTERVAL);
          return;
        }

        velocityX.fill(0);
        velocityY.fill(0);
        this.state = "wait_move";
        const survivors = this.marbles.filter((ball) => ball.alive);
        if (survivors.length <= 1) {
          this.bonusReserved = false;
          this.bonusShotReady = false;
          this.bonusStatus = "none";
          this.cushionSinceLastHit = false;
          if (survivors.length === 1) {
            this.turn = survivors[0].id;
          }
        } else if (this.bonusReserved && marble.alive && !isBonusShot) {
          this.bonusReserved = false;
          this.bonusShotReady = true;
          this.bonusStatus = "ready";
        } else {
          this.nextTurn();
          this.resetBonusState();
        }
        this.render();
        callbacks?.onComplete?.(this.snapshot());
      } catch (error) {
        this.simulationTimer = undefined;
        this.state = "wait_move";
        velocityX.fill(0);
        velocityY.fill(0);
        if (callbacks?.onError) {
          callbacks.onError(error);
          return;
        }
        throw error;
      }
    };
    simulate();
  }

  cancelSimulation() {
    this.simulationId += 1;
    if (this.simulationTimer !== undefined) {
      clearTimeout(this.simulationTimer);
      this.simulationTimer = undefined;
    }
    this.state = "wait_move";
  }

  private snapshot(velocityX?: number[], velocityY?: number[]): SystemSnapshot {
    return {
      stats: this.stats.map((row) => ({ ...row })),
      turn: this.turn,
      marbles: this.marbles.map((marble) => ({
        ...marble,
        velocityX: velocityX?.[marble.id] ?? 0,
        velocityY: velocityY?.[marble.id] ?? 0,
      })),
      holes: this.holes.map((hole) => ({ ...hole })),
      bonusStatus: this.bonusStatus,
      bonusShot: {
        cushionSinceLastHit: this.cushionSinceLastHit,
        bonusReserved: this.bonusReserved,
        bonusShotReady: this.bonusShotReady,
        bonusShotUsed: this.bonusShotUsed,
      },
      state: this.state,
    };
  }

  private nextTurn() {
    this.turn += 1;
    if (this.turn === this.marbleCount) {
      this.turn = 0;
    }
    const turnMarble = this.marbles[this.turn];
    if (!turnMarble.alive) {
      this.nextTurn();
    }
  }

  private resetBonusState() {
    this.cushionSinceLastHit = false;
    this.bonusReserved = false;
    this.bonusShotReady = false;
    this.bonusShotUsed = false;
    this.bonusStatus = "none";
  }

  private resolveObstacle(
    marble: Marble, previous: { x: number; y: number }, vx: number[], vy: number[], onImpact?: MoveCallbacks["onImpact"]
  ) {
    if (!this.mapId) return;
    let contact: ReturnType<typeof obstacleContact>;
    for (const obstacle of maps[this.mapId].obstacles) {
      const hit = obstacleContact(obstacle, previous, marble, MARBLE_RADIUS);
      if (hit && (!contact || hit.time < contact.time)) contact = hit;
    }
    if (!contact) return;
    const { nx, ny } = contact;
    marble.x = contact.x + nx * 1e-6;
    marble.y = contact.y + ny * 1e-6;
    const alongNormal = vx[marble.id] * nx + vy[marble.id] * ny;
    if (alongNormal >= 0) return;
    vx[marble.id] -= (1 + RESTITUTION) * alongNormal * nx;
    vy[marble.id] -= (1 + RESTITUTION) * alongNormal * ny;
    // Reuse the impact sound. Only the outer-wall check grants cushion bonus eligibility.
    onImpact?.("cushion", -alongNormal);
  }

  private checkWallCollision(marble: Marble, velocityX: number[], velocityY: number[]) {
    const { left, right, top, bottom } = this.boardBounds;
    const minX = left + MARBLE_RADIUS;
    const maxX = right - MARBLE_RADIUS;
    const minY = top + MARBLE_RADIUS;
    const maxY = bottom - MARBLE_RADIUS;
    let reflected = false;

    if (marble.x < minX) {
      if (velocityX[marble.id] < 0) {
        velocityX[marble.id] = -velocityX[marble.id] * RESTITUTION;
        reflected = true;
      }
      marble.x = minX;
    } else if (marble.x > maxX) {
      if (velocityX[marble.id] > 0) {
        velocityX[marble.id] = -velocityX[marble.id] * RESTITUTION;
        reflected = true;
      }
      marble.x = maxX;
    }
    if (marble.y < minY) {
      if (velocityY[marble.id] < 0) {
        velocityY[marble.id] = -velocityY[marble.id] * RESTITUTION;
        reflected = true;
      }
      marble.y = minY;
    } else if (marble.y > maxY) {
      if (velocityY[marble.id] > 0) {
        velocityY[marble.id] = -velocityY[marble.id] * RESTITUTION;
        reflected = true;
      }
      marble.y = maxY;
    }

    if (reflected) {
      if (marble.id === this.turn && !this.bonusShotUsed) {
        this.cushionSinceLastHit = true;
      }
    }
  }

  private checkHoleCollision(marble: Marble): boolean {
    if (!marble.lion) {
      const targetHole = this.holes[marble.hole];

      if (collision(targetHole.x, targetHole.y, marble.x, marble.y, HOLE_RADIUS, MARBLE_RADIUS)) {
        this.nextHole(marble);
        return true;
      }
    }

    return false;
  }

  private resolveMarbleCollision(
    first: Marble,
    second: Marble,
    activeMarble: Marble,
    velocityX: number[],
    velocityY: number[],
    onImpact?: MoveCallbacks["onImpact"]
  ) {
    let dx = second.x - first.x;
    let dy = second.y - first.y;
    let distance = Math.hypot(dx, dy);
    const minDistance = MARBLE_RADIUS * 2;
    if (distance >= minDistance) {
      return;
    }

    if (distance === 0) {
      const relativeX = velocityX[second.id] - velocityX[first.id];
      const relativeY = velocityY[second.id] - velocityY[first.id];
      distance = Math.hypot(relativeX, relativeY) || 1;
      dx = relativeX || 1;
      dy = relativeY;
    }
    const normalX = dx / distance;
    const normalY = dy / distance;
    const relativeVelocity =
      (velocityX[second.id] - velocityX[first.id]) * normalX +
      (velocityY[second.id] - velocityY[first.id]) * normalY;
    const activeMarbleHit =
      relativeVelocity < 0 &&
      ((first.id === activeMarble.id && second.id !== activeMarble.id) ||
        (second.id === activeMarble.id && first.id !== activeMarble.id));
    if (activeMarbleHit) {
      if (this.cushionSinceLastHit && !this.bonusShotUsed && !this.bonusReserved) {
        this.bonusReserved = true;
        this.bonusStatus = "earned";
        this.stats[activeMarble.id].bonuses += 1;
      }
      this.cushionSinceLastHit = false;
    }

    if (first.id === activeMarble.id && first.lion) {
      this.stats[first.id].eliminations += 1;
      this.eatenMarbles.push({
        eaterId: first.id,
        eatenId: second.id,
        eaterX: first.x,
        eaterY: first.y,
        eatenX: second.x,
        eatenY: second.y,
      });
      second.alive = false;
      second.inHole = false;
      velocityX[second.id] = 0;
      velocityY[second.id] = 0;
      velocityX[first.id] = 0;
      velocityY[first.id] = 0;
      return;
    }
    if (second.id === activeMarble.id && second.lion) {
      this.stats[second.id].eliminations += 1;
      this.eatenMarbles.push({
        eaterId: second.id,
        eatenId: first.id,
        eaterX: second.x,
        eaterY: second.y,
        eatenX: first.x,
        eatenY: first.y,
      });
      first.alive = false;
      first.inHole = false;
      velocityX[first.id] = 0;
      velocityY[first.id] = 0;
      velocityX[second.id] = 0;
      velocityY[second.id] = 0;
      return;
    }
    if (first.id === activeMarble.id && second.lion) {
      this.stats[second.id].eliminations += 1;
      first.alive = false;
      first.inHole = false;
      velocityX[first.id] = 0;
      velocityY[first.id] = 0;
      return;
    }
    if (second.id === activeMarble.id && first.lion) {
      this.stats[first.id].eliminations += 1;
      second.alive = false;
      second.inHole = false;
      velocityX[second.id] = 0;
      velocityY[second.id] = 0;
      return;
    }

    const overlap = minDistance - distance;
    first.x -= (normalX * overlap) / 2;
    first.y -= (normalY * overlap) / 2;
    second.x += (normalX * overlap) / 2;
    second.y += (normalY * overlap) / 2;

    if (relativeVelocity < 0) {
      const impulse = (-(1 + RESTITUTION) * relativeVelocity) / 2;
      velocityX[first.id] -= impulse * normalX;
      velocityY[first.id] -= impulse * normalY;
      velocityX[second.id] += impulse * normalX;
      velocityY[second.id] += impulse * normalY;
      onImpact?.("glass", -relativeVelocity);
    }
  }

  private nextHole(marble: Marble) {
    const targetHole = this.holes[marble.hole];
    marble.inHole = true;
    marble.x = targetHole.x;
    marble.y = targetHole.y;
    marble.hole += 1;
    this.stats[marble.id].holes += 1;
    if (marble.hole === this.holes.length) {
      marble.lion = true;
      this.stats[marble.id].becameLion = true;
    }
  }

  render() {
    this.renderFunction({
      turn: this.turn,
      holes: this.holes,
      marbles: this.marbles,
      state: this.state,
      bonusStatus: this.bonusStatus,
      eatenMarbles: this.eatenMarbles,
      stats: this.stats,
    });
    this.eatenMarbles = [];
  }
}

function collision(x1: number, y1: number, x2: number, y2: number, d1: number, d2: number) {
  const distance = Math.sqrt(Math.pow(x1 - x2, 2) + Math.pow(y1 - y2, 2));
  return distance <= d1 + d2;
}

function clamp(v: number, min: number, max: number) {
  if (v < min) {
    return min;
  }
  if (v > max) {
    return max;
  }
  return v;
}

export function calculateLaunchVelocity(
  startX: number,
  startY: number,
  targetX: number,
  targetY: number
): LaunchVelocity {
  const launchX = clamp(targetX, 10, GAME_WIDTH - 10) - startX;
  const launchY = clamp(targetY, 10, GAME_HEIGHT - 10) - startY;
  const launchDistance = Math.hypot(launchX, launchY);
  if (launchDistance === 0) {
    return { x: 0, y: 0, speed: 0 };
  }
  const speed = Math.min(launchDistance * 4, MAX_LAUNCH_SPEED);
  return {
    x: (launchX / launchDistance) * speed,
    y: (launchY / launchDistance) * speed,
    speed,
  };
}
