// Landmarks per region (REGION×REGION cells): fetched from Overpass one region at a
// time, then placed: the top few become 4×4, the rest single cells with spacing.
import { fetchLandmarks, type RawLandmark } from '../data/overpass';
import { lonLatToNorm } from '../grid/geo';
import { globalToLonLat, REGION } from '../grid/global';
import { classify, score } from '../grid/landmarks';

export interface PlacedLandmark {
  name: string;
  emoji: string;
  score: number;
  gx: number; // top-left global cell
  gy: number;
  size: number; // 1 or 4
}

export interface LandmarkOptions {
  essential: number; // per region
  maxSmall: number; // per region
}

interface Region {
  Z: number;
  rx: number;
  ry: number;
  raw: RawLandmark[] | null;
  placed: PlacedLandmark[];
  error?: string;
}

const regionKey = (Z: number, rx: number, ry: number) => `${Z}/${rx}/${ry}`;

export class LandmarkStore {
  private regions = new Map<string, Region>();
  private queue: { Z: number; rx: number; ry: number; prio: number }[] = [];
  private busy = 0;
  private static readonly CONCURRENCY = 1; // Overpass answers 429 to parallel requests from one client
  /** global cell "gx,gy" → landmark covering it */
  private byCell = new Map<string, PlacedLandmark>();
  lastError: string | null = null;
  onChange: () => void = () => {};

  constructor(private opt: LandmarkOptions) {}

  setOptions(opt: LandmarkOptions) {
    this.opt = opt;
    for (const r of this.regions.values()) if (r.raw) this.place(r);
    this.reindex();
    this.onChange();
  }

  /** All placed landmarks for zoom Z. */
  all(Z: number): PlacedLandmark[] {
    const out: PlacedLandmark[] = [];
    for (const r of this.regions.values()) if (r.Z === Z) out.push(...r.placed);
    return out;
  }

  at(gx: number, gy: number): PlacedLandmark | undefined {
    return this.byCell.get(`${gx},${gy}`);
  }

  want(Z: number, regions: { rx: number; ry: number; prio: number }[]) {
    this.queue = regions.filter((r) => !this.regions.has(regionKey(Z, r.rx, r.ry))).map((r) => ({ Z, ...r }));
    this.queue.sort((a, b) => a.prio - b.prio);
    for (let k = 0; k < LandmarkStore.CONCURRENCY; k++) this.pump();
  }

  private async pump() {
    if (this.busy >= LandmarkStore.CONCURRENCY || !this.queue.length) return;
    this.busy++;
    const { Z, rx, ry } = this.queue.shift()!;
    const key = regionKey(Z, rx, ry);
    const region: Region = { Z, rx, ry, raw: null, placed: [] };
    this.regions.set(key, region);
    const [west, north] = globalToLonLat(Z, rx * REGION, ry * REGION);
    const [east, south] = globalToLonLat(Z, (rx + 1) * REGION, (ry + 1) * REGION);
    try {
      region.raw = await fetchLandmarks(south, west, north, east);
      this.lastError = null;
      this.place(region);
      this.reindex();
      this.onChange();
    } catch (e) {
      region.error = (e as Error).message;
      this.lastError = region.error;
      this.regions.delete(key); // retry when wanted again
    }
    this.busy--;
    this.pump();
  }

  private place(r: Region) {
    const s = 2 ** r.Z;
    const x0 = r.rx * REGION, y0 = r.ry * REGION;
    const cands = (r.raw ?? [])
      .map((l) => {
        const type = classify(l.tags);
        if (!type) return null;
        const [nx, ny] = lonLatToNorm(l.lon, l.lat);
        return { name: l.tags.name, emoji: type.emoji, s: score(l, type), gx: nx * s, gy: ny * s };
      })
      .filter((x): x is NonNullable<typeof x> => !!x && x.gx >= x0 && x.gy >= y0 && x.gx < x0 + REGION && x.gy < y0 + REGION)
      .sort((a, b) => b.s - a.s);

    const taken = new Set<string>();
    const free = (c: number, rr: number, size: number, pad: number) => {
      for (let y = rr - pad; y < rr + size + pad; y++) for (let x = c - pad; x < c + size + pad; x++) if (taken.has(`${x},${y}`)) return false;
      return true;
    };
    const claim = (c: number, rr: number, size: number) => {
      for (let y = rr; y < rr + size; y++) for (let x = c; x < c + size; x++) taken.add(`${x},${y}`);
    };
    const names = new Set<string>();
    r.placed = [];
    let big = 0, small = 0;
    for (const k of cands) {
      if (names.has(k.name)) continue; // the same place mapped twice
      const cx = Math.floor(k.gx), cy = Math.floor(k.gy);
      if (big < this.opt.essential && free(cx - 1, cy - 1, 4, 1)) {
        claim(cx - 1, cy - 1, 4);
        r.placed.push({ name: k.name, emoji: k.emoji, score: k.s, gx: cx - 1, gy: cy - 1, size: 4 });
        names.add(k.name);
        big++;
        continue;
      }
      if (small >= this.opt.maxSmall || !free(cx, cy, 1, 2)) continue;
      claim(cx, cy, 1);
      r.placed.push({ name: k.name, emoji: k.emoji, score: k.s, gx: cx, gy: cy, size: 1 });
      names.add(k.name);
      small++;
    }
  }

  private reindex() {
    this.byCell.clear();
    for (const r of this.regions.values()) {
      for (const l of r.placed) {
        for (let y = l.gy; y < l.gy + l.size; y++) for (let x = l.gx; x < l.gx + l.size; x++) this.byCell.set(`${x},${y}`, l);
      }
    }
  }
}
