/* OpenEuroLLM — twenty candidate marks and their thinking motion.
 *
 * Every mark is drawn in a 100×100 box centred on (0,0) and comes with:
 *   svg       the resting mark (single colour, currentColor)
 *   particle  the glyph used in the thinking ring (twelve of them, like the EU circle)
 *   anchors   where the ring particles land when the thought resolves into the mark
 *   family    'star' (hints at the star) or 'node' (leans towards networks / language models)
 *   feel      'human' (curved paths, overshoot, liquid merging) or 'mechanical' (straight, ordered, drawn-in)
 *
 * Classes inside the markup drive the assemble animation:
 *   .oe-d   strokes that draw themselves in   (--draw 0…1, optional --d0 delay / --sp speed)
 *   .oe-f   fills that fade in                (--fill 0…1)
 */
(function (global) {
  'use strict';

  const TAU = Math.PI * 2, RING = 38, BASE = TAU / 3600;
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const lerp = (a, b, t) => a + (b - a) * t;
  const mod = (a, m) => ((a % m) + m) % m;
  const ease = (t) => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const outBack = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
  const rnd = (i, n) => { const x = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); };

  /* ---------- geometry ---------- */
  const f = (v) => Math.round(v * 100) / 100;
  const pt = (deg, r, c = [0, 0]) => { const a = deg * Math.PI / 180; return [c[0] + r * Math.sin(a), c[1] - r * Math.cos(a)]; };
  const P = (p) => f(p[0]) + ' ' + f(p[1]);
  const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
  const mul = (a, k) => [a[0] * k, a[1] * k];
  const len = (a) => Math.hypot(a[0], a[1]);
  const norm = (a) => mul(a, 1 / (len(a) || 1));
  const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
  const angOf = (p) => mod(Math.atan2(p[0], -p[1]) * 180 / Math.PI, 360);   // 0° = up, clockwise

  function starPts(R, r, c = [0, 0], rot = 0, n = 5) {
    const out = [];
    for (let i = 0; i < n * 2; i++) out.push(pt(rot + i * 180 / n, i % 2 ? r : R, c));
    return out;
  }
  // Closed polygon with corners softened by a quadratic curve.
  function rounded(pts, rad) {
    const n = pts.length, seg = [];
    for (let i = 0; i < n; i++) {
      const p = pts[i], a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
      const cut = (q) => mix(p, q, Math.min(rad / len(sub(q, p)), .5));
      seg.push([cut(a), p, cut(b)]);
    }
    let d = 'M' + P(seg[0][0]);
    for (let i = 0; i < n; i++) d += 'Q' + P(seg[i][1]) + ' ' + P(seg[i][2]) + 'L' + P(seg[(i + 1) % n][0]);
    return d + 'Z';
  }
  // A brush stroke: tapered from w0 to w1 along a gently bent spine, round at both ends.
  function taper(p0, p1, w0, w1, bend = 0) {
    const nd = norm([-(p1[1] - p0[1]), p1[0] - p0[0]]);
    const ctrl = add(mix(p0, p1, .5), mul(nd, bend));
    const K = 14, L = [], R = [];
    let tip, base;
    for (let k = 0; k <= K; k++) {
      const t = k / K;
      const p = add(add(mul(p0, (1 - t) ** 2), mul(ctrl, 2 * (1 - t) * t)), mul(p1, t * t));
      const tg = norm(add(mul(sub(ctrl, p0), 2 * (1 - t)), mul(sub(p1, ctrl), 2 * t)));
      const n = [-tg[1], tg[0]], w = lerp(w0, w1, t) / 2;
      L.push(add(p, mul(n, w))); R.push(sub(p, mul(n, w)));
      if (k === 0) base = { p, tg, n, w };
      if (k === K) tip = { p, tg, n, w };
    }
    const cap = (c, dir) => {
      const o = [];
      for (let j = 1; j < 8; j++) {
        const phi = j / 8 * Math.PI;
        o.push(add(c.p, add(mul(c.n, Math.cos(phi) * c.w * dir), mul(c.tg, Math.sin(phi) * c.w * dir))));
      }
      return o;
    };
    const all = [...L, ...cap(tip, 1), ...R.reverse(), ...cap(base, -1)];
    return 'M' + all.map(P).join('L') + 'Z';
  }
  function segDist(p, a, b) {
    const ab = sub(b, a), t = clamp(((p[0] - a[0]) * ab[0] + (p[1] - a[1]) * ab[1]) / (ab[0] ** 2 + ab[1] ** 2));
    return len(sub(p, add(a, mul(ab, t))));
  }
  function inPoly(p, poly) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  // Catmull-Rom through points → cubic Bézier path.
  function smooth(pts) {
    let d = 'M' + P(pts[0]);
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      const c1 = add(p1, mul(sub(p2, p0), 1 / 6)), c2 = sub(p2, mul(sub(p3, p1), 1 / 6));
      d += 'C' + P(c1) + ' ' + P(c2) + ' ' + P(p2);
    }
    return d;
  }

  /* ---------- markup helpers ---------- */
  const stroke = (w) => `fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"`;
  const line = (d, w, stage = '') => `<path d="${d}" ${stroke(w)} pathLength="1" class="oe-d" ${stage ? `style="${stage}"` : ''}/>`;
  const fill = (d, extra = '') => `<path d="${d}" fill="currentColor" class="oe-f" ${extra}/>`;
  const dot = (p, r, extra = '') => `<circle cx="${f(p[0])}" cy="${f(p[1])}" r="${f(r)}" fill="currentColor" class="oe-f" ${extra}/>`;
  const ring = (c, r, w) => `<circle cx="${f(c[0])}" cy="${f(c[1])}" r="${f(r)}" ${stroke(w)} pathLength="1" class="oe-d"/>`;
  const stage = (d0, sp) => `--d0:${d0};--sp:${sp}`;

  const DOT = `<circle r="4.4" fill="currentColor"/>`;
  const MINI_STAR = `<path d="${rounded(starPts(8.6, 3.7), .9)}" fill="currentColor"/>`;

  /* ---------- the twenty marks ---------- */
  const LOGOS = [];
  const def = (o) => LOGOS.push(o);

  // 1 — Cut paper
  function cutStar(k, c) {
    const A = [-9, 63, 151, 207, 283], TR = [48, 32, 41, 30, 36], IR = [15, 13.5, 16.5, 13, 14.5];
    const pts = [];
    for (let i = 0; i < 5; i++) {
      pts.push(pt(A[i], TR[i] * k, c));
      pts.push(pt((A[i] + (i === 4 ? A[0] + 360 : A[i + 1])) / 2, IR[i] * k, c));
    }
    const bulge = [3.2, 4.4, 1.6, 3.8, 2.4, 4.8, 2, 3.4, 4.2, 1.8];
    let d = 'M' + P(pts[0]);
    for (let j = 0; j < 10; j++) {
      const a = pts[j], b = pts[(j + 1) % 10], m = mix(a, b, .5);
      d += 'Q' + P(add(m, mul(norm(sub(c, m)), bulge[j] * k))) + ' ' + P(b);
    }
    return { d: d + 'Z', tips: A.map((a, i) => pt(a, TR[i] * k * .8, c)) };
  }
  {
    const s = cutStar(1, [2, 4]);
    def({ name: 'Cut paper', family: 'star', feel: 'human', goo: true,
      note: 'Scissors, not a ruler. Five uneven points, one reaching further: a star cut by hand.',
      svg: fill(s.d), particle: `<path d="${cutStar(.21, [0, 0]).d}" fill="currentColor"/>`, anchors: s.tips });
  }

  // 2 — Open pentagram
  {
    const c = [0, 4], T = [0, 72, 144, 216, 288].map((a) => pt(a, 40, c));
    const d = 'M' + [T[0], T[2], T[4], T[1], T[3], mix(T[3], T[0], .72)].map(P).join('L');
    def({ name: 'Open pentagram', family: 'star', feel: 'mechanical',
      note: 'The star you draw without lifting the pen, left open on the last stroke. Open by design.',
      svg: line(d, 7.5), particle: `<circle r="3.8" fill="currentColor"/>`, anchors: T });
  }

  // 3 — Twelve rays
  {
    let svg = '';
    const anchors = [];
    for (let i = 0; i < 12; i++) {
      const a = i * 30, long = i % 2 === 0, r1 = long ? 45 : 31;
      svg += fill(taper(pt(a, 12), pt(a, r1), long ? 8 : 6.5, 2.6));
      anchors.push([...pt(a, (12 + r1) / 2), 1.35, a]);
    }
    def({ name: 'Twelve rays', family: 'star', feel: 'mechanical', radial: true,
      note: 'Twelve, the number of the EU circle, turned into light. Long and short rays alternate like a pulse.',
      svg, particle: `<path d="${taper([0, 4.5], [0, -4.5], 4.2, 2)}" fill="currentColor"/>`, anchors });
  }

  // 4 — Comet quill
  {
    const C = [8, -8];
    const arms = [[0, 24, 10, 4.5, 1.5], [72, 24, 10, 4.5, -1.2], [144, 22, 10, 4.5, 1.4], [216, 56, 10.5, 3, 4], [288, 23, 10, 4.5, -1.5]];
    let svg = '';
    for (const [a, l, w0, w1, b] of arms) svg += fill(taper(C, pt(a, l, C), w0, w1, b));
    svg += dot(C, 6.5);
    let mini = '';
    for (let i = 0; i < 5; i++) mini += `<path d="${taper([0, 0], pt(i * 72, 8), 3.4, 1.8)}" fill="currentColor"/>`;
    def({ name: 'Comet quill', family: 'star', feel: 'human', goo: true,
      note: 'An asterisk whose one stroke keeps going: a star that writes.',
      svg, particle: mini, anchors: arms.map(([a, l]) => pt(a, l * .85, C)) });
  }

  // 5 — Speech star
  {
    const B = [4, -5], r = 34;
    const p240 = pt(240, r, B), p208 = pt(208, r, B), tip = [-36, 42];
    const bubble = `M${P(p240)}A${r} ${r} 0 1 1 ${P(p208)}Q-20 37 ${P(tip)}Q-31 27 ${P(p240)}Z`;
    const star = rounded(starPts(19, 8, B), 1.6);
    def({ name: 'Speech star', family: 'star', feel: 'human', goo: true,
      note: 'Language with Europe at its core: the star is what is left when the bubble speaks.',
      svg: fill(bubble + star, 'fill-rule="evenodd"'), particle: MINI_STAR,
      anchors: [...Array(12).keys()].map((i) => pt(i * 30, 30, B)) });
  }

  // 6 — Ink asterisk
  {
    const C = [1, 1];
    const A = [3, 62, 118, 181, 238, 299], Ls = [42, 37, 44, 39, 36, 43], W = [11, 10, 11.5, 10.5, 10, 11], Bd = [2.5, -2, 1.5, -3, 2, -1.5];
    let svg = '';
    A.forEach((a, i) => { svg += fill(taper(C, pt(a, Ls[i], C), W[i], 3.8, Bd[i])); });
    svg += dot(C, 8);
    let mini = '';
    for (let i = 0; i < 6; i++) mini += `<path d="${taper([0, 0], pt(i * 60, 8), 3, 1.5)}" fill="currentColor"/>`;
    def({ name: 'Ink asterisk', family: 'star', feel: 'human', goo: true,
      note: 'Six brush strokes. The asterisk is the footnote of written language; here it is drawn, not typeset.',
      svg, particle: mini, anchors: A.map((a, i) => pt(a, Ls[i] * .85, C)) });
  }

  // 7 — Folded star
  {
    const c = [0, 3], S = starPts(46, 17, c);
    let svg = '';
    for (let i = 0; i < 5; i++) svg += fill(`M${P(c)}L${P(S[2 * i])}L${P(S[2 * i + 1])}Z`);
    def({ name: 'Pinwheel', family: 'star', feel: 'mechanical',
      note: 'Half of every point, folded away. What is left is a star that already turns.',
      svg, particle: MINI_STAR, anchors: [0, 72, 144, 216, 288].map((a) => pt(a, 38, c)) });
  }

  // 8 — Halftone star
  {
    const c = [0, 4], S = starPts(49, 20, c);
    let svg = '';
    for (let row = -7; row <= 7; row++) for (let col = -7; col <= 7; col++) {
      const p = [col * 7.6 + (mod(row, 2) ? 3.8 : 0), row * 6.6 + 4];
      if (!inPoly(p, S)) continue;
      let d = Infinity;
      for (let i = 0; i < 10; i++) d = Math.min(d, segDist(p, S[i], S[(i + 1) % 10]));
      const K = len(sub(p, c)) / 49;
      svg += `<circle cx="${f(p[0])}" cy="${f(p[1])}" r="${f(1.05 + 2.55 * clamp(d / 11))}" fill="currentColor" style="opacity:clamp(0, calc((var(--fill, 1) * 1.6 - ${f(K * .6)}) * 3), 1)"/>`;
    }
    def({ name: 'Halftone star', family: 'star', feel: 'mechanical',
      note: 'A star made of points of different weight, the way a model sees an image: density, signal, data.',
      svg, particle: `<circle r="3.6" fill="currentColor"/>`, anchors: [c, ...[0, 72, 144, 216, 288].map((a) => pt(a, 24, c))] });
  }

  // 9 — Breakout
  {
    const O = [0, 3], r = 33;
    const S = starPts(21, 9, O, 36);
    S[0] = pt(36, 47, O);                       // one point reaches out through the gap
    const svg = line(`M${P(pt(58, r, O))}A${r} ${r} 0 1 1 ${P(pt(14, r, O))}`, 6.5) + fill(rounded(S, 1.2));
    def({ name: 'Breakout', family: 'star', feel: 'mechanical',
      note: 'Europe\'s ring, opened by one point of the star reaching through it.',
      svg, particle: MINI_STAR, anchors: [...Array(12).keys()].map((i) => pt(i * 30, r, O)) });
  }

  // 10 — Negative star
  {
    const c = [0, 2], R = 40;
    const hit = (a, b) => {          // where segment a→b leaves the circle
      const d = sub(b, a), m = sub(a, c);
      const A = d[0] ** 2 + d[1] ** 2, Bq = 2 * (m[0] * d[0] + m[1] * d[1]), C = m[0] ** 2 + m[1] ** 2 - R * R;
      return add(a, mul(d, (-Bq + Math.sqrt(Bq * Bq - 4 * A * C)) / (2 * A)));
    };
    let svg = '';
    for (let i = 0; i < 5; i++) {
      const I = pt(36 + 72 * i, 19, c), A = hit(I, pt(72 * i, 56, c)), B = hit(I, pt(72 * (i + 1), 56, c));
      const q1 = add(I, mul(norm(sub(A, I)), 3)), q2 = add(I, mul(norm(sub(B, I)), 3));
      svg += fill(`M${P(q1)}L${P(A)}A${R} ${R} 0 0 1 ${P(B)}L${P(q2)}Q${P(I)} ${P(q1)}Z`);
    }
    def({ name: 'Negative star', family: 'star', feel: 'mechanical',
      note: 'Nothing is drawn: the star is the space between five parts of one whole.',
      svg, particle: MINI_STAR, anchors: [36, 108, 180, 252, 324].map((a) => pt(a, 30, c)) });
  }

  // 11 — Attention ring
  {
    const N = [...Array(12).keys()].map((i) => pt(i * 30, 36));
    const chords = [[6, 4], [8, 2.6], [4, 1.8], [10, 1.2]];
    let svg = '';
    chords.forEach(([j, w], k) => {
      const ctl = mul(mix(N[1], N[j], .5), .35);
      svg += line(`M${P(N[1])}Q${P(ctl)} ${P(N[j])}`, w, stage(k * .12, 2));
    });
    N.forEach((p, i) => { svg += dot(p, i === 1 ? 6.8 : 4.6); });
    def({ name: 'Attention ring', family: 'node', feel: 'mechanical',
      note: 'The EU ring of twelve as tokens, one attending to the others. The attention weights become line weights.',
      svg, particle: DOT, anchors: N.map((p, i) => [...p, i === 1 ? 6.8 / 4.4 : 4.6 / 4.4]) });
  }

  // 12 — Constellation
  {
    const N = [[-38, 20, 5], [-18, -12, 4], [4, 4, 8], [24, -34, 4.5], [38, 14, 5.5]];
    const E = [[0, 1, 3], [1, 2, -2.5], [2, 3, 2], [2, 4, -3]];
    let svg = '';
    E.forEach(([a, b, bend], k) => {
      const A = N[a], B = N[b], m = mix(A, B, .5), n = norm([-(B[1] - A[1]), B[0] - A[0]]);
      svg += line(`M${P(A)}Q${P(add(m, mul(n, bend)))} ${P(B)}`, 2.4, stage(k * .15, 2.2));
    });
    N.forEach(([x, y, r]) => { svg += dot([x, y], r); });
    def({ name: 'Constellation', family: 'node', feel: 'human',
      note: 'Five points joined by hand. A network, and the oldest way of finding a star.',
      svg, particle: DOT, anchors: N.map(([x, y, r]) => [x, y, r / 4.4]) });
  }

  // 13 — Layers
  {
    const cols = [[[-32, -15], [-32, 15]], [[0, -28], [0, 0], [0, 28]], [[32, -15], [32, 15]]];
    let svg = '';
    for (let l = 0; l < 2; l++) for (const a of cols[l]) for (const b of cols[l + 1]) svg += line(`M${P(a)}L${P(b)}`, 2.6, stage(l * .4, 1.7));
    const nodes = cols.flat();
    nodes.forEach((p) => { svg += dot(p, 6.2); });
    def({ name: 'Layers', family: 'node', feel: 'mechanical',
      note: 'Two, three, two: a neural network reduced to its twelve connections.',
      svg, particle: DOT, anchors: nodes.map((p) => [...p, 6.2 / 4.4]) });
  }

  // 14 — Language tree
  {
    const J2 = [-6, 12], J3 = [10, -8];
    const T = [[-40, -6], [-22, -34], [4, -42], [30, -32], [42, -6]];
    const segs = [[[-2, 44], J2, 6.5, 3, 0], [J2, T[0], 4, -5, .3], [J2, J3, 5, 2, .3], [J2, T[1], 3.6, -3, .45],
      [J3, T[2], 3.6, -2, .6], [J3, T[3], 3.6, 2, .6], [J3, T[4], 3.6, 3, .6]];
    let svg = '';
    for (const [a, b, w, bend, d0] of segs) {
      const m = mix(a, b, .5), n = norm([-(b[1] - a[1]), b[0] - a[0]]);
      svg += line(`M${P(a)}Q${P(add(m, mul(n, bend)))} ${P(b)}`, w, stage(d0, 2.6));
    }
    T.forEach((p) => { svg += dot(p, 5); });
    def({ name: 'Language tree', family: 'node', feel: 'human',
      note: 'European languages grow from shared roots. Every branch ends in a node.',
      svg, particle: DOT, anchors: [...T.map((p) => [...p, 5 / 4.4]), [-2, 40, .8]] });
  }

  // 15 — Many into one
  {
    const ys = [-30, -15, 0, 15, 30], node = [26, 0];
    let svg = '';
    ys.forEach((y, k) => { svg += line(`M-36 ${y}C-10 ${y} 6 0 ${P(node)}`, 3, stage(k * .06, 1.6)); });
    ys.forEach((y) => { svg += dot([-36, y], 4); });
    svg += dot(node, 10.5);
    def({ name: 'Many into one', family: 'node', feel: 'mechanical',
      note: 'Many voices, one model: five lines merging into a single node.',
      svg, particle: DOT, anchors: [...ys.map((y) => [-36, y, 4 / 4.4]), [...node, 10.5 / 4.4]] });
  }

  // 16 — Dot dot star
  {
    const S = [17, -17];
    const svg = dot([-30, 24], 6) + dot([-11, 6], 7) + fill(rounded(starPts(23, 9.5, S), 2));
    def({ name: 'Dot dot star', family: 'node', feel: 'human',
      note: 'The typing ellipsis completes itself: thinking ends in a star.',
      svg, particle: DOT, anchors: [[-30, 24, 6 / 4.4], [-11, 6, 7 / 4.4], [...S, 1.6]] });
  }

  // 17 — Open O
  {
    const r = 30, a0 = 80, a1 = 380;
    const d = `M${P(pt(a0, r))}A${r} ${r} 0 1 1 ${P(pt(a1 - 360, r))}`;
    const bead = pt(50, r);
    const anchors = [...Array(10).keys()].map((k) => [...pt(a0 + k * (a1 - a0) / 9, r), 1.3]);
    def({ name: 'Open O', family: 'node', feel: 'mechanical',
      note: 'The O of Open, with a token passing through the gap.',
      svg: line(d, 11) + dot(bead, 6), particle: DOT, anchors: [...anchors, [...bead, 6 / 4.4]] });
  }

  // 18 — Grid E
  {
    const g = (x, y) => [x * 30, y * 30];
    const d1 = `M${P(g(1, -1))}L${P(g(-1, -1))}L${P(g(-1, 1))}L${P(g(1, 1))}`, d2 = `M${P(g(-1, 0))}L${P(g(0, 0))}`;
    let svg = line(d1, 5) + line(d2, 5, stage(.3, 1.6));
    const nodes = [];
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
      nodes.push(g(x, y));
      svg += x === 1 && y === 0
        ? `<circle cx="30" cy="0" r="5.2" ${stroke(3)} pathLength="1" class="oe-d" style="${stage(.5, 2)}"/>`
        : dot(g(x, y), 6.5);
    }
    def({ name: 'Grid E', family: 'node', feel: 'mechanical',
      note: 'E for Europe on a three-by-three grid of nodes. One node is left open.',
      svg, particle: DOT, anchors: nodes.map((p) => [...p, 6.5 / 4.4]) });
  }

  // 19 — Unfolding
  {
    const end = 8.17, phi = -Math.PI / 4 - end;
    const at = (t) => { const r = 3 + 5 * t; return [r * Math.cos(t + phi), r * Math.sin(t + phi)]; };
    const samples = [];
    for (let t = 1.2; t < end; t += .18) samples.push(at(t));
    samples.push(at(end));
    const N = [[1.2, 2.2], [2.6, 2.8], [4, 3.6], [5.5, 4.6], [6.9, 6], [end, 8.4]].map(([t, r]) => [...at(t), r]);
    const svg = line(smooth(samples), 2.6) + N.map(([x, y, r]) => dot([x, y], r)).join('');
    def({ name: 'Unfolding', family: 'node', feel: 'human',
      note: 'A thought unfolding token by token, each one a little larger than the last.',
      svg, particle: DOT, anchors: N.map(([x, y, r]) => [x, y, r / 4.4]) });
  }

  // 20 — Woven twelve
  {
    const N = [...Array(12).keys()].map((i) => pt(i * 30, 40));
    const order = [...Array(13).keys()].map((k) => N[(k * 5) % 12]);
    const svg = line('M' + order.map(P).join('L'), 1.9) + N.map((p) => dot(p, 3.6)).join('');
    def({ name: 'Woven twelve', family: 'node', feel: 'mechanical',
      note: 'Twelve nodes, each linked to the one five steps ahead: the EU ring woven into a network.',
      svg, particle: DOT, anchors: N.map((p) => [...p, 3.6 / 4.4]) });
  }

  /* ================================================================ *
   * Round 2                                                           *
   * ================================================================ */
  const R12 = [...Array(12).keys()].map((i) => pt(i * 30, 40));
  const ringDots = (big = {}) => R12.map((p, i) => dot(p, big[i] || 4.3)).join('');
  const ringAnchors = (big = {}) => R12.map((p, i) => [...p, (big[i] || 4.3) / 4.4]);
  const PENTA = [0, 72, 144, 216, 288];
  const pentaChords = (r, c = [0, 0]) => {
    const T = PENTA.map((a) => pt(a, r, c));
    return [[T[0], T[2]], [T[2], T[4]], [T[4], T[1]], [T[1], T[3]], [T[3], T[0]]];
  };
  const seg = (a, b) => `M${P(a)}L${P(b)}`;
  let MINI_ASTER = '';
  for (let i = 0; i < 5; i++) MINI_ASTER += `<path d="M0 0L${P(pt(i * 72, 7))}" ${stroke(3.4)}/>`;
  function wavy(a, b, off) {
    const n = norm([-(b[1] - a[1]), b[0] - a[0]]), pts = [];
    for (let k = 0; k <= 32; k++) { const t = k / 32; pts.push(add(mix(a, b, t), mul(n, off(t)))); }
    return 'M' + pts.map(P).join('L');
  }

  // 21 — Ring and pentagram
  def({ name: 'Ring and pentagram', group: 'ring', family: 'node', feel: 'mechanical',
    note: 'The EU circle of twelve, with five straight lines drawing a star inside it. Dots and lines never touch.',
    svg: pentaChords(29).map(([a, b], k) => line(seg(a, b), 3.2, stage(k * .1, 2))).join('') + ringDots(),
    particle: DOT, anchors: ringAnchors() });

  // 22 — Ring and star outline
  def({ name: 'Ring and outline', group: 'ring', family: 'node', feel: 'mechanical',
    note: 'The circle of twelve around the outline of one star: the flag reduced to its two ideas.',
    svg: line('M' + starPts(29, 12).map(P).join('L') + 'Z', 3) + ringDots(),
    particle: DOT, anchors: ringAnchors() });

  // 23 — Floating weave
  {
    let svg = '';
    for (let i = 0; i < 12; i++) {
      const a = R12[i], b = R12[(i + 5) % 12], d = norm(sub(b, a));
      svg += line(seg(add(a, mul(d, 9)), sub(b, mul(d, 9))), 1.8, stage(i * .03, 1.6));
    }
    def({ name: 'Floating weave', group: 'ring', family: 'node', feel: 'mechanical',
      note: 'Every dot reaches five places ahead, but the lines stop short: a star woven between the twelve, touching none of them.',
      svg: svg + ringDots(), particle: DOT, anchors: ringAnchors() });
  }

  // 24 — Attention star
  {
    const W = [4.6, 2.5, 1.8, 1.2, 3.4];
    def({ name: 'Attention star', group: 'ring', family: 'node', feel: 'mechanical',
      note: 'A star whose five lines carry different weights, all leaning towards the top token. Attention, drawn as a star.',
      svg: pentaChords(27).map(([a, b], k) => line(seg(a, b), W[k], stage(k * .1, 2))).join('') + ringDots({ 0: 6.3 }),
      particle: DOT, anchors: ringAnchors({ 0: 6.3 }) });
  }

  // 25 — Ring and asterisk
  def({ name: 'Ring and asterisk', group: 'ring', family: 'node', feel: 'mechanical',
    note: 'Five strokes of an asterisk float in the circle of twelve, free of the centre and of the ring.',
    svg: PENTA.map((a, k) => line(seg(pt(a, 7), pt(a, 27)), 4.6, stage(k * .08, 2))).join('') + ringDots(),
    particle: DOT, anchors: ringAnchors() });

  // 26 — Round five-arm asterisk
  def({ name: 'Five-arm asterisk', group: 'asterisk', family: 'star', feel: 'mechanical',
    note: 'An asterisk with five arms instead of six: round, even, sure of itself.',
    svg: PENTA.map((a) => line(seg([0, 0], pt(a, 36)), 14, stage(0, 1.4))).join(''),
    particle: MINI_ASTER, anchors: PENTA.map((a) => pt(a, 30)) });

  // 27 — Cut five-arm asterisk
  {
    let svg = '';
    for (const a of PENTA) {
      const d = pt(a, 1), n = [-d[1], d[0]], tip = pt(a, 41);
      svg += fill(rounded([add([0, 0], mul(n, 7.5)), add(tip, mul(n, 7.5)), sub(tip, mul(n, 7.5)), sub([0, 0], mul(n, 7.5))], 2.5));
    }
    def({ name: 'Cut asterisk', group: 'asterisk', family: 'star', feel: 'mechanical',
      note: 'Square-cut ends: the five arms finish on the edges of an invisible pentagon.',
      svg, particle: MINI_ASTER, anchors: PENTA.map((a) => pt(a, 34)) });
  }

  // 28 — Split asterisk
  def({ name: 'Split asterisk', group: 'asterisk', family: 'star', feel: 'mechanical',
    note: 'Five arms that do not meet. The centre is left open, a small pentagon of air.',
    svg: PENTA.map((a) => fill(taper(pt(a, 11), pt(a, 43), 9.5, 4))).join(''),
    particle: MINI_ASTER, anchors: PENTA.map((a) => pt(a, 34)) });

  // 29 — Petal asterisk
  def({ name: 'Petal asterisk', group: 'asterisk', family: 'star', feel: 'human',
    note: 'Arms that widen as they leave the centre. Softer, almost a flower, but still clearly five-fold.',
    svg: PENTA.map((a) => fill(taper([0, 0], pt(a, 33), 6, 15))).join('') + dot([0, 0], 6),
    particle: MINI_ASTER, anchors: PENTA.map((a) => pt(a, 30)), goo: true });

  // 30 — Wavy pentagram (animated)
  def({ name: 'Wavy pentagram', group: 'wavy', family: 'star', feel: 'human',
    note: 'Five lines of a star, each a slow wave. The tips stay put while the lines breathe between them.',
    frame: (now, E) => pentaChords(41, [0, 3]).map(([a, b], k) =>
      line(wavy(a, b, (t) => 2.6 * E * Math.sin(Math.PI * t) * Math.sin(TAU * 1.5 * t + now / 520 + k * 1.7)), 4.2, stage(k * .1, 2))).join(''),
    particle: MINI_STAR, anchors: PENTA.map((a) => pt(a, 41, [0, 3])) });

  // 31 — Wavy asterisk (animated)
  def({ name: 'Wavy asterisk', group: 'wavy', family: 'star', feel: 'human',
    note: 'Five strokes anchored in the centre, free at the tips, with waves running outwards like a voice.',
    frame: (now, E) => PENTA.map((a, k) =>
      line(wavy(pt(a, 2), pt(a, 42), (t) => 3.4 * E * t * Math.sin(TAU * 1.2 * t - now / 380 + k * 1.3)), 6, stage(0, 1.5))).join(''),
    particle: MINI_ASTER, anchors: PENTA.map((a) => pt(a, 36)) });

  // 32 — Vibrating strings (animated)
  {
    const H = [1, 2, 3, 2, 1], Wf = [170, 230, 140, 200, 260];
    def({ name: 'Vibrating strings', group: 'wavy', family: 'star', feel: 'mechanical',
      note: 'A pentagram strung like an instrument: each line vibrates on its own note, a nod to the anthem and to voice.',
      frame: (now, E) => pentaChords(41, [0, 3]).map(([a, b], k) =>
        line(wavy(a, b, (t) => 3 * E * Math.sin(Math.PI * t * H[k]) * Math.sin(now / Wf[k] + k)), 3.6, stage(k * .1, 2))).join(''),
      particle: MINI_STAR, anchors: PENTA.map((a) => pt(a, 41, [0, 3])) });
  }

  // 33 — Ribbon star (animated)
  def({ name: 'Ribbon star', group: 'wavy', family: 'star', feel: 'human',
    note: 'Five ribbons that twist as they wave, catching the light on one side, then the other.',
    frame: (now, E) => {
      let svg = '';
      PENTA.forEach((a, k) => {
        const A = pt(a, 3), B = pt(a, 43), n = norm([-(B[1] - A[1]), B[0] - A[0]]), L = [], R = [];
        for (let j = 0; j <= 30; j++) {
          const t = j / 30;
          const s = add(mix(A, B, t), mul(n, 2.4 * E * t * Math.sin(TAU * .9 * t - now / 450 + k)));
          const w = 10 * (.3 + .7 * Math.abs(Math.cos(TAU * .7 * t - now / 600 + k * 1.1))) * (1 - .35 * t) / 2;
          L.push(add(s, mul(n, w))); R.push(sub(s, mul(n, w)));
        }
        svg += fill('M' + [...L, ...R.reverse()].map(P).join('L') + 'Z');
      });
      return svg + dot([0, 0], 5);
    },
    particle: MINI_ASTER, anchors: PENTA.map((a) => pt(a, 36)), goo: true });

  // 34 — Wide gaze
  {
    const r = 48.75, eye = `M-42 0A${r} ${r} 0 0 1 42 0A${r} ${r} 0 0 1 -42 0Z`;
    def({ name: 'Wide gaze', group: 'europe', family: 'star', feel: 'mechanical',
      note: 'Europa may come from the Greek eurys + ops, "wide gaze". An open eye with a star for a pupil, never touching.',
      svg: line(eye, 5) + fill(rounded(starPts(15, 6.3, [0, 1]), 1.2)),
      particle: MINI_STAR, anchors: [[-42, 0], [0, -24], [42, 0], [0, 24], ...PENTA.map((a) => pt(a, 12, [0, 1]))] });
  }

  // 35 — Gateway
  def({ name: 'Gateway', group: 'europe', family: 'star', feel: 'mechanical',
    note: 'Euro banknotes show windows and gateways for openness. An open arch, and a star seen through it.',
    svg: line('M-25 40L-25 -5A25 25 0 0 1 25 -5L25 40', 6.5) + fill(rounded(starPts(12.5, 5.2, [0, -3]), 1)),
    particle: MINI_STAR, anchors: [[-25, 40], [-25, -5], [0, -30], [25, -5], [25, 40], [0, -3, 1.4]] });

  // 36 — Bridge
  {
    const feet = [-42, -14, 14, 42];
    def({ name: 'Bridge', group: 'europe', family: 'node', feel: 'mechanical',
      note: 'The other banknote motif: bridges, for connection between peoples. Here the pillars are nodes.',
      svg: line('M-44 -16L44 -16', 4.5) + line('M-42 18A14 24 0 0 1 -14 18A14 24 0 0 1 14 18A14 24 0 0 1 42 18', 4.5, stage(.2, 1.6)) +
        feet.map((x) => dot([x, 28], 4.6)).join(''),
      particle: DOT, anchors: [...feet.map((x) => [x, 28, 1.05]), [-44, -16], [44, -16], [-28, -6], [0, -6], [28, -6]] });
  }

  // 37 — Twelve letters
  {
    const letters = ['Ä', 'Ω', 'Ł', 'É', 'Ж', 'Ø', 'Ñ', 'ß', 'Ő', 'Ç', 'Ž', 'Å'];
    const txt = (ch, p = [0, 0], cls = '') => `<text x="${f(p[0])}" y="${f(p[1])}" font-size="13" font-weight="600" text-anchor="middle" dominant-baseline="central" font-family="ui-sans-serif, system-ui, sans-serif" fill="currentColor" ${cls}>${ch}</text>`;
    const pts = [...Array(12).keys()].map((i) => pt(i * 30, 38));
    def({ name: 'Twelve letters', group: 'europe', family: 'star', feel: 'human', identity: true,
      note: 'The ring of stars as a ring of letters from Latin, Greek and Cyrillic: twenty-four languages, one circle.',
      svg: letters.map((ch, i) => txt(ch, pts[i], 'class="oe-f"')).join('') + fill(rounded(starPts(13, 5.4), 1.1)),
      particle: letters.map((ch) => txt(ch)), anchors: pts });
  }

  // 38 — Epsilon
  def({ name: 'Epsilon', group: 'europe', family: 'star', feel: 'human',
    note: 'The euro sign was drawn from the Greek epsilon. In machine learning, ε is the small step that learns. A star sits in its mouth.',
    svg: line('M22 -27C8 -40 -28 -36 -26 -16C-25 -6 -14 -2 -2 -2C-16 -2 -31 4 -30 18C-29 38 6 42 26 26', 7) +
      fill(rounded(starPts(9.5, 4, [17, -1]), .9)),
    particle: MINI_STAR, anchors: [[22, -27], [-26, -16], [-2, -2], [-30, 18], [26, 26], [17, -1, 1.1]] });

  // 39 — United in diversity
  {
    const shapes = [
      `<circle r="4.3" fill="currentColor"/>`,
      `<path d="${rounded(starPts(5.8, 2.5), .5)}" fill="currentColor"/>`,
      `<rect x="-3.6" y="-3.6" width="7.2" height="7.2" rx="1" fill="currentColor"/>`,
      `<path d="${rounded([[0, -4.8], [4.6, 3.6], [-4.6, 3.6]], .8)}" fill="currentColor"/>`,
      `<circle r="3.4" fill="none" stroke="currentColor" stroke-width="2"/>`,
      `<rect x="-4.8" y="-1.8" width="9.6" height="3.6" rx="1.8" fill="currentColor"/>`,
      `<path d="M-4.4 0H4.4M0 -4.4V4.4" ${stroke(2.6)}/>`,
      `<path d="${rounded([[0, -5], [4.4, 0], [0, 5], [-4.4, 0]], .7)}" fill="currentColor"/>`,
      MINI_ASTER.replace(/stroke-width="3.4"/g, 'stroke-width="2.4"').replace(/L(-?[\d.]+) (-?[\d.]+)/g, (m, x, y) => `L${f(x * .7)} ${f(y * .7)}`),
      `<path d="M-4.6 1.6A4.6 4.6 0 0 1 4.6 1.6Z" fill="currentColor"/>`,
      `<rect x="-1.8" y="-5" width="3.6" height="10" rx="1.8" fill="currentColor"/>`,
      `<path d="M-3.6 -3.6L3.6 3.6M3.6 -3.6L-3.6 3.6" ${stroke(2.4)}/>`,
    ];
    const pts = [...Array(12).keys()].map((i) => pt(i * 30, 38));
    def({ name: 'United in diversity', group: 'europe', family: 'star', feel: 'human', identity: true,
      note: 'The EU motto, in varietate concordia: twelve different marks, one circle.',
      svg: shapes.map((s, i) => `<g transform="translate(${P(pts[i])}) scale(1.25)" class="oe-f">${s}</g>`).join(''),
      particle: shapes, anchors: pts.map((p) => [...p, 1.25]) });
  }

  // 40 — Twelve carets
  {
    const caret = (p = [0, 0], cls = '') => `<rect x="${f(p[0] - 2.2)}" y="${f(p[1] - 6.5)}" width="4.4" height="13" rx="2.2" fill="currentColor" ${cls}/>`;
    const pts = [...Array(12).keys()].map((i) => pt(i * 30, 38));
    def({ name: 'Twelve carets', group: 'europe', family: 'star', feel: 'mechanical',
      note: 'On the flag the stars stay upright as the circle turns. Here they are twelve upright text cursors, waiting to write.',
      svg: pts.map((p) => caret(p, 'class="oe-f"')).join(''), particle: caret(), anchors: pts });
  }

  /* ================================================================ *
   * Round 3 — upright node trees (lines always stop short of nodes)   *
   * ================================================================ */
  const GAP = 2.4;
  // Straight or bent edge between two nodes, trimmed so it never touches them. Drawn from a to b.
  function edge(a, b, w, st = '', bend = 0) {
    const [A, ra] = [a.slice(0, 2), a[2]], [B, rb] = [b.slice(0, 2), b[2]];
    const n = norm([-(B[1] - A[1]), B[0] - A[0]]);
    const C = add(mix(A, B, .5), mul(n, bend));
    const A2 = add(A, mul(norm(sub(C, A)), ra + GAP + w / 2)), B2 = add(B, mul(norm(sub(C, B)), rb + GAP + w / 2));
    return line(bend ? `M${P(A2)}Q${P(C)} ${P(B2)}` : seg(A2, B2), w, st);
  }
  const nodes = (N) => N.map(([x, y, r]) => dot([x, y], r)).join('');
  const nodeAnchors = (N) => N.map(([x, y, r]) => [x, y, r / 4.4]);

  // 41 — Node tree
  {
    const k = .92, nd = (x, y, r) => [x * k, y * k, r];
    const R0 = nd(0, 46, 4.4), J1 = nd(0, 12, 4.8), J2 = nd(-22, -8, 4.8), J3 = nd(22, -8, 4.8);
    const L = [nd(-44, -22, 4.4), nd(-30, -42, 4.4), nd(0, -46, 5.6), nd(30, -42, 4.4), nd(44, -22, 4.4)];
    const svg = edge(R0, J1, 4.4, stage(0, 3)) +
      [J2, J3, L[2]].map((b) => edge(J1, b, 3.4, stage(.25, 3))).join('') +
      [[J2, L[0]], [J2, L[1]], [J3, L[3]], [J3, L[4]]].map(([a, b]) => edge(a, b, 2.6, stage(.55, 2.4))).join('') +
      nodes([R0, J1, J2, J3, ...L]);
    def({ name: 'Node tree', group: 'tree', family: 'node', feel: 'mechanical',
      note: 'A network that grows upwards: one root, two branches, five leaves. Every line stops short of its node.',
      svg, particle: DOT, anchors: nodeAnchors([R0, J1, J2, J3, ...L]) });
  }

  // 42 — Pine
  {
    const top = [0, -38, 5.2], r2 = [[-15, -16, 5.2], [15, -16, 5.2]], r3 = [[-30, 6, 5.2], [0, 6, 5.2], [30, 6, 5.2]], root = [0, 40, 4.6];
    const svg = edge(root, r3[1], 3.6, stage(0, 3)) +
      [[r3[0], r2[0]], [r3[1], r2[0]], [r3[1], r2[1]], [r3[2], r2[1]]].map(([a, b]) => edge(a, b, 2.6, stage(.3, 2.6))).join('') +
      r2.map((a) => edge(a, top, 2.6, stage(.6, 2.6))).join('') +
      nodes([top, ...r2, ...r3, root]);
    def({ name: 'Pine', group: 'tree', family: 'node', feel: 'mechanical',
      note: 'The layers of a network stacked into an evergreen: three, two, one, on a single stem.',
      svg, particle: DOT, anchors: nodeAnchors([top, ...r2, ...r3, root]) });
  }

  // 43 — Canopy
  {
    const root = [0, 44, 4.2], J = [0, 16, 5.5];
    const crown = [-75, -50, -25, 0, 25, 50, 75].map((a, k) => [...pt(a, 36, [0, -4]), [4.2, 4.8, 5.2, 6.2, 5.2, 4.8, 4.2][k]]);
    const svg = edge(root, J, 4, stage(0, 3)) +
      crown.map((c, k) => edge(J, c, 2.4, stage(.3 + Math.abs(k - 3) * .06, 2), (c[0] < 0 ? 1 : -1) * Math.min(9, Math.abs(c[0]) * .25))).join('') +
      nodes([root, J, ...crown]);
    def({ name: 'Canopy', group: 'tree', family: 'node', feel: 'human',
      note: 'A sapling whose crown is a half-circle of nodes, an echo of the EU ring.',
      svg, particle: DOT, anchors: nodeAnchors([root, J, ...crown]) });
  }

  // 44 — Decision tree
  {
    const root = [0, 40, 5], L1 = [[-22, 6, 5], [22, 6, 5]], L2 = [[-33, -32, 5], [-11, -32, 5], [11, -32, 5], [33, -32, 5]];
    const elbow = (a, b, yMid, w, st) => line(`M${P([a[0], a[1] - a[2] - GAP - w / 2])}V${f(yMid)}H${f(b[0])}V${f(b[1] + b[2] + GAP + w / 2)}`, w, st);
    const svg = L1.map((b) => elbow(root, b, 24, 3.2, stage(0, 2))).join('') +
      [[L1[0], L2[0]], [L1[0], L2[1]], [L1[1], L2[2]], [L1[1], L2[3]]].map(([a, b]) => elbow(a, b, -13, 2.6, stage(.5, 2))).join('') +
      nodes([root, ...L1, ...L2]);
    def({ name: 'Decision tree', group: 'tree', family: 'node', feel: 'mechanical',
      note: 'An upright decision tree with right-angled branches, somewhere between a circuit and a family tree.',
      svg, particle: DOT, anchors: nodeAnchors([root, ...L1, ...L2]) });
  }

  /* ================================================================ *
   * Round 4 — the ring of twelve is the logo; the character inside    *
   * changes between the EU's official languages.                      *
   * ================================================================ */
  const LANGS = [
    ['Å', 'å', 'Swedish'], ['Ω', 'ω', 'Greek'], ['Ł', 'ł', 'Polish'], ['Ñ', 'ñ', 'Spanish'], ['Ж', 'ж', 'Bulgarian'],
    ['Ü', 'ü', 'German'], ['Ő', 'ő', 'Hungarian'], ['Ç', 'ç', 'French'], ['Æ', 'æ', 'Danish'], ['Ř', 'ř', 'Czech'],
    ['Ã', 'ã', 'Portuguese'], ['Ħ', 'ħ', 'Maltese'], ['Ä', 'ä', 'Finnish'], ['Ș', 'ș', 'Romanian'], ['Ā', 'ā', 'Latvian'],
    ['Đ', 'đ', 'Croatian'], ['Á', 'á', 'Irish'], ['Ė', 'ė', 'Lithuanian'], ['Õ', 'õ', 'Estonian'], ['Ľ', 'ľ', 'Slovak'],
    ['È', 'è', 'Italian'], ['Č', 'č', 'Slovenian'], ['IJ', 'ij', 'Dutch'], ['W', 'w', 'English'],
  ];
  const SANS = 'ui-sans-serif, -apple-system, system-ui, Segoe UI, Inter, Roboto, Arial, sans-serif';
  const SERIF = 'Iowan Old Style, Palatino, Palatino Linotype, Book Antiqua, Georgia, serif';
  const PERIOD = 2600;
  const ring12 = ringDots();
  // Which glyph is showing: advances once per answer (inst.turn) and, unless the instance is still, slowly at rest.
  function cycle(inst, n, now) {
    const s = inst.glyph || (inst.glyph = { idx: -1, prev: 0, at: -1e9 });
    const idx = mod((inst.turn || 0) + (inst.still ? 0 : Math.floor(now / PERIOD)), n);
    if (s.idx === -1) s.idx = s.prev = idx;
    if (idx !== s.idx) { s.prev = s.idx; s.idx = idx; s.at = now; }
    return { cur: s.idx, prev: s.prev, k: ease(clamp((now - s.at) / 380)) };
  }
  const glyph = (ch, o = {}) => {
    const { size = 38, weight = 600, family = SANS, y = 0, op = 1, sy = 1, style = 'fill:currentColor' } = o;
    return `<text transform="translate(0 ${f(y)}) scale(1 ${f(sy)})" font-size="${size}" font-weight="${weight}" font-family="${family}" text-anchor="middle" dominant-baseline="central" style="${style}" opacity="${f(op)}">${ch}</text>`;
  };
  // Slide-and-fade from the previous glyph to the current one.
  const slide = (prev, cur, k, o) => (k < 1 ? glyph(prev, { ...o, op: 1 - k, y: (o.y || 0) - k * 6 }) : '') + glyph(cur, { ...o, op: k, y: (o.y || 0) + (1 - k) * 6 });
  const flicker = (col, o) => (now) => glyph(LANGS[Math.floor(now / 110) % LANGS.length][col], o);
  // Thinking in place: the ring pulses round and the character flicks through languages.
  const ringPulse = (now, k, pts = R12) => pts.map((p, i) => {
    const w = (.5 + .5 * Math.sin(TAU * (now / 1500 - i / 12))) ** 2;
    return `<circle cx="${f(p[0])}" cy="${f(p[1])}" r="${f(4.3 * (1 + .35 * k * w))}" fill="currentColor" opacity="${f(1 - .45 * k * (1 - w))}"/>`;
  }).join('');
  const langTile = (o) => ({ group: 'letters', family: 'star', particle: DOT, anchors: ringAnchors(),
    ownFrame: (now, k, inst) => ringPulse(now, k) +
      `<g opacity="${f(1 - k)}">${o.frame(now, 1, inst).replace(ring12, '')}</g><g opacity="${f(k)}">${o.thinkGlyph(now)}</g>`, ...o });

  // 45 — Twelve and one
  def(langTile({ name: 'Twelve and one', feel: 'mechanical',
    note: 'The ring of twelve is the logo. Inside it, one character from one of the 24 official languages, a new one with every answer.',
    frame: (now, E, inst) => {
      const { cur, prev, k } = cycle(inst, LANGS.length, now);
      inst.caption = `${LANGS[cur][0]} · ${LANGS[cur][2]}`;
      return ring12 + `<g class="oe-f">${slide(LANGS[prev][0], LANGS[cur][0], k, { size: 38, weight: 650, y: 1 })}</g>`;
    },
    thinkGlyph: flicker(0, { size: 34, weight: 650, y: 1 }) }));

  // 46 — Lowercase
  def(langTile({ name: 'Lowercase', feel: 'human',
    note: 'The same idea in lowercase: friendlier, closer to how people actually write in a chat.',
    frame: (now, E, inst) => {
      const { cur, prev, k } = cycle(inst, LANGS.length, now);
      inst.caption = `${LANGS[cur][1]} · ${LANGS[cur][2]}`;
      return ring12 + `<g class="oe-f">${slide(LANGS[prev][1], LANGS[cur][1], k, { size: 46, weight: 500, y: -2 })}</g>`;
    },
    thinkGlyph: flicker(1, { size: 40, weight: 500, y: -2 }) }));

  // 47 — Split-flap
  def(langTile({ name: 'Split-flap', feel: 'mechanical',
    note: 'A departure-board tile, from European railway stations, flipping between languages inside the ring.',
    frame: (now, E, inst) => {
      const { cur, prev, k } = cycle(inst, LANGS.length, now);
      inst.caption = `${LANGS[cur][0]} · ${LANGS[cur][2]}`;
      const first = k < .5, ch = LANGS[first ? prev : cur][0], sy = first ? 1 - k * 2 : (k - .5) * 2;
      return ring12 + `<g class="oe-f"><rect x="-17" y="-21" width="34" height="42" rx="5" fill="currentColor"/>` +
        glyph(ch, { size: ch.length > 1 ? 22 : 30, weight: 700, y: 1, sy: Math.max(.02, sy), style: 'fill:var(--bg, #fff)' }) +
        `<path d="M-17 0H17" style="stroke:var(--bg, #fff)" stroke-width="1.6"/></g>`;
    },
    thinkGlyph: (now) => `<rect x="-17" y="-21" width="34" height="42" rx="5" fill="currentColor"/>` +
      glyph(LANGS[Math.floor(now / 110) % LANGS.length][0].slice(0, 2), { size: 26, weight: 700, y: 1, style: 'fill:var(--bg, #fff)' }) }));

  // 48 — Serif
  def(langTile({ name: 'Serif', feel: 'human',
    note: 'Geometric dots around a classical serif letter: the ring of the flag meets European type, from Gutenberg to Garamond.',
    frame: (now, E, inst) => {
      const { cur, prev, k } = cycle(inst, LANGS.length, now);
      inst.caption = `${LANGS[cur][0]} · ${LANGS[cur][2]}`;
      return ring12 + `<g class="oe-f">${slide(LANGS[prev][0], LANGS[cur][0], k, { size: 42, weight: 400, family: SERIF, y: 2 })}</g>`;
    },
    thinkGlyph: flicker(0, { size: 38, weight: 400, family: SERIF, y: 2 }) }));

  // 49 — A voice in the ring
  def(langTile({ name: 'A voice in the ring', feel: 'mechanical',
    note: 'Eleven dots and one letter in the top position: one language speaking at a time, the rest listening.',
    frame: (now, E, inst) => {
      const { cur, prev, k } = cycle(inst, LANGS.length, now);
      inst.caption = `${LANGS[cur][0]} · ${LANGS[cur][2]}`;
      return R12.slice(1).map((p) => dot(p, 4.3)).join('') +
        `<g class="oe-f">${slide(LANGS[prev][0], LANGS[cur][0], k, { size: 17, weight: 700, y: -40 })}</g>`;
    },
    thinkGlyph: () => '',
    ownFrame: (now, k) => ringPulse(now, k, R12.slice(1)) +
      `<g class="oe-f">${glyph(LANGS[Math.floor(now / 160) % LANGS.length][0], { size: 17, weight: 700, y: -40 })}</g>` }));

  // The accents that make each language its own, as geometry: strokes (with their own weight) and dots.
  const ACCENTS = [
    [{ dots: [[-10, 0, 6], [10, 0, 6]] }, 'Diaeresis: German, Finnish, Swedish, Estonian'],
    [{ lines: ['M0 -10A10 10 0 1 1 0 10A10 10 0 1 1 0 -10'], w: 5.5 }, 'Ring: Swedish, Danish, Czech'],
    [{ lines: ['M-7 12L8 -13'] }, 'Acute: Spanish, Irish, Czech, Hungarian'],
    [{ lines: ['M-14 -8L0 8L14 -8'] }, 'Caron: Czech, Slovak, Slovenian, Croatian, Latvian, Lithuanian'],
    [{ lines: ['M-16 4C-11 -6 -5 -6 0 0S11 6 16 -4'] }, 'Tilde: Spanish, Portuguese, Estonian'],
    [{ lines: ['M-14 10L-3 -13', 'M3 10L14 -13'] }, 'Double acute: Hungarian'],
    [{ lines: ['M-2 -16V-3C10 -3 11 12 -6 13'] }, 'Cedilla: French, Portuguese'],
    [{ lines: ['M6 -15C-8 -9 -9 9 7 13'] }, 'Ogonek: Polish, Lithuanian'],
    [{ lines: ['M-14 8L0 -8L14 8'] }, 'Circumflex: French, Portuguese, Romanian'],
    [{ lines: ['M-15 0H15'] }, 'Macron: Latvian, Lithuanian'],
    [{ lines: ['M-13 -8C-10 12 10 12 13 -8'] }, 'Breve: Romanian, Bulgarian'],
    [{ lines: ['M7 12L-8 -13'] }, 'Grave: Italian, French'],
    [{ dots: [[0, 0, 8]] }, 'Dot above: Polish, Lithuanian, Maltese'],
    [{ lines: ['M-11 14L11 -14'] }, 'Stroke: Polish, Croatian, Danish'],
  ];
  // One accent as markup. k scales the weight; with a stage the strokes draw in and the dots fade in.
  const accent = ([gm], k = 1, st = null) =>
    (gm.lines || []).map((d) => st === null ? `<path d="${d}" ${stroke((gm.w || 6.5) * k)}/>` : line(d, (gm.w || 6.5) * k, st)).join('') +
    (gm.dots || []).map(([x, y, r]) => st === null ? `<circle cx="${x}" cy="${y}" r="${f(r * k)}" fill="currentColor"/>` : dot([x, y], r * k)).join('');

  // 50 — Diacritics
  {
    const DIA = ACCENTS.map((a) => [accent(a), a[1]]);
    const g = (m, s, op) => `<g transform="scale(${f(s)})" opacity="${f(op)}">${m}</g>`;
    def(langTile({ name: 'Diacritics', feel: 'mechanical',
      note: 'Not the letters but the marks that make each language its own: umlaut, ring, caron, ogonek… drawn, not typed.',
      frame: (now, E, inst) => {
        const { cur, prev, k } = cycle(inst, DIA.length, now);
        inst.caption = DIA[cur][1];
        return ring12 + `<g class="oe-f">${k < 1 ? g(DIA[prev][0], 1.1 - k * .4, 1 - k) : ''}${g(DIA[cur][0], .7 + k * .4, k)}</g>`;
      },
      thinkGlyph: (now) => g(DIA[Math.floor(now / 110) % DIA.length][0], 1, 1) }));
  }

  /* ================================================================ *
   * Round 5 — the user's own drawings: running star, knowledge tree   *
   * ================================================================ */
  // Catmull-Rom samples through control points.
  function catmull(pts, steps = 8) {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
      for (let k = 0; k < steps; k++) {
        const t = k / steps, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map((d) => .5 * (2 * p1[d] + (-p0[d] + p2[d]) * t + (2 * p0[d] - 5 * p1[d] + 4 * p2[d] - p3[d]) * t2 + (-p0[d] + 3 * p1[d] - 3 * p2[d] + p3[d]) * t3)));
      }
    }
    out.push(pts[pts.length - 1]);
    return out;
  }
  // A marker stroke along a curved spine, with a width per control point and round ends.
  function brush(pts, ws) {
    const S = catmull(pts, 8), n = S.length, L = [], R = [];
    const W = S.map((_, j) => { const sg = Math.min(pts.length - 2, Math.floor(j / 8)); return lerp(ws[sg], ws[sg + 1], Math.min(1, (j - sg * 8) / 8)) / 2; });
    const tan = (j) => norm(sub(S[Math.min(n - 1, j + 1)], S[Math.max(0, j - 1)]));
    for (let j = 0; j < n; j++) { const t = tan(j), nn = [-t[1], t[0]]; L.push(add(S[j], mul(nn, W[j]))); R.push(sub(S[j], mul(nn, W[j]))); }
    const cap = (j, dir) => {
      const t = tan(j), nn = [-t[1], t[0]], o = [];
      for (let k = 1; k < 8; k++) { const ph = k / 8 * Math.PI; o.push(add(S[j], add(mul(nn, Math.cos(ph) * W[j] * dir), mul(t, Math.sin(ph) * W[j] * dir)))); }
      return o;
    };
    return 'M' + [...L, ...cap(n - 1, 1), ...R.reverse(), ...cap(0, -1)].map(P).join('L') + 'Z';
  }

  // The running star, traced from the drawing (pixel coordinates of the photo).
  const RS_S = .0721, RS = (x, y) => [(x - 805) * RS_S, (y - 755) * RS_S];
  const RS_ARMS = [
    [[[600, 640], [640, 560], [690, 480], [715, 400], [695, 305]], [150, 120, 90, 70, 58]],
    [[[560, 730], [450, 700], [330, 660], [218, 638]], [150, 125, 95, 66]],
    [[[650, 770], [800, 790], [950, 785], [1100, 735], [1250, 650], [1395, 585]], [150, 140, 115, 90, 70, 55]],
    [[[560, 820], [470, 900], [410, 985], [370, 1085], [342, 1188]], [140, 110, 90, 72, 60]],
    [[[640, 860], [705, 935], [790, 1030], [880, 1110], [932, 1200]], [120, 100, 82, 70, 56]],
  ].map(([pts, ws]) => [pts.map(([x, y]) => RS(x, y)), ws.map((w, j) => w * RS_S * (j === ws.length - 1 ? 1.15 : 1.3))]);
  const RS_BODY = RS(610, 745);
  // sway(k, t) → sideways offset of arm k at fraction t along it.
  function runningStar(k = 1, sway = null) {
    let svg = '';
    RS_ARMS.forEach(([pts, ws], a) => {
      const dir = norm(sub(pts[pts.length - 1], pts[0])), nn = [-dir[1], dir[0]];
      const p = pts.map((q, j) => {
        const o = sway ? sway(a, j / (pts.length - 1)) : 0;
        return mul(add(q, mul(nn, o)), k);
      });
      svg += `<path d="${brush(p, ws.map((w) => w * k))}" fill="currentColor"/>`;
    });
    return svg + `<circle cx="${f(RS_BODY[0] * k)}" cy="${f(RS_BODY[1] * k)}" r="${f(110 * RS_S * k)}" fill="currentColor"/>`;
  }
  const RS_TIPS = RS_ARMS.map(([pts]) => mix(pts[pts.length - 2], pts[pts.length - 1], .7));
  const RS_MINI = runningStar(.2);

  // 51 — Running star
  def({ name: 'Running star', group: 'hand', family: 'star', feel: 'human', goo: true,
    note: 'Your drawing, traced: a star mid-stride. Five arms of uneven length, one flung out behind like a scarf.',
    svg: `<g class="oe-f">${runningStar()}</g>`, particle: RS_MINI, anchors: RS_TIPS });

  // 52 — Running star, line
  def({ name: 'Running star, line', group: 'hand', family: 'star', feel: 'human',
    note: 'The same gesture in one line weight, like the knowledge tree: calmer, and clearer at small sizes.',
    svg: RS_ARMS.map(([pts]) => line(smooth([RS_BODY, ...pts.slice(1)]), 5.5, stage(0, 1.6))).join(''),
    particle: RS_MINI, anchors: RS_TIPS });

  // 53 — Running star, alive (animated)
  def({ name: 'Running star, alive', group: 'hand', family: 'star', feel: 'human', goo: true,
    note: 'The running star never quite stands still. Its arms sway gently, and swing harder as it starts to think.',
    frame: (now, E) => `<g class="oe-f">${runningStar(1, (a, t) => 3 * E * Math.pow(t, 1.6) * Math.sin(now / (700 * (1 + a * .15)) + a * 1.3 - t * 1.2))}</g>`,
    particle: RS_MINI, anchors: RS_TIPS });

  // The knowledge tree, traced from the drawing.
  const KT_S = .0672, KT = (x, y) => [(x - 740) * KT_S, (y - 948) * KT_S];
  const KT_DOTS = [[800, 430], [412, 540], [280, 632], [115, 915], [135, 1175], [975, 553], [1255, 595], [1340, 770], [1365, 1035]].map(([x, y]) => KT(x, y));
  const KT_ROOT = KT(780, 1465);
  const KT_LINES = [   // [points from the inner end outwards, stage delay, is a small shoot]
    [[[715, 1360], [735, 1220], [700, 1110], [610, 1055], [470, 1045], [390, 1020], [330, 975], [230, 955]], 0],
    [[[835, 1325], [845, 1180], [900, 1060], [990, 960], [1050, 900], [1090, 840], [1160, 785], [1245, 780]], 0],
    [[[445, 1110], [380, 1150], [265, 1170]], .35],
    [[[615, 965], [560, 890], [460, 840], [390, 790], [345, 720]], .3],
    [[[460, 725], [435, 665]], .6, true],
    [[[735, 990], [755, 880], [720, 790], [690, 690], [720, 600], [770, 535]], .3],
    [[[885, 760], [905, 690]], .6, true],
    [[[1015, 830], [1040, 760], [1090, 700], [1150, 665]], .35],
    [[[1125, 940], [1200, 955], [1280, 995]], .4],
  ].map(([pts, d0, shoot]) => [pts.map(([x, y]) => KT(x, y)), d0, !!shoot]);
  function knowledgeTree(w, r, shoots = true) {
    return KT_LINES.filter((l) => shoots || !l[2]).map(([pts, d0]) => line(smooth(pts), w, stage(d0, 2.2))).join('') +
      [...KT_DOTS, KT_ROOT].map((p) => dot(p, r)).join('');
  }
  const ktAnchors = (r) => [...KT_DOTS, KT_ROOT].map((p) => [...p, r / 4.4]);

  // 54 — Knowledge tree
  def({ name: 'Knowledge tree', group: 'hand', family: 'node', feel: 'human',
    note: 'Your drawing, traced: two stems rise from one seed and branch out towards the dots. Nothing touches; every branch reaches.',
    svg: knowledgeTree(3.4, 3.2), particle: DOT, anchors: ktAnchors(3.2) });

  // 55 — Knowledge tree in the ring of twelve
  {
    const dots = [...Array(12).keys()].map((i) => pt(i * 30, 41));
    const T = [
      [[[-3, 33], [-2, 20], [-8, 10], [-20, 7], [-31, 2]], 0],
      [[[4, 32], [5, 18], [12, 6], [20, -2], [27, -8], [31, -14]], 0],
      [[[-1, 8], [1, -4], [-3, -14], [-2, -24], [1, -33]], .3],
      [[[-6, 4], [-12, -4], [-20, -9], [-27, -16]], .3],
      [[[18, 4], [25, 7], [31, 12]], .35],
      [[[-14, 12], [-21, 15], [-28, 17]], .35],
      [[[-14, -20], [-16, -27]], .6],
      [[[12, -18], [14, -25]], .6],
    ];
    def({ name: 'Knowledge tree in twelve', group: 'hand', family: 'node', feel: 'human',
      note: 'The tree grows from the bottom dot of the EU ring and reaches for the other eleven: knowledge reaching for the circle.',
      svg: T.map(([pts, d0]) => line(smooth(pts), 3.6, stage(d0, 2.2))).join('') + dots.map((p) => dot(p, 4)).join(''),
      particle: DOT, anchors: dots.map((p) => [...p, 4 / 4.4]) });
  }

  // 56 — Knowledge tree, bold
  def({ name: 'Knowledge tree, bold', group: 'hand', family: 'node', feel: 'human',
    note: 'The traced tree with heavier lines and dots, and without the two small shoots, so it holds up at small sizes.',
    svg: knowledgeTree(5, 4.4, false), particle: DOT, anchors: ktAnchors(4.4) });

  /* ================================================================ *
   * Round 6 — oe: o and e joined, like the ligature œ                 *
   * ================================================================ */
  const ring12dots = (r = 4) => [...Array(12).keys()].map((i) => pt(i * 30, 41)).map((p) => dot(p, r)).join('');
  const ring12anchors = (r = 4) => [...Array(12).keys()].map((i) => [...pt(i * 30, 41), r / 4.4]);
  // Traced from the drawing, in writing order: round the o, through the join, round the e's eye, out along the tail.
  const OE_S = .062, OEp = (x, y) => [(x - 722) * OE_S, (y - 698) * OE_S];
  const OE_TRACE = [[770, 600], [690, 525], [560, 495], [420, 520], [310, 600], [265, 720], [305, 850], [420, 935], [560, 955],
    [690, 910], [775, 815], [815, 715], [880, 600], [960, 490], [1050, 440], [1125, 470], [1135, 555], [1060, 630], [940, 670],
    [845, 715], [820, 800], [880, 860], [1000, 860], [1110, 810], [1180, 750]].map(([x, y]) => OEp(x, y));
  // A calmer version: rounder o, smaller raised e, and a tail aimed at the three o'clock dot.
  const OE_CLEAN = [[4, -5], [-3, -11], [-13, -13], [-23, -8], [-27, 2], [-23, 12], [-12, 17], [-1, 13], [4, 4], [9, -6], [16, -13],
    [23, -10], [23, -3], [15, 1], [6, 3], [5, 10], [11, 15], [20, 14], [30, 6]];
  const writeIn = stage(.1, 1.25);

  // 57 — oe, traced
  def({ name: 'oe, traced', group: 'oe', family: 'star', feel: 'human',
    note: 'Your drawing: o and e for Open Euro, written in one stroke inside the ring of twelve. And œ is a real European letter, as in the French cœur.',
    svg: line(smooth(OE_TRACE), 5.2, writeIn) + ring12dots(), particle: DOT, anchors: ring12anchors() });

  // 58 — œ, geometric
  {
    const a = 50 * Math.PI / 180, end = [14 + 12 * Math.cos(a), 2 + 12 * Math.sin(a)];
    def({ name: 'œ, geometric', group: 'oe', family: 'star', feel: 'mechanical',
      note: 'The ligature built from a true circle and an e on the same line. Calm and mechanical, like a typeface.',
      svg: `<circle cx="-11" cy="2" r="15" ${stroke(5)} pathLength="1" class="oe-d" style="${writeIn}"/>` +
        line(`M2 2H26A12 12 0 1 0 ${P(end)}`, 5, stage(.35, 1.6)) + ring12dots(),
      particle: DOT, anchors: ring12anchors() });
  }

  // 59 — oe, one line
  def({ name: 'oe, one line', group: 'oe', family: 'star', feel: 'human',
    note: 'Your oe as one smooth line. The tail of the e reaches for the dot at three o\'clock without touching it, and when thinking ends the letters write themselves.',
    svg: line(smooth(OE_CLEAN), 4.6, writeIn) + ring12dots(), particle: DOT, anchors: ring12anchors() });

  // 60 — œ, typeset
  def({ name: 'œ, typeset', group: 'oe', family: 'star', feel: 'human',
    note: 'The real ligature, set in a classical italic inside the ring.',
    svg: `<g class="oe-f"><text y="-1" font-size="68" font-style="italic" font-family="${SERIF}" text-anchor="middle" dominant-baseline="central" fill="currentColor">œ</text></g>` + ring12dots(),
    particle: DOT, anchors: ring12anchors() });

  // 61 — oe, ring only in thought
  {
    const big = OE_CLEAN.map((p) => mul(p, 1.35));
    const samples = catmull(big, 8);
    const anchors = [...Array(12).keys()].map((k) => [...samples[Math.round(k * (samples.length - 1) / 11)], .9]);
    def({ name: 'oe, ring in thought', group: 'oe', family: 'star', feel: 'human',
      note: 'The letters alone at rest. The ring of twelve only appears while it thinks; then the dots fly to the line and write it.',
      svg: line(smooth(big), 6, stage(.05, 1.15)), particle: DOT, anchors });
  }

  /* ================================================================ *
   * Round 7 — every accent at once, and a soft asterisk that turns    *
   * ================================================================ */
  // While thinking, the centre turns like a card and shows one thing after another.
  const flipThrough = (items, per = 430) => (now) => {
    const t = now / per, i = Math.floor(t), fr = t - i;
    const s = Math.sin(Math.PI / 2 * Math.min(1, fr / .2, (1 - fr) / .2));
    return `<g transform="scale(${f(Math.max(.02, s))} 1)">${items[mod(i, items.length)]}</g>`;
  };
  const ACCENT_CARDS = ACCENTS.map((a) => `<g transform="scale(1.15)">${accent(a)}</g>`);
  const LETTER_CARDS = LANGS.map(([c]) => glyph(c, { size: c.length > 1 ? 30 : 40, weight: 600, y: 1 }));
  // Accents stacked on one centre (all fourteen, or a chosen few); each one draws in a moment after the last.
  const stack = (S, k, pick = ACCENTS.map((_, j) => j)) =>
    `<g transform="scale(${S})">${pick.map((j, o) => accent(ACCENTS[j], k, stage(o * .5 / pick.length, 2.2))).join('')}</g>`;
  // A soft asterisk: teardrop arms, thin at the centre and round at the tip.
  const softAster = (n, len, w0, w1, rot = 0, bend = 0) =>
    [...Array(n).keys()].map((i) => fill(taper([0, 0], pt(rot + i * 360 / n, len), w0, w1, bend))).join('');
  const turning = (items) => ({ thinkGlyph: flipThrough(items), thinkOp: 1 });

  // 62 — All accents
  def({ name: 'All accents', group: 'accents', family: 'star', feel: 'human', ...turning(ACCENT_CARDS),
    note: 'What you asked: all fourteen accents from 50 on one centre, in a hairline so each stays visible. It becomes a scribble, every language talking at once. While it thinks, the accents drift apart and come back together.',
    svg: ringDots() + stack(1.6, .3), particle: DOT, anchors: ringAnchors() });

  // 63 — Accent rosette
  def({ name: 'Accent rosette', group: 'accents', family: 'star', feel: 'mechanical', ...turning(ACCENT_CARDS),
    note: 'Only the six accents that are mirror-symmetric (ring, acute, grave, macron, caron, circumflex), stacked. The overlap turns into an emblem: a compass rose of European writing.',
    svg: ringDots() + stack(1.6, .36, [1, 9, 2, 11, 3, 8]), particle: DOT, anchors: ringAnchors() });

  // 64 — Accent asterisk
  def({ name: 'Accent asterisk', group: 'accents', family: 'star', feel: 'mechanical', ...turning(ACCENT_CARDS),
    note: 'What the stack becomes when you distil it: acute, grave and macron laid on top of each other make an asterisk. Each arm points at a star of the ring.',
    svg: ringDots() + [90, 30, 150].map((a, k) => line(seg(pt(a, 23), pt(a + 180, 23)), 7, stage(k * .2, 2))).join(''),
    particle: DOT, anchors: ringAnchors() });

  // 65 — Soft asterisk
  def({ name: 'Soft asterisk', group: 'accents', family: 'star', feel: 'human', ...turning(ACCENT_CARDS),
    note: 'A soft, five-armed asterisk is the base. While it thinks it turns like a card through the accents of Europe, then settles back into the asterisk.',
    svg: ringDots() + softAster(5, 25, 2.6, 12), particle: DOT, anchors: ringAnchors() });

  // 66 — Twelve into six
  {
    const A6 = [0, 60, 120, 180, 240, 300];
    def({ name: 'Twelve into six', group: 'accents', family: 'star', feel: 'human', goo: true, ...turning(ACCENT_CARDS),
      note: 'A six-armed soft asterisk with no ring at rest. While it thinks the arms pull in and swell out like liquid. With the ring of stars on, the twelve stars are two per arm and melt back into teardrops.',
      svg: softAster(6, 30, 2.6, 14), particle: DOT,
      anchors: A6.flatMap((a) => [[...pt(a, 13), .85], [...pt(a, 30), 1.55]]) });
  }

  // 67 — Soft asterisk, letters
  def({ name: 'Soft asterisk, letters', group: 'accents', family: 'star', feel: 'human', ...turning(LETTER_CARDS),
    note: 'The soft asterisk with gently curved arms, as if already turning. While it thinks it flips through a letter from each of the 24 languages.',
    svg: ringDots() + softAster(5, 25, 3, 11, 0, 4), particle: DOT, anchors: ringAnchors() });

  /* ================================================================ *
   * Thinking in place: every mark gets a motion of its own, instead  *
   * of always opening into the ring of stars.                        *
   * ================================================================ */
  // Which parts of a mark a motion acts on. Parts are the mark's shapes, found when it first thinks.
  const SEL = {
    all: () => true, ring: (p) => p.ring, core: (p) => !p.ring, dots: (p) => p.dot, lines: (p) => p.line,
    fills: (p) => !p.dot && !p.line,
  };
  const DEFAULT_ON = { write: 'lines', signal: 'lines', chords: 'dots' };
  // Where in a travelling wave a part sits: by its angle round the centre, left to right, bottom to top…
  const phaseOf = (p, i, n, by) => by === 'angle' ? p.ang / 360 : by === 'x' ? (p.mc[0] + 50) / 100
    : by === 'y' ? (50 - p.mc[1]) / 100 : by === 'diag' ? (p.mc[0] - p.mc[1] + 100) / 200
    : by === 'random' ? rnd(p.i, 3) : by === 'd0' ? p.d0 : by === 'none' ? 0 : i / n;
  const around = (c, tf) => `translate(${f(c[0])} ${f(c[1])}) ${tf} translate(${f(-c[0])} ${f(-c[1])})`;
  // Turning about the centre, coming to rest on one of the mark's symmetries when thinking ends.
  function rotateTo(o, x, raw) {
    const st = x.st, sym = o.sym || 360;
    let A;
    if (x.ph === 'close') {
      if (st.from === undefined) { st.from = st.A || 0; st.to = Math.ceil(st.from / sym - .001) * sym; }
      A = lerp(st.from, st.to, ease(x.u));
    } else { A = raw(st); st.from = undefined; }
    st.A = A;
    const tf = `rotate(${f(A)})`;
    if ((o.on || 'all') === 'all') x.whole.push(tf); else x.parts.forEach((p) => p.outer.push(tf));
  }

  const BEHAVE = {
    // Each part swells and brightens as a wave passes over it.
    pulse(o, x) {
      const { amp = .35, per = 1500, by = 'angle', fade = .45 } = o;
      x.parts.forEach((p, i) => {
        const w = (.5 + .5 * Math.sin(TAU * (x.t / per - phaseOf(p, i, x.parts.length, by)))) ** 2;
        p.inner.push(around(p.c, `scale(${f(1 + amp * x.k * w)})`));
        p.op *= 1 - fade * x.k * (1 - w);
      });
    },
    // Parts push out from the centre and back, one after another.
    radiate(o, x) {
      const { amp = 4, per = 1400, by = 'angle' } = o;
      x.parts.forEach((p, i) => {
        const r = Math.hypot(...p.mc);
        if (r < 1) return;
        const d = amp * x.k * (.5 - .5 * Math.cos(TAU * (x.t / per - phaseOf(p, i, x.parts.length, by)))) / r;
        p.outer.push(`translate(${f(p.mc[0] * d)} ${f(p.mc[1] * d)})`);
      });
    },
    // Parts drift loosely, each on its own slow orbit.
    float(o, x) {
      const { amp = 2.5, per = 2600 } = o;
      x.parts.forEach((p) => {
        const a = TAU * x.t / (per * (1 + .4 * rnd(p.i, 1))) + TAU * rnd(p.i, 2);
        const b = TAU * x.t / (per * (1 + .4 * rnd(p.i, 4))) + TAU * rnd(p.i, 5);
        p.outer.push(`translate(${f(amp * x.k * Math.sin(a))} ${f(amp * x.k * Math.cos(b))})`);
      });
    },
    // The whole mark moves in a small figure of eight, like a hand writing.
    drift(o, x) {
      const { amp = 2.5, per = 1000 } = o, a = TAU * x.t / per;
      x.whole.push(`translate(${f(amp * x.k * Math.sin(a))} ${f(amp * .6 * x.k * Math.sin(2 * a))})`);
    },
    spin(o, x) { rotateTo(o, x, (st) => (st.a = (st.a || 0) + (o.speed || 180) * x.k * x.dt / 1000)); },
    tick(o, x) { rotateTo(o, x, () => { const T = x.t / (o.per || 700); return (Math.floor(T) + outBack(clamp((T % 1) / .4))) * (o.sym || 72); }); },
    // Rocking about a pivot (a tree in the wind, a compass needle).
    rock(o, x) {
      const { amp = 8, per = 1800, pivot = [0, 0], on = 'all', irregular = false } = o, s = TAU * x.t / per;
      const a = amp * x.k * (irregular ? .7 * Math.sin(s) + .3 * Math.sin(2.7 * s + 1) : Math.sin(s));
      const tf = `rotate(${f(a)} ${f(pivot[0])} ${f(pivot[1])})`;
      if (on === 'all') x.whole.push(tf); else x.parts.forEach((p) => p.outer.push(tf));
    },
    // Each part turns a little on its own centre.
    twist(o, x) {
      const { amp = 25, per = 1500, by = 'index' } = o;
      x.parts.forEach((p, i) => p.inner.push(`rotate(${f(amp * x.k * Math.sin(TAU * (x.t / per - phaseOf(p, i, x.parts.length, by))))} ${f(p.c[0])} ${f(p.c[1])})`));
    },
    // Limbs swinging about a joint, [part, degrees, phase], with a bob: a run cycle.
    swing(o, x) {
      const { limbs, pivot, per = 560, bob = 2 } = o, s = TAU * x.t / per;
      limbs.forEach(([j, amp, ph]) => { const p = x.all[j]; if (p) p.outer.push(`rotate(${f(amp * x.k * Math.sin(s + ph))} ${f(pivot[0])} ${f(pivot[1])})`); });
      x.whole.push(`translate(0 ${f(-bob * x.k * Math.abs(Math.sin(s)))})`);
    },
    // Hops one after another, like a typing indicator.
    bounce(o, x) {
      const { amp = 5, per = 1100, lag = .16 } = o;
      x.parts.forEach((p, i) => { const w = Math.max(0, Math.sin(TAU * (x.t / per - i * lag))); p.outer.push(`translate(0 ${f(-amp * x.k * w * w)})`); });
    },
    // Glances: hold still, then a quick move to somewhere new.
    look(o, x) {
      const { amp = 7, per = 1100 } = o, T = x.t / per, n = Math.floor(T), fr = T - n;
      const at = (j) => (j <= 0 ? [0, 0] : [amp * (rnd(j, 8) * 2 - 1), amp * .3 * (rnd(j, 9) * 2 - 1)]);
      const q = mix(at(n), at(n + 1), ease(clamp((fr - .78) / .22)));
      x.parts.forEach((p) => p.outer.push(`translate(${f(q[0] * x.k)} ${f(q[1] * x.k)})`));
    },
    blink(o, x) {
      const { per = 2600, cy = 0 } = o, fr = (x.t / per) % 1, b = fr > .92 ? Math.sin(Math.PI * (fr - .92) / .08) : 0;
      x.whole.push(around([0, cy], `scale(1 ${f(1 - .85 * x.k * b)})`));
    },
    // Squash and stretch: a jelly wobble, or the bounce of talking.
    jelly(o, x) {
      const { amp = .06, per = 900, talk = false } = o, s = TAU * x.t / per;
      if (talk) {
        const v = amp * x.k * Math.abs(Math.sin(s)) * (.55 + .45 * Math.sin(s * .37 + 1));
        x.whole.push(`scale(${f(1 + v * .4)} ${f(1 - v)})`);
      } else {
        const v = amp * x.k * Math.sin(s), r = x.t * .05;
        x.whole.push(`rotate(${f(r)}) scale(${f(1 + v)} ${f(1 - v)}) rotate(${f(-r)})`);
      }
    },
    // Liquid: the outline flows under a slowly circling noise field.
    melt(o, x) { x.filter = { kind: 'melt', amp: o.amp || 6, freq: o.freq || .035 }; },
    // Line boil: redrawn by hand nine times a second, like hand-drawn animation.
    boil(o, x) { x.filter = { kind: 'boil', amp: o.amp || 2.2, freq: o.freq || .09, fps: o.fps || 9 }; },
    // Arms pull in towards the centre and swell out again, merging like liquid.
    blob(o, x) {
      const { amp = .35, per = 1600, by = 'angle' } = o;
      x.filter = { kind: 'goo' };
      x.parts.forEach((p, i) => {
        const w = .5 - .5 * Math.cos(TAU * (x.t / per - phaseOf(p, i, x.parts.length, by)));
        p.outer.push(`scale(${f(1 - amp * x.k * w)})`);
      });
    },
    // The stroke becomes a length of ink travelling round the letters, writing as it goes.
    write(o, x) {
      const { per = 1800, seg = .55, by = 'index', spread = .5 } = o;
      x.parts.forEach((p, i) => { p.dash = [lerp(1, seg, x.k), x.t / per + phaseOf(p, i, x.parts.length, by) * spread]; });
    },
    // Edges dim and pulses run along them, from the root outwards.
    signal(o, x) {
      const { per = 1500, by = 'd0', dim = .3, seg = .22 } = o;
      x.parts.forEach((p, i) => {
        p.op *= 1 - (1 - dim) * x.k;
        const T = mod(x.t / per - phaseOf(p, i, x.parts.length, by), 1);
        p.sig = { k: x.k, at: T * (1 + seg) - seg, seg };
      });
    },
    // Attention: curves flicker between the mark's own dots.
    chords(o, x) { x.chords = { pts: x.parts.map((p) => p.mc) }; },
    // The centre turns like a card; on the back, one thing after another.
    flip(o, x) {
      const { cards, per = 950 } = o, st = x.st;
      let face, sx;
      if (x.ph === 'close') {
        if (st.from === undefined) { st.from = st.face || 0; st.sx0 = st.sx ?? 1; }
        if (!st.from) { face = 0; sx = lerp(st.sx0, 1, ease(x.u)); }
        else if (x.u < .45) { face = st.from; sx = st.sx0 * (1 - x.u / .45); }
        else { face = 0; sx = Math.sin(Math.PI / 2 * clamp((x.u - .45) / .45)); }
      } else {
        st.from = undefined;
        const T = x.t / per, c = Math.floor(T), fr = T - c;
        face = c === 0 ? 0 : 1 + (c - 1) % cards.length;
        sx = c === 0 ? (fr < .8 ? 1 : Math.sin(Math.PI / 2 * (1 - fr) / .2)) : Math.sin(Math.PI / 2 * Math.min(1, fr / .2, (1 - fr) / .2));
      }
      st.face = face; st.sx = sx;
      const s = Math.max(.02, sx);
      x.parts.forEach((p) => { p.outer.push(`scale(${f(s)} 1)`); if (face) p.op = 0; });
      x.card = face ? { html: cards[face - 1], sx: s } : null;
    },
  };

  // Each mark's thinking motion, with a word or two for the sheet.
  {
    const ring = ['pulse', { on: 'ring' }];
    const RUN = { pivot: RS_BODY, per: 560, limbs: [[0, 5, 0], [1, 14, 0], [2, 10, Math.PI], [3, 18, Math.PI], [4, 18, 0]] };
    const SERIF_CARDS = LANGS.map(([, l]) => `<g font-style="italic">${glyph(l, { size: 56, weight: 400, family: SERIF, y: -2 })}</g>`);
    const MOTIONS = {
      1: ['blobs', [['melt', { amp: 9, freq: .02 }], ['jelly', { amp: .04, per: 1500 }]]],
      2: ['draws itself', [['write', { per: 1500, seg: .45 }]]],
      3: ['rays pulse', [['radiate', { amp: 5, per: 1200 }]]],
      4: ['writes', [['rock', { amp: 7, per: 520 }], ['drift', { amp: 2, per: 1040 }]]],
      5: ['talks', [['jelly', { amp: .1, per: 300, talk: true }]]],
      6: ['ink blobs', [['blob', { amp: .4, per: 1500 }]]],
      7: ['spins', [['spin', { sym: 72, speed: 300 }]]],
      8: ['shimmers', [['pulse', { by: 'diag', amp: .8, per: 1200, fade: .6 }]]],
      9: ['circles', [['spin', { sym: 360, speed: 240 }]]],
      10: ['breathes apart', [['radiate', { amp: 3.5, per: 1600, by: 'none' }]]],
      11: ['signals', [['signal', { per: 1300, by: 'index' }], ring]],
      12: ['twinkles', [['pulse', { on: 'dots', by: 'random', amp: .5, per: 1700, fade: .6 }], ['signal', { per: 1600, by: 'index' }]]],
      13: ['forward pass', [['signal', { per: 1300, by: 'x' }], ['pulse', { on: 'dots', by: 'x', per: 1300 }]]],
      14: ['grows', [['signal', { per: 1500, by: 'y' }], ['pulse', { on: 'dots', by: 'y', per: 1500 }]]],
      15: ['flows into one', [['signal', { per: 1200, by: 'random' }], ['pulse', { on: 'dots', by: 'x', per: 1200 }]]],
      16: ['types', [['bounce', { amp: 6, per: 1100 }]]],
      17: ['spins', [['spin', { sym: 360, speed: 300 }]]],
      18: ['scans', [['signal', { per: 1400, by: 'y' }], ['pulse', { on: 'dots', by: 'y', per: 1400 }]]],
      19: ['unfolds', [['write', { per: 2200, seg: .55 }], ['pulse', { on: 'dots', by: 'index', per: 2200 }]]],
      20: ['ticks', [['tick', { on: 'core', sym: 30, per: 650 }], ring]],
      21: ['draws itself', [['write', { per: 1600, seg: .5, spread: .4 }], ring]],
      22: ['traces', [['write', { per: 1800, seg: .4 }], ring]],
      23: ['signals', [['signal', { per: 1300, by: 'index' }], ring]],
      24: ['attends', [['chords', { on: 'ring' }], ['pulse', { on: 'ring', amp: .25 }]]],
      25: ['ticks', [['tick', { on: 'core', sym: 72, per: 650 }], ring]],
      26: ['ticks', [['tick', { sym: 72, per: 600 }]]],
      27: ['pops', [['radiate', { amp: 6.5, per: 1100 }]]],
      28: ['twists', [['twist', { amp: 24, per: 1300 }]]],
      29: ['blooms', [['blob', { amp: .32, per: 1600 }]]],
      30: ['waves harder', []], 31: ['waves harder', []], 32: ['vibrates', []], 33: ['ripples', []],
      34: ['looks around', [['look', { on: 'fills', amp: 8 }], ['blink', { per: 2600 }]]],
      35: ['floats', [['bounce', { on: 'fills', amp: 5, per: 1200 }]]],
      36: ['traffic', [['signal', { per: 1500, by: 'index' }], ['pulse', { on: 'dots', by: 'x', per: 1500 }]]],
      37: ['turns', [['pulse', { on: 'ring', amp: .3 }], ['spin', { on: 'core', sym: 72, speed: 120 }]]],
      38: ['writes', [['write', { per: 1700, seg: .55 }], ['twist', { on: 'fills', amp: 36, per: 1700 }]]],
      39: ['all different', [['twist', { on: 'ring', amp: 35, per: 1400 }], ['pulse', { on: 'ring', amp: .25 }]]],
      40: ['wave', [['radiate', { amp: 4, per: 1300 }]]],
      41: ['signals', [['signal', { per: 1400 }], ['pulse', { on: 'dots', by: 'y', per: 1400 }]]],
      42: ['lights up', [['pulse', { on: 'dots', by: 'random', amp: .5, per: 1400, fade: .7 }]]],
      43: ['sways', [['rock', { amp: 4, per: 2400, pivot: [0, 44] }], ['float', { on: 'dots', amp: 1 }]]],
      44: ['decides', [['signal', { per: 1200 }], ['pulse', { on: 'dots', by: 'y', per: 1200 }]]],
      45: ['flicks through languages', []], 46: ['flicks through languages', []], 47: ['flaps', []],
      48: ['flicks through languages', []], 49: ['speaks', []], 50: ['flicks through accents', []],
      51: ['runs', [['swing', RUN]]],
      52: ['runs', [['swing', RUN]]],
      53: ['runs harder', []],
      54: ['grows', [['write', { per: 2400, seg: .6, by: 'd0', spread: 1 }], ['pulse', { on: 'dots', by: 'random', amp: .4 }]]],
      55: ['knowledge flows', [['signal', { per: 1500 }], ring]],
      56: ['hand-drawn', [['boil', { amp: 2.4 }], ['pulse', { on: 'dots', by: 'random', amp: .35 }]]],
      57: ['writes', [['write', { per: 2200, seg: .6 }], ring]],
      58: ['writes', [['write', { per: 1700, seg: .5 }], ring]],
      59: ['writes', [['write', { per: 2000, seg: .5 }], ring]],
      60: ['flips through letters', [['flip', { on: 'core', cards: SERIF_CARDS }], ring]],
      61: ['ring of stars', 'ring'],
      62: ['comes apart', [['float', { on: 'core', amp: 4, per: 2200 }], ring]],
      63: ['compass', [['rock', { on: 'core', amp: 30, per: 1500, irregular: true }], ring]],
      64: ['ticks', [['tick', { on: 'core', sym: 60, per: 700 }], ring]],
      65: ['flips through accents', [['flip', { on: 'core', cards: ACCENT_CARDS }], ring]],
      66: ['blobs', [['blob', { amp: .4, per: 1500 }]]],
      67: ['flips through letters', [['flip', { on: 'core', cards: LETTER_CARDS }], ring]],
    };
    Object.entries(MOTIONS).forEach(([n, [label, list]]) => {
      const L = LOGOS[n - 1];
      L.motionLabel = label;
      if (list === 'ring') L.motion = 'ring'; else L.motions = list;
    });
  }

  /* ---------- the sheet's sections, newest first ---------- */
  const SECTIONS = [
    ['accents', 'Round 7 · All accents at once, and a soft asterisk', 'What 50 looks like with all fourteen accents stacked into one mark, and what that stack distils into: an asterisk. Then a soft asterisk as the base, which turns like a card through the accents or the 24 languages while it thinks.'],
    ['oe', 'Round 6 · oe', 'Your o and e for Open Euro, joined the way the European letter œ joins them: traced from your drawing, smoothed into one line, built geometrically, set in type, and once without the ring at rest.'],
    ['hand', 'Round 5 · Your drawings', 'Your running star and knowledge tree, traced, then varied: a single line weight, a version that moves, the tree inside the ring of twelve, and a bolder tree for small sizes.'],
    ['letters', 'Round 4 · Twelve dots, changing character', 'The ring of twelve dots is the logo. The character inside changes between the 24 official EU languages: with every answer, and slowly at rest. While thinking it flicks through them all.'],
    ['tree', 'Round 3 · Upright node tree', 'A node structure that stands up like a tree: root at the bottom, growth drawn upwards. The lines never touch the nodes.'],
    ['ring', 'Round 2 · Ring of twelve, star inside', 'The circle of twelve with a star drawn in lines inside it. The dots never touch the lines.'],
    ['asterisk', 'Round 2 · Five-armed asterisk', 'An asterisk with five arms instead of a star: four ways to handle the arms and the centre.'],
    ['wavy', 'Round 2 · Wavy five-line star', 'Five lines that never sit still. They wave gently at rest and get more agitated as the model starts thinking.'],
    ['europe', 'Round 2 · Other European hints', 'Banknote gateways and bridges, the meaning of the name Europa, three alphabets, the euro’s epsilon, the motto, and the upright stars of the flag.'],
    ['star', 'Round 1 · Star', ''],
    ['node', 'Round 1 · Nodes', ''],
  ];
  const INTRO = 'Newest first: round 7 (62–67, accents and a soft asterisk), round 6 (57–61, oe), round 5 (51–56, your drawings), round 4 (45–50), round 3 (41–44), round 2 (21–40), then round 1 (1–20).';

  LOGOS.forEach((L, i) => {
    L.group = L.group || L.family;
    if (L.frame) L.svg = L.frame(0, 1, {});
    L.n = i + 1;
    L.anchors = L.anchors.map((a) => [a[0], a[1], a[2] ?? 1, a[3] ?? 0]);
    L.sorted = L.anchors.slice().sort((a, b) => angOf(a) - angOf(b));
  });

  /* ---------- styles for the draw-in classes ---------- */
  const css = document.createElement('style');
  css.textContent = `
    .oe-d { --k: clamp(0, calc((var(--draw, 1) - var(--d0, 0)) * var(--sp, 1)), 1);
            stroke-dasharray: 1 1; stroke-dashoffset: calc(1 - var(--k)); opacity: calc(var(--k) * 40); }
    .oe-f { opacity: var(--fill, 1); }`;
  document.head.appendChild(css);

  /* ---------- animated instance ---------- */
  const marks = new Set();
  let current = 0, uid = 0, thinkMode = 'own';
  const NS = 'http://www.w3.org/2000/svg';

  class Mark {
    constructor(el, idx = null, opts = {}) {
      this.idx = idx;
      this.still = !!opts.still; this.turn = opts.turn || 0;
      const fid = 'oe-goo' + uid++;
      el.innerHTML = `<svg viewBox="-50 -50 100 100" style="overflow:visible;display:block;width:100%;height:100%">
        <defs><filter id="${fid}" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="2.6"/>
          <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7"/></filter>
        <filter id="${fid}o" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur in="SourceGraphic" stdDeviation="0"/>
          <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7"/></filter>
        <filter id="${fid}m" x="-30%" y="-30%" width="160%" height="160%">
          <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="3" result="n"/>
          <feOffset in="n" dx="0" dy="0" result="o"/>
          <feDisplacementMap in="SourceGraphic" in2="o" scale="0" xChannelSelector="R" yChannelSelector="G"/>
          <feGaussianBlur stdDeviation="0"/>
          <feColorMatrix values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7"/></filter></defs>
        <g class="lay"><g class="mk"></g><g class="tc"></g><g class="ch"></g><g class="pt"></g></g></svg>`;
      this.fid = fid;
      this.ownBlur = el.querySelector(`#${fid}o feGaussianBlur`);
      [this.turb, this.off, this.disp, this.dblur] = ['feTurbulence', 'feOffset', 'feDisplacementMap', 'feGaussianBlur'].map((t) => el.querySelector(`#${fid}m ${t}`));
      this.lay = el.querySelector('.lay');
      this.mk = el.querySelector('.mk');
      this.tc = el.querySelector('.tc');
      this.parts = [...Array(12)].map(() => el.querySelector('.pt').appendChild(document.createElementNS(NS, 'g')));
      this.chords = [...Array(6)].map(() => {
        const p = el.querySelector('.ch').appendChild(document.createElementNS(NS, 'path'));
        p.setAttribute('fill', 'none'); p.setAttribute('stroke', 'currentColor'); p.setAttribute('stroke-width', '1.3');
        p.setAttribute('stroke-linecap', 'round'); p.setAttribute('pathLength', '1'); p.setAttribute('stroke-dasharray', '1 1');
        return p;
      });
      this.phase = 'idle'; this.u = 0; this.theta = 0; this.waiters = [];
      marks.add(this);
      this.draw(performance.now());
    }
    get logo() { return LOGOS[this.idx ?? current]; }
    get human() { return this.logo.feel === 'human'; }
    think() {
      if (this.phase === 'open' || this.phase === 'think') return;
      if (this.phase === 'idle') {
        // Its own motion, unless the mark asks for the ring of stars or the ring is switched on for all.
        this.mode = thinkMode === 'ring' || this.logo.motion === 'ring' ? 'ring' : 'own';
        this.ts = performance.now(); this.st = {};
        if (this.mode === 'ring') this.clearOwn();
      }
      const start = this.phase === 'close' ? 1 - this.u : 0;
      this.phase = 'open'; this.dur = this.mode === 'own' ? 500 : this.human ? 900 : 800;
      this.t0 = performance.now() - start * this.dur;
      this.plan();
    }
    settle() {
      return new Promise((res) => {
        if (this.phase === 'idle') return res();
        this.waiters.push(res);
        if (this.phase === 'close') return;
        const start = this.phase === 'open' ? 1 - this.u : 0;
        this.turn++;                          // a new answer: marks with changing glyphs move on
        this.phase = 'close'; this.dur = this.mode === 'own' ? 700 : this.human ? 1600 : 1400;
        this.t0 = performance.now() - start * this.dur;
        this.plan();
      });
    }
    // Which ring particle lands on which anchor: walk both clockwise from the top.
    plan() {
      const lg = this.logo, n = lg.sorted.length;
      const rel = [...Array(12).keys()].map((i) => mod(i * TAU / 12 + this.theta, TAU));
      const idx = [...Array(12).keys()].sort((a, b) => rel[a] - rel[b]);
      this.order = []; this.assign = [];
      idx.forEach((i, o) => { this.order[i] = o; this.assign[i] = lg.identity ? lg.anchors[i] : lg.sorted[Math.floor(o * n / 12)]; });
    }
    // Jump straight back to the resting mark, abandoning any animation in progress.
    reset() {
      this.phase = 'idle'; this.u = 0; this.theta = 0; this._idle = false;
      this.mode = null; this.clearOwn();
      this.waiters.splice(0).forEach((r) => r());
    }
    destroy() { marks.delete(this); }

    // The mark's shapes, each wrapped in a group so it can move on its own, measured once.
    ownParts() {
      if (this.own) return this.own;
      const inv = this.mk.getCTM() && this.mk.getCTM().inverse();
      const leaves = [...this.mk.querySelectorAll('path,circle,ellipse,rect,text,line,polygon,polyline')]
        .filter((el) => !el.closest('defs,mask,clipPath,pattern'));
      this.own = leaves.map((el, i) => {
        const g = document.createElementNS(NS, 'g');
        el.parentNode.insertBefore(g, el); g.appendChild(el);
        let c = [0, 0], mc = [0, 0], size = 0;
        try {
          const b = el.getBBox();
          c = [b.x + b.width / 2, b.y + b.height / 2]; size = Math.max(b.width, b.height);
          const q = new DOMPoint(c[0], c[1]).matrixTransform(inv.multiply(el.getCTM()));
          mc = [q.x, q.y];
          const own = el.transform && el.transform.baseVal.consolidate();
          if (own) { const l = new DOMPoint(c[0], c[1]).matrixTransform(own.matrix); c = [l.x, l.y]; }
        } catch (e) { /* not rendered yet: stays at the centre */ }
        const d0 = +((el.getAttribute('style') || '').match(/--d0:\s*([\d.]+)/) || [0, 0])[1];
        return { g, el, i, c, mc, d0, ang: angOf(mc),
          dot: el.tagName === 'circle' && !el.classList.contains('oe-d') && size < 14,
          line: el.classList.contains('oe-d'), ring: Math.hypot(...mc) > 28 && size < 18 };
      });
      return this.own;
    }
    clearOwn() {
      (this.own || []).forEach((p) => {
        p.g.removeAttribute('transform');
        p.el.style.opacity = p.el.style.strokeDasharray = p.el.style.strokeDashoffset = '';
        if (p.clone) p.clone.style.display = 'none';
      });
      this.mk.removeAttribute('filter');
      this.tc.removeAttribute('transform'); this._card = null;
      this.chords.forEach((c) => { c.style.display = 'none'; });
    }
    drawOwn(now, lg) {
      const ph = this.phase, u = this.u;
      if (ph === 'idle' && this._idle && !lg.frame) return;
      const k = ph === 'think' ? 1 : ph === 'open' ? ease(u) : ph === 'close' ? 1 - ease(u) : 0;
      const dt = Math.min(50, now - (this.last || now)); this.last = now;
      this.mk.style.display = '';
      this.mk.style.setProperty('--fill', 1); this.mk.style.setProperty('--draw', 1);
      this.parts.forEach((g) => { g.style.display = 'none'; });
      this.lay.removeAttribute('filter');
      if (lg.frame) this.mk.innerHTML = k > 0 && lg.ownFrame ? lg.ownFrame(now, k, this) : lg.frame(now, 1 + 2.5 * k, this);

      const all = lg.frame ? [] : this.ownParts();
      const x = { now, t: now - (this.ts || now), k, ph, u, dt, all, whole: [], filter: null, card: null, chords: null };
      all.forEach((p) => { p.outer = []; p.inner = []; p.op = 1; p.dash = null; p.sig = null; });
      if (ph !== 'idle') (lg.motions || []).forEach(([type, o = {}], j) => {
        x.parts = all.filter(SEL[o.on || DEFAULT_ON[type] || 'all']);
        x.st = this.st[j] || (this.st[j] = {});
        BEHAVE[type](o, x);
      });

      all.forEach((p) => {
        const tf = [...p.outer, ...p.inner].join(' ');
        if (tf) p.g.setAttribute('transform', tf); else p.g.removeAttribute('transform');
        p.el.style.opacity = p.op < 1 ? f(Math.max(0, p.op)) : '';
        if (p.dash) {
          p.el.style.strokeDasharray = `${f(p.dash[0])} ${f(1.003 - p.dash[0])}`;
          p.el.style.strokeDashoffset = f(-mod(p.dash[1], 1));
        } else p.el.style.strokeDasharray = p.el.style.strokeDashoffset = '';
        if (p.sig && p.sig.k > .01) {
          if (!p.clone) {
            p.clone = p.el.cloneNode(false);
            p.clone.removeAttribute('class'); p.clone.removeAttribute('style');
            p.clone.setAttribute('pathLength', '1');
            p.clone.setAttribute('stroke-width', f(+(p.el.getAttribute('stroke-width') || 3) * 1.25));
            p.clone.style.strokeDasharray = `${p.sig.seg} 3`;
            p.g.appendChild(p.clone);
          }
          p.clone.style.display = '';
          p.clone.style.strokeDashoffset = f(-p.sig.at);
          p.clone.style.opacity = f(p.sig.k);
        } else if (p.clone) p.clone.style.display = 'none';
      });
      this.mk.setAttribute('transform', x.whole.join(' '));

      const fl = k > .01 && x.filter;
      if (fl && fl.kind === 'goo') {
        this.ownBlur.setAttribute('stdDeviation', f(2.6 * k));
        this.mk.setAttribute('filter', `url(#${this.fid}o)`);
      } else if (fl) {
        const T = x.t / 1000;
        this.turb.setAttribute('baseFrequency', fl.freq);
        this.turb.setAttribute('numOctaves', fl.kind === 'melt' ? 1 : 2);
        this.turb.setAttribute('seed', fl.kind === 'boil' ? Math.floor(T * fl.fps) % 50 : 3);
        this.off.setAttribute('dx', fl.kind === 'melt' ? f(9 * Math.cos(T * 2.2)) : 0);
        this.off.setAttribute('dy', fl.kind === 'melt' ? f(9 * Math.sin(T * 2.2)) : 0);
        this.disp.setAttribute('scale', f(fl.amp * k));
        this.dblur.setAttribute('stdDeviation', f((fl.kind === 'melt' ? 1.4 : .6) * k));   // smooths the displaced edge
        this.mk.setAttribute('filter', `url(#${this.fid}m)`);
      } else this.mk.removeAttribute('filter');

      if (x.card) {
        if (this._card !== x.card.html) { this.tc.innerHTML = x.card.html; this._card = x.card.html; }
        this.tc.style.display = ''; this.tc.style.opacity = 1;
        this.tc.setAttribute('transform', `scale(${f(x.card.sx)} 1)`);
      } else this.tc.style.display = 'none';

      for (let j = 0; j < 6; j++) {
        const el = this.chords[j], pts = x.chords && x.chords.pts, n = pts ? pts.length : 0;
        if (!n || k <= 0) { el.style.display = 'none'; continue; }
        const tt = now / 1100 + (j % 2) * .5, slot = Math.floor(tt), fr = tt - slot, jj = j >> 1;
        const a = Math.floor(rnd(slot * 3 + jj, 11 + j % 2) * n), b = (a + 3 + Math.floor(rnd(slot * 3 + jj, 23 + j % 2) * (n - 5))) % n;
        el.style.display = '';
        el.setAttribute('d', `M${P(pts[a])}Q${P(mul(mix(pts[a], pts[b], .5), .3))} ${P(pts[b])}`);
        el.style.strokeDashoffset = (1 - Math.min(1, fr * 3)).toFixed(3);
        el.style.opacity = (.6 * Math.sin(Math.PI * fr) * k).toFixed(3);
      }
      this._idle = ph === 'idle';
    }

    draw(now) {
      const lg = this.logo;
      if (lg !== this._lg) {
        this._lg = lg;
        this.glyph = null;
        this.mk.innerHTML = lg.svg;
        this.own = null; this._card = null;
        this.parts.forEach((g, i) => { g.innerHTML = Array.isArray(lg.particle) ? lg.particle[i] : lg.particle; });
        this.plan();
        this._idle = false;
      }
      if (this.phase === 'open' || this.phase === 'close') {
        this.u = clamp((now - this.t0) / this.dur);
        if (this.u >= 1) {
          if (this.phase === 'open') this.phase = 'think';
          else { this.phase = 'idle'; this.waiters.splice(0).forEach((r) => r()); }
        }
      }
      if (this.mode === 'own') return this.drawOwn(now, lg);
      const ph = this.phase, u = this.u, human = this.human;
      if (ph === 'idle' && this._idle && !lg.frame) return;   // animated marks keep moving at rest

      const p = ph === 'idle' ? 0 : ph === 'think' ? 1 : ph === 'open' ? u : 1 - u, q = 1 - p;
      const wave = ph === 'think' ? 1 : ph === 'open' ? u : ph === 'close' ? clamp(1 - u * 3) : 0;
      const omega = ph === 'idle' ? 0 : ph === 'close' ? BASE * (human ? 1 + 2 * u : 1 - u) : BASE * (human ? 1 : .8);
      const dt = Math.min(50, now - (this.last || now)); this.last = now;
      this.theta = ph === 'idle' ? 0 : this.theta + omega * dt;

      // The mark: strokes draw in, then fills arrive.
      const fillT = clamp((q - .55) / .35), drawT = clamp((q - .35) / .5);
      const ms = human ? lerp(.82, 1, outBack(fillT)) : 1;
      this.mk.style.setProperty('--fill', fillT.toFixed(3));
      this.mk.style.setProperty('--draw', drawT.toFixed(3));
      this.mk.setAttribute('transform', `scale(${ms.toFixed(4)})`);
      this.mk.style.display = fillT <= 0 && drawT <= 0 ? 'none' : '';
      // Animated marks get more agitated as they dissolve into thought.
      if (lg.frame && this.mk.style.display !== 'none') this.mk.innerHTML = lg.frame(now, 1 + 2.5 * (1 - clamp((q - .4) / .6)), this);

      // The ring: twelve particles travelling between the EU circle and the mark's anchors.
      const pos = [];
      for (let i = 0; i < 12; i++) {
        const a = -Math.PI / 2 + i * TAU / 12 + this.theta;
        const r0 = [Math.cos(a) * RING, Math.sin(a) * RING], an = this.assign[i];
        const st = this.order[i] / 12 * (human ? .25 : .32) + (human ? rnd(i, 7) * .1 : 0);
        const l = ease(clamp((q - st) / .45));
        let x, y;
        if (human) {   // swoop along a curve
          const m = mix(r0, an, .5), c = Math.cos(.6), s = Math.sin(.6);
          const ctl = mul([m[0] * c - m[1] * s, m[0] * s + m[1] * c], 1.15);
          x = (1 - l) ** 2 * r0[0] + 2 * (1 - l) * l * ctl[0] + l * l * an[0];
          y = (1 - l) ** 2 * r0[1] + 2 * (1 - l) * l * ctl[1] + l * l * an[1];
        } else [x, y] = mix(r0, an, l);
        pos.push([x, y]);
        let rot = 0;
        if (lg.radial) {
          const from = a * 180 / Math.PI + 90, to = an[3] + 360 * Math.round((from - an[3]) / 360);
          rot = lerp(from, to, l);
        }
        let op = ph === 'idle' ? 0 : 1 - clamp((q - .8) / .18);
        if (lg.family === 'star') op *= lerp(1, lerp(.35, 1, .5 + .5 * Math.cos(i * TAU / 12 - now / 280)), wave);
        const g = this.parts[i];
        g.style.display = op <= .002 ? 'none' : '';
        g.style.opacity = op.toFixed(3);
        g.setAttribute('transform', `translate(${f(x)} ${f(y)}) rotate(${f(rot)}) scale(${lerp(1, an[2], l).toFixed(3)})`);
      }

      // Node marks think out loud: attention chords flicker between tokens.
      for (let k = 0; k < 6; k++) {
        const el = this.chords[k];
        if (lg.family !== 'node' || wave <= 0) { el.style.display = 'none'; continue; }
        const tt = now / 1100 + (k % 2) * .5, slot = Math.floor(tt), fr = tt - slot, j = k >> 1;
        const a = Math.floor(rnd(slot * 3 + j, 11 + k % 2) * 12), b = (a + 3 + Math.floor(rnd(slot * 3 + j, 23 + k % 2) * 7)) % 12;
        const pa = pos[a], pb = pos[b], ctl = mul(mix(pa, pb, .5), .3);
        el.style.display = '';
        el.setAttribute('d', `M${P(pa)}Q${P(ctl)} ${P(pb)}`);
        el.style.strokeDashoffset = (1 - Math.min(1, fr * 3)).toFixed(3);
        el.style.opacity = (.5 * Math.sin(Math.PI * fr) * wave).toFixed(3);
      }

      // Marks with changing glyphs flick through languages while thinking.
      if (lg.thinkGlyph && wave > 0) {
        this.tc.style.display = '';
        this.tc.innerHTML = lg.thinkGlyph(now);
        this.tc.style.opacity = ((lg.thinkOp ?? .55) * wave).toFixed(3);
      } else this.tc.style.display = 'none';

      // Hand-made marks merge like liquid on the way in and out.
      const goo = lg.goo && (ph === 'open' || ph === 'close') ? Math.sin(Math.PI * clamp((q - .15) / .75)) : 0;
      if (goo > .02) this.lay.setAttribute('filter', `url(#${this.fid})`);
      else this.lay.removeAttribute('filter');

      this._idle = ph === 'idle';
    }
  }

  (function loop(now) { marks.forEach((m) => m.draw(now)); requestAnimationFrame(loop); })(performance.now());

  global.OE = {
    LOGOS, Mark, SECTIONS, INTRO,
    DEFAULT: 65,   // the mark the chat opens with
    get current() { return current; },
    setCurrent(i) { current = mod(i, LOGOS.length); },
    // 'own': each mark thinks with its own motion; 'ring': every mark opens into the ring of stars.
    get thinkMode() { return thinkMode; },
    setThinkMode(m) { thinkMode = m === 'ring' ? 'ring' : 'own'; marks.forEach((mk) => mk.reset()); },
    svg: (i) => `<svg viewBox="-50 -50 100 100" style="overflow:visible;display:block;width:100%;height:100%">${LOGOS[i].svg}</svg>`,
  };
})(window);
