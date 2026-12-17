// caustic: light through the text, as if each glyph were glass.
//
// The visible glyphs are rasterised into a mask, and a WebGL2 shader marches
// back along a light direction from every pixel, picking up whatever glass
// lies upstream. The march runs once per spectral colour, each along a
// slightly different angle, and samples an ever blurrier mip of the mask the
// further it travels. Close to the glyphs the colours overlap into white
// light; further out they fan apart into a soft, grainy rainbow.
//
// Used by abritext.js; returns null where WebGL2 is missing so the CSS bloom
// stays in charge.

const VERT = `#version 300 es
in vec2 a;
void main() { gl_Position = vec4(a, 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
uniform sampler2D u_mask;
uniform vec2 u_res;          // backing pixels
uniform vec2 u_dir;          // unit light direction, y down
uniform float u_len;         // trail length, backing px
uniform float u_disp;        // fan of the spectrum, radians
uniform float u_soft;        // how fast the trail blurs
uniform float u_gain;
uniform float u_grain;
uniform float u_feather;     // edge fade, backing px
uniform float u_seed;
uniform float u_chroma;      // >1 pushes the spectrum away from white
uniform vec3 u_spec[6];
out vec4 o;

float hg(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 rot(vec2 v, float a) { float c = cos(a), s = sin(a); return vec2(c * v.x - s * v.y, s * v.x + c * v.y); }
float M(vec2 q, float lod) {
  vec2 uv = q / u_res;
  if (any(lessThan(uv, vec2(0.))) || any(greaterThan(uv, vec2(1.)))) return 0.;
  return textureLod(u_mask, uv, lod).a;
}

void main() {
  vec2 p = vec2(gl_FragCoord.x, u_res.y - gl_FragCoord.y);
  float j = hg(gl_FragCoord.xy + u_seed);            // jitter hides the sample steps as grain
  vec3 I = vec3(0.), nrm = vec3(0.);
  for (int k = 0; k < 6; k++) {
    float t = float(k) / 5.;
    vec2 dl = rot(u_dir, u_disp * (t - .5));
    float acc = 0.;
    for (int i = 0; i < 14; i++) {
      float s = (float(i) + j) / 14., d = s * u_len;
      acc += M(p - dl * d, log2(1. + d * u_soft * .12) + .5) * (1. - s) * (1. - s);
    }
    vec3 c = u_spec[k];
    I += c * (1. - exp(-acc * .7));
    nrm += c;
  }
  I /= max(nrm, vec3(1e-3)) / 2.;                    // overlap of all six reads as white

  float a = max(I.r, max(I.g, I.b));
  vec3 hue = I / max(a, 1e-3);
  float lum = dot(hue, vec3(.3, .5, .2));
  hue = clamp(mix(vec3(lum), hue, u_chroma), 0., 1.);
  hue /= max(max(hue.r, max(hue.g, hue.b)), 1e-3);
  vec2 e = min(p, u_res - p);
  a *= smoothstep(0., u_feather, min(e.x, e.y));
  a *= 1. + (hg(gl_FragCoord.xy * 1.7 + u_seed * 3.1) - .5) * u_grain * 2.;
  a = clamp(a * u_gain, 0., 1.);
  o = vec4(hue * a, a);                              // premultiplied
}`;

// Space around the text the light can spill into, in em.
const PAD = { top: 1.5, right: 3, bottom: 7, left: 7 };
const SPEC_VARS = ['red', 'orange', 'amber', 'teal', 'blue', 'violet'];

export function caustic(root, { level, reduced }) {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl2', { premultipliedAlpha: true, antialias: false, alpha: true });
  if (!gl) return null;

  canvas.className = 'abritext-caustic';
  canvas.setAttribute('aria-hidden', 'true');
  root.prepend(canvas);
  root.classList.add('abritext--caustic');

  // ---- gl setup ----------------------------------------------------------
  const sh = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const pr = gl.createProgram();
  try {
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
  } catch (err) {
    console.warn('abritext caustic:', err);
    canvas.remove();
    root.classList.remove('abritext--caustic');
    return null;
  }
  gl.useProgram(pr);
  const U = {};
  for (const n of ['mask', 'res', 'dir', 'len', 'disp', 'soft', 'gain', 'grain', 'feather', 'seed', 'spec', 'chroma'])
    U[n] = gl.getUniformLocation(pr, 'u_' + n);

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(pr, 'a');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  const tex = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.uniform1i(U.mask, 0);

  const mask = document.createElement('canvas');
  const mctx = mask.getContext('2d', { willReadFrequently: false });

  // ---- geometry -----------------------------------------------------------
  let scale = 1, em = 16, pad = { ...PAD }, W = 0, H = 0;

  function layout() {
    const cs = getComputedStyle(root);
    em = parseFloat(cs.fontSize) || 16;
    scale = Math.min(devicePixelRatio || 1, 2) * 0.5;   // it's all soft light: half res is plenty
    for (const k in PAD) pad[k] = PAD[k] * em;
    const r = root.getBoundingClientRect();
    // Grow in steps so the height animation doesn't reallocate every frame.
    const w = Math.ceil((r.width + pad.left + pad.right) / 64) * 64;
    const h = Math.ceil((r.height + pad.top + pad.bottom) / 64) * 64;
    if (w !== W || h !== H) {
      W = w; H = h;
      canvas.style.width = `${W}px`;
      canvas.style.height = `${H}px`;
      canvas.style.left = `${-pad.left}px`;
      canvas.style.top = `${-pad.top}px`;
      canvas.width = mask.width = Math.round(W * scale);
      canvas.height = mask.height = Math.round(H * scale);
    }
    return r;
  }

  // Draw every visible word where it sits on screen, squashed and faded to
  // match the slats mid-flip (client rects include their 3D transforms).
  function rasterise() {
    const r = layout();
    const ox = r.left - pad.left, oy = r.top - pad.top;
    mctx.setTransform(1, 0, 0, 1, 0, 0);
    mctx.clearRect(0, 0, mask.width, mask.height);
    mctx.fillStyle = '#fff';
    mctx.textBaseline = 'middle';
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: (n) => n.parentElement.closest('[hidden], .abritext-sr') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
    });
    const range = document.createRange();
    const fontCache = new Map();
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const el = node.parentElement;
      let f = fontCache.get(el);
      if (!f) {
        const cs = getComputedStyle(el);
        let alpha = 1;
        for (let a = el; a && a !== root; a = a.parentElement) alpha *= +getComputedStyle(a).opacity;
        f = { font: `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`, alpha };
        mctx.font = f.font;
        const m = mctx.measureText('Hg');
        f.h = (m.fontBoundingBoxAscent ?? parseFloat(cs.fontSize) * 0.8) + (m.fontBoundingBoxDescent ?? parseFloat(cs.fontSize) * 0.25);
        fontCache.set(el, f);
      }
      if (f.alpha < 0.02) continue;
      mctx.font = f.font;
      mctx.globalAlpha = f.alpha;
      for (const w of node.data.matchAll(/\S+/g)) {
        range.setStart(node, w.index);
        range.setEnd(node, w.index + w[0].length);
        for (const b of range.getClientRects()) {
          if (b.width < 0.5 || b.height < 0.5) continue;
          const natural = mctx.measureText(w[0]).width || 1;
          const sx = (b.width / natural) * scale, sy = Math.min(1.3, b.height / f.h) * scale;
          mctx.setTransform(sx, 0, 0, sy, (b.left - ox) * scale, (b.top + b.height / 2 - oy) * scale);
          mctx.fillText(w[0], 0, 0);
        }
      }
    }
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mask);
    gl.generateMipmap(gl.TEXTURE_2D);
  }

  function readTheme() {
    const cs = getComputedStyle(root);
    const probe = mctx;
    probe.setTransform(1, 0, 0, 1, 0, 0);
    const spec = new Float32Array(18);
    SPEC_VARS.forEach((n, i) => {
      // Resolve any CSS colour to rgb through the 2D context's parser.
      probe.fillStyle = '#000';
      probe.fillStyle = cs.getPropertyValue(`--abritext-${n}`).trim() || '#fff';
      const hex = probe.fillStyle;
      let rgb;
      if (hex.startsWith('#')) rgb = [1, 3, 5].map((o) => parseInt(hex.slice(o, o + 2), 16) / 255);
      else rgb = (hex.match(/[\d.]+/g) || [255, 255, 255]).slice(0, 3).map((v) => v / 255);
      spec.set(rgb, i * 3);
    });
    const num = (n, d) => { const v = parseFloat(cs.getPropertyValue(n)); return Number.isFinite(v) ? v : d; };
    return {
      spec,
      angle: num('--abritext-light-angle', 122) * Math.PI / 180,
      length: num('--abritext-light-length', 9),       // em
      spread: num('--abritext-light-spread', 0.3),     // radians
      soft: num('--abritext-light-soft', 0.9),
      strength: num('--abritext-light', 0.7),
      grain: num('--abritext-light-grain', 0.35),
      chroma: num('--abritext-light-chroma', 1.2),
    };
  }

  // ---- loop ----------------------------------------------------------------
  let theme = readTheme();
  let dirty = true, held = 0, raf = 0, visible = true, last = 0;
  let lvl = level(), nudge = 0, nudgeTarget = 0;
  const t0 = performance.now();

  function draw(now) {
    const haze = parseFloat(root.style.getPropertyValue('--haze')) || 0;
    const swayOn = !reduced.matches;
    const t = (now - t0) / 1000;
    const sway = swayOn ? Math.sin(t * 0.35) * 0.07 + Math.sin(t * 0.13 + 1) * 0.04 : 0;
    const swing = swayOn ? Math.sin(haze * Math.PI) * 0.22 : 0;   // the light swings through mid-flip
    const ang = theme.angle + sway + swing + nudge;

    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.res, canvas.width, canvas.height);
    gl.uniform2f(U.dir, Math.cos(ang), Math.sin(ang));
    gl.uniform1f(U.len, theme.length * em * scale * (1 + haze * 0.5));
    gl.uniform1f(U.disp, theme.spread * (1 + haze * 1.2));
    gl.uniform1f(U.soft, theme.soft / scale);
    gl.uniform1f(U.gain, theme.strength * (lvl + haze * (1 - lvl)));
    gl.uniform1f(U.grain, theme.grain);
    gl.uniform1f(U.chroma, theme.chroma);
    gl.uniform1f(U.feather, 2.5 * em * scale);
    gl.uniform1f(U.seed, swayOn ? Math.floor(t * 12) % 64 : 0);   // grain boils at 12 fps
    gl.uniform3fv(U.spec, theme.spec);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  function frame(now) {
    raf = 0;
    if (!visible) return;
    const target = level();
    const active = held > 0 || dirty || Math.abs(target - lvl) > 0.002 || Math.abs(nudgeTarget - nudge) > 0.001;
    const idle = !reduced.matches;
    // Idle sway runs at ~20 fps; transitions get every frame.
    if (active || (idle && now - last > 48)) {
      const dt = Math.min(0.1, (now - (last || now)) / 1000);
      last = now;
      lvl += (target - lvl) * (1 - Math.exp(-dt / 0.35));
      nudge += (nudgeTarget - nudge) * (1 - Math.exp(-dt / 0.6));
      if (held > 0 || dirty) { rasterise(); dirty = false; }
      draw(now);
    }
    if (active || idle) raf = requestAnimationFrame(frame);
  }
  const wake = () => { if (!raf && visible) raf = requestAnimationFrame(frame); };

  // ---- observers & input ----------------------------------------------------
  const ro = new ResizeObserver(() => { dirty = true; wake(); });
  ro.observe(root);
  const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; wake(); }, { rootMargin: '200px' });
  io.observe(root);
  const onScheme = () => { theme = readTheme(); wake(); };
  const scheme = matchMedia('(prefers-color-scheme: dark)');
  scheme.addEventListener('change', onScheme);
  reduced.addEventListener('change', wake);
  const onFonts = () => { dirty = true; wake(); };
  document.fonts?.addEventListener('loadingdone', onFonts);

  // The pointer leans the light a little, like tilting the page under a lamp.
  const onMove = (e) => {
    if (e.pointerType === 'touch') return;
    const r = root.getBoundingClientRect();
    nudgeTarget = ((e.clientX - r.left) / r.width - 0.5) * -0.25;
    wake();
  };
  const onLeave = () => { nudgeTarget = 0; wake(); };
  root.addEventListener('pointermove', onMove);
  root.addEventListener('pointerleave', onLeave);

  wake();

  return {
    // Re-rasterise every frame while the text is moving.
    hold() { held++; wake(); },
    release() { held = Math.max(0, held - 1); dirty = true; wake(); },
    invalidate() { dirty = true; theme = readTheme(); wake(); },
    destroy() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      scheme.removeEventListener('change', onScheme);
      reduced.removeEventListener('change', wake);
      document.fonts?.removeEventListener('loadingdone', onFonts);
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerleave', onLeave);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.remove();
      root.classList.remove('abritext--caustic');
    },
  };
}
