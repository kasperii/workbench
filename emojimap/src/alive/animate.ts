// Cell-level animation: water (waves, tide/surf) and plants swaying in the wind.
// Pure functions of (cell, t), so frames are deterministic and cheap.

export interface Wind {
  fromDeg: number; // meteorological: the direction the wind blows FROM
  speed: number; // m/s
}

export interface AliveOptions {
  waves: boolean;
  tide: boolean;
  sway: boolean;
  wind: Wind;
}

export const WATER_EMOJI = ['🌊'];
export const PLANTS = new Set(['🌲', '🌳', '🌾', '🌱', '🌼', '🌿', '🥬', '🌴', '🌸', '🌷', '🌻', '🌺', '🍂', '🍁', '🎋', '🌵', '🪻', '☘️', '🍀', '🪷', '🪾', '🍇', '🎄']);

/** Water kinds stored per cell in ChunkData.waterKind. */
export const OPEN = 1, SHORE = 2, WATER = 3;

export function hash(a: number, b: number): number {
  let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x632be5ab, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return (h >>> 0) / 4294967296;
}

export function noise(x: number, y: number): number {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** Unit vector the wind blows TOWARDS, in grid coordinates (x east, y south). */
export function windVector(w: Wind): [number, number] {
  const rad = (w.fromDeg * Math.PI) / 180;
  return [-Math.sin(rad), Math.cos(rad)];
}

export function waterEmoji(kind: number, c: number, r: number, t: number, o: AliveOptions): string | null {
  if (!kind) return null;
  if (o.tide && kind === SHORE) {
    // Slow tide (40 s period) plus surf ripples running along the shore.
    const tide = Math.sin((t * 2 * Math.PI) / 40);
    const surf = Math.sin(t * 1.3 - (c * 0.45 + r * 0.3));
    if (surf > 0.9 - 0.2 * tide) return '🌊';
  }
  if (o.waves && kind !== SHORE) {
    // Wave bands drift downwind; stronger wind = faster drift and more waves.
    const [vx, vy] = windVector(o.wind);
    const k = 0.2 + o.wind.speed * 0.06;
    const n = noise(c * 0.18 - t * k * vx, r * 0.18 - t * k * vy) * 0.65 + noise(c * 0.5 + t * 0.3, r * 0.5 - t * 0.2) * 0.35;
    const thr = (kind === OPEN ? 0.72 : 0.78) - Math.min(o.wind.speed, 15) * 0.006;
    if (n > thr) return '🌊';
  }
  return null;
}

/**
 * Sway angle (radians) for a plant at (c, r): a steady lean downwind plus gusts that
 * roll across the map in the wind direction. Kept very small on purpose.
 */
export function swayAngle(c: number, r: number, t: number, w: Wind): number {
  const [vx, vy] = windVector(w);
  const strength = Math.min(w.speed, 20) / 20;
  const along = c * vx + r * vy;
  const gust = noise(along * 0.15 - t * (0.5 + strength), (c * vy - r * vx) * 0.15);
  const lean = vx * strength * 0.06;
  const sway = Math.sin(t * (2 + strength * 3) - along * 0.7 + hash(c, r) * 2) * (0.015 + 0.05 * strength * gust);
  return lean * (0.5 + gust) + sway;
}
