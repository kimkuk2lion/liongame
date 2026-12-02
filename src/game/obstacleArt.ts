import type { Obstacle } from "./maps";

export function paintObstacle(ctx: CanvasRenderingContext2D, obstacle: Obstacle, lion: CanvasImageSource) {
  const { x, y, half, crossHalf, radius, angle, kind, emblem } = obstacle;
  const w = half + radius;
  const h = crossHalf + radius;
  const shape = (inset = 0) => {
    ctx.beginPath();
    ctx.roundRect(-w + inset, -h + inset, (w - inset) * 2, (h - inset) * 2, radius - inset);
  };
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.save();
  ctx.shadowColor = "#000c";
  ctx.shadowBlur = 9;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = "#241a13";
  shape();
  ctx.fill();
  ctx.restore();

  const rim = ctx.createLinearGradient(-w, -h, w * 0.45, h);
  rim.addColorStop(0, "#fff0be");
  rim.addColorStop(0.23, "#b38b54");
  rim.addColorStop(0.55, "#57402a");
  rim.addColorStop(0.82, "#d9aa63");
  rim.addColorStop(1, "#322014");
  ctx.fillStyle = rim;
  shape();
  ctx.fill();

  if (kind === "rail") {
    const metal = ctx.createLinearGradient(0, -h, 0, h);
    metal.addColorStop(0, "#764a2b");
    metal.addColorStop(0.19, "#f5d89b");
    metal.addColorStop(0.34, "#b08a53");
    metal.addColorStop(0.63, "#6f4a2e");
    metal.addColorStop(0.83, "#9b774b");
    metal.addColorStop(1, "#3f2517");
    ctx.fillStyle = metal;
    shape(1.4);
    ctx.fill();
    for (const end of [-half, half]) {
      const cap = ctx.createRadialGradient(end - radius * 0.27, -radius * 0.35, 0, end, 0, radius);
      cap.addColorStop(0, "#fff1be");
      cap.addColorStop(0.37, "#d6a962");
      cap.addColorStop(0.65, "#6f492b");
      cap.addColorStop(0.85, "#e0ac62");
      cap.addColorStop(1, "#48301e");
      ctx.beginPath();
      ctx.arc(end, 0, radius - 0.4, 0, Math.PI * 2);
      ctx.fillStyle = cap;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(end, 0, radius * 0.36, 0, Math.PI * 2);
      ctx.fillStyle = "#704725";
      ctx.fill();
      ctx.strokeStyle = "#f3d59c";
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(end - radius * 0.25, -0.6);
      ctx.lineTo(end + radius * 0.25, -0.6);
      ctx.stroke();
    }
  } else {
    const stone = ctx.createLinearGradient(-w, -h, w, h);
    stone.addColorStop(0, "#54555a");
    stone.addColorStop(0.22, "#303035");
    stone.addColorStop(0.69, "#222327");
    stone.addColorStop(1, "#17181c");
    ctx.fillStyle = stone;
    shape(1.5);
    ctx.fill();
    ctx.save();
    shape(2.5);
    ctx.clip();
    for (let row = 0; row < 25; row++) {
      for (let column = 0; column < 42; column++) {
        const grain = ((row * 131 + column * 97 + row * column * 53) % 101) / 101;
        ctx.fillStyle = grain > 0.49 ? "#eee1cf13" : "#02020528";
        ctx.fillRect((column / 42 - 0.5) * w * 2, (row / 25 - 0.5) * h * 2, 1.1, 0.7);
      }
    }
    ctx.strokeStyle = emblem ? "#c8a67530" : "#c7a77770";
    ctx.lineWidth = 0.8;
    for (const offset of [-w * 0.6, w * 0.25]) {
      ctx.beginPath();
      ctx.moveTo(offset - w * 0.65, h);
      ctx.lineTo(offset - w * 0.21, h * 0.08);
      ctx.lineTo(offset - w * 0.05, -h * 0.09);
      ctx.lineTo(offset + w * 0.58, -h);
      ctx.stroke();
    }
    ctx.restore();
    if (emblem) {
      const diameter = Math.min(w, h) * 1.62;
      ctx.drawImage(lion, -diameter / 2, -diameter / 2, diameter, diameter);
    }
  }
  ctx.restore();
}
