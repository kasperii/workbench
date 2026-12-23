// Small helpers shared by the three designs: escaping, formatting, dials, gestures and DOM patching.

import { TUB_KW } from './model.js';

export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const deg = (t, digits = 1) => (t == null ? '–' : `${(Math.round(t * 10 ** digits) / 10 ** digits).toString().replace('-', '−')}°`);
/** A temperature now, or plain words when its sensor is silent. */
export const reading = (t) => (t == null ? '<span class="none">no reading</span>' : deg(t));
export const money = (p) => (p == null ? '–' : Math.abs(p) >= 10 ? p.toFixed(0) : p.toFixed(2)).replace('-', '−');
export const watts = (w) => (w == null ? ['–', ''] : w >= 1000 || w <= -1000 ? [(w / 1000).toFixed(1), 'kW'] : [Math.round(w).toString(), 'W']);
export const clock = (t) => new Date(t).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' });
export const day = (t) => new Date(t).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
export const hh = (h) => String(h).padStart(2, '0');

// Dials run from lower left, over the top, to lower right.
const START = -135, SWEEP = 270;
export const angle = (d) => START + (d.max === d.min ? 0 : (d.value - d.min) / (d.max - d.min)) * SWEEP;
export const polar = (a, r, c = 100) => {
  const t = ((a - 90) * Math.PI) / 180;
  return [c + r * Math.cos(t), c + r * Math.sin(t)].map((n) => n.toFixed(2));
};
export const ticks = (n, r1, r2, from = START, sweep = SWEEP) => Array.from({ length: n }, (_, i) => {
  const a = from + (sweep * i) / (n - 1);
  const [x1, y1] = polar(a, r1), [x2, y2] = polar(a, r2);
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
}).join('');

/** The part of a dial that turns it when the page can scroll; elsewhere a swipe scrolls. In percent. */
export const grip = (x, y) => `<span class="grip" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%"></span>`;

/** Roughly how a light looks, kept pale enough to tell apart from the orange that means heating. */
const WHITES = [[2000, [255, 183, 101]], [2700, [255, 210, 140]], [4000, [255, 236, 190]], [5000, [246, 242, 226]], [6500, [201, 222, 252]]];
export function tintCss(t) {
  if (t?.h != null) return `hsl(${Math.round(t.h)} 100% ${Math.round(100 - (t.s ?? 100) / 2)}%)`;
  const k = Math.min(6500, Math.max(2000, t?.k ?? 2700));
  const i = Math.max(1, WHITES.findIndex(([w]) => w >= k));
  const [k0, a] = WHITES[i - 1], [k1, b] = WHITES[i];
  return `rgb(${a.map((v, j) => Math.round(v + ((b[j] - v) * (k - k0)) / (k1 - k0))).join(' ')})`;
}

/** What three kilowatts of hot tub cost for an hour, at the current or inspected price. */
export function tubCost(e, sel) {
  const price = sel == null ? e.price ?? picked(e, sel).price : picked(e, sel).price;
  return price == null ? '' : `${money(price * TUB_KW)} ${e.unit.replace(/\s*\/\s*kwh/i, '')}/h`;
}

/** Attributes that make an element a dial: drag it round, or use the arrow keys. */
export const dialAttrs = (d, label) => `role="slider" tabindex="0" aria-label="${esc(label)}" data-range="${esc(d.key)}" data-mode="dial" data-min="${d.min}" data-max="${d.max}" data-step="${d.step}" data-value="${d.value}" aria-valuemin="${d.min}" aria-valuemax="${d.max}" aria-valuenow="${d.value}" aria-valuetext="${d.value} ${d.unit || 'degrees'}"${d.turning ? ' data-turning' : ''}`;

/** Attributes that make a light: tap to switch, drag sideways to dim. */
export const lightAttrs = (l) => `type="button" data-act="${esc(l.key)}" aria-pressed="${l.on}" aria-label="${esc(l.name)}, ${l.gone ? 'no contact' : l.on ? `${l.pct} percent` : 'off'}"${l.gone ? ' disabled' : ''}${l.dims && !l.gone ? ` data-range="${esc(l.key)}" data-mode="x" data-min="0" data-max="100" data-step="5" data-value="${l.pct}"` : ''}`;
/** A light's name; in the list of single lights its group follows on a second line. */
export const lightName = (l, fmt = esc) => (l.short ? `<span class="name">${fmt(l.short)}${l.within ? `<small>${fmt(l.within)}</small>` : ''}</span>` : `<span class="name">${fmt(l.name)}</span>`);
export const lightState = (l) => (l.gone ? 'no contact' : !l.on ? 'off' : l.dims ? `${l.pct}%` : 'on');

/** A floor's name. If its groups hold single lights, a triangle swaps the area to a list of them. */
export const zoneTitle = (z, name = esc(z.name)) => (z.more
  ? `<h2 class="zone"><button type="button" data-act="open:${z.id}" aria-expanded="${z.open}" title="${z.open ? 'Show groups' : 'Show single lights'}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 2L17 10L5 18Z"/></svg>${name}</button></h2>`
  : `<h2 class="zone">${name}</h2>`);
/** The list lies over the groups, which keep their space so nothing else on the panel moves. */
export const zoneArea = (z, groups, one) => `<div class="area${z.open && z.more ? ' open' : ''}">${groups}${z.open && z.more ? `<div class="list" role="group" aria-label="Single lights, ${esc(z.name)}">${z.singles.map(one).join('')}</div>` : ''}</div>`;

// Drawn rather than typed, so they sit in the exact middle of their buttons.
export const minus = '<svg class="pm" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 10H17"/></svg>';
export const plus = '<svg class="pm" viewBox="0 0 20 20" aria-hidden="true"><path d="M3 10H17M10 3V17"/></svg>';

export const stepAttrs = (d, by, label) => `type="button" data-act="step:${esc(d.key)}:${by}" aria-label="${esc(label)}"${(by > 0 ? d.value >= d.max : d.value <= d.min) ? ' disabled' : ''}`;

/** What needs attention, if anything: the first thing, and how many more there are. */
export const noteLine = (h) => (h.notes.length ? `<p class="note" role="status" title="${esc(h.notes.join(', '))}"><span>${esc(h.notes[0])}</span>${h.notes.length > 1 ? `<b>+${h.notes.length - 1}</b>` : ''}</p>` : '');

/** Buttons for something with more settings than on and off, such as Off, Pump and Heating. */
export const modes = (t, label, face = (m) => esc(m.label)) => `<div class="modes" role="group" aria-label="${esc(label)}">${t.modes.map((m, i) => `<button type="button" data-act="mode:${t.key}:${i}" aria-pressed="${m.on}"${m.heats ? ' class="heats"' : ''}${t.gone ? ' disabled' : ''}>${face(m)}</button>`).join('')}</div>`;

const SKIP = 'M3 4L12 10L3 16ZM13 4H16V16H13Z';
const safeUrl = (u) => u.replace(/["'()\\\s<>]/g, encodeURIComponent).replace(/['()]/g, (c) => `%${c.charCodeAt(0).toString(16)}`);
/** A record that turns while music plays, with the cover as its label. The arm follows the song inwards. */
export const record = (m, { cover = true, arm = true } = {}) => `<button type="button" class="lp${m.playing ? ' on' : ''}" data-act="music:toggle" tabindex="-1" aria-hidden="true">
  <span class="disc"><svg viewBox="0 0 200 200"><circle class="vinyl" cx="100" cy="100" r="98"/>${[89, 80, 71, 62, 53].map((r) => `<circle class="groove" cx="100" cy="100" r="${r}"/>`).join('')}<path class="sheen" d="M100 100L62 14A94 94 0 0 1 100 6ZM100 100L138 186A94 94 0 0 1 100 194Z"/><circle class="label" cx="100" cy="100" r="37"/><path class="mark" d="M100 71V80"/></svg>${cover && m.art ? `<i style="background-image:url('${esc(safeUrl(m.art))}')"></i>` : ''}<b></b></span>
  ${arm ? `<svg class="arm" viewBox="0 0 200 200"><g style="transform:rotate(${(m.title ? 3.3 + 27.6 * (m.through ?? 0) : -10).toFixed(1)}deg)"><path d="M192 22V112"/><path class="head" d="M192 108V127"/></g><circle cx="192" cy="22" r="8"/></svg>` : ''}</button>`;
/** What is playing. Changing the volume shows it in place of the band for a moment. */
export const song = (m, album = false) => (m.radio ? `<div class="song"><strong>${esc(m.stations[m.station].name)}</strong><span>${esc(m.turning ? `Volume ${m.volume}%` : m.live && m.playing ? [m.title, m.artist].filter((x) => x && x !== m.stations[m.station].name).join(', ') || 'On air' : 'Drag the scale or press play')}</span></div>` : `<div class="song"><strong>${esc(m.title || (m.playing ? 'Playing' : 'Nothing playing'))}</strong><span>${esc(m.turning ? `Volume ${m.volume}%` : m.artist || m.name)}</span>${album && m.album ? `<span>${esc(m.album)}</span>` : ''}</div>`);
/** The switch between Spotify, shown as a record, and radio, for homes that have stations. */
export const swap = (m) => (m.stations.length ? `<div class="swap" role="group" aria-label="Play from">${[['spotify', 'Spotify'], ['radio', 'Radio']].map(([id, name]) => `<button type="button" data-act="music:${id}" aria-pressed="${m.radio === (id === 'radio')}"><span>${name}</span></button>`).join('')}</div>` : '');
const GAP = 5.5; // rem between stations
/** A tuning scale that slides under a fixed needle. */
export const scale = (m) => {
  const n = m.stations.length, wide = n * GAP;
  return `<div class="scale" role="slider" tabindex="0" aria-label="Station" aria-valuemin="0" aria-valuemax="${n - 1}" aria-valuenow="${m.station}" aria-valuetext="${esc(m.stations[m.station].name)}" data-range="station" data-mode="tune" data-min="0" data-max="${n - 1}" data-step="1" data-value="${m.station}">
  <div class="band" style="width:${wide}rem;transform:translateX(${(-GAP * (m.station + 0.5)).toFixed(2)}rem)"><svg viewBox="0 0 ${n * 100} 50" preserveAspectRatio="none" aria-hidden="true">${Array.from({ length: n * 10 + 1 }, (_, i) => `<path d="M${i * 10} 50V${i % 10 === 5 ? 0 : i % 5 === 0 ? 14 : 24}"/>`).join('')}</svg>
  ${m.stations.map((s, i) => `<span${i === m.station ? ' class="here"' : ''}>${esc(s.name)}</span>`).join('')}</div><i></i></div>`;
};
/** Volume as a slider. It moves with the finger rather than jumping to it, so a touch is never suddenly loud. */
export const slider = (m) => `<div class="fader">${volume(m, -4, minus, 'Quieter')}
  <div class="track" role="slider" tabindex="0" aria-label="Volume" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${m.volume}" data-range="volume" data-mode="slide" data-min="0" data-max="100" data-step="1" data-value="${m.volume}"><i style="left:${m.volume}%"></i></div>
  ${volume(m, 4, plus, 'Louder')}</div>`;
export const volume = (m, by, face, label) => `<button type="button" data-act="volume:${by}" aria-label="${label}"${(by < 0 ? m.volume <= 0 : m.volume >= 100) ? ' disabled' : ''}>${face}</button>`;
/** Play and skip, with the volume at either end unless it has its own place. */
export const keys = (m, loud = true) => `<div class="keys" role="group" aria-label="${esc(m.name)}">
  ${loud ? volume(m, -4, minus, 'Quieter') : ''}
  <button type="button" data-act="music:prev" aria-label="Previous"><svg viewBox="0 0 20 20" aria-hidden="true"><path transform="matrix(-1 0 0 1 20 0)" d="${SKIP}"/></svg></button>
  <button type="button" data-act="music:toggle" class="play" aria-label="${m.playing ? 'Pause' : 'Play'}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="${m.playing ? 'M4 3H8V17H4ZM12 3H16V17H12Z' : 'M5 3L17 10L5 17Z'}"/></svg></button>
  <button type="button" data-act="music:next" aria-label="Next"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="${SKIP}"/></svg></button>
  ${loud ? volume(m, 4, plus, 'Louder') : ''}</div>`;

const GEAR = Array.from({ length: 8 }, (_, i) => [[-14, 7.4], [-9, 10.2], [9, 10.2], [14, 7.4]].map(([a, r]) => polar(i * 45 + a, r, 12).join(' ')).join('L')).join('L');
export const chrome = (name) => `<nav class="chrome" aria-label="Panel">
  <button type="button" data-act="style" title="Change design" aria-label="Change design, now ${name}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1.5 12S5.5 5 12 5s10.5 7 10.5 7-4 7-10.5 7S1.5 12 1.5 12Z"/><circle cx="12" cy="12" r="3.2"/></svg></button>
  <button type="button" data-act="setup" title="Settings" aria-label="Settings"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M${GEAR}Z"/><circle cx="12" cy="12" r="3.2"/></svg></button></nav>`;

/** The warmth dial. `arc` is the scale of whites painted along it. */
export function warmth(l) {
  const [lo, hi] = l.kelvin;
  const k = Math.min(hi, Math.max(lo, l.tint?.k ?? 2700));
  const stops = [0, 0.2, 0.4, 0.6, 0.8, 1].map((s) => `${tintCss({ k: lo + s * (hi - lo) })} ${s * SWEEP}deg`);
  return {
    text: `${k} K`,
    arc: `conic-gradient(from ${START}deg, ${stops.join(', ')}, transparent ${SWEEP}deg)`,
    d: { key: `warm:${l.id}`, min: lo, max: hi, step: 50, value: k, unit: 'kelvin' },
  };
}
/** The full colour circle: hue runs round it, white is in the middle. */
export function wheel(l) {
  const h = Math.round(l.tint?.h ?? 0), s = Math.round(l.tint?.h == null ? 0 : l.tint.s);
  const [x, y] = polar(h + 90, s / 2, 50);
  return `<div class="wheel" role="slider" tabindex="0" aria-label="Colour" aria-valuemin="0" aria-valuemax="359" aria-valuenow="${h}" aria-valuetext="hue ${h} degrees, ${s} percent strong" data-range="hue:${esc(l.id)}" data-mode="wheel" data-h="${h}" data-s="${s}"><i style="left:${x}%;top:${y}%;background:${tintCss({ h, s })}"></i></div>`;
}
/** Lights with both get a choice; the rest just get the one control they have. */
export const pickTabs = (l, mode) => (l.warm && l.colour ? `<div class="tabs" role="group" aria-label="Kind of light"><button type="button" data-act="pick:colour" aria-pressed="${mode === 'colour'}">Colour</button><button type="button" data-act="pick:white" aria-pressed="${mode === 'white'}">White</button></div>` : '');
/** Text on top of a light's colour. */
export const inkOn = (t) => (t?.h > 215 && t.h < 295 && t.s > 50 ? '#fff' : '#0b0b0b');

export const cheapText = (e) => (e.cheapest ? `Cheapest ${clock(e.cheapest.from).slice(0, 2)}–${clock(e.cheapest.to).slice(0, 2)}` : '');

/** The hour being inspected, or the current one. */
export const picked = (e, sel) => e.hours[sel ?? e.hour];

/** Makes `live` look like `html`, touching only what differs, so transitions and focus survive. */
export function patch(live, html) {
  const t = document.createElement('template');
  t.innerHTML = html;
  children(live, t.content);
}
function children(a, b) {
  const want = [...b.childNodes];
  want.forEach((n, i) => {
    const o = a.childNodes[i];
    if (!o) a.append(n);
    else if (o.nodeName !== n.nodeName || o.nodeType !== n.nodeType) o.replaceWith(n);
    else if (o.nodeType === 3) { if (o.data !== n.data) o.data = n.data; }
    else if (o.nodeType === 1) {
      for (const { name } of [...o.attributes]) if (!n.hasAttribute(name)) o.removeAttribute(name);
      for (const { name, value } of n.attributes) if (o.getAttribute(name) !== value) o.setAttribute(name, value);
      children(o, n);
    }
  });
  while (a.childNodes.length > want.length) a.lastChild.remove();
}

/**
 * One set of listeners for all designs.
 * hold(key) on a long press on a light, or its context menu;
 * act(name) on tap; range(key, value, done) while dragging and when let go.
 * Dragging is relative, so a stray touch on a dial never makes the temperature jump.
 */
export function gestures(root, { act, range, hold }) {
  let drag = null, swallow = false, press = 0;
  const read = (el) => ({
    key: el.dataset.range, mode: el.dataset.mode, min: +el.dataset.min, max: +el.dataset.max,
    step: +el.dataset.step, value: +el.dataset.value,
  });
  const snap = (d, v) => {
    const s = Math.round(Math.round(v / d.step) * d.step * 100) / 100;
    return Math.min(d.max, Math.max(d.min, s));
  };
  const onWheel = (e, d) => ({
    h: Math.round((around(e, d) + 360) % 360),
    s: Math.round(Math.min(100, (100 * Math.hypot(e.clientX - d.cx, e.clientY - d.cy)) / d.radius)),
  });
  const around = (e, d) => (Math.atan2(e.clientY - d.cy, e.clientX - d.cx) * 180) / Math.PI;

  root.addEventListener('pointerdown', (e) => {
    swallow = false;
    const el = e.target.closest('[data-range]');
    if (!el || drag || e.button) return;
    if (el.dataset.mode === 'dial' && e.pointerType === 'touch' && !('fits' in document.documentElement.dataset) && !e.target.closest('.grip, dialog')) return;
    const r = el.getBoundingClientRect();
    drag = { ...read(el), id: e.pointerId, x: e.clientX, cx: r.left + r.width / 2, cy: r.top + r.height / 2, radius: r.width / 2, moved: false, el };
    // How far a finger travels from one end to the other.
    drag.px = drag.mode === 'slide' ? r.width : drag.mode === 'tune' ? -(drag.max - drag.min) * GAP * parseFloat(getComputedStyle(document.documentElement).fontSize) : 180;
    drag.raw = drag.value;
    drag.last = around(e, drag);
    if (drag.mode === 'wheel') {
      el.setPointerCapture(e.pointerId);
      drag.moved = true;
      drag.value = onWheel(e, drag);
      range(drag.key, drag.value, false);
    } else if (drag.mode === 'dial') el.setPointerCapture(e.pointerId);
    else if (drag.mode === 'x') press = setTimeout(() => { const { key } = drag; drag = null; swallow = true; hold(key); }, 500);
  });
  root.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (drag.mode === 'wheel') { drag.value = onWheel(e, drag); range(drag.key, drag.value, false); return; }
    let next;
    if (drag.mode !== 'dial') {
      const dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(dx) < 10) return;
      clearTimeout(press);
      if (!drag.moved) drag.el.setPointerCapture(e.pointerId);
      drag.moved = true;
      next = snap(drag, drag.raw + (dx / (drag.px || 1)) * (drag.max - drag.min));
    } else {
      const a = around(e, drag);
      const turn = ((a - drag.last + 540) % 360) - 180;
      drag.last = a;
      if (Math.hypot(e.clientX - drag.cx, e.clientY - drag.cy) < 12) return;
      drag.raw = Math.min(drag.max, Math.max(drag.min, drag.raw + (turn / SWEEP) * (drag.max - drag.min)));
      next = snap(drag, drag.raw);
      drag.moved = true;
    }
    if (next !== drag.value) { drag.value = next; range(drag.key, next, false); }
  });
  const end = (e) => {
    clearTimeout(press);
    if (!drag || e.pointerId !== drag.id) return;
    const d = drag;
    drag = null;
    if (d.moved) { swallow = d.mode !== 'dial'; range(d.key, d.value, true); }
  };
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', end);
  root.addEventListener('contextmenu', (e) => {
    const el = e.target.closest('[data-mode=x]');
    if (!el) return;
    e.preventDefault();
    clearTimeout(press);
    drag = null;
    if (!swallow) hold(el.dataset.range);
  });
  root.addEventListener('click', (e) => {
    if (swallow) { swallow = false; return; }
    const el = e.target.closest('[data-act]');
    if (el && !el.disabled) act(el.dataset.act);
  });
  root.addEventListener('keydown', (e) => {
    const el = e.target.closest('[data-range]');
    const way = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
    if (!el || !way) return;
    e.preventDefault();
    if (el.dataset.mode === 'wheel') {
      const h = +el.dataset.h, s = +el.dataset.s;
      const turn = e.key === 'ArrowLeft' || e.key === 'ArrowRight';
      range(el.dataset.range, { h: turn ? (h + way * 5 + 360) % 360 : h, s: turn ? s : Math.min(100, Math.max(0, s + way * 5)) }, true);
      return;
    }
    const d = read(el);
    range(d.key, snap(d, d.value + way * d.step), true);
  });
  return { busy: () => Boolean(drag) };
}
