import type { Obstacle } from "./maps";

type Point = { x: number; y: number };

const clamp = (value: number, extent: number) => Math.max(-extent, Math.min(extent, value));

export function obstacleDistance(obstacle: Obstacle, x: number, y: number) {
  const c = Math.cos(obstacle.angle);
  const s = Math.sin(obstacle.angle);
  const dx = x - obstacle.x;
  const dy = y - obstacle.y;
  const u = Math.abs(dx * c + dy * s) - obstacle.half;
  const v = Math.abs(-dx * s + dy * c) - obstacle.crossHalf;
  return Math.hypot(Math.max(0, u), Math.max(0, v)) + Math.min(0, Math.max(u, v)) - obstacle.radius;
}

// Rotate into the obstacle's frame and sweep against its expanded rounded rectangle.
export function obstacleContact(obstacle: Obstacle, start: Point, end: Point, marbleRadius: number) {
  const { x, y, half, crossHalf, angle } = obstacle;
  const radius = obstacle.radius + marbleRadius;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const u = (start.x - x) * c + (start.y - y) * s;
  const v = -(start.x - x) * s + (start.y - y) * c;
  const du = (end.x - start.x) * c + (end.y - start.y) * s;
  const dv = -(end.x - start.x) * s + (end.y - start.y) * c;
  const nearU = clamp(u, half);
  const nearV = clamp(v, crossHalf);
  const length = Math.hypot(u - nearU, v - nearV);

  if (length < radius - 1e-7) {
    if (length > 1e-10) {
      const nu = (u - nearU) / length;
      const nv = (v - nearV) / length;
      return contact(0, nearU + nu * radius, nearV + nv * radius, nu, nv);
    }
    if (half - Math.abs(u) < crossHalf - Math.abs(v)) {
      const side = Math.sign(u) || (du > 0 ? -1 : 1);
      return contact(0, side * (half + radius), v, side, 0);
    }
    const side = Math.sign(v) || (dv > 0 ? -1 : 1);
    return contact(0, u, side * (crossHalf + radius), 0, side);
  }

  const speedSquared = du * du + dv * dv;
  if (!speedSquared) return;
  let time = Infinity;
  if (du !== 0 && crossHalf > 0) {
    const t = ((du < 0 ? 1 : -1) * (half + radius) - u) / du;
    if (t >= 0 && t <= 1 && Math.abs(v + dv * t) <= crossHalf) time = t;
  }
  if (dv !== 0) {
    const t = ((dv < 0 ? 1 : -1) * (crossHalf + radius) - v) / dv;
    if (t >= 0 && t <= 1 && Math.abs(u + du * t) <= half) time = Math.min(time, t);
  }
  for (const cornerU of [-half, half]) {
    for (const cornerV of crossHalf ? [-crossHalf, crossHalf] : [0]) {
      const a = u - cornerU;
      const b = v - cornerV;
      const dot = a * du + b * dv;
      const delta = dot * dot - speedSquared * (a * a + b * b - radius * radius);
      if (dot >= 0 || delta <= 0) continue;
      const t = (-dot - Math.sqrt(delta)) / speedSquared;
      if (t >= -1e-9 && t <= 1) time = Math.min(time, Math.max(0, t));
    }
  }
  if (!Number.isFinite(time)) return;
  const hitU = u + du * time;
  const hitV = v + dv * time;
  const normalU = hitU - clamp(hitU, half);
  const normalV = hitV - clamp(hitV, crossHalf);
  const normalLength = Math.hypot(normalU, normalV);
  return contact(time, hitU, hitV, normalU / normalLength, normalV / normalLength);

  function contact(time: number, u: number, v: number, nu: number, nv: number) {
    return { time, x: x + u * c - v * s, y: y + u * s + v * c,
      nx: nu * c - nv * s, ny: nu * s + nv * c };
  }
}
