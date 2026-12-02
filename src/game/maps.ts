import { GAME_HEIGHT, GAME_WIDTH, MARBLE_SIZE } from "../constants";
import { createInitialHoles, createInitialMarblePosition } from "./initialState";
import { obstacleDistance } from "./obstacles";

export const DEFAULT_MAP_ID = "royal-navy";
export const tableBounds = { left: 20, right: GAME_WIDTH - 20, top: 118, bottom: GAME_HEIGHT - 18 };
export const POCKET_DIAMETER = 35;

const holes = (...positions: [number, number][]) => positions.map(([x, y], id) => ({ id, x, y }));
// Center, half-length of the straight spine, and end-cap radius in game units.
export type Obstacle = {
  x: number; y: number; half: number; crossHalf: number; radius: number; angle: number;
  kind: "rail" | "stone"; emblem?: boolean;
};

// Coordinates measured against the felt boundaries in each reference.
function reference(left: number, top: number, right: number, bottom: number) {
  const sx = (tableBounds.right - tableBounds.left) / (right - left);
  const sy = (tableBounds.bottom - tableBounds.top) / (bottom - top);
  const x = (px: number) => tableBounds.left + (px - left) * sx;
  const y = (py: number) => tableBounds.top + (py - top) * sy;
  return {
    rail(ax: number, ay: number, bx: number, by: number, diameter: number): Obstacle {
      const dx = (bx - ax) * sx;
      const dy = (by - ay) * sy;
      return { kind: "rail", x: x((ax + bx) / 2), y: y((ay + by) / 2),
        half: Math.hypot(dx, dy) / 2, crossHalf: 0, radius: diameter * (sx + sy) / 4,
        angle: Math.atan2(dy, dx) };
    },
    block(px: number, py: number, width: number, height: number, emblem = true): Obstacle {
      const radius = 4;
      return { kind: "stone", x: x(px), y: y(py), half: width * sx / 2 - radius,
        crossHalf: height * sy / 2 - radius, radius, angle: 0, emblem };
    },
  };
}
const navy = reference(34, 253, 907, 1653);
const emerald = reference(49, 253, 892, 1650);
const crimson = reference(36, 251, 905, 1641);

export const maps = {
  "royal-navy": {
    name: "Royal Navy", koreanName: "로열 네이비", description: "중앙 코스에서 좌우 포켓으로 이어지는 기본 테이블",
    material: { wood: "#170d09a0", trim: "#533925", rail: "#263b50", felt: "#07122560", light: "#7898b538" },
    holes: createInitialHoles(GAME_WIDTH),
    obstacles: [
      navy.rail(239, 433, 319, 372, 18), navy.rail(622, 372, 702, 433, 18),
      navy.rail(164, 702, 164, 799, 18), navy.rail(777, 702, 777, 799, 18),
      navy.rail(254, 1071, 331, 1136, 18), navy.rail(610, 1136, 687, 1071, 18),
      navy.block(470.5, 454, 146, 40), navy.block(280, 758, 56, 56), navy.block(661, 758, 56, 56),
      navy.block(221.5, 1221, 132, 40), navy.block(719.5, 1221, 132, 40),
    ],
  },
  "emerald-club": {
    name: "Emerald Club", koreanName: "에메랄드 클럽", description: "세 줄의 좌우 대칭 포켓을 잇는 마호가니 테이블",
    material: { wood: "#39160f9e", trim: "#68352b", rail: "#25453a", felt: "#063421bb", light: "#6fac813c" },
    holes: holes([200, 1090], [520, 1090], [180, 650], [540, 650], [240, 230], [480, 230]),
    obstacles: [
      emerald.rail(410, 502, 531, 502, 20), emerald.rail(260, 702, 342, 622, 21),
      emerald.rail(599, 622, 681, 702, 21), emerald.rail(150, 1005, 150, 1108, 21),
      emerald.rail(791, 1005, 791, 1108, 21), emerald.rail(410, 1162, 531, 1162, 20),
      emerald.rail(264, 1206, 345, 1287, 21), emerald.rail(596, 1287, 677, 1206, 21),
      emerald.block(199, 545, 64, 63), emerald.block(742, 545, 64, 63),
      emerald.block(283, 1061, 64, 63), emerald.block(658, 1061, 64, 63),
    ],
  },
  "crimson-lounge": {
    name: "Crimson Lounge", koreanName: "크림슨 라운지", description: "좌우를 번갈아 오르는 지그재그 코스와 블랙 우드",
    material: { wood: "#0b090ef0", trim: "#44332e", rail: "#482734", felt: "#471122bc", light: "#bb758144" },
    holes: holes([135, 1090], [510, 910], [185, 730], [560, 550], [170, 365], [525, 190]),
    obstacles: [
      crimson.rail(343, 408, 474, 408, 22), crimson.rail(630, 640, 719, 550, 22),
      crimson.rail(189, 691, 189, 801, 22), crimson.rail(163, 1059, 237, 1133, 22),
      crimson.rail(377, 1179, 508, 1179, 22), crimson.rail(728, 1231, 728, 1340, 22),
      crimson.block(408, 590, 53, 51, false), crimson.block(755, 917, 54, 51, false),
      crimson.block(453, 1302, 53, 51, false),
    ],
  },
};

export type MapId = keyof typeof maps;
export function isMapId(value: unknown): value is MapId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(maps, value);
}

export function hasMapHoles(mapId: MapId, values: readonly { id: number; x: number; y: number }[]) {
  return values.length === 6 && maps[mapId].holes.every(({ id, x, y }, index) =>
    values[index]?.id === id && values[index].x === x && values[index].y === y);
}

const clearance = (POCKET_DIAMETER + MARBLE_SIZE) / 2;
const starts = Array.from({ length: 4 }, (_, index) => createInitialMarblePosition(index, 4, GAME_WIDTH));
for (const [id, map] of Object.entries(maps)) {
  if (map.holes.length !== 6 || map.holes.some((hole, index) =>
    hole.id !== index || !Number.isFinite(hole.x) || !Number.isFinite(hole.y) ||
    hole.x < tableBounds.left + clearance || hole.x > tableBounds.right - clearance ||
    hole.y < tableBounds.top + MARBLE_SIZE / 2 ||
    hole.y > tableBounds.bottom - clearance ||
    map.holes.slice(0, index).some(({ x, y }) => Math.hypot(hole.x - x, hole.y - y) < 2 * clearance) ||
    starts.some(({ x, y }) => Math.hypot(hole.x - x, hole.y - y) < clearance)
  )) throw new Error(`Invalid pocket geometry for ${id}`);
  for (const obstacle of map.obstacles) {
    const c = Math.abs(Math.cos(obstacle.angle));
    const s = Math.abs(Math.sin(obstacle.angle));
    const width = obstacle.radius + c * obstacle.half + s * obstacle.crossHalf;
    const height = obstacle.radius + s * obstacle.half + c * obstacle.crossHalf;
    if (obstacle.x - width < tableBounds.left + MARBLE_SIZE ||
        obstacle.x + width > tableBounds.right - MARBLE_SIZE ||
        obstacle.y - height < tableBounds.top + MARBLE_SIZE ||
        obstacle.y + height > tableBounds.bottom - MARBLE_SIZE ||
        [...map.holes, ...starts].some(({ x, y }) => obstacleDistance(obstacle, x, y) < clearance)) {
      throw new Error(`Invalid obstacle clearance for ${id} at ${obstacle.x}, ${obstacle.y}`);
    }
  }
}
