// Things that move: vehicles on the line network, animals in their habitats.
// Positions are global cell coordinates (cell centre = g + 0.5). Agents belong to a
// home chunk: they spawn when it becomes active and are removed when it is dropped.
import { CELL_CLASSES, LINE_CLASSES } from '../emoji/table';
import type { ChunkData } from '../grid/chunk';
import { CHUNK, chunkKey, globalToLonLat } from '../grid/global';
import { E, N, S, W } from '../grid/lines';
import { windVector, type Wind } from './animate';
import { seasonAt, type Season } from './climate';
import { inRegion, speciesAt, SPECIES, type Species } from './habitat';

export interface Sprite {
  emoji: string;
  x: number; // global cells, centre
  y: number;
  flip: boolean; // mirror horizontally (emoji are drawn facing left)
  alpha: number;
  scale: number;
}

export interface WorldAccess {
  Z: number;
  chunk(cx: number, cy: number): ChunkData | undefined;
  isLandmark(gx: number, gy: number): boolean;
}

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const seedOf = (Z: number, cx: number, cy: number) => (Math.imul(cx, 73856093) ^ Math.imul(cy, 19349663) ^ Math.imul(Z, 83492791)) >>> 0;

const STEPS: [number, number, number][] = [[N, 0, -1], [E, 1, 0], [S, 0, 1], [W, -1, 0]];

/** Train for a main line: high-speed sets where countries have them, the odd heritage steam train. */
function trainFor(lon: number, lat: number, r: () => number): string[] {
  const at = (reg: string) => inRegion(reg, lon, lat);
  const hsr = at('japan') ? 0.55 : at('china') || at('korea') ? 0.45 : at('hsr_europe') ? 0.3 : 0;
  const x = r();
  if (x < hsr) return at('japan') && r() < 0.7 ? ['🚅', '🚄', '🚄'] : ['🚄', '🚄', '🚄'];
  if (x > 0.97) return ['🚂', '🚃', '🚃'];
  return ['🚆', '🚃', '🚃'];
}

/** Road vehicle mix by region: pickups in North America, tuk-tuks and scooters in south Asia… */
function carFor(lon: number, lat: number, lineKey: string, r: () => number): string {
  const at = (reg: string) => inRegion(reg, lon, lat);
  const pool: [string, number][] = [['🚗', 4], ['🚙', 2], ['🚕', 1], ['🚌', 1], ['🚚', 1], ['🚐', 0.7], ['🏍️', 0.3], ['🚓', 0.15], ['🚑', 0.1], ['🚒', 0.05]];
  if (lineKey === 'motorway') pool.push(['🚛', 1.5], ['🚚', 0.5]);
  if (at('n_america') || at('australia')) pool.push(['🛻', 2]);
  if (at('s_asia')) pool.push(['🛺', 3], ['🛵', 2], ['🏍️', 1.5]);
  if (at('se_asia')) pool.push(['🛵', 4], ['🏍️', 2], ['🛺', 0.5]);
  if (at('mediterranean')) pool.push(['🛵', 1]);
  if (at('africa') && !at('sahara_arabia')) pool.push(['🛺', 0.5], ['🚐', 1.5]);
  if (at('japan')) pool.push(['🚕', 1]);
  let x = r() * pool.reduce((a, [, w]) => a + w, 0);
  for (const [e, w] of pool) if ((x -= w) <= 0) return e;
  return '🚗';
}

export const VEHICLE_EMOJI = ['🚆', '🚃', '🚄', '🚅', '🚂', '🚗', '🚙', '🚕', '🚌', '🚚', '🚛', '🚐', '🛻', '🛺', '🛵', '🏍️', '🚓', '🚑', '🚒'];

/** What decides which species are out right now. */
export interface WorldEnv {
  season: Season | null; // null = from the date and latitude
  temp: number | null;
  frozen: boolean;
  night: boolean;
}
export const EFFECT_EMOJI = ['💦', '✨'];
const VIEW_CELLS = 124 * 70;
const FACE_SECONDS = 1.5;
const scaleOf = (sp: Species) => sp.scale ?? (sp.move === 'fly' ? 1.0 : 1.2);

interface Vehicle {
  home: string;
  li: number; // line class
  emojis: string[]; // head first; a train has carriages following it
  trail: [number, number][]; // visited cells, newest last
  next: [number, number];
  p: number; // progress from trail[last] to next, 0..1
  speed: number; // cells per second
  flip: boolean;
}

export interface Animal {
  home: string;
  sp: Species;
  cells: [number, number][]; // habitat cells in the home chunk
  x: number;
  y: number;
  tx: number;
  ty: number;
  vx: number;
  vy: number;
  speed: number;
  flip: boolean;
  timer: number;
  visible: boolean;
  wait: number;
  away: number; // > 0 while captured, seconds until it comes back
  shown: number; // seconds since it last appeared (faces show first)
}

interface Effect {
  emoji: string;
  x: number;
  y: number;
  age: number;
}

export class World {
  vehicles: Vehicle[] = [];
  animals: Animal[] = [];
  effects: Effect[] = [];
  private active = new Set<string>();
  private Z = -1;
  private rand = rng(1);
  env: WorldEnv = { season: null, temp: null, frozen: false, night: false };

  constructor(private access: WorldAccess, public opts: { vehicles: boolean; animals: boolean }) {}

  /** Make the active set of chunks exactly `chunks`, spawning and despawning as needed. */
  sync(chunks: { cx: number; cy: number }[]) {
    const Z = this.access.Z;
    if (Z !== this.Z) { this.vehicles = []; this.animals = []; this.effects = []; this.active.clear(); this.Z = Z; }
    const want = new Set<string>();
    for (const { cx, cy } of chunks) {
      const d = this.access.chunk(cx, cy);
      if (!d) continue;
      const key = chunkKey(Z, cx, cy);
      want.add(key);
      if (!this.active.has(key)) this.spawn(d, key);
    }
    for (const k of this.active) if (!want.has(k)) {
      this.vehicles = this.vehicles.filter((v) => v.home !== k);
      this.animals = this.animals.filter((a) => a.home !== k);
    }
    this.active = want;
  }

  /** Clear and respawn everything (e.g. after toggling vehicles/animals). */
  reset() {
    this.vehicles = [];
    this.animals = [];
    this.active.clear();
  }

  private spawn(d: ChunkData, key: string) {
    const r = rng(seedOf(d.Z, d.cx, d.cy));
    const ox = d.cx * CHUNK, oy = d.cy * CHUNK;
    const N2 = CHUNK * CHUNK;
    const [lon, lat] = globalToLonLat(d.Z, ox + CHUNK / 2, oy + CHUNK / 2);
    if (this.opts.vehicles) {
      LINE_CLASSES.forEach((lc, li) => {
        const cells: number[] = [];
        for (let i = 0; i < N2; i++) if (d.lineMasks[li][i] & 15) cells.push(i);
        if (!cells.length) return;
        const isRail = lc.key === 'rail';
        const per = isRail ? 45 : ({ motorway: 9, trunk: 12, primary: 20, secondary: 30, tertiary: 45, minor: 90 } as Record<string, number>)[lc.key] ?? 30;
        const count = Math.min(isRail ? 1 : 3, Math.floor(cells.length / per + r()));
        for (let k = 0; k < count; k++) {
          const i = cells[Math.floor(r() * cells.length)];
          const g: [number, number] = [ox + (i % CHUNK), oy + ((i / CHUNK) | 0)];
          const v: Vehicle = {
            home: key, li,
            emojis: isRail ? trainFor(lon, lat, r) : [carFor(lon, lat, lc.key, r)],
            trail: [g], next: g, p: 1,
            speed: (isRail ? 2.2 : lc.key === 'motorway' ? 1.8 : lc.key === 'trunk' ? 1.4 : lc.key === 'minor' ? 0.6 : 1.0) * (0.8 + r() * 0.4),
            flip: false,
          };
          this.advance(v);
          this.vehicles.push(v);
        }
      });
    }
    if (this.opts.animals) {
      const env = { season: this.env.season ?? seasonAt(lat), temp: this.env.temp, frozen: this.env.frozen };
      for (const sp of speciesAt(lon, lat, env)) {
        const cells: [number, number][] = [];
        // The phoenix only lives around volcanoes.
        const volcanoes = sp.nearVolcano ? (d.marks ?? []).filter((m) => m.emoji === '🌋' || m.emoji === '🗻') : null;
        if (volcanoes && !volcanoes.length) continue;
        for (let i = 0; i < N2; i++) {
          if (volcanoes && !volcanoes.some((m) => Math.hypot((m.i % CHUNK) - (i % CHUNK), ((m.i / CHUNK) | 0) - ((i / CHUNK) | 0)) < 7)) continue;
          if (this.habitatOk(sp, d, i)) cells.push([ox + (i % CHUNK), oy + ((i / CHUNK) | 0)]);
        }
        if (!cells.length) continue;
        // sp.max is "per screenful" (≈ VIEW_CELLS cells), so a chunk gets its share of that.
        const expected = Math.min(cells.length / sp.perCells, (sp.max * cells.length) / VIEW_CELLS);
        const count = Math.floor(expected + r());
        for (let k = 0; k < count; k++) {
          const [cx, cy] = cells[Math.floor(r() * cells.length)];
          const a: Animal = {
            home: key, sp, cells, x: cx + 0.5, y: cy + 0.5, tx: cx + 0.5, ty: cy + 0.5, vx: 0, vy: 0,
            speed: sp.group === 'vehicle' ? 0.4 + r() * 0.4 : sp.move === 'fly' ? (sp.scale ?? 1) * (2 + r() * 1.5) : sp.move === 'swim' ? 0.25 + r() * 0.2 : 0.4 + r() * 0.4,
            flip: r() < 0.5, timer: r() * 10, visible: sp.move !== 'walk' || sp.group === 'vehicle' || r() < 0.5, wait: r() * 3, away: 0, shown: 0,
          };
          if (sp.move === 'fly') this.pickTarget(a, 999);
          this.animals.push(a);
        }
      }
    }
  }

  private habitatOk(sp: Species, d: ChunkData, i: number): boolean {
    const gx = d.cx * CHUNK + (i % CHUNK), gy = d.cy * CHUNK + ((i / CHUNK) | 0);
    if (this.access.isLandmark(gx, gy)) return false;
    const wk = d.waterKind[i];
    const key = wk === 2 ? 'shore' : wk === 1 ? 'open' : wk === 3 ? 'water' : CELL_CLASSES[d.cls[i]].key;
    if (!sp.habitat.includes(key)) return false;
    if (wk && sp.sea !== undefined && (d.sea[i] === 1) !== sp.sea) return false;
    if (wk && this.env.frozen && !d.sea[i]) return false; // lakes are frozen
    if (sp.maxDensity !== undefined && d.density[i] > sp.maxDensity) return false;
    return true;
  }

  private habitatAt(sp: Species, gx: number, gy: number): boolean {
    const cx = Math.floor(gx / CHUNK), cy = Math.floor(gy / CHUNK);
    const d = this.access.chunk(cx, cy);
    return !!d && this.habitatOk(sp, d, (gy - cy * CHUNK) * CHUNK + (gx - cx * CHUNK));
  }

  private lineMask(li: number, gx: number, gy: number): number {
    const cx = Math.floor(gx / CHUNK), cy = Math.floor(gy / CHUNK);
    const d = this.access.chunk(cx, cy);
    return d ? d.lineMasks[li][(gy - cy * CHUNK) * CHUNK + (gx - cx * CHUNK)] : 0;
  }

  /** Arrived at `next`: push it to the trail and pick the following cell. */
  private advance(v: Vehicle) {
    const cur = v.next;
    const last = v.trail[v.trail.length - 1];
    if (cur[0] !== last[0] || cur[1] !== last[1]) v.trail.push(cur);
    if (v.trail.length > 8) v.trail.shift();
    const prev = v.trail.length > 1 ? v.trail[v.trail.length - 2] : null;
    const m = this.lineMask(v.li, cur[0], cur[1]);
    const options: [number, number][] = [];
    let straight: [number, number] | null = null;
    for (const [bit, dx, dy] of STEPS) {
      if (!(m & bit)) continue;
      const n: [number, number] = [cur[0] + dx, cur[1] + dy];
      if (prev && n[0] === prev[0] && n[1] === prev[1]) continue;
      if (!this.lineMask(v.li, n[0], n[1])) continue; // unloaded, or the line ends at a seam
      options.push(n);
      if (prev && n[0] - cur[0] === cur[0] - prev[0] && n[1] - cur[1] === cur[1] - prev[1]) straight = n;
    }
    // Prefer going straight; otherwise random turn; dead end → turn around.
    v.next = straight && this.rand() < 0.7 ? straight : options.length ? options[Math.floor(this.rand() * options.length)] : prev ?? cur;
    v.p = 0;
    const dx = v.next[0] - cur[0];
    if (dx !== 0) v.flip = dx > 0;
  }

  private pickTarget(a: Animal, radius: number) {
    for (let tries = 0; tries < 12; tries++) {
      let x: number, y: number;
      if (radius > 100) [x, y] = a.cells[Math.floor(this.rand() * a.cells.length)];
      else { x = Math.floor(a.x + (this.rand() * 2 - 1) * radius); y = Math.floor(a.y + (this.rand() * 2 - 1) * radius); }
      if (!this.habitatAt(a.sp, x, y)) continue;
      a.tx = x + 0.5;
      a.ty = y + 0.5;
      return;
    }
  }

  private respawnAt(a: Animal) {
    const [x, y] = a.cells[Math.floor(this.rand() * a.cells.length)];
    a.x = a.tx = x + 0.5;
    a.y = a.ty = y + 0.5;
  }

  update(dt: number, wind: Wind) {
    dt = Math.min(dt, 0.2);
    for (const v of this.vehicles) {
      v.p += v.speed * dt;
      let guard = 0;
      while (v.p >= 1 && guard++ < 4) { const rest = v.p - 1; this.advance(v); v.p = rest; }
    }
    const [wx, wy] = windVector(wind);
    for (const a of this.animals) {
      if (a.away > 0) {
        a.away -= dt;
        if (a.away <= 0) { this.respawnAt(a); a.visible = a.sp.move !== 'jump'; a.shown = 0; }
        continue;
      }
      a.shown += dt;
      if (a.sp.face && a.shown < FACE_SECONDS) continue; // the face pops up first, then it starts moving
      switch (a.sp.move) {
        case 'fly': {
          const dx = a.tx - a.x, dy = a.ty - a.y, d = Math.hypot(dx, dy);
          if (d < 1) this.pickTarget(a, 999);
          const steer = 1.5 * dt;
          a.vx += ((dx / (d || 1)) * a.speed - a.vx) * steer;
          a.vy += ((dy / (d || 1)) * a.speed - a.vy) * steer;
          a.x += (a.vx + wx * wind.speed * 0.03) * dt;
          a.y += (a.vy + wy * wind.speed * 0.03) * dt;
          if (Math.abs(a.vx) > 0.2) a.flip = a.vx > 0;
          break;
        }
        case 'jump': {
          // Fish: hidden, then jumps (🐟) for a moment, then leaves a splash (💦).
          a.timer -= dt;
          if (a.timer <= 0) {
            if (!a.visible) { this.respawnAt(a); a.visible = true; a.timer = 1.6; a.flip = this.rand() < 0.5; }
            else { a.visible = false; a.timer = 3 + this.rand() * 8; }
          }
          break;
        }
        default: {
          if ((a.sp.move === 'walk' || a.sp.move === 'still') && a.sp.group !== 'vehicle') {
            a.timer -= dt;
            if (a.timer <= 0) {
              a.visible = !a.visible;
              a.timer = a.visible ? 8 + this.rand() * 12 : 6 + this.rand() * 20;
              if (a.visible) { this.respawnAt(a); a.shown = 0; }
            }
          }
          if (a.sp.move === 'still') break; // food stays where it is
          const dx = a.tx - a.x, dy = a.ty - a.y, d = Math.hypot(dx, dy);
          if (d < 0.05) {
            a.wait -= dt;
            if (a.wait <= 0) { this.pickTarget(a, 2); a.wait = 1 + this.rand() * 4; }
          } else {
            const step = Math.min(d, a.speed * dt);
            a.x += (dx / d) * step;
            a.y += (dy / d) * step;
            if (Math.abs(dx) > 0.05) a.flip = dx > 0;
          }
        }
      }
    }
    for (const e of this.effects) e.age += dt;
    this.effects = this.effects.filter((e) => e.age < 0.8);
  }

  /** Visible emoji of an animal right now, or null when it can't be seen. */
  private animalEmoji(a: Animal): { emoji: string; dy: number } | null {
    if (a.away > 0 || !a.visible) return null;
    if ((a.sp.time === 'day' && this.env.night) || (a.sp.time === 'night' && !this.env.night)) return null;
    if (a.sp.move === 'jump') {
      const jumping = a.timer > 0.7;
      return { emoji: jumping ? a.sp.emoji : '💦', dy: jumping ? -Math.sin(((1.6 - a.timer) / 0.9) * Math.PI) * 0.5 : 0 };
    }
    return { emoji: a.sp.face && a.shown < FACE_SECONDS ? a.sp.face : a.sp.emoji, dy: 0 };
  }

  sprites(): Sprite[] {
    const out: Sprite[] = [];
    for (const v of this.vehicles) {
      v.emojis.forEach((e, k) => {
        const pos = this.along(v, k * 0.9);
        if (pos) out.push({ emoji: e, x: pos[0], y: pos[1], flip: v.flip, alpha: 1, scale: 1.15 });
      });
    }
    for (const a of this.animals) {
      const s = this.animalEmoji(a);
      if (!s) continue;
      if (a.sp.name === 'spider') out.push({ emoji: '🕸️', x: a.x, y: a.y, flip: false, alpha: 0.85, scale: 1.3 }); // its web, underneath
      out.push({ emoji: s.emoji, x: a.x, y: a.y + s.dy, flip: a.flip, alpha: 1, scale: s.emoji === '💦' ? 1.2 : scaleOf(a.sp) });
    }
    for (const e of this.effects) {
      out.push({ emoji: e.emoji, x: e.x, y: e.y - e.age * 0.6, flip: false, alpha: 1 - e.age / 0.8, scale: 1.2 });
    }
    return out;
  }

  /** The catchable animal nearest to (x, y) within `radius` cells. Splashes can't be caught. */
  hit(x: number, y: number, radius: number): Animal | null {
    let best: Animal | null = null, bestD = radius;
    for (const a of this.animals) {
      const s = this.animalEmoji(a);
      if (!s || s.emoji === '💦' || a.sp.group === 'vehicle') continue;
      const d = Math.hypot(a.x - x, a.y + s.dy - y);
      if (d < bestD) { bestD = d; best = a; }
    }
    return best;
  }

  capture(a: Animal) {
    this.effects.push({ emoji: '✨', x: a.x, y: a.y, age: 0 });
    a.away = 30 + this.rand() * 60; // comes back somewhere in its home chunk later
  }

  /** Point `back` cells behind the vehicle's head, following its trail. */
  private along(v: Vehicle, back: number): [number, number] | null {
    const cur = v.trail[v.trail.length - 1];
    if (back <= v.p) {
      const f = v.p - back;
      return [cur[0] + 0.5 + (v.next[0] - cur[0]) * f, cur[1] + 0.5 + (v.next[1] - cur[1]) * f];
    }
    let d = back - v.p;
    for (let k = v.trail.length - 1; k > 0; k--) {
      if (d <= 1) {
        const a = v.trail[k], b = v.trail[k - 1];
        return [a[0] + 0.5 + (b[0] - a[0]) * d, a[1] + 0.5 + (b[1] - a[1]) * d];
      }
      d -= 1;
    }
    return null;
  }

  /** Sprite scale → emojis drawn at it, so the view can pre-render exactly these. */
  static spriteNeeds(): Map<number, string[]> {
    const m = new Map<number, string[]>([[1.15, [...VEHICLE_EMOJI]], [1.2, [...EFFECT_EMOJI]], [1.3, ['🕸️']]]);
    for (const sp of SPECIES) {
      const sc = scaleOf(sp);
      m.set(sc, [...(m.get(sc) ?? []), sp.emoji, ...(sp.face ? [sp.face] : [])]);
    }
    return m;
  }
}
