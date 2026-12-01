// Line pass: walk each line through the grid cell by cell and record, per cell,
// which of the 4 neighbours the line continues into (bit mask N=1 E=2 S=4 W=8).
import type { GridFeature } from '../data/tiles';
import { LINE_CLASSES, isDensityRoad } from '../emoji/table';

export const N = 1, E = 2, S = 4, W = 8;

export interface LineLayer {
  /** masks[classIndex][cell]; 0 = absent, 16 = present without connections */
  masks: Uint8Array[];
  /** metres of minor road per cell */
  roadMeters: Float32Array;
}

const PRESENT = 16;

export function rasterLines(features: GridFeature[], cols: number, rows: number, cellMeters: number): LineLayer {
  const masks = LINE_CLASSES.map(() => new Uint8Array(cols * rows));
  const roadMeters = new Float32Array(cols * rows);
  const inside = (cx: number, cy: number) => cx >= 0 && cy >= 0 && cx < cols && cy < rows;

  for (const f of features) {
    if (f.type !== 2) continue;
    const ci = LINE_CLASSES.findIndex((c) => c.match(f) && (!c.maxCellM || cellMeters <= c.maxCellM));
    if (ci >= 0) {
      const m = masks[ci];
      for (const ring of f.rings) for (let k = 1; k < ring.length; k++) walk(ring[k - 1], ring[k], m);
    }
    // Minor roads count towards urban density whether or not they're drawn, so a place
    // stays city or town at every zoom.
    if (isDensityRoad(f)) {
      for (const ring of f.rings) for (let k = 1; k < ring.length; k++) addLength(ring[k - 1], ring[k]);
    }
  }
  return { masks, roadMeters };

  function mark(m: Uint8Array, cx: number, cy: number, bit: number) {
    if (inside(cx, cy)) m[cy * cols + cx] |= bit | PRESENT;
  }

  // Amanatides–Woo grid traversal: visits every cell the segment passes through,
  // stepping only to 4-neighbours so the masks always connect.
  function walk(a: { x: number; y: number }, b: { x: number; y: number }, m: Uint8Array) {
    let cx = Math.floor(a.x), cy = Math.floor(a.y);
    const ex = Math.floor(b.x), ey = Math.floor(b.y);
    const dx = b.x - a.x, dy = b.y - a.y;
    const sx = Math.sign(dx), sy = Math.sign(dy);
    const tdx = dx !== 0 ? Math.abs(1 / dx) : Infinity;
    const tdy = dy !== 0 ? Math.abs(1 / dy) : Infinity;
    let tx = dx > 0 ? (cx + 1 - a.x) * tdx : dx < 0 ? (a.x - cx) * tdx : Infinity;
    let ty = dy > 0 ? (cy + 1 - a.y) * tdy : dy < 0 ? (a.y - cy) * tdy : Infinity;
    mark(m, cx, cy, 0);
    let guard = 0;
    while ((cx !== ex || cy !== ey) && guard++ < 10000) {
      if (tx < ty) {
        mark(m, cx, cy, sx > 0 ? E : W);
        cx += sx;
        mark(m, cx, cy, sx > 0 ? W : E);
        tx += tdx;
      } else {
        mark(m, cx, cy, sy > 0 ? S : N);
        cy += sy;
        mark(m, cx, cy, sy > 0 ? N : S);
        ty += tdy;
      }
    }
  }

  function addLength(a: { x: number; y: number }, b: { x: number; y: number }) {
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.max(1, Math.ceil(len * 4));
    const per = (len / steps) * cellMeters;
    for (let s = 0; s < steps; s++) {
      const t = (s + 0.5) / steps;
      const cx = Math.floor(a.x + (b.x - a.x) * t), cy = Math.floor(a.y + (b.y - a.y) * t);
      if (inside(cx, cy)) roadMeters[cy * cols + cx] += per;
    }
  }
}

/**
 * Collapse parallel tracks (dual carriageways, multi-track rail) into one centre line:
 * Zhang–Suen thinning on the cells a line touches, then reconnect 4-neighbours.
 */
export function thinLine(mask: Uint8Array, cols: number, rows: number): Uint8Array {
  const n = cols * rows;
  const p = new Uint8Array(n);
  for (let i = 0; i < n; i++) p[i] = mask[i] ? 1 : 0;
  const at = (c: number, r: number) => (c < 0 || r < 0 || c >= cols || r >= rows ? 0 : p[r * cols + c]);

  let changed = true;
  for (let iter = 0; changed && iter < 50; iter++) {
    changed = false;
    for (const step of [0, 1]) {
      const del: number[] = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          if (!p[r * cols + c]) continue;
          // neighbours P2..P9 clockwise from north
          const nb = [at(c, r - 1), at(c + 1, r - 1), at(c + 1, r), at(c + 1, r + 1), at(c, r + 1), at(c - 1, r + 1), at(c - 1, r), at(c - 1, r - 1)];
          const b = nb.reduce((s, x) => s + x, 0);
          if (b < 2 || b > 6) continue;
          let a = 0;
          for (let k = 0; k < 8; k++) if (nb[k] === 0 && nb[(k + 1) % 8] === 1) a++;
          if (a !== 1) continue;
          const [p2, , p4, , p6, , p8] = nb;
          if (step === 0 ? p2 * p4 * p6 === 0 && p4 * p6 * p8 === 0 : p2 * p4 * p8 === 0 && p2 * p6 * p8 === 0) del.push(r * cols + c);
        }
      }
      for (const i of del) p[i] = 0;
      if (del.length) changed = true;
    }
  }

  // Thinning leaves diagonal steps; add an elbow cell so 4-connected masks still join up.
  for (let r = 0; r < rows - 1; r++) {
    for (let c = 0; c < cols; c++) {
      if (!p[r * cols + c]) continue;
      for (const dc of [-1, 1]) {
        const c2 = c + dc;
        if (c2 < 0 || c2 >= cols || !p[(r + 1) * cols + c2]) continue;
        const a = r * cols + c2, b = (r + 1) * cols + c;
        if (p[a] || p[b]) continue;
        if (mask[a] && !mask[b]) p[a] = 1;
        else p[b] = 1;
      }
    }
  }

  const out = new Uint8Array(n);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (!p[i]) continue;
      let m = PRESENT;
      if (at(c, r - 1)) m |= N;
      if (at(c + 1, r)) m |= E;
      if (at(c, r + 1)) m |= S;
      if (at(c - 1, r)) m |= W;
      out[i] = m;
    }
  }
  return out;
}
