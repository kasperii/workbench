// Weather you can see: falling snow and rain, fog banks, drifting clouds, wind dashes
// and lightning. Particles live in global cell coordinates, so they stay put while you pan.
import type { Sky } from '../data/weather';
import type { Sprite } from './agents';
import { windVector, type Wind } from './animate';

export interface SkyState {
  sky: Sky;
  intensity: number; // 0..1
  cloudCover: number; // %
  wind: Wind;
  night: boolean;
}

interface Particle {
  kind: 'snow' | 'rain' | 'fog' | 'cloud' | 'dash' | 'leaf';
  x: number;
  y: number;
  age: number;
  life: number;
  seed: number;
}

export const WEATHER_EMOJI = ['❄️', '💧', '🌫️', '☁️', '💨', '⚡'];
export const WEATHER_SCALES = [0.55, 0.7, 1, 2.2, 4.5];

export class WeatherFx {
  private ps: Particle[] = [];
  private flashT = 99;
  private nextFlash = 5;
  private bolt: { x: number; y: number } | null = null;
  clouds = true;
  wind = true;
  /** Is there a leafy tree at this cell? Leaves only blow off trees. */
  treeAt: (gx: number, gy: number) => boolean = () => false;
  /** 🍃 normally, a mix with 🍂 in autumn, none when trees are bare or snowy */
  leaves: string[] = ['🍃'];

  /** Advance particles for the visible cell range [c0..c1]×[r0..r1]. */
  update(dt: number, s: SkyState, c0: number, r0: number, c1: number, r1: number) {
    const w = c1 - c0 + 1, h = r1 - r0 + 1, area = w * h;
    const [vx, vy] = windVector(s.wind);
    const ws = s.wind.speed;
    const rand = Math.random;
    const target: Record<Particle['kind'], number> = {
      snow: s.sky === 'snow' ? Math.min(320, (area / 40) * (0.3 + s.intensity)) : 0,
      rain: s.sky === 'rain' || s.sky === 'storm' || s.sky === 'drizzle' ? Math.min(360, (area / 30) * (s.sky === 'drizzle' ? 0.35 : 0.3 + s.intensity)) : 0,
      fog: s.sky === 'fog' ? area / 180 : 0,
      cloud: this.clouds ? (area / 520) * (s.sky === 'clear' ? 0 : Math.max(0.25, s.cloudCover / 100)) : 0,
      dash: this.wind ? Math.min(30, Math.max(0, ws - 2.5) * 2) * (area / 9000) : 0,
      leaf: this.leaves.length ? Math.min(60, Math.max(0, ws - 2) * 4) * (area / 9000) : 0,
    };
    const count: Record<string, number> = { snow: 0, rain: 0, fog: 0, cloud: 0, dash: 0, leaf: 0 };
    const margin = 6;
    const out = (p: Particle) => p.x < c0 - margin || p.x > c1 + margin || p.y < r0 - margin || p.y > r1 + margin;
    const alive: Particle[] = [];
    for (const p of this.ps) {
      p.age += dt;
      switch (p.kind) {
        case 'snow':
          p.y += (1.1 + (p.seed % 0.5)) * dt + vy * ws * 0.08 * dt;
          p.x += (Math.sin(p.age * 1.5 + p.seed * 10) * 0.4 + vx * ws * 0.12) * dt;
          break;
        case 'rain':
          p.y += 9 * dt;
          p.x += vx * ws * 0.3 * dt;
          break;
        case 'fog':
        case 'cloud':
          p.x += vx * Math.max(0.3, ws * 0.12) * dt;
          p.y += vy * Math.max(0.3, ws * 0.12) * dt;
          break;
        case 'dash':
          p.x += vx * (3 + ws * 0.4) * dt;
          p.y += vy * (3 + ws * 0.4) * dt;
          break;
        case 'leaf': {
          // Carried downwind, tumbling across the wind.
          const wob = Math.sin(p.age * 5 + p.seed * 20);
          p.x += (vx * (1 + ws * 0.25) - vy * wob * 0.8) * dt;
          p.y += (vy * (1 + ws * 0.25) + vx * wob * 0.8 + 0.15) * dt;
          break;
        }
      }
      // Falling things that leave the bottom re-enter at the top, so the screen stays evenly filled.
      if ((p.kind === 'snow' || p.kind === 'rain') && p.y > r1 + 1) { p.y = r0 - 1 - rand() * 2; p.x = c0 + rand() * w; }
      if (p.age > p.life || out(p) || count[p.kind] >= target[p.kind]) continue;
      count[p.kind]++;
      alive.push(p);
    }
    // Top up. Clouds and fog enter from upwind edges once the screen is filled.
    for (const kind of Object.keys(target) as Particle['kind'][]) {
      let need = Math.floor(target[kind]) - count[kind];
      for (; need > 0; need--) {
        const p: Particle = { kind, x: c0 + rand() * w, y: r0 + rand() * h, age: 0, life: 1e9, seed: rand() };
        if (kind === 'dash') { p.life = 1.2 + rand() * 0.8; }
        if (kind === 'leaf') {
          // Only from a tree: a few tries to find one in view; otherwise skip this frame.
          let ok = false;
          for (let k = 0; k < 6 && !ok; k++) {
            p.x = c0 + rand() * w;
            p.y = r0 + rand() * h;
            ok = this.treeAt(Math.floor(p.x), Math.floor(p.y));
          }
          if (!ok) break;
          p.life = 1.8 + rand() * 1.8;
          p.seed = rand();
        }
        if (kind === 'cloud' || kind === 'fog') {
          p.life = 60 + rand() * 60;
          if (this.ps.length) { // enter from upwind side
            if (Math.abs(vx) > Math.abs(vy)) p.x = vx > 0 ? c0 - 4 : c1 + 4;
            else p.y = vy > 0 ? r0 - 4 : r1 + 4;
          }
        }
        alive.push(p);
      }
    }
    this.ps = alive;

    // Lightning.
    this.flashT += dt;
    if (s.sky === 'storm') {
      this.nextFlash -= dt;
      if (this.nextFlash <= 0) {
        this.flashT = 0;
        this.nextFlash = 4 + rand() * 10;
        this.bolt = { x: c0 + rand() * w, y: r0 + rand() * h * 0.7 };
      }
    }
  }

  /** Sprites to draw above everything else. */
  sprites(wind: Wind): Sprite[] {
    const out: Sprite[] = [];
    const dashFlip = windVector(wind)[0] > 0; // 💨 points left
    for (const p of this.ps) {
      const fade = Math.min(1, p.age / 1.5, (p.life - p.age) / 1.5);
      switch (p.kind) {
        case 'snow': out.push({ emoji: '❄️', x: p.x, y: p.y, flip: false, alpha: 1, scale: 0.8 }); break;
        case 'rain': out.push({ emoji: '💧', x: p.x, y: p.y, flip: false, alpha: 0.8, scale: 0.6 }); break;
        case 'fog': out.push({ emoji: '🌫️', x: p.x, y: p.y, flip: false, alpha: 0.4 * fade, scale: 4.5 }); break;
        case 'cloud': out.push({ emoji: '☁️', x: p.x, y: p.y, flip: false, alpha: 0.5 * fade, scale: 4.5 }); break;
        case 'leaf': {
          const a = Math.min(1, p.age / 0.3, (p.life - p.age) / 0.6);
          const e = this.leaves[Math.floor(p.seed * this.leaves.length)];
          out.push({ emoji: e, x: p.x, y: p.y, flip: Math.sin(p.age * 6 + p.seed * 9) > 0, alpha: a, scale: 0.6 });
          break;
        }
        case 'dash': {
          const a = Math.sin((p.age / p.life) * Math.PI);
          out.push({ emoji: '💨', x: p.x, y: p.y, flip: dashFlip, alpha: 0.85 * a, scale: 1 });
          break;
        }
      }
    }
    if (this.bolt && this.flashT < 0.35) out.push({ emoji: '⚡', x: this.bolt.x, y: this.bolt.y, flip: false, alpha: 1 - this.flashT / 0.35, scale: 2.2 });
    return out;
  }

  /** Full-screen tint: night shade and lightning flash. */
  overlay(s: SkyState): string | null {
    if (this.flashT < 0.15) return `rgba(255,255,255,${0.45 * (1 - this.flashT / 0.15)})`;
    if (s.night) return 'rgba(18,28,70,0.22)';
    if (s.sky === 'storm') return 'rgba(40,40,60,0.12)';
    return null;
  }
}
