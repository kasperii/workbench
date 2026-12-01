// Camera over the global lattice: zoom Z, centre in fractional global cells, cell size in px.
// Zoom is smooth: `scale` (1..2) stretches the cells of level Z; when a cell reaches twice its
// size it splits into the 4 cells of level Z+1 (and the reverse when zooming out).
import { lonLatToNorm } from '../grid/geo';
import { CHUNK, globalToLonLat, MAX_Z, MIN_Z } from '../grid/global';

export interface Viewport {
  x: number; // map area on screen (CSS px)
  y: number;
  w: number;
  h: number;
}

export class Camera {
  constructor(
    public Z: number,
    public gx: number,
    public gy: number,
    public cellPx: number,
    public scale = 1,
  ) {}

  /** On-screen size of one cell right now. */
  get px() {
    return this.cellPx * this.scale;
  }

  static at(lon: number, lat: number, Z: number, cellPx: number): Camera {
    const [nx, ny] = lonLatToNorm(lon, lat);
    const s = 2 ** Z;
    return new Camera(Z, nx * s, ny * s, cellPx);
  }

  lonLat(): [number, number] {
    const [lon, lat] = globalToLonLat(this.Z, this.gx, this.gy);
    return [((((lon + 180) % 360) + 360) % 360) - 180, lat];
  }

  /** Global cell coordinates (fractional) at a screen point. */
  toGlobal(v: Viewport, sx: number, sy: number): [number, number] {
    return [this.gx + (sx - v.x - v.w / 2) / this.px, this.gy + (sy - v.y - v.h / 2) / this.px];
  }

  /** Screen position of a global cell coordinate. */
  toScreen(v: Viewport, gx: number, gy: number): [number, number] {
    return [v.x + v.w / 2 + (gx - this.gx) * this.px, v.y + v.h / 2 + (gy - this.gy) * this.px];
  }

  /** Global cell range visible in the viewport (inclusive). */
  cellRange(v: Viewport): { c0: number; r0: number; c1: number; r1: number } {
    const [a, b] = this.toGlobal(v, v.x, v.y);
    const [c, d] = this.toGlobal(v, v.x + v.w, v.y + v.h);
    return { c0: Math.floor(a), r0: Math.floor(b), c1: Math.floor(c), r1: Math.floor(d) };
  }

  /** Chunks covering the viewport plus `ring` extra chunks around it, with distance from centre. */
  chunks(v: Viewport, ring: number): { cx: number; cy: number; dist: number }[] {
    const r = this.cellRange(v);
    const out = [];
    const ccx = this.gx / CHUNK, ccy = this.gy / CHUNK;
    for (let cy = Math.floor(r.r0 / CHUNK) - ring; cy <= Math.floor(r.r1 / CHUNK) + ring; cy++) {
      if (cy < 0 || cy >= 2 ** this.Z / CHUNK) continue;
      for (let cx = Math.floor(r.c0 / CHUNK) - ring; cx <= Math.floor(r.c1 / CHUNK) + ring; cx++) {
        out.push({ cx, cy, dist: Math.hypot(cx + 0.5 - ccx, cy + 0.5 - ccy) });
      }
    }
    return out;
  }

  pan(dxPx: number, dyPx: number) {
    this.gx -= dxPx / this.px;
    this.gy -= dyPx / this.px;
    this.clamp();
  }

  /** Change zoom, keeping the global point under (sx, sy) fixed on screen. */
  zoomTo(Z: number, v: Viewport, sx: number, sy: number) {
    Z = Math.max(MIN_Z, Math.min(MAX_Z, Z));
    if (Z === this.Z) return;
    const [ax, ay] = this.toGlobal(v, sx, sy);
    const f = 2 ** (Z - this.Z);
    const ox = sx - v.x - v.w / 2, oy = sy - v.y - v.h / 2;
    this.Z = Z;
    this.scale = 1;
    this.gx = ax * f - ox / this.px;
    this.gy = ay * f - oy / this.px;
    this.clamp();
  }

  /**
   * Smooth zoom by `factor`, keeping the point under (sx, sy) fixed. Crossing 2× splits each
   * cell into the 4 of the next level; dropping below 1× merges 4 into one.
   */
  zoomBy(factor: number, v: Viewport, sx: number, sy: number) {
    const [ax, ay] = this.toGlobal(v, sx, sy);
    const nx = ax / 2 ** this.Z, ny = ay / 2 ** this.Z; // anchor, zoom-independent
    let scale = this.scale * factor;
    let Z = this.Z;
    while (scale >= 2 - 1e-6 && Z < MAX_Z) { scale /= 2; Z++; }
    while (scale < 1 - 1e-6 && Z > MIN_Z) { scale *= 2; Z--; }
    // The closest level is a hard stop: no stretching past it (it would only blur).
    this.scale = Math.max(1, Math.min(Z === MAX_Z ? 1 : 2, scale));
    this.Z = Z;
    const ox = sx - v.x - v.w / 2, oy = sy - v.y - v.h / 2;
    this.gx = nx * 2 ** Z - ox / this.px;
    this.gy = ny * 2 ** Z - oy / this.px;
    this.clamp();
  }

  /** After zooming stops, ease towards a crisp level (1×, or 2× = the next level). Returns true while moving. */
  settle(dt: number, v: Viewport, sx: number, sy: number): boolean {
    // At the closest level there is nothing finer to switch to: stay as magnified as you left it.
    if (this.scale === 1 || this.Z === MAX_Z) return false;
    const target = this.scale < Math.SQRT2 ? 1 : 2;
    const ratio = target / this.scale;
    if (Math.abs(ratio - 1) < 0.004) { this.zoomBy(ratio, v, sx, sy); this.scale = 1; return false; }
    this.zoomBy(ratio ** Math.min(1, dt * 12), v, sx, sy);
    return true;
  }

  private clamp() {
    const s = 2 ** this.Z;
    this.gy = Math.max(0, Math.min(s, this.gy));
  }
}
