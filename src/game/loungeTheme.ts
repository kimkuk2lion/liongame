import type { Scene } from "phaser";
import { GAME_HEIGHT, GAME_WIDTH } from "../constants";

export const loungeGold = "#e4c388";
export const loungeIvory = "#f4ead7";
export const loungeDisplayFont = "Georgia, Times New Roman, serif";
export const loungeUiFont = "Malgun Gothic, Apple SD Gothic Neo, Arial, sans-serif";
export const loungeAction = {
  primary: 0x71313b,
  secondary: 0x222d39,
  disabled: 0x333944,
};
export const loungeInputStyle = {
  border: "1px solid #8a704c",
  borderRadius: "8px",
  background: "linear-gradient(#0b121b, #182432)",
  color: loungeIvory,
  boxShadow: "inset 0 2px 6px #0009, 0 1px 0 #e4c38830",
  caretColor: loungeGold,
  colorScheme: "dark",
};

export function preloadLounge(scene: Scene) {
  if (!scene.textures.exists("lounge-room")) {
    scene.load.image("lounge-room", `${import.meta.env.BASE_URL}assets/lounge/room.png`);
    scene.load.image("lounge-lion", `${import.meta.env.BASE_URL}assets/lounge/lion.png`);
  }
}

export function addLoungeBackdrop(scene: Scene, crestY: number, crestSize: number) {
  if (import.meta.env.DEV) {
    Object.assign(window, { __lionLoungeScene: scene });
  }
  scene.add.image(360, 650, "lounge-room").setDisplaySize(GAME_WIDTH, GAME_HEIGHT).setDepth(-4);
  scene.add.rectangle(360, 650, GAME_WIDTH, GAME_HEIGHT, 0x03060d, 0.28).setDepth(-3);
  scene.add.image(360, crestY, "lounge-lion").setDisplaySize(crestSize, crestSize);
}

function canvasTexture(scene: Scene, key: string, width: number, height: number,
  paint: (context: CanvasRenderingContext2D) => void) {
  if (!scene.textures.exists(key)) {
    const texture = scene.textures.createCanvas(key, width, height);
    if (!texture) throw new Error(`Cannot create lounge texture: ${key}`);
    paint(texture.context);
    texture.refresh();
  }
  return key;
}

export function surfaceTexture(scene: Scene, width: number, height: number, color: number, shine = 0) {
  return canvasTexture(scene, `lounge-surface-${width}-${height}-${color}-${shine}`, width, height, (ctx) => {
    const base = `#${color.toString(16).padStart(6, "0")}`;
    ctx.beginPath();
    ctx.roundRect(2, 2, width - 4, height - 5, 13);
    const edge = ctx.createLinearGradient(0, 0, width, height);
    edge.addColorStop(0, shine > 0 ? "#fff1bd" : "#c4a477");
    edge.addColorStop(0.42, "#725538");
    edge.addColorStop(0.66, "#aa8557");
    edge.addColorStop(1, "#3b2b22");
    ctx.fillStyle = edge;
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(4, 4, width - 8, height - 9, 11);
    ctx.fillStyle = base;
    ctx.fill();
    const light = ctx.createLinearGradient(0, 4, 0, height - 5);
    light.addColorStop(0, shine < 0 ? "#0003" : height > 100 ? "#ffffff16" : "#ffffff32");
    light.addColorStop(0.46, "#fff0");
    light.addColorStop(1, height > 100 ? "#0005" : "#0008");
    ctx.fillStyle = light;
    ctx.fill();
    ctx.strokeStyle = "#ffffff20";
    ctx.stroke();
  });
}

export function addSurface(scene: Scene, x: number, y: number, width: number, height: number, color: number) {
  return scene.add.image(x, y, surfaceTexture(scene, width, height, color));
}

export function addButtonBevel(scene: Scene, button: Phaser.GameObjects.Rectangle, color?: number) {
  button.setAlpha(0.001);
  const face = scene.add.image(button.x, button.y, "__WHITE").setDepth(button.depth);
  let shine = 0;
  const redraw = () => {
    const { x, y, width, height, visible } = button;
    face.setTexture(surfaceTexture(scene, width, height, color ?? button.fillColor, shine))
      .setPosition(x, y).setVisible(visible);
  };
  button.on("pointerover", () => { shine = 1; redraw(); });
  button.on("pointerout", () => { shine = 0; redraw(); });
  button.on("pointerdown", () => { shine = -1; redraw(); });
  button.on("pointerup", () => { shine = 1; redraw(); });
  // The rectangle remains the input target and the image follows its size and visibility.
  redraw();
  return Object.assign(redraw, { face });
}

export function marbleTexture(scene: Scene, color: number) {
  return canvasTexture(scene, `lounge-glass-${color}`, 128, 128, (ctx) => {
    const base = `#${color.toString(16).padStart(6, "0")}`;
    const shadow = ctx.createRadialGradient(65, 112, 0, 65, 112, 49);
    shadow.addColorStop(0, "#000c");
    shadow.addColorStop(1, "#0000");
    ctx.save();
    ctx.translate(0, 84);
    ctx.scale(1, 0.25);
    ctx.fillStyle = shadow;
    ctx.fillRect(0, 64, 128, 64);
    ctx.restore();
    ctx.beginPath();
    ctx.arc(64, 58, 49, 0, Math.PI * 2);
    const glass = ctx.createRadialGradient(43, 31, 3, 70, 60, 58);
    glass.addColorStop(0, "#f6f5ff");
    glass.addColorStop(0.31, base);
    glass.addColorStop(0.67, base);
    glass.addColorStop(1, "#080910");
    ctx.fillStyle = glass;
    ctx.fill();
    ctx.save();
    ctx.clip();
    const caustic = ctx.createRadialGradient(86, 93, 1, 86, 93, 29);
    caustic.addColorStop(0, "#fff9");
    caustic.addColorStop(1, "#fff0");
    ctx.fillStyle = caustic;
    ctx.fillRect(55, 62, 62, 62);
    ctx.restore();
    ctx.strokeStyle = "#fff7";
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(44, 33, 16, 7, -0.52, 0, Math.PI * 2);
    ctx.fillStyle = "#fff9";
    ctx.fill();
  });
}

const icons = {
  local: "M8 7h8c3 0 4 2 5 7l1 3c0 2-2 3-4 1l-2-2H8l-2 2c-2 2-4 1-4-1l1-3c1-5 2-7 5-7z M8 10v4 M6 12h4 M16 11h1 M18 13h1",
  online: "M3 12a9 9 0 1 0 18 0 9 9 0 0 0-18 0 M3 12h18 M12 3c-5 4-5 14 0 18 5-4 5-14 0-18",
  crown: "M3 7l5 5 4-7 4 7 5-5-2 12H5z",
  check: "M4 12l5 5L20 6",
  copy: "M8 8h12v13H8z M16 8V3H3v13h5",
  edit: "M4 20l5-1L21 7l-4-4L5 15z M14 6l4 4",
  back: "M20 12H4m7-7-7 7 7 7",
};

export function addLoungeIcon(scene: Scene, x: number, y: number, icon: keyof typeof icons,
  size: number, color = loungeGold) {
  const key = canvasTexture(scene, `lounge-icon-${icon}-${color}`, 48, 48, (ctx) => {
    ctx.scale(2, 2);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.65;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.stroke(new Path2D(icons[icon]));
  });
  return scene.add.image(x, y, key).setDisplaySize(size, size);
}
