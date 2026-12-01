// Draws the streaming world.
//   Cached per chunk: tint + static emoji (+ POIs, merged blocks) → one bitmap.
//   Every frame: chunk bitmaps → swaying plants → water overrides → lines → landmarks → agents.
// Lines are drawn from small pre-rendered tiles (one per class × connection mask), so
// they cost the same as emoji and connect across chunks.
import { PLANTS, swayAngle, waterEmoji, WATER_EMOJI, type AliveOptions } from '../alive/animate';
import { countriesReady, countryAt, flagOf, isFlag } from '../data/countries';
import { hash } from '../alive/animate';
import { fruitFor, FRUIT_EMOJI, ICE_TINT, natureCell, natureCtx, NATURE_EMOJI, type NatureState } from '../alive/nature';
import type { Sprite } from '../alive/agents';
import { LANDMARK_RULES } from '../grid/landmarks';
import { POI_TABLE } from '../emoji/poi';
import { prepareSprites, sprite } from '../emoji/sprites';
import { BRIDGE_EMOJI, CELL_CLASSES, LINE_CLASSES, type LineClass } from '../emoji/table';
import type { ChunkData } from '../grid/chunk';
import { CHUNK, chunkKey, globalToLonLat, lonLatToGlobal } from '../grid/global';
import { hotspotsIn } from '../alive/hotspots';
import { E, N, S, W } from '../grid/lines';
import { mergeBlocks } from '../grid/merge';
import type { Camera, Viewport } from '../world/camera';
import type { LandmarkStore } from '../world/landmarkStore';

export type LineMode = 'ascii' | 'strokes' | 'emoji' | 'off';

export interface ViewOptions {
  lineMode: LineMode;
  tint: boolean;
  emojiScale: number;
  merge: 'off' | '2' | '2+4';
  mergeSlack: number;
  gridLines: boolean;
  flags: boolean;
}

interface Plant {
  emoji: string;
  gx: number; // top-left global cell
  gy: number;
  size: number;
  fruit: string | null; // hangs in the canopy and sways with the tree
}

interface ChunkLayer {
  src: ChunkData; // the chunk it was rendered from (a POI pass replaces the object)
  bg: HTMLCanvasElement;
  plants: Plant[];
  water: number[]; // cell indices
  lines: number[]; // cell indices with a line
}

// Chunk bitmaps are ~2 MB each on a 2× screen (outside the JS heap), so keep only about
// what's on screen plus a margin; panning back re-renders them cheaply from cached chunk data.
const MAX_LAYERS = 36;
const MARK_EMOJI = ['🗻', '🌋', '🏔️', '⛰️', '🏞️'];
const RENDERS_PER_FRAME = 3;

const BOX: Record<LineClass['style'], string> = {
  light: '·╵╶└╷│┌├╴┘─┴┐┤┬┼',
  heavy: '•╹╺┗╻┃┏┣╸┛━┻┓┫┳╋',
  double: '◦║═╚║║╔╠═╝═╩╗╣╦╬',
  dotted: '·┆┄└┆┆┌├┄┘┄┴┐┤┬┼',
};
const DIRS: [number, number, number][] = [[N, 0, -1], [E, 1, 0], [S, 0, 1], [W, -1, 0]];

export class MapView {
  private layers = new Map<string, ChunkLayer>();
  private lineTiles = new Map<string, HTMLCanvasElement>();
  private spriteKey = '';
  private ready = false;
  dpr = window.devicePixelRatio || 1;
  private nature: NatureState = { season: null, snow: false, frozen: 0, christmas: false, cold: false };

  constructor(private canvas: HTMLCanvasElement, private opt: ViewOptions) {}

  /** Season / snow / frozen lakes: chunks are re-rendered when this changes. */
  setNature(st: NatureState) {
    if (JSON.stringify(st) === JSON.stringify(this.nature)) return;
    this.nature = { ...st };
    this.layers.clear();
  }

  setOptions(opt: ViewOptions) {
    this.opt = opt;
    this.invalidate();
  }

  /** Drop cached chunk bitmaps (they get re-rendered lazily). */
  invalidate() {
    this.layers.clear();
    this.lineTiles.clear();
  }

  resize() {
    this.dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.round(this.canvas.clientWidth * this.dpr);
    this.canvas.height = Math.round(this.canvas.clientHeight * this.dpr);
    this.invalidate();
  }

  private px(cp: number, size: number, scale: number) {
    return Math.round(cp * size * scale * this.dpr);
  }

  /** Load every sprite the view can need at the current cell size. Cheap after the first time. */
  /** `needs`: sprite scale (in cells) → emojis drawn at that scale (agents, weather). */
  async ensureSprites(cp: number, needs: Map<number, string[]>) {
    const needKey = [...needs.keys()].sort().join(',');
    const key = `${cp}:${this.dpr}:${this.opt.emojiScale}:${needKey}`;
    const landmarkEmoji = [...new Set(LANDMARK_RULES.flatMap((r) => r.emojis))];
    if (key === this.spriteKey) return;
    const s = this.opt.emojiScale;
    const nature = NATURE_EMOJI.map(([e]) => e);
    const cellEmoji = [...CELL_CLASSES.map((c) => c.emoji), ...nature, ...WATER_EMOJI, BRIDGE_EMOJI, ...LINE_CLASSES.flatMap((l) => (l.emoji ? [l.emoji] : []))];
    const poi = [...Object.values(POI_TABLE).map((p) => p.emoji), ...MARK_EMOJI];
    const jobs = [
      prepareSprites([...cellEmoji, ...landmarkEmoji], this.px(cp, 1, s)),
      prepareSprites(poi, this.px(cp, 1, s * 0.9)),
      prepareSprites([...CELL_CLASSES.map((c) => c.emoji), ...nature], this.px(cp, 2, s)),
      prepareSprites([...CELL_CLASSES.map((c) => c.emoji), ...nature], this.px(cp, 4, s)),
      prepareSprites([...landmarkEmoji, ...MARK_EMOJI], this.px(cp, 4, 0.95)),
      prepareSprites(FRUIT_EMOJI, this.px(cp, 0.5, 1)),
      prepareSprites(FRUIT_EMOJI, this.px(cp, 1, 1)),
      ...[...needs].map(([sc, list]) => prepareSprites(list, this.px(cp, sc, 1))),
    ];
    await Promise.all(jobs);
    this.spriteKey = key;
    this.ready = true;
    this.layers.clear();
  }

  /** Famous places with their own emojis (alive/hotspots.ts): landmarks and districts. */
  private placeHotspots(d: ChunkData, emojis: string[], poiAt: Map<number, unknown>): Set<number> {
    const placed = new Set<number>();
    const ox = d.cx * CHUNK, oy = d.cy * CHUNK;
    const [w, n] = globalToLonLat(d.Z, ox, oy), [e, s] = globalToLonLat(d.Z, ox + CHUNK, oy + CHUNK);
    const inChunk = (gx: number, gy: number) => gx >= ox && gx < ox + CHUNK && gy >= oy && gy < oy + CHUNK;
    for (const hs of hotspotsIn(w, s, e, n)) {
      const [x0, y1] = lonLatToGlobal(d.Z, hs.box[0], hs.box[1]);
      const [x1, y0] = lonLatToGlobal(d.Z, hs.box[2], hs.box[3]);
      const pick = (gx: number, gy: number) => hs.emojis[Math.floor(hash(gx * 13 + 7, gy * 31 + 2) * hs.emojis.length)];
      const cx = Math.floor((x0 + x1) / 2), cy = Math.floor((y0 + y1) / 2);
      const ok = (i: number) => hs.water || !d.waterKind[i];
      if (hs.point) {
        // A landmark: its own cell, always, winning over whatever POI was there.
        if (!inChunk(cx, cy)) continue;
        // (Even on water: small islands like Liberty Island are often water at this zoom.)
        const i = (cy - oy) * CHUNK + (cx - ox);
        poiAt.delete(i);
        emojis[i] = hs.emojis[0];
        placed.add(i);
        continue;
      }
      let shown = 0;
      for (let gy = Math.max(oy, Math.floor(y0)); gy < Math.min(oy + CHUNK, Math.ceil(y1)); gy++)
        for (let gx = Math.max(ox, Math.floor(x0)); gx < Math.min(ox + CHUNK, Math.ceil(x1)); gx++) {
          const i = (gy - oy) * CHUNK + (gx - ox);
          if (!ok(i) || poiAt.has(i) || hash(gx * 19 + 5, gy * 7 + 11) >= (hs.p ?? 0.3)) continue;
          emojis[i] = pick(gx, gy);
          placed.add(i);
          shown++;
        }
      // Smaller than a few cells: the cell at its centre always shows one.
      if (!shown && inChunk(cx, cy)) {
        const i = (cy - oy) * CHUNK + (cx - ox);
        if (ok(i) && !poiAt.has(i)) { emojis[i] = pick(cx, cy); placed.add(i); }
      }
    }
    return placed;
  }

  /**
   * Flags: now and then in cities and towns, and along borders on each side (the country
   * is looked up per candidate cell, so a chunk only pays for a few lookups).
   */
  private placeFlags(d: ChunkData, emojis: string[], poiAt: Map<number, unknown>, cp: number) {
    if (!countriesReady() || !this.opt.flags) return;
    const ox = d.cx * CHUNK, oy = d.cy * CHUNK;
    const ll = (gx: number, gy: number) => globalToLonLat(d.Z, gx, gy);
    const at = (gx: number, gy: number) => countryAt(...ll(gx, gy));
    // Is a border anywhere near? Sample a 3×3 grid, a bit beyond the chunk.
    const seen = new Set<string | null>();
    for (let a = -0.25; a <= 1.25; a += 0.75) for (let b = -0.25; b <= 1.25; b += 0.75) seen.add(at(ox + a * CHUNK, oy + b * CHUNK));
    seen.delete(null);
    const border = seen.size > 1;
    if (!seen.size) return; // all sea, or no country
    const R = 5; // cells from the border
    const want: string[] = [];
    for (let i = 0; i < CHUNK * CHUNK; i++) {
      if (d.waterKind[i] || poiAt.has(i)) continue;
      const key = CELL_CLASSES[d.cls[i]].key;
      const gx = ox + (i % CHUNK), gy = oy + ((i / CHUNK) | 0);
      const h = hash(gx * 41 + 3, gy * 23 + 7);
      const urban = key === 'city' || key === 'commercial' || key === 'retail' ? 0.004 : key === 'town' ? 0.0015 : 0;
      const byBorder = border && h > 0.5 && h < 0.53;
      if (h >= urban && !byBorder) continue;
      const c = at(gx + 0.5, gy + 0.5);
      if (!c) continue;
      if (h >= urban) {
        // Only if another country is within R cells.
        const other = [at(gx + R, gy), at(gx - R, gy), at(gx, gy + R), at(gx, gy - R)].some((o) => o && o !== c);
        if (!other) continue;
      }
      const f = flagOf(c);
      emojis[i] = f;
      want.push(f);
    }
    // Flag images load on demand; they appear as they arrive (plants are drawn every frame).
    if (want.length) prepareSprites(want, this.px(cp, 1, this.opt.emojiScale));
  }

  private renderChunk(d: ChunkData, cp: number): ChunkLayer {
    const { opt, dpr } = this;
    const size = CHUNK * cp;
    const bg = document.createElement('canvas');
    bg.width = bg.height = Math.round(size * dpr);
    const g = bg.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const ox = d.cx * CHUNK, oy = d.cy * CHUNK;
    const poiAt = new Map(d.pois.map((p) => [p.i, p]));
    for (const m of d.marks ?? []) if ((m.size ?? 1) === 1) poiAt.set(m.i, m); // peaks and parks win over POIs; big ones are drawn per frame
    // Per-cell emoji and tint after place/season/weather variants.
    const [lon, lat] = globalToLonLat(d.Z, ox + CHUNK / 2, oy + CHUNK / 2);
    const nctx = natureCtx(lon, lat, this.nature);
    const emojis: string[] = new Array(CHUNK * CHUNK);
    const tints: string[] = new Array(CHUNK * CHUNK);
    for (let i = 0; i < CHUNK * CHUNK; i++) {
      const cc = CELL_CLASSES[d.cls[i]];
      const v = natureCell(cc.key, cc.emoji, cc.tint, ox + (i % CHUNK), oy + ((i / CHUNK) | 0), d.waterKind[i], d.sea[i] === 1, nctx);
      emojis[i] = v.emoji;
      tints[i] = v.tint;
    }
    const spots = this.placeHotspots(d, emojis, poiAt);
    this.placeFlags(d, emojis, poiAt, cp);
    const emojiAt = (i: number) => emojis[i];
    const sizes = opt.merge === 'off' ? [] : opt.merge === '2' ? [2] : [4, 2];
    const merged = mergeBlocks(CHUNK, CHUNK, emojiAt, sizes, (i) => !d.waterKind[i] && !poiAt.has(i) && !isFlag(emojis[i]) && !(opt.lineMode === 'emoji' && d.line[i] >= 0), opt.mergeSlack);
    const s = opt.emojiScale;
    const pad = (cp * (1 - s)) / 2;
    const layer: ChunkLayer = { src: d, bg, plants: [], water: [], lines: [] };

    for (let i = 0; i < CHUNK * CHUNK; i++) {
      const c = i % CHUNK, r = (i / CHUNK) | 0;
      const x = c * cp, y = r * cp;
      if (opt.tint) {
        g.fillStyle = tints[i];
        g.fillRect(x, y, cp, cp);
      }
      if (d.waterKind[i] && tints[i] !== ICE_TINT && !spots.has(i)) layer.water.push(i); // ice and hotspots don't wave
      if (d.line[i] >= 0) layer.lines.push(i);
      if (merged.covered[i]) continue;
      const poi = poiAt.get(i);
      if (poi) {
        g.fillStyle = 'rgba(255,255,255,0.55)';
        g.beginPath();
        g.arc(x + cp / 2, y + cp / 2, cp * 0.48, 0, Math.PI * 2);
        g.fill();
        const bmp = sprite(poi.emoji, this.px(cp, 1, s * 0.9));
        if (bmp) g.drawImage(bmp, x + cp * (1 - s * 0.9) / 2, y + cp * (1 - s * 0.9) / 2, cp * s * 0.9, cp * s * 0.9);
        continue;
      }
      const e = emojiAt(i);
      if (!e) continue;
      if (PLANTS.has(e) || isFlag(e)) {
        layer.plants.push({ emoji: e, gx: ox + c, gy: oy + r, size: 1, fruit: fruitFor(CELL_CLASSES[d.cls[i]].key, e, ox + c, oy + r, nctx) });
        continue;
      }
      const bmp = sprite(e, this.px(cp, 1, s));
      if (bmp) g.drawImage(bmp, x + pad, y + pad, cp * s, cp * s);
    }
    for (const b of merged.blocks) {
      if (PLANTS.has(b.emoji)) {
        const k = CELL_CLASSES[d.cls[b.r * CHUNK + b.c]].key;
        layer.plants.push({ emoji: b.emoji, gx: ox + b.c, gy: oy + b.r, size: b.size, fruit: fruitFor(k, b.emoji, ox + b.c, oy + b.r, nctx) });
        continue;
      }
      const bmp = sprite(b.emoji, this.px(cp, b.size, s));
      const span = cp * b.size, bpad = (span * (1 - s)) / 2;
      if (bmp) g.drawImage(bmp, b.c * cp + bpad, b.r * cp + bpad, span * s, span * s);
    }
    return layer;
  }

  private lineTile(li: number, mask: number, cp: number): HTMLCanvasElement {
    const key = `${this.opt.lineMode}:${li}:${mask}`;
    let t = this.lineTiles.get(key);
    if (t) return t;
    const lc = LINE_CLASSES[li];
    const dpr = this.dpr;
    t = document.createElement('canvas');
    t.width = t.height = Math.round(cp * dpr);
    const g = t.getContext('2d')!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const c = cp / 2;
    if (this.opt.lineMode === 'strokes') {
      g.lineCap = 'round';
      const offsets = lc.style === 'double' ? [-0.12, 0.12] : [0];
      for (const pass of [0, 1]) {
        g.beginPath();
        for (const off of offsets) {
          if (!mask) { g.moveTo(c, c); g.lineTo(c + 0.01, c); }
          for (const [bit, dx, dy] of DIRS) {
            if (!(mask & bit)) continue;
            const ox = -dy * off * cp, oy = dx * off * cp;
            g.moveTo(c + ox, c + oy);
            g.lineTo(c + ox + dx * c, c + oy + dy * c);
          }
        }
        g.strokeStyle = pass === 0 ? 'rgba(0,0,0,0.35)' : lc.color;
        g.lineWidth = lc.width * cp + (pass === 0 ? 2 : 0);
        g.stroke();
      }
    } else {
      g.font = `${cp}px Menlo, ui-monospace, monospace`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      const m = g.measureText('┼');
      const gw = m.actualBoundingBoxLeft + m.actualBoundingBoxRight || cp;
      const gh = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent || cp;
      const yMid = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
      g.translate(c, c);
      g.scale(cp / gw, cp / gh);
      const ch = BOX[lc.style][mask];
      g.lineWidth = 3;
      g.strokeStyle = 'rgba(255,255,255,0.7)';
      g.strokeText(ch, 0, yMid);
      g.fillStyle = lc.color;
      g.fillText(ch, 0, yMid);
    }
    this.lineTiles.set(key, t);
    return t;
  }

  /**
   * A chunk of the current level isn't ready: show the same area from a level we still have
   * (a coarser one stretched, or the 4 finer ones shrunk), so zooming never flashes white.
   */
  private drawFallback(ctx: CanvasRenderingContext2D, Z: number, cx: number, cy: number, x: number, y: number, size: number) {
    const touch = (key: string) => {
      const L = this.layers.get(key);
      if (L) { this.layers.delete(key); this.layers.set(key, L); }
      return L;
    };
    for (let k = 1; k <= 2; k++) {
      const f = 2 ** k;
      const L = touch(chunkKey(Z - k, Math.floor(cx / f), Math.floor(cy / f)));
      if (!L) continue;
      const sub = L.bg.width / f;
      ctx.drawImage(L.bg, (cx - Math.floor(cx / f) * f) * sub, (cy - Math.floor(cy / f) * f) * sub, sub, sub, x, y, size, size);
      return;
    }
    // Finer levels (zooming out, maybe several levels at once): their chunks shrunk into place.
    for (let k = 1; k <= 3; k++) {
      const f = 2 ** k, part = size / f;
      let found = false;
      for (let dy = 0; dy < f; dy++) for (let dx = 0; dx < f; dx++) {
        const L = touch(chunkKey(Z + k, cx * f + dx, cy * f + dy));
        if (L) { ctx.drawImage(L.bg, x + dx * part, y + dy * part, part, part); found = true; }
      }
      if (found) return;
    }
  }

  /** Draw one frame. Returns how many visible chunks are still missing. */
  draw(
    cam: Camera,
    v: Viewport,
    chunk: (cx: number, cy: number) => ChunkData | undefined,
    landmarks: LandmarkStore,
    t: number,
    alive: AliveOptions | null,
    sprites: Sprite[],
    overlay: string | null = null,
  ): number {
    const { opt, dpr } = this;
    // cpB: the cell size bitmaps are prepared at; cp: the on-screen size (bigger while zooming).
    const cpB = cam.cellPx;
    const cp = cam.px;
    const ctx = this.canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, this.canvas.clientWidth, this.canvas.clientHeight);
    if (!this.ready) return 1;
    ctx.save();
    ctx.beginPath();
    ctx.rect(v.x, v.y, v.w, v.h);
    ctx.clip();

    // Screen x of global cell 0, snapped to device pixels so chunk edges never show seams.
    const X0 = Math.round((v.x + v.w / 2 - cam.gx * cp) * dpr) / dpr;
    const Y0 = Math.round((v.y + v.h / 2 - cam.gy * cp) * dpr) / dpr;
    const sx = (gx: number) => X0 + gx * cp;
    const sy = (gy: number) => Y0 + gy * cp;
    const range = cam.cellRange(v);

    const visible: { d: ChunkData; L: ChunkLayer }[] = [];
    let missing = 0, renders = 0;
    for (const { cx, cy } of cam.chunks(v, 0)) {
      const d = chunk(cx, cy);
      const x = sx(cx * CHUNK), y = sy(cy * CHUNK), size = CHUNK * cp;
      if (!d) {
        missing++;
        ctx.fillStyle = '#f3f3f1';
        ctx.fillRect(x, y, size, size);
        this.drawFallback(ctx, cam.Z, cx, cy, x, y, size);
        continue;
      }
      const key = chunkKey(d.Z, cx, cy);
      let L = this.layers.get(key);
      if (L && L.src !== d && renders < RENDERS_PER_FRAME) L = undefined; // re-render, e.g. POIs arrived
      if (!L) {
        if (renders >= RENDERS_PER_FRAME) {
          missing++;
          ctx.fillStyle = '#f3f3f1';
          ctx.fillRect(x, y, size, size);
          this.drawFallback(ctx, cam.Z, cx, cy, x, y, size);
          continue;
        }
        L = this.renderChunk(d, cpB);
        renders++;
        this.layers.set(key, L);
        while (this.layers.size > MAX_LAYERS) this.layers.delete(this.layers.keys().next().value!);
      } else {
        this.layers.delete(key);
        this.layers.set(key, L); // LRU touch
      }
      ctx.drawImage(L.bg, x, y, size, size);
      visible.push({ d, L });
    }

    const s = opt.emojiScale;
    const cellSize = this.px(cpB, 1, s);
    const pad = (cp * (1 - s)) / 2;
    const inView = (gx: number, gy: number, n: number) => gx + n > range.c0 && gy + n > range.r0 && gx <= range.c1 && gy <= range.r1;

    // Plants, pivoting at the bottom centre.
    for (const { L } of visible) {
      for (const p of L.plants) {
        if (!inView(p.gx, p.gy, p.size)) continue;
        const bmp = sprite(p.emoji, this.px(cpB, p.size, s));
        if (!bmp) continue;
        const span = cp * p.size, w = span * s, bpad = (span - w) / 2;
        const bx = sx(p.gx) + span / 2, by = sy(p.gy) + span - bpad;
        const a = alive?.sway ? swayAngle(p.gx, p.gy, t, alive.wind) / Math.sqrt(p.size) : 0;
        const fb = p.fruit ? sprite(p.fruit, this.px(cpB, 0.5 * p.size, 1)) : null;
        const fw = w * 0.5;
        if (a === 0) {
          ctx.drawImage(bmp, bx - w / 2, by - w, w, w);
          if (fb) ctx.drawImage(fb, bx - w * 0.02, by - w * 0.78, fw, fw); // in the canopy, right of the trunk
          continue;
        }
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(a);
        ctx.drawImage(bmp, -w / 2, -w, w, w);
        if (fb) ctx.drawImage(fb, -w * 0.02, -w * 0.78, fw, fw);
        ctx.restore();
      }
    }

    // Water overrides.
    if (alive && (alive.waves || alive.tide)) {
      const wave = sprite('🌊', cellSize);
      for (const { d, L } of visible) {
        const ox = d.cx * CHUNK, oy = d.cy * CHUNK;
        for (const i of L.water) {
          const gx = ox + (i % CHUNK), gy = oy + ((i / CHUNK) | 0);
          if (!inView(gx, gy, 1)) continue;
          if (!waterEmoji(d.waterKind[i], gx, gy, t, alive)) continue;
          const x = sx(gx), y = sy(gy);
          ctx.fillStyle = opt.tint ? CELL_CLASSES[d.cls[i]].tint : '#fff';
          ctx.fillRect(x, y, cp, cp);
          if (wave) ctx.drawImage(wave, x + pad, y + pad, cp * s, cp * s);
        }
      }
    }

    // Lines.
    if (opt.lineMode !== 'off') {
      for (const { d, L } of visible) {
        const ox = d.cx * CHUNK, oy = d.cy * CHUNK;
        for (const i of L.lines) {
          const gx = ox + (i % CHUNK), gy = oy + ((i / CHUNK) | 0);
          if (!inView(gx, gy, 1)) continue;
          const lm = landmarks.at(gx, gy);
          if (lm && lm.size > 1) continue;
          const x = sx(gx), y = sy(gy);
          if (opt.lineMode === 'emoji') {
            const lc = LINE_CLASSES[d.line[i]];
            if (!lc.emoji) continue;
            const bmp = sprite(d.waterKind[i] ? BRIDGE_EMOJI : lc.emoji, cellSize);
            ctx.fillStyle = opt.tint ? CELL_CLASSES[d.cls[i]].tint : '#fff';
            ctx.fillRect(x, y, cp, cp);
            if (bmp) ctx.drawImage(bmp, x + pad, y + pad, cp * s, cp * s);
          } else {
            ctx.drawImage(this.lineTile(d.line[i], d.mask[i], cpB), x, y, cp, cp);
          }
        }
      }
    }

    // Big marks (Fuji 4×4, high peaks / volcanoes 2×2), centred on their cell, above lines.
    for (const { d } of visible) {
      for (const m of d.marks ?? []) {
        const n = m.size ?? 1;
        if (n === 1) continue;
        const gx = d.cx * CHUNK + (m.i % CHUNK) - ((n - 1) >> 1), gy = d.cy * CHUNK + ((m.i / CHUNK) | 0) - ((n - 1) >> 1);
        if (!inView(gx, gy, n) || landmarks.at(gx + (n >> 1), gy + (n >> 1))) continue;
        const x = sx(gx), y = sy(gy), span = cp * n;
        ctx.fillStyle = 'rgba(255,255,255,0.8)';
        ctx.beginPath();
        ctx.roundRect(x + 1, y + 1, span - 2, span - 2, cp * 0.5);
        ctx.fill();
        const bmp = sprite(m.emoji, this.px(cpB, 4, 0.95)) ?? sprite(m.emoji, this.px(cpB, 1, s));
        if (bmp) ctx.drawImage(bmp, x + span * 0.025, y + span * 0.025, span * 0.95, span * 0.95);
      }
    }

    // Landmarks.
    for (const lm of landmarks.all(cam.Z)) {
      if (!inView(lm.gx, lm.gy, lm.size)) continue;
      const x = sx(lm.gx), y = sy(lm.gy), span = cp * lm.size;
      if (lm.size > 1) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.roundRect(x + 1, y + 1, span - 2, span - 2, cp * 0.6);
        ctx.fill();
        const bmp = sprite(lm.emoji, this.px(cpB, 4, 0.95));
        if (bmp) ctx.drawImage(bmp, x + span * 0.025, y + span * 0.025, span * 0.95, span * 0.95);
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.fillRect(x, y, cp, cp);
        const bmp = sprite(lm.emoji, cellSize);
        if (bmp) ctx.drawImage(bmp, x + pad, y + pad, cp * s, cp * s);
      }
    }

    // Vehicles, animals, effects.
    for (const p of sprites) {
      if (!inView(Math.floor(p.x) - 1, Math.floor(p.y) - 1, 3)) continue;
      const bmp = sprite(p.emoji, this.px(cpB, p.scale, 1)) ?? sprite(p.emoji, this.px(cpB, 1.2, 1));
      if (!bmp) continue;
      const size = cp * p.scale;
      const x = sx(p.x), y = sy(p.y);
      ctx.globalAlpha = p.alpha;
      if (p.flip) {
        ctx.save();
        ctx.translate(x, y);
        ctx.scale(-1, 1);
        ctx.drawImage(bmp, -size / 2, -size / 2, size, size);
        ctx.restore();
      } else {
        ctx.drawImage(bmp, x - size / 2, y - size / 2, size, size);
      }
    }
    ctx.globalAlpha = 1;

    if (overlay) {
      ctx.fillStyle = overlay;
      ctx.fillRect(v.x, v.y, v.w, v.h);
    }

    if (opt.gridLines) {
      ctx.strokeStyle = 'rgba(0,0,0,0.08)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let c = range.c0; c <= range.c1 + 1; c++) { ctx.moveTo(sx(c) + 0.5, v.y); ctx.lineTo(sx(c) + 0.5, v.y + v.h); }
      for (let r = range.r0; r <= range.r1 + 1; r++) { ctx.moveTo(v.x, sy(r) + 0.5); ctx.lineTo(v.x + v.w, sy(r) + 0.5); }
      ctx.stroke();
    }
    ctx.restore();
    return missing;
  }
}
