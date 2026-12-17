// abritext: layered text that marks AI writing with a chromatic-aberration
// glow and unfolds, like blinds, to the text underneath.
//
//   <div class="abritext">
//     <p data-layer="ai">Short summary</p>
//     <p data-layer="ai">Longer summary</p>
//     <p data-layer="human">Original</p>
//   </div>
//
//   import { abritext } from './abritext.js';
//   const a = abritext(el, { aberration: 4 });
//   el.addEventListener('abritext:change', e => console.log(e.detail));
//
// abritext.css is loaded automatically from next to this file unless the
// page already links it. For the no-JS-needed tag version, see abri-text.js.

import { caustic, VARIANTS } from './caustic.js';

export { VARIANTS as LIGHTS };

const CSS_URL = new URL('./abritext.css', import.meta.url).href;
let stylesReady;

// Resolve once abritext.css applies, injecting a <link> if the page has none.
function ensureStyles(root) {
  if (getComputedStyle(root).getPropertyValue('--abritext-rest').trim()) return Promise.resolve();
  stylesReady ??= new Promise((resolve) => {
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: CSS_URL });
    link.dataset.abritext = '';
    link.onload = link.onerror = () => resolve();
    document.head.prepend(link);   // first, so page styles can override it
  });
  return stylesReady;
}

const DEFAULTS = {
  slatDuration: 560,     // ms for incoming slats to turn into view
  stagger: 0,            // ms between slats; 0 turns the whole blind at once
  closeDuration: 380,    // ms for outgoing slats to turn away
  closeStagger: 0,
  overlap: 0.3,          // fraction of the fold-out that the unfold overlaps
  aberration: 14,        // peak fringe offset, px
  pinchThreshold: 60,    // accumulated ctrl+wheel delta per step
  wrap: true,            // click/Enter past the last layer returns to the first
  caustic: true,         // WebGL light through the glyphs; false keeps the CSS bloom
  light: 'rake',         // light preset: rake, center, overhead, torch, facets
  labels: { ai: 'AI summary', human: 'Original' },
};

const OPEN_EASE = 'cubic-bezier(.16, 1, .3, 1)';
const CLOSE_EASE = 'cubic-bezier(.6, 0, .9, .4)';

export function abritext(root, options = {}) {
  const opts = { ...DEFAULTS, ...options, labels: { ...DEFAULTS.labels, ...options.labels } };
  const layers = [...root.querySelectorAll(':scope > [data-layer]')];
  if (!layers.length) throw new Error('abritext: no [data-layer] children');

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const sr = Object.assign(document.createElement('span'), { className: 'abritext-sr' });
  let index = 0;
  let busy = false;
  let light = null;   // the caustic, once styles are in

  root.append(sr);
  root.tabIndex = 0;
  root.setAttribute('role', 'button');
  root.setAttribute('aria-live', 'polite');
  root.classList.add('abritext', 'abritext--ready');
  layers.forEach((l, i) => (l.hidden = i !== 0));

  const kindOf = (l) => l.dataset.layer;
  const labelOf = (l) => l.dataset.label || opts.labels[kindOf(l)] || kindOf(l);

  function announce() {
    const layer = layers[index];
    sr.textContent = `${labelOf(layer)}, layer ${index + 1} of ${layers.length}`;
    root.toggleAttribute('data-abritext-last', index === layers.length - 1);
    root.dispatchEvent(new CustomEvent('abritext:change', {
      detail: { index, count: layers.length, kind: kindOf(layer), label: labelOf(layer), layer },
    }));
  }

  // ---- slats ---------------------------------------------------------------

  // Replace a layer's content with one block per rendered line.
  function split(layer) {
    layer._abritextHTML ??= layer.innerHTML;
    const words = layer.textContent.trim().split(/\s+/);
    layer.textContent = '';
    const spans = words.map((w, i) => {
      const s = document.createElement('span');
      s.textContent = w;
      layer.append(s, i < words.length - 1 ? ' ' : '');
      return s;
    });
    const lines = [];
    let top = null;
    for (const s of spans) {
      if (s.offsetTop !== top) { lines.push([]); top = s.offsetTop; }
      lines.at(-1).push(s.textContent);
    }
    layer.textContent = '';
    layer.classList.add('abritext-split');   // flex column: slat margins don't collapse
    return lines.map((words) => {
      const slat = document.createElement('span');
      slat.className = 'abritext-slat';
      slat.textContent = words.join(' ');
      layer.append(slat);
      return slat;
    });
  }

  function unsplit(layer) {
    if (layer._abritextHTML != null) layer.innerHTML = layer._abritextHTML;
    layer.classList.remove('abritext-split');
  }

  // Resting strength of the light through a layer, 0..1 (--abritext-light-rest).
  const restLight = (layer) => {
    const v = parseFloat(getComputedStyle(layer).getPropertyValue('--abritext-light-rest'));
    return Number.isFinite(v) ? v : 0;
  };
  const restOf = (layer) => parseFloat(getComputedStyle(layer).getPropertyValue('--ab')) || 0;
  const done = (anims) => Promise.all(anims.map((a) => a.finished.catch(() => {})));

  // Aberration is locked to the flip: it rises the moment a layer starts to
  // fold out, and closes in exactly as the next layer lands flat. It's tweened
  // in JS on the layer (slats inherit), so it works in every browser, with or
  // without support for animating custom properties.
  function tween(set, duration, delay, ease) {
    set(0);
    const finished = new Promise((resolve) => {
      const start = performance.now() + delay;
      (function frame(now) {
        const t = Math.min(1, Math.max(0, (now - start) / (duration || 1)));
        set(ease(t));
        t < 1 ? requestAnimationFrame(frame) : resolve();
      })(performance.now());
    });
    return { finished };
  }

  function tweenGlow(layer, [ab0, ab1], [g0, g1], duration, delay, ease) {
    return tween((k) => {
      layer.style.setProperty('--ab', `${ab0 + (ab1 - ab0) * k}px`);
      layer.style.setProperty('--grain', `${g0 + (g1 - g0) * k}`);
    }, duration, delay, ease);
  }

  // The haze lives on the root, so it follows the root's height animation and
  // contracts or spreads toward where the next text sits as it fades.
  const setHaze = (v) => root.style.setProperty('--haze', `${v}`);
  function hazeSwell(inMs, outDelay, outMs) {
    return {
      finished: tween(setHaze, inMs, 0, easeOut).finished
        .then(() => tween((k) => setHaze(1 - k), outMs, Math.max(0, outDelay - inMs), holdThenClose).finished)
        .then(() => root.style.removeProperty('--haze')),
    };
  }

  const easeOut = (t) => 1 - (1 - t) ** 3;                  // rises fast, so it shows before the text fades
  const holdThenClose = (t) => 0.5 - Math.cos(Math.PI * t) / 2;  // stays bright mid-flip, closes as it lands

  function openSlats(layer, slats, rest, startDelay = 0) {
    const turns = slats.map((slat, i) =>
      slat.animate(
        [
          { transform: 'rotateX(-88deg) scale(.97)', opacity: 0, filter: 'blur(2px)' },
          { opacity: 1, offset: 0.35 },
          { transform: 'rotateX(0deg) scale(1)', opacity: 1, filter: 'blur(0px)' },
        ],
        { duration: opts.slatDuration, delay: startDelay + i * opts.stagger, easing: OPEN_EASE, fill: 'backwards' },
      ),
    );
    const span = opts.slatDuration + (slats.length - 1) * opts.stagger;
    const glow = tweenGlow(layer, [opts.aberration, rest], [1, 0], span, startDelay, holdThenClose);
    return [...turns, glow];
  }

  function closeSlats(layer, slats, rest) {
    const turns = slats.map((slat, i) =>
      slat.animate(
        [
          { transform: 'rotateX(0deg) scale(1)', opacity: 1, filter: 'blur(0px)' },
          { opacity: 0.9, offset: 0.6 },
          { transform: 'rotateX(88deg) scale(1.05)', opacity: 0, filter: 'blur(2px)' },
        ],
        { duration: opts.closeDuration, delay: i * opts.closeStagger, easing: CLOSE_EASE, fill: 'forwards' },
      ),
    );
    const span = opts.closeDuration + (slats.length - 1) * opts.closeStagger;
    const glow = tweenGlow(layer, [rest, opts.aberration], [0, 1], span * 0.7, 0, easeOut);
    return [...turns, glow];
  }

  const clearGlow = (layer) => { layer.style.removeProperty('--ab'); layer.style.removeProperty('--grain'); };

  // ---- transitions ---------------------------------------------------------

  async function enter() {
    busy = true;
    await ensureStyles(root);
    // Load every layer's face now: a hidden layer's font otherwise arrives
    // mid-transition and reflows the lines we just measured.
    if (document.fonts) {
      await Promise.all(layers.map((l) => {
        const cs = getComputedStyle(l);
        const font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
        return document.fonts.load(font, l.textContent.trim().slice(0, 64)).catch(() => {});
      }));
      await document.fonts.ready;
    }
    const layer = layers[index];
    if (opts.caustic && !light) {
      try {
        light = caustic(root, { reduced, variant: opts.light, level: () => restLight(layers[index]) });
      } catch (err) { console.warn('abritext: caustic off', err); }
    }
    light?.hold();
    announce();
    if (reduced.matches) {
      root.classList.add('abritext--entered');
    } else {
      const rest = restOf(layer);
      const anims = openSlats(layer, split(layer), rest);
      anims.push(hazeSwell(0, 0, opts.slatDuration));
      root.classList.add('abritext--entered');
      await done(anims);
      unsplit(layer);
      clearGlow(layer);
    }
    light?.release();
    busy = false;
  }

  async function go(to) {
    if (busy || to === index || to < 0 || to >= layers.length) return false;
    busy = true;
    light?.hold();
    const from = layers[index];
    const next = layers[to];
    const startH = root.offsetHeight;

    if (reduced.matches) {
      from.hidden = true;
      next.hidden = false;
      index = to;
      announce();
      await done([next.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200 })]);
    } else {
      // Both layers share one grid cell. The current layer folds out, and the
      // next one unfolds in the same place, starting just before the fold ends.
      next.hidden = false;
      index = to;
      announce();
      const rest = restOf(next);
      const fromRest = restOf(from);
      const outgoing = split(from);
      from.classList.add('abritext-leaving');   // out of flow: only the next layer sizes the box
      const incoming = split(next);
      const endH = next.offsetHeight;
      const unfoldAt = (opts.closeDuration + (outgoing.length - 1) * opts.closeStagger) * (1 - opts.overlap);
      const resize = root.animate([{ height: `${startH}px` }, { height: `${endH}px` }], {
        duration: opts.slatDuration,
        delay: unfoldAt,
        easing: OPEN_EASE,
        fill: 'backwards',
      });
      const haze = hazeSwell(opts.closeDuration * 0.7, unfoldAt, opts.slatDuration);
      await done([resize, haze, ...closeSlats(from, outgoing, fromRest), ...openSlats(next, incoming, rest, unfoldAt)]);
      unsplit(from);
      from.hidden = true;
      from.classList.remove('abritext-leaving');
      clearGlow(from);
      unsplit(next);
      clearGlow(next);
    }

    light?.release();
    busy = false;
    return true;
  }

  const next = (wrap = false) =>
    go(index === layers.length - 1 && wrap ? 0 : index + 1);
  const prev = () => go(index - 1);

  // ---- input ---------------------------------------------------------------

  let pinchLatch = false;   // one step per gesture
  let suppressClick = false;

  function pinch(dir) {
    if (pinchLatch) return;
    pinchLatch = true;
    suppressClick = true;
    dir > 0 ? next() : prev();
  }

  function onClick(e) {
    if (suppressClick) { suppressClick = false; return; }
    if (String(getSelection()).length) return;   // let people select text
    e.shiftKey || e.altKey ? prev() : next(opts.wrap);
  }

  function onKey(e) {
    if (e.key === 'Enter' || e.key === ' ' || e.key === '+' || e.key === '=') {
      e.preventDefault(); next(opts.wrap);
    } else if (e.key === 'Escape' || e.key === 'Backspace' || e.key === '-') {
      e.preventDefault(); prev();
    }
  }

  // Trackpad pinch arrives as ctrl+wheel in Chromium and Firefox.
  let wheelAcc = 0;
  let wheelIdle;
  function onWheel(e) {
    if (!e.ctrlKey) return;
    e.preventDefault();
    clearTimeout(wheelIdle);
    wheelIdle = setTimeout(() => { wheelAcc = 0; pinchLatch = false; suppressClick = false; }, 220);
    wheelAcc += e.deltaY;
    if (Math.abs(wheelAcc) > opts.pinchThreshold) pinch(wheelAcc < 0 ? 1 : -1);
  }

  // Safari (desktop trackpad and iOS) uses gesture events.
  function onGestureStart(e) { e.preventDefault(); }
  function onGestureChange(e) {
    e.preventDefault();
    if (e.scale > 1.15) pinch(1);
    else if (e.scale < 0.87) pinch(-1);
  }
  function onGestureEnd(e) { e.preventDefault(); pinchLatch = false; }

  // Touch pinch via pointer events.
  const pointers = new Map();
  let startDist = 0;
  const dist = () => {
    const [a, b] = [...pointers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  function onPointerDown(e) {
    if (e.pointerType !== 'touch') return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) startDist = dist();
  }
  function onPointerMove(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size !== 2 || !startDist) return;
    const ratio = dist() / startDist;
    if (ratio > 1.25) pinch(1);
    else if (ratio < 0.8) pinch(-1);
  }
  function onPointerUp(e) {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) startDist = 0;
    if (pointers.size === 0) {
      pinchLatch = false;
      setTimeout(() => (suppressClick = false), 400);
    }
  }

  const listeners = [
    ['click', onClick],
    ['keydown', onKey],
    ['wheel', onWheel, { passive: false }],
    ['gesturestart', onGestureStart],
    ['gesturechange', onGestureChange],
    ['gestureend', onGestureEnd],
    ['pointerdown', onPointerDown],
    ['pointermove', onPointerMove],
    ['pointerup', onPointerUp],
    ['pointercancel', onPointerUp],
  ];
  listeners.forEach(([t, fn, o]) => root.addEventListener(t, fn, o));

  function destroy() {
    listeners.forEach(([t, fn, o]) => root.removeEventListener(t, fn, o));
    root.getAnimations({ subtree: true }).forEach((a) => a.cancel());
    light?.destroy();
    light = null;
    layers.forEach((l) => { unsplit(l); l.hidden = false; });
    sr.remove();
    root.classList.remove('abritext--ready');
    root.removeAttribute('data-abritext-last');
  }

  enter();
  function setLight(name) {
    opts.light = name;
    if (light) light.variant = name;
  }

  return { next: () => next(), prev, go, destroy, setLight, get index() { return index; } };
}
