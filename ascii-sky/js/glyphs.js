// Glyph choice, size, opacity and flicker; and the sprite atlas they are drawn from.
import { clamp } from './mathx.js';

export const GLYPH_SETS = {
  unicode: ['✹', '✦', '*', '+', '·', '.', '.'],
  ascii: ['@', '#', '*', '+', ':', '.', '.'],
};
export const MULTIPLE_GLYPH = { unicode: '∴', ascii: ':' };

// Spectral tints: O/B, A, F, G, K, M.
export const TINTS = ['#9bb0ff', '#cad7ff', '#f8f7ff', '#fff4ea', '#ffd2a1', '#ffad51'];

export const THEMES = {
  colour: { bg: '#000', mono: null, line: '#6f7f9f', ui: '#b8c2d8', horizon: '#3a4660' },
  terminal: { bg: '#000', mono: '#3dff7a', line: '#1f8a45', ui: '#3dff7a', horizon: '#1a5c30' },
  red: { bg: '#000', mono: '#ff3b2f', line: '#8a1d18', ui: '#ff4a3d', horizon: '#5c1410' },
};

// Glyph band by apparent magnitude (index into a glyph set).
export function band(mag) {
  if (mag < -0.5) return 0;
  if (mag < 0.5) return 1;
  if (mag < 1.5) return 2;
  if (mag < 2.5) return 3;
  if (mag < 3.5) return 4;
  if (mag < 4.5) return 5;
  return 6;
}

// Size in CSS px at 60° FOV, interpolated continuously through the band centres.
const SIZE_PTS = [[-1, 28], [0, 22], [1, 18], [2, 15], [3, 13], [4, 11], [5.5, 9], [6.5, 8]];
export function glyphSize(mag) {
  if (mag <= SIZE_PTS[0][0]) return SIZE_PTS[0][1];
  for (let i = 1; i < SIZE_PTS.length; i++) {
    const [m1, s1] = SIZE_PTS[i];
    if (mag <= m1) {
      const [m0, s0] = SIZE_PTS[i - 1];
      return s0 + ((mag - m0) / (m1 - m0)) * (s1 - s0);
    }
  }
  return SIZE_PTS[SIZE_PTS.length - 1][1];
}

// Base opacity from magnitude, then dimmed towards the horizon (hidden below it).
export const baseAlpha = (mag) => clamp(1 - (mag - 2) / 4, 0.35, 1);
export const horizonFade = (altDeg) => (altDeg <= 0 ? 0 : altDeg >= 10 ? 1 : 0.35 + 0.065 * altDeg);

// Faintest magnitude drawn at a given field of view (keeps on-screen density roughly constant).
export const magLimit = (fov) => (fov <= 60 ? 6.5 : clamp(6.5 - ((fov - 60) / 40) * 1.5, 4.5, 6.5));

// Glyphs grow with roughly the square root of the zoom factor.
export const zoomScale = (fov) => Math.sqrt(60 / fov);

// Two multiplied sines: an irregular shimmer in [0, 1].
export const shimmer = (t, f1, p1, f2, p2) => 0.5 * (1 + Math.sin(6.2832 * f1 * t + p1) * Math.sin(6.2832 * f2 * t + p2));

export function flickerAmp(mag, altDeg, variable) {
  let a = 0.1 + clamp((mag - 0) / 5, 0, 1) * 0.25;
  if (altDeg < 30) a *= 1 + (30 - altDeg) / 30;
  if (variable) a *= 1.8;
  return Math.min(a, 0.8);
}

// Pre-rendered glyph sprites, centred on the glyph's ink (so '.' sits where the star is).
export class SpriteAtlas {
  constructor(px = 96) { this.px = px; this.cache = new Map(); }

  get(glyph, color, font) {
    const key = glyph + '|' + color + '|' + font;
    let s = this.cache.get(key);
    if (!s) { s = this.render(glyph, color, font); this.cache.set(key, s); }
    return s;
  }

  render(glyph, color, font) {
    const fontPx = this.px / 2, size = this.px;
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.font = `${fontPx}px ${font}`;
    g.fillStyle = color;
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    const m = g.measureText(glyph);
    const left = m.actualBoundingBoxLeft ?? 0, right = m.actualBoundingBoxRight ?? m.width;
    const asc = m.actualBoundingBoxAscent ?? fontPx * 0.7, desc = m.actualBoundingBoxDescent ?? 0;
    // Ink centre relative to the text origin.
    const cx = (right - left) / 2, cy = (desc - asc) / 2;
    g.fillText(glyph, size / 2 - cx, size / 2 - cy);
    // Scale so that a star of "size N" draws its font at N px: sprite edge = 2 × font size.
    return { canvas: c, scale: size / fontPx };
  }

  clear() { this.cache.clear(); }
}
