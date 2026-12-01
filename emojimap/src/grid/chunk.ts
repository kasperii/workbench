// Builds one 32×32 chunk of the global grid. Runs in a Web Worker.
// The passes run on the chunk plus a margin, so edge rules and line thinning see
// their neighbours, and the result is cropped. Neighbouring chunks therefore agree at seams.
import { loadFeatures, type GridFeature } from '../data/tiles';
import { poiEmoji } from '../emoji/poi';
import { AREA_CLASSES, CITY_CLASS, LAND_BY_DENSITY, LINE_CLASSES, WATER_CLASSES } from '../emoji/table';
import { rasterAreas } from './areas';
import { climateAt } from '../alive/climate';
import { cellMetersAt, chunkGeo, CHUNK, globalToLonLat, MARGIN, tileZoomFor } from './global';
import { rasterLines, thinLine } from './lines';

/** Bump when the build logic changes, so the persistent chunk cache is not reused. */
export const BUILD_VERSION = 7; // 7: vineyard + orchard classes; 6: failed tile downloads were saved as empty land

export interface ChunkOptions {
  waterThreshold: number;
  keepIslets: boolean;
  keepChannels: boolean;
  thinLines: boolean;
  cityDensity: number;
  pois: boolean;
  poiMinWeight: number; // only POIs at least this interesting (see emoji/poi.ts)
  tileOffset: number; // 4: tiles 16 cells wide (more detail), 5: 32 cells (4× fewer downloads)
}

export interface NamedPoint {
  name: string;
  kind: string; // city, town, suburb, … or a water_name class
  gx: number; // global cell coordinates (fractional)
  gy: number;
  rank: number;
}

export interface ChunkPoi {
  i: number; // cell index within the chunk
  /** cells per side when drawn bigger than one cell (Fuji 4, big peaks 2) */
  size?: number;
  emoji: string;
  name: string;
  kind: string;
}

export interface ChunkData {
  Z: number;
  cx: number;
  cy: number;
  /** index into CELL_CLASSES */
  cls: Uint8Array;
  /** 0 land, 1 open water, 2 shore water, 3 other water */
  waterKind: Uint8Array;
  /** 1 when the water is sea rather than lake/river */
  sea: Uint8Array;
  waterPct: Uint8Array;
  density: Float32Array; // km of minor road per km²
  /** top line class per cell (-1 none) and its connection mask */
  line: Int8Array;
  mask: Uint8Array;
  /** per line class, thinned masks (bit 16 = present); vehicles use these */
  lineMasks: Uint8Array[];
  pois: ChunkPoi[];
  /** peaks and national parks from the base tiles; drawn above POIs */
  marks: ChunkPoi[];
  /** false while the POI pass (z14 tiles, slow) is still to come */
  poisDone: boolean;
  places: NamedPoint[];
  waterNames: NamedPoint[];
  cellMeters: number;
  /** build timings in ms, for tuning */
  timing: Record<string, number>;
}

const OPEN = 1, SHORE = 2, OTHER = 3;
const DESERT = AREA_CLASSES.findIndex((a) => a.key === 'desert');
const ISLAND = AREA_CLASSES.findIndex((a) => a.key === 'island');

const nameOf = (p: GridFeature['props']) => String(p['name:latin'] ?? p.name_en ?? p.name ?? '');

export async function buildChunk(Z: number, cx: number, cy: number, opt: ChunkOptions): Promise<ChunkData> {
  const geo = chunkGeo(Z, cx, cy);
  const W = geo.cols; // CHUNK + 2*MARGIN
  const n = W * W;
  const tileZ = tileZoomFor(Z, opt.tileOffset);
  const layers = ['water', 'landcover', 'landuse', 'transportation', 'place', 'water_name', 'mountain_peak', 'park'];
  if (opt.pois && tileZ >= 14) layers.push('poi');
  const T0 = performance.now();
  const features = await loadFeatures(geo, tileZ, layers);
  const T2 = performance.now();
  const { coverage, nClasses } = rasterAreas(features, W, W);
  const { masks, roadMeters } = rasterLines(features, W, W, geo.cellMeters);

  const T3 = performance.now();
  // Land / water with the edge rules (on the margin-extended area).
  const waterShare = new Float32Array(n);
  const seaShare = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    seaShare[i] = coverage[i * nClasses];
    for (let c = 0; c < WATER_CLASSES; c++) waterShare[i] += coverage[i * nClasses + c];
  }
  const base = new Uint8Array(n);
  for (let i = 0; i < n; i++) base[i] = waterShare[i] >= opt.waterThreshold ? 1 : 0;
  const water = base.slice();
  const isW = (c: number, r: number) => (c < 0 || r < 0 || c >= W || r >= W ? 1 : base[r * W + c]);
  for (let r = 0; r < W; r++) {
    for (let c = 0; c < W; c++) {
      const i = r * W + c;
      const allW = isW(c, r - 1) && isW(c, r + 1) && isW(c - 1, r) && isW(c + 1, r);
      if (opt.keepIslets && base[i] && 1 - waterShare[i] >= 0.06 && allW) water[i] = 0;
      if (opt.keepChannels && !base[i] && waterShare[i] >= 0.2) {
        const ns = r > 0 && r < W - 1 && base[i - W] && base[i + W];
        const ew = c > 0 && c < W - 1 && base[i - 1] && base[i + 1];
        if (ns || ew) water[i] = 1;
      }
    }
  }

  // Coarser tiles drop ~25% of minor streets (measured in Stockholm, New York and Kyoto), so scale up.
  const roadScale = 1.3 ** Math.max(0, tileZoomFor(Z, 4) - tileZ);
  const km2 = (geo.cellMeters / 1000) ** 2 / roadScale;
  const lineMasksFull = masks.map((m) => (opt.thinLines ? thinLine(m, W, W) : m));

  // Crop to the chunk.
  const N = CHUNK * CHUNK;
  const out: ChunkData = {
    Z, cx, cy,
    cls: new Uint8Array(N),
    waterKind: new Uint8Array(N),
    sea: new Uint8Array(N),
    waterPct: new Uint8Array(N),
    density: new Float32Array(N),
    line: new Int8Array(N).fill(-1),
    mask: new Uint8Array(N),
    lineMasks: LINE_CLASSES.map(() => new Uint8Array(N)),
    pois: [],
    marks: [],
    poisDone: !opt.pois || tileZ >= 14,
    places: [],
    waterNames: [],
    cellMeters: cellMetersAt(Z, cy * CHUNK + CHUNK / 2),
    timing: {},
  };
  const isWater = (c: number, r: number) => (c < 0 || r < 0 || c >= W || r >= W ? true : water[r * W + c] === 1);
  const [clon, clat] = globalToLonLat(Z, cx * CHUNK + CHUNK / 2, cy * CHUNK + CHUNK / 2);
  const climate = climateAt(clon, clat);
  const warm = Math.abs(clat) < 32;

  for (let r = 0; r < CHUNK; r++) {
    for (let c = 0; c < CHUNK; c++) {
      const fc = c + MARGIN, fr = r + MARGIN, fi = fr * W + fc, i = r * CHUNK + c;
      out.waterPct[i] = Math.round(waterShare[fi] * 100);
      const density = roadMeters[fi] / 1000 / km2;
      out.density[i] = density;

      if (water[fi]) {
        let land4 = false, all8 = true;
        for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
          if ((dr || dc) && !isWater(fc + dc, fr + dr)) { all8 = false; if (!dr || !dc) land4 = true; }
        }
        out.waterKind[i] = land4 ? SHORE : all8 ? OPEN : OTHER;
        const sea = seaShare[fi] * 2 > waterShare[fi];
        out.sea[i] = sea ? 1 : 0;
        out.cls[i] = sea ? 0 : 1;
      } else {
        let best = -1, bestCov = 0, sum = 0;
        for (let k = WATER_CLASSES; k < nClasses; k++) {
          const v = coverage[fi * nClasses + k];
          sum += v;
          if (v > bestCov) { bestCov = v; best = k; }
        }
        const unclassified = 1 - sum - waterShare[fi];
        if (best < 0 || unclassified > bestCov) {
          const d = density >= opt.cityDensity ? 0 : LAND_BY_DENSITY.findIndex((x) => density >= x.minKmPerKm2);
          // Bare land in a hot desert is desert, not green.
          out.cls[i] = d === LAND_BY_DENSITY.length - 1 && climate === 'desert' ? DESERT : CITY_CLASS + d;
        } else {
          out.cls[i] = AREA_CLASSES[best].key === 'residential' && density >= opt.cityDensity ? CITY_CLASS : best;
        }
        // A lone speck of land in a warm sea: a desert island.
        if (warm && isWater(fc - 1, fr) && isWater(fc + 1, fr) && isWater(fc, fr - 1) && isWater(fc, fr + 1) && seaShare[fi] + seaShare[fi - 1] + seaShare[fi + 1] > 0.5) out.cls[i] = ISLAND;
      }
      for (let li = 0; li < LINE_CLASSES.length; li++) {
        const m = lineMasksFull[li][fi];
        out.lineMasks[li][i] = m;
        if (m && out.line[i] < 0) { out.line[i] = li; out.mask[i] = m & 15; }
      }
    }
  }

  // Points: place names and water names (POIs: see pickPois).
  const x0 = cx * CHUNK - MARGIN, y0 = cy * CHUNK - MARGIN;
  for (const f of features) {
    if (f.type !== 1 || (f.layer !== 'place' && f.layer !== 'water_name')) continue;
    const p = f.rings[0]?.[0];
    const name = nameOf(f.props);
    if (!p || !name) continue;
    if (f.layer === 'place') out.places.push({ name, kind: String(f.props.class), gx: x0 + p.x, gy: y0 + p.y, rank: Number(f.props.rank ?? 99) });
    else out.waterNames.push({ name, kind: String(f.props.class), gx: x0 + p.x, gy: y0 + p.y, rank: 0 });
  }
  if (opt.pois && tileZ >= 14) out.pois = pickPois(features, MARGIN, out.waterKind, opt);
  out.marks = pickMarks(features);
  out.timing = { tiles: T2 - T0, raster: T3 - T2, rest: performance.now() - T3, features: features.length };
  return out;
}

/** The POI pass for zooms whose base tiles are coarser than z14: only the chunk itself, no margin. */
export async function buildChunkPois(Z: number, cx: number, cy: number, opt: ChunkOptions, waterKind: Uint8Array): Promise<ChunkPoi[]> {
  const cell = 2 ** -Z;
  const geo = { x0: cx * CHUNK * cell, y0: cy * CHUNK * cell, cell, cols: CHUNK, rows: CHUNK, cellMeters: cellMetersAt(Z, cy * CHUNK) };
  return pickPois(await loadFeatures(geo, 14, ['poi']), 0, waterKind, opt);
}

const FUJI = /富士山|\bfuji/i;
const NATIONAL_PARK = /national ?park|nationalpark|parc national|parque nacional|parco nazionale|国立公園|国家公园/i;

/** Emoji for a mountain_peak feature, or null for small hills. */
export function peakEmoji(p: GridFeature['props']): { emoji: string; w: number; size?: number } | null {
  const names = [p.name, p['name:latin'], p.name_en, p['name:en']].join(' ');
  const ele = Number(p.ele ?? 0);
  if (FUJI.test(names) && ele > 3000) return { emoji: '🗻', w: 100, size: 4 };
  if (p.class === 'volcano') return { emoji: '🌋', w: 50 + ele / 100, size: ele >= 1500 ? 2 : 1 };
  if (p.class !== 'peak' && p.class !== undefined) return null;
  if (ele >= 3000) return { emoji: '🏔️', w: 20 + ele / 1000, size: 2 };
  if (ele >= 2000) return { emoji: '🏔️', w: 20 + ele / 1000 };
  if (ele >= 1000) return { emoji: '⛰️', w: 10 + ele / 1000 };
  return null;
}

/** Peaks and national parks inside the chunk: the most notable first, with space between them. */
function pickMarks(features: GridFeature[]): ChunkPoi[] {
  const cands: { i: number; w: number; poi: ChunkPoi }[] = [];
  const parks = new Set<string>();
  for (const f of features) {
    if (f.layer === 'mountain_peak' && f.type === 1) {
      const pe = peakEmoji(f.props);
      const p = f.rings[0]?.[0];
      if (!pe || !p) continue;
      const c = Math.floor(p.x) - MARGIN, r = Math.floor(p.y) - MARGIN;
      if (c < 0 || r < 0 || c >= CHUNK || r >= CHUNK) continue;
      cands.push({ i: r * CHUNK + c, w: pe.w, poi: { i: r * CHUNK + c, size: pe.size, emoji: pe.emoji, name: nameOf(f.props), kind: `peak/${f.props.class ?? 'peak'} ${f.props.ele ?? ''}m` } });
    } else if (f.layer === 'park') {
      const name = nameOf(f.props);
      // Label points only: polygons are clipped per tile, which would put a sign in every tile.
      if (f.type !== 1 || !(f.props.class === 'national_park' || NATIONAL_PARK.test(name)) || parks.has(name)) continue;
      // A label point, or the middle of the polygon's bounding box.
      const ring = f.rings[0];
      if (!ring?.length) continue;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const q of ring) { x0 = Math.min(x0, q.x); y0 = Math.min(y0, q.y); x1 = Math.max(x1, q.x); y1 = Math.max(y1, q.y); }
      const c = Math.floor((x0 + x1) / 2) - MARGIN, r = Math.floor((y0 + y1) / 2) - MARGIN;
      if (c < 0 || r < 0 || c >= CHUNK || r >= CHUNK) continue;
      parks.add(name);
      cands.push({ i: r * CHUNK + c, w: 15, poi: { i: r * CHUNK + c, emoji: '🏞️', name, kind: 'national park' } });
    }
  }
  cands.sort((a, b) => b.w - a.w);
  const out: ChunkPoi[] = [];
  for (const k of cands) {
    if (out.length >= 3) break;
    const c = k.i % CHUNK, r = (k.i / CHUNK) | 0;
    const gap = Math.max(4, (k.poi.size ?? 1) + 2);
    if (out.some((o) => Math.max(Math.abs((o.i % CHUNK) - c), Math.abs(((o.i / CHUNK) | 0) - r)) < Math.max(gap, (o.size ?? 1) + 2))) continue;
    out.push(k.poi);
  }
  return out;
}

/** One POI per land cell (most interesting, then best rank), with a cell of space around each. */
function pickPois(features: GridFeature[], offset: number, waterKind: Uint8Array, opt: ChunkOptions): ChunkPoi[] {
  const best = new Map<number, { w: number; rank: number; poi: ChunkPoi }>();
  for (const f of features) {
    if (f.type !== 1 || f.layer !== 'poi') continue;
    const p = f.rings[0]?.[0];
    if (!p) continue;
    const c = Math.floor(p.x) - offset, r = Math.floor(p.y) - offset;
    if (c < 0 || r < 0 || c >= CHUNK || r >= CHUNK) continue;
    const i = r * CHUNK + c;
    if (waterKind[i]) continue;
    const pe = poiEmoji(f.props.class, f.props.subclass);
    if (!pe || pe.w < opt.poiMinWeight) continue;
    const rank = Number(f.props.rank ?? 99);
    const cur = best.get(i);
    if (cur && (cur.w > pe.w || (cur.w === pe.w && cur.rank <= rank))) continue;
    best.set(i, { w: pe.w, rank, poi: { i, emoji: pe.emoji, name: nameOf(f.props), kind: `${f.props.class}/${f.props.subclass}` } });
  }
  const out: ChunkPoi[] = [];
  const taken = new Set<number>();
  for (const b of [...best.values()].sort((a, b) => b.w - a.w || a.rank - b.rank)) {
    const c = b.poi.i % CHUNK, r = (b.poi.i / CHUNK) | 0;
    let free = true;
    for (let dr = -1; dr <= 1 && free; dr++) for (let dc = -1; dc <= 1; dc++) if (taken.has((r + dr) * CHUNK + c + dc)) { free = false; break; }
    if (!free) continue;
    taken.add(b.poi.i);
    out.push(b.poi);
  }
  return out;
}

/** Typed arrays to hand to postMessage as transferables. */
export function transferables(d: ChunkData): ArrayBuffer[] {
  return [d.cls, d.waterKind, d.sea, d.waterPct, d.density, d.line, d.mask, ...d.lineMasks].map((a) => a.buffer as ArrayBuffer);
}
