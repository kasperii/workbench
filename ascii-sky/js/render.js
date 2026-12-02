// Draws one frame: constellation lines, stars faint → bright, solar-system bodies, labels, horizon.
import { mul, DEG, clamp } from './mathx.js';
import {
  GLYPH_SETS, MULTIPLE_GLYPH, TINTS, THEMES, band, glyphSize, baseAlpha, horizonFade, magLimit,
  zoomScale, shimmer, flickerAmp, SpriteAtlas,
} from './glyphs.js';
import { NEARBY, VARIABLE, MULTIPLE } from './catalog.js';

const FONT = 'ui-monospace, Menlo, Consolas, "DejaVu Sans Mono", "Noto Sans Symbols 2", "Segoe UI Symbol", monospace';
const LABEL_FONT = '11px ui-monospace, Menlo, Consolas, "DejaVu Sans Mono", monospace';
const VS15 = '︎'; // text presentation, so ♀ ♂ don't turn into emoji
const CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

export class Renderer {
  constructor(canvas, catalog) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.cat = catalog;
    this.atlas = new SpriteAtlas(112);
    const n = catalog.n;
    // Per-star flicker parameters, fixed at load.
    this.f1 = new Float32Array(n); this.f2 = new Float32Array(n);
    this.p1 = new Float32Array(n); this.p2 = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const slow = catalog.flags[i] & VARIABLE ? 0.4 : 1;
      this.f1[i] = (0.3 + Math.random() * 1.7) * slow;
      this.f2[i] = (0.3 + Math.random() * 1.7) * slow;
      this.p1[i] = Math.random() * 6.2832;
      this.p2[i] = Math.random() * 6.2832;
    }
    // Visible stars of the last frame, for tap-to-identify.
    this.vis = { n: 0, idx: new Int32Array(n), x: new Float32Array(n), y: new Float32Array(n), r: new Float32Array(n) };
    this.bodiesOnScreen = [];
    this.lineStarSet = new Set(catalog.lines);
    this.resize();
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = this.canvas.clientWidth, H = this.canvas.clientHeight;
    this.canvas.width = Math.round(W * dpr);
    this.canvas.height = Math.round(H * dpr);
    this.W = W; this.H = H; this.dpr = dpr;
  }

  // cam: rows [right, up, forward] in ENU. M: J2000 → ENU. opts: fov, theme, glyphs, toggles, time (s).
  draw({ cam, M, bodies, fov, opts, t, names, selected }) {
    const { ctx, cat, W, H } = this;
    const theme = THEMES[opts.theme] || THEMES.colour;
    const glyphs = GLYPH_SETS[opts.glyphs] || GLYPH_SETS.unicode;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, W, H);

    const V = mul(cam, M);
    const [v0, v1, v2] = V, U = M[2];
    const f = Math.min(W, H) / 2 / Math.tan((fov * DEG) / 2);
    const cx = W / 2, cy = H / 2;
    const zs = zoomScale(fov);
    const limit = magLimit(fov);
    const xyz = cat.xyz;
    const tintOf = (i) => theme.mono || TINTS[cat.tint[i]];

    // Project a catalog star; returns false when behind the camera or below the horizon.
    const P = { x: 0, y: 0, alt: 0 };
    const project = (i) => {
      const sx = xyz[i * 3], sy = xyz[i * 3 + 1], sz = xyz[i * 3 + 2];
      const pz = v2[0] * sx + v2[1] * sy + v2[2] * sz;
      if (pz <= 0.02) return false;
      const up = U[0] * sx + U[1] * sy + U[2] * sz;
      if (up <= 0) return false;
      P.x = cx + (f * (v0[0] * sx + v0[1] * sy + v0[2] * sz)) / pz;
      P.y = cy - (f * (v1[0] * sx + v1[1] * sy + v1[2] * sz)) / pz;
      P.alt = Math.asin(up) / DEG;
      return true;
    };

    // --- constellation lines -------------------------------------------------------------
    if (opts.lines) {
      const L = cat.lines;
      const buckets = [[], [], []]; // full, mid, faint (near horizon)
      for (let k = 0; k < L.length; k += 2) {
        const a = L[k], b = L[k + 1];
        if (!project(a)) continue;
        const ax = P.x, ay = P.y, aalt = P.alt;
        if (!project(b)) continue;
        const bx = P.x, by = P.y, balt = P.alt;
        const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
        const ga = (glyphSize(cat.mag[a]) * zs) / 2 + 5, gb = (glyphSize(cat.mag[b]) * zs) / 2 + 5;
        if (len <= ga + gb) continue;
        if ((ax < 0 && bx < 0) || (ax > W && bx > W) || (ay < 0 && by < 0) || (ay > H && by > H)) continue;
        const ux = dx / len, uy = dy / len;
        const fade = horizonFade(Math.min(aalt, balt));
        buckets[fade >= 1 ? 0 : fade > 0.6 ? 1 : 2].push(ax + ux * ga, ay + uy * ga, bx - ux * gb, by - uy * gb);
      }
      ctx.strokeStyle = theme.line;
      ctx.lineWidth = 1;
      [0.28, 0.18, 0.1].forEach((alpha, bi) => {
        const seg = buckets[bi];
        if (!seg.length) return;
        ctx.globalAlpha = alpha;
        ctx.beginPath();
        for (let s = 0; s < seg.length; s += 4) { ctx.moveTo(seg[s], seg[s + 1]); ctx.lineTo(seg[s + 2], seg[s + 3]); }
        ctx.stroke();
      });
    }

    // --- stars: project bright → faint, draw faint → bright -------------------------------
    const vis = this.vis;
    let nv = 0;
    const alphaArr = this._alpha ??= new Float32Array(cat.n);
    const sizeArr = this._size ??= new Float32Array(cat.n);
    for (let i = 0; i < cat.n; i++) {
      const mag = cat.mag[i];
      if (mag > limit) break;
      if (!project(i)) continue;
      let size = glyphSize(mag) * zs;
      if (P.x < -size || P.x > W + size || P.y < -size || P.y > H + size) continue;
      let alpha = baseAlpha(mag) * horizonFade(P.alt);
      if (opts.flicker) {
        const sh = shimmer(t, this.f1[i], this.p1[i], this.f2[i], this.p2[i]);
        alpha *= 1 - flickerAmp(mag, P.alt, cat.flags[i] & VARIABLE) * sh;
        if (mag < 1.5) size *= 0.95 + 0.1 * sh;
      }
      vis.idx[nv] = i; vis.x[nv] = P.x; vis.y[nv] = P.y; vis.r[nv] = size / 2;
      alphaArr[nv] = alpha; sizeArr[nv] = size;
      nv++;
    }
    vis.n = nv;
    const multi = MULTIPLE_GLYPH[opts.glyphs] || MULTIPLE_GLYPH.unicode;
    for (let k = nv - 1; k >= 0; k--) {
      const i = vis.idx[k];
      const b = band(cat.mag[i]);
      const glyph = cat.flags[i] & MULTIPLE && b >= 3 ? multi : glyphs[b];
      const sp = this.atlas.get(glyph, tintOf(i), FONT);
      const s = sizeArr[k], half = (s * sp.scale) / 2;
      ctx.globalAlpha = b === 6 ? alphaArr[k] * 0.85 : alphaArr[k];
      ctx.drawImage(sp.canvas, vis.x[k] - half, vis.y[k] - half, half * 2, half * 2);
      if (opts.nearby && cat.flags[i] & NEARBY) {
        const dot = this.atlas.get('°', tintOf(i), FONT), dh = (s * 0.55 * dot.scale) / 2;
        ctx.drawImage(dot.canvas, vis.x[k] + s * 0.55 - dh, vis.y[k] - s * 0.5 - dh, dh * 2, dh * 2);
      }
    }

    // --- Sun, Moon, planets --------------------------------------------------------------
    const projVec = (v) => {
      const pz = v2[0] * v[0] + v2[1] * v[1] + v2[2] * v[2];
      if (pz <= 0.02) return null;
      const up = U[0] * v[0] + U[1] * v[1] + U[2] * v[2];
      return {
        x: cx + (f * (v0[0] * v[0] + v0[1] * v[1] + v0[2] * v[2])) / pz,
        y: cy - (f * (v1[0] * v[0] + v1[1] * v[1] + v1[2] * v[2])) / pz,
        alt: Math.asin(clamp(up, -1, 1)) / DEG,
      };
    };
    this.bodiesOnScreen = [];
    for (const b of bodies || []) {
      const p = projVec(b.v);
      if (!p || p.alt <= -0.5) continue;
      const base = b.body === 'Sun' ? 30 : b.body === 'Moon' ? 28 : Math.max(16, glyphSize(b.mag));
      const size = base * zs;
      if (p.x < -size || p.x > W + size || p.y < -size || p.y > H + size) continue;
      const glyph = opts.glyphs === 'ascii' ? (b.body === 'Sun' ? 'O' : b.body === 'Moon' ? 'C' : b.name[0]) : b.glyph + VS15;
      const sp = this.atlas.get(glyph, theme.mono || b.tint, FONT);
      const half = (size * sp.scale) / 2;
      ctx.globalAlpha = Math.max(0.5, horizonFade(p.alt));
      ctx.drawImage(sp.canvas, p.x - half, p.y - half, half * 2, half * 2);
      this.bodiesOnScreen.push({ b, x: p.x, y: p.y, r: size / 2 });
    }

    // --- labels ----------------------------------------------------------------------------
    ctx.font = LABEL_FONT;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.ui;
    if (opts.labels) {
      const labelLimit = clamp(1.5 + (60 - fov) / 20, 1, 4);
      if (names) {
        ctx.globalAlpha = 0.55;
        for (let k = 0; k < nv; k++) {
          const i = vis.idx[k];
          if (cat.mag[i] > labelLimit) break;
          const name = names[i];
          if (name) ctx.fillText(name, vis.x[k] + vis.r[k] + (selected?.type === 'star' && selected.i === i ? 22 : 4), vis.y[k]);
        }
      }
      ctx.globalAlpha = 0.75;
      for (const o of this.bodiesOnScreen) ctx.fillText(o.b.name, o.x + o.r + (selected?.body === o.b.body ? 22 : 4), o.y);
    }

    // --- selection brackets ----------------------------------------------------------------
    if (selected) {
      let p = null, r = 8;
      if (selected.type === 'star') {
        if (project(selected.i)) { p = { x: P.x, y: P.y }; r = (glyphSize(cat.mag[selected.i]) * zs) / 2; }
      } else {
        const o = this.bodiesOnScreen.find((o) => o.b.body === selected.body);
        if (o) { p = o; r = o.r; }
      }
      if (p) {
        ctx.globalAlpha = 0.9;
        ctx.font = `${Math.round(18 + r * 0.6)}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText('[', p.x - r - 8, p.y);
        ctx.fillText(']', p.x + r + 8, p.y);
        ctx.textAlign = 'left';
        ctx.font = LABEL_FONT;
      }
    }

    // --- horizon and compass points ------------------------------------------------------
    ctx.globalAlpha = 0.6;
    ctx.strokeStyle = theme.horizon;
    ctx.beginPath();
    let pen = false;
    const [r0, r1, r2] = cam;
    for (let az = 0; az <= 360; az += 2) {
      const a = az * DEG, h = [Math.sin(a), Math.cos(a), 0];
      const pz = r2[0] * h[0] + r2[1] * h[1];
      if (pz <= 0.05) { pen = false; continue; }
      const x = cx + (f * (r0[0] * h[0] + r0[1] * h[1])) / pz;
      const y = cy - (f * (r1[0] * h[0] + r1[1] * h[1])) / pz;
      if (pen) ctx.lineTo(x, y); else ctx.moveTo(x, y);
      pen = true;
    }
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    ctx.font = '13px ' + FONT;
    CARDINALS.forEach((label, k) => {
      const a = k * 45 * DEG, h = [Math.sin(a), Math.cos(a), 0];
      const pz = r2[0] * h[0] + r2[1] * h[1];
      if (pz <= 0.05) return;
      const x = cx + (f * (r0[0] * h[0] + r0[1] * h[1])) / pz;
      const y = cy - (f * (r1[0] * h[0] + r1[1] * h[1])) / pz;
      if (x < -20 || x > W + 20 || y < -20 || y > H + 20) return;
      ctx.globalAlpha = k % 2 ? 0.45 : 0.85;
      ctx.fillText(label, x, y + 6);
    });
    ctx.globalAlpha = 1;
  }

  // Nearest star or body to a screen point, within reach of a finger.
  pick(x, y) {
    let best = null, bestD = 30;
    for (const o of this.bodiesOnScreen) {
      const d = Math.hypot(o.x - x, o.y - y) - o.r * 0.5;
      if (d < bestD) { bestD = d; best = { type: 'body', body: o.b.body }; }
    }
    const v = this.vis;
    for (let k = 0; k < v.n; k++) {
      // Favour brighter stars slightly: they are what people aim at.
      const d = Math.hypot(v.x[k] - x, v.y[k] - y) - v.r[k] * 0.5;
      if (d < bestD) { bestD = d; best = { type: 'star', i: v.idx[k] }; }
    }
    return best;
  }
}
