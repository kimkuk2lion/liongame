import type { Scene } from "phaser";
import { paintObstacle } from "./obstacleArt";
import { GAME_HEIGHT, GAME_WIDTH } from "../constants";
import { DEFAULT_MAP_ID, maps, POCKET_DIAMETER, tableBounds, type MapId } from "./maps";

export const classicTable = tableBounds;
export const classicTableFrame = {
  left: 3, right: GAME_WIDTH - 3, top: classicTable.top - 15, bottom: classicTable.bottom + 15,
};
export const tableBrassInset = 2;
export const tablePocketDiameter = POCKET_DIAMETER;

function texture(scene: Scene, key: string, w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void) {
  if (!scene.textures.exists(key)) {
    const canvas = scene.textures.createCanvas(key, w, h);
    if (!canvas) throw new Error(`Cannot create table texture ${key}`);
    paint(canvas.context);
    canvas.refresh();
  }
  return key;
}

export function preloadTableMaterials(scene: Scene, key = "table-materials") {
  if (!scene.textures.exists(key)) {
    const suffix = key === "table-materials" ? "" : "?preview";
    scene.load.image(key, `${import.meta.env.BASE_URL}assets/lounge/table-materials.png${suffix}`);
  }
}

export function tableTexture(scene: Scene, mapId: MapId) {
  const { left, right, top, bottom } = classicTable;
  const material = maps[mapId].material;
  return texture(scene, `classic-table-${mapId}`, GAME_WIDTH, GAME_HEIGHT, (ctx) => {
    const w = right - left;
    const h = bottom - top;
    const frame = classicTableFrame;
    const materialKey = scene.textures.exists("table-materials") ? "table-materials" : "map-preview-materials";
    const source = scene.textures.get(materialKey).getSourceImage() as HTMLImageElement;
    const half = source.width / 2;
    ctx.fillStyle = "#090e17";
    ctx.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);
    ctx.drawImage(source, half + 8, 0, half - 8, source.height,
      frame.left, frame.top, frame.right - frame.left, frame.bottom - frame.top);
    ctx.fillStyle = material.wood;
    ctx.fillRect(frame.left, frame.top, frame.right - frame.left, frame.bottom - frame.top);
    ctx.strokeStyle = "#af8553";
    ctx.strokeRect(frame.left + tableBrassInset + 0.5, top - 13.5,
      frame.right - frame.left - tableBrassInset * 2 - 1, h + 27);
    ctx.strokeStyle = material.trim;
    ctx.strokeRect(9.5, top - 9.5, GAME_WIDTH - 19, h + 19);
    ctx.fillStyle = material.rail;
    ctx.fillRect(left - 8, top - 8, w + 16, h + 16);
    ctx.strokeStyle = "#5f6c77";
    ctx.strokeRect(left - 7.5, top - 7.5, w + 15, h + 15);
    ctx.drawImage(source, 0, 0, half - 8, source.height, left, top, w, h);
    ctx.fillStyle = material.felt;
    ctx.fillRect(left, top, w, h);
    const light = ctx.createRadialGradient(242, 360, 22, 340, 690, 760);
    light.addColorStop(0, material.light);
    light.addColorStop(1, "#040810ab");
    ctx.fillStyle = light;
    ctx.fillRect(left, top, w, h);
    const edges = [
      [left, top, 13, h, left, top, left + 13, top],
      [right - 13, top, 13, h, right, top, right - 13, top],
      [left, top, w, 14, left, top, left, top + 14],
      [left, bottom - 14, w, 14, left, bottom, left, bottom - 14],
    ];
    for (const [x, y, width, height, sx, sy, ex, ey] of edges) {
      const shade = ctx.createLinearGradient(sx, sy, ex, ey);
      shade.addColorStop(0, "#000b");
      shade.addColorStop(1, "#0000");
      ctx.fillStyle = shade;
      ctx.fillRect(x, y, width, height);
    }
    ctx.strokeStyle = "#8194a361";
    ctx.strokeRect(left + 0.5, top + 0.5, w - 1, h - 1);
    ctx.fillStyle = "#bd935f";
    for (const y of [280, 540, 800, 1060]) {
      for (const x of [8, GAME_WIDTH - 8]) {
        ctx.beginPath();
        ctx.moveTo(x, y - 3);
        ctx.lineTo(x + 2, y);
        ctx.lineTo(x, y + 3);
        ctx.lineTo(x - 2, y);
        ctx.fill();
      }
    }
    const lion = scene.textures.get("lounge-lion").getSourceImage() as CanvasImageSource;
    for (const obstacle of maps[mapId].obstacles) paintObstacle(ctx, obstacle, lion);
  });
}

export function addClassicTable(scene: Scene, mapId: MapId = DEFAULT_MAP_ID) {
  const { top, bottom } = classicTable;
  const key = tableTexture(scene, mapId);
  scene.add.image(0, 0, key).setOrigin(0).setDepth(-100);
  scene.add.image(GAME_WIDTH / 2, (top + bottom) / 2, "lounge-lion")
    .setDisplaySize(258, 258).setAlpha(0.12).setDepth(-96);
}

export function drawMapPreview(scene: Scene, mapId: MapId, canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const { left, right, top, bottom } = classicTableFrame;
  ctx.setTransform(canvas.width / (right - left), 0, 0, canvas.height / (bottom - top), 0, 0);
  ctx.translate(-left, -top);
  ctx.drawImage(scene.textures.get(tableTexture(scene, mapId)).getSourceImage() as CanvasImageSource, 0, 0);
  ctx.globalAlpha = 0.12;
  ctx.drawImage(scene.textures.get("lounge-lion").getSourceImage() as CanvasImageSource,
    GAME_WIDTH / 2 - 129, (classicTable.top + classicTable.bottom) / 2 - 129, 258, 258);
  ctx.globalAlpha = 1;
  const size = tablePocketDiameter * 128 / 60;
  for (const { x, y } of maps[mapId].holes) {
    ctx.drawImage(scene.textures.get(pocketTexture(scene, false)).getSourceImage() as CanvasImageSource,
      x - size / 2, y - size / 2, size, size);
  }
}

export function pocketTexture(scene: Scene, active: boolean) {
  return texture(scene, active ? "pocket-target" : "pocket-brass", 128, 128, (ctx) => {
    const gold = ctx.createLinearGradient(25, 20, 100, 108);
    gold.addColorStop(0, active ? "#fff0b6" : "#b39772");
    gold.addColorStop(0.48, "#59391d");
    gold.addColorStop(0.75, active ? "#e0af62" : "#91734f");
    gold.addColorStop(1, "#301d15");
    if (active) {
      const glow = ctx.createRadialGradient(64, 64, 33, 64, 64, 62);
      glow.addColorStop(0, "#efb75a80");
      glow.addColorStop(1, "#efb75a00");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, 128, 128);
    }
    for (const [r, fill] of [[40, "#20150f"], [36, gold], [30, "#010309"]] as const) {
      ctx.beginPath();
      ctx.arc(64, 64, r, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
    }
    const depth = ctx.createRadialGradient(68, 55, 3, 64, 64, 30);
    depth.addColorStop(0, "#050710");
    depth.addColorStop(0.74, "#080c15");
    depth.addColorStop(1, "#32303a");
    ctx.beginPath();
    ctx.arc(64, 64, 28, 0, Math.PI * 2);
    ctx.fillStyle = depth;
    ctx.fill();
  });
}

export function tableGlass(scene: Scene, color: number, lion = false) {
  return texture(scene, lion ? "table-glass-lion" : `table-glass-${color}`, 128, 128, (ctx) => {
    const base = lion ? "#bc7527" : `#${color.toString(16).padStart(6, "0")}`;
    const gradient = ctx.createRadialGradient(47, 36, 6, 65, 62, 76);
    gradient.addColorStop(0, "#f1eeff");
    gradient.addColorStop(0.25, base);
    gradient.addColorStop(0.58, base);
    gradient.addColorStop(1, "#0b1121");
    ctx.beginPath();
    ctx.arc(64, 64, 63, 0, Math.PI * 2);
    ctx.fillStyle = gradient;
    ctx.fill();
    ctx.save();
    ctx.clip();
    const rim = ctx.createRadialGradient(88, 94, 1, 88, 94, 37);
    rim.addColorStop(0, lion ? "#ffe2a3ba" : "#d9edffa0");
    rim.addColorStop(1, "#ffffff00");
    ctx.fillStyle = rim;
    ctx.fillRect(0, 0, 128, 128);
    if (lion) {
      const emblem = scene.textures.get("lounge-lion").getSourceImage() as HTMLImageElement;
      ctx.globalAlpha = 0.86;
      ctx.drawImage(emblem, 21, 21, 86, 86);
      ctx.globalAlpha = 1;
    }
    ctx.beginPath();
    ctx.ellipse(40, 29, 20, 8, -0.55, 0, Math.PI * 2);
    ctx.fillStyle = "#fffbd9b0";
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(24, 47, 6, 3, -0.8, 0, Math.PI * 2);
    ctx.fillStyle = "#fbffff95";
    ctx.fill();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(64, 64, 62, 0, Math.PI * 2);
    ctx.lineWidth = 2;
    ctx.strokeStyle = lion ? "#ffd78a" : "#e1edff91";
    ctx.stroke();
  });
}

export function shadowTexture(scene: Scene) {
  return texture(scene, "table-shadow", 64, 32, (ctx) => {
    ctx.scale(1, 0.5);
    const shade = ctx.createRadialGradient(32, 32, 0, 32, 32, 31);
    shade.addColorStop(0, "#000c");
    shade.addColorStop(1, "#0000");
    ctx.fillStyle = shade;
    ctx.fillRect(0, 0, 64, 64);
  });
}
