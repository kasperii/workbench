import { HassPanel, host } from './hass.js';
import { Demo } from './demo.js';
import { HOUSES, ROLES, ZONES, build, fits, sameTint, guess, hourOf, shift, switchCommand, wanted } from './model.js';
import { clock, esc, gestures, patch, tintCss } from './ui.js';
import { panton } from './panton.js';
import { blueprint } from './blueprint.js';
import { rams } from './rams.js';

const STYLES = { panton, blueprint, rams };
const POLL = 5000;
const $ = (id) => document.getElementById(id);
const store = {
  get(k, or = null) { try { return JSON.parse(localStorage.getItem(`hallway.${k}`)) ?? or; } catch { return or; } },
  set(k, v) { localStorage.setItem(`hallway.${k}`, JSON.stringify(v)); },
};

const app = $('app'), sheet = $('sheet'), notice = $('notice');
const inside = host();
const demo = !inside; // opened as an ordinary web page: a made-up home
const asked = location.hash.slice(1); // #rams opens in that design
let style = STYLES[asked] ? asked : store.get('style', 'panton');
if (!STYLES[style]) style = 'panton';
let transport = null, plan = null, entities = [], home = null;
let log = store.get('log', {});
let sel = null, selTimer = 0, seen = 0, polling = false, revision = 0;
const pending = new Map(); // key → {value, until}
const timers = new Map();
const lastPct = new Map();

// ---- drawing ----------------------------------------------------------------------------------

function draw() {
  document.documentElement.dataset.style = style;
  if (!plan) return;
  const now = Date.now();
  for (const [k, p] of pending) if (p.until < now) pending.delete(k);
  home = build(entities, plan, pending, demo ? demoLog() : log, now);
  patch(app, STYLES[style](home, sel));
  const page = document.scrollingElement;
  document.documentElement.toggleAttribute('data-fits', page.scrollHeight <= page.clientHeight + 1);
}

let noticeTimer = 0;
function say(text, stay = false) {
  clearTimeout(noticeTimer);
  if (notice.textContent !== text) notice.textContent = text;
  notice.hidden = !text;
  if (text && !stay) noticeTimer = setTimeout(() => say(''), 6000);
}

// ---- reading ----------------------------------------------------------------------------------

async function poll() {
  if (!transport || polling || document.hidden) return;
  polling = true;
  const at = revision;
  try {
    const next = await transport.entities(wanted(plan));
    // Something was pressed while this was on its way, so it may already be out of date.
    if (at === revision && !hands.busy()) entities = next;
    if (seen < 0) say('');
    seen = Date.now();
    settle();
    record();
  } catch (e) {
    if (seen > 0) seen = -seen;
    say(`No contact with Home Assistant${seen ? ` since ${clock(-seen)}` : ''}. Trying again.`, true);
  } finally {
    polling = false;
    draw();
  }
}

/** Drops requests that Home Assistant has now confirmed. */
function settle() {
  const real = build(entities, plan);
  const known = new Map();
  real.zones.forEach((z) => z.lights.forEach((l) => { known.set(l.key, l.real); if (l.real) lastPct.set(l.key, l.real); }));
  [...real.houses.map((h) => h.dial), real.tub.dial].forEach((d) => d && known.set(d.key, d.real));
  [...real.houses.map((h) => h.boost), real.tub.heat].forEach((t) => t && known.set(t.key, t.real));
  for (const l of real.zones.flatMap((z) => z.lights)) {
    const k = `tint:${l.id}`;
    if (!timers.has(k) && sameTint(l.realTint, pending.get(k)?.value)) pending.delete(k);
  }
  for (const k of pending.keys()) {
    const a = known.get(k), b = pending.get(k).value;
    if (!timers.has(k) && (a === b || (typeof a === 'number' && k.startsWith('light:') && Math.abs(a - b) <= 1 && a > 0 === b > 0))) pending.delete(k);
  }
}

/** The panel keeps its own hourly price and use, for homes whose price sensor has no forecast. */
let saved = 0;
function record() {
  if (demo) return;
  const { watts, price } = build(entities, plan).energy;
  const h = hourOf(Date.now());
  const l = (log[h] ??= { w: [0, 0], p: null });
  if (watts != null) l.w = [l.w[0] + watts, l.w[1] + 1];
  if (price != null) l.p = price;
  if (Date.now() - saved < 60000) return;
  saved = Date.now();
  for (const k of Object.keys(log)) if (k < h - 48 * 36e5) delete log[k];
  store.set('log', log);
}
function demoLog() {
  const midnight = new Date().setHours(0, 0, 0, 0);
  return Object.fromEntries(transport.use.slice(0, new Date().getHours() + 1).map((w, i) => [hourOf(midnight + i * 36e5), { w: [w * 1000, 1], p: null }]));
}

// ---- acting -----------------------------------------------------------------------------------

function ask(key, value, send, delay = 0) {
  revision++;
  pending.set(key, { value, until: Date.now() + 15000 });
  clearTimeout(timers.get(key));
  timers.set(key, setTimeout(async () => {
    timers.delete(key);
    try {
      await Promise.all(send().map((c) => transport.call(c.action, c.id, c.data)));
      revision++;
      setTimeout(poll, 700);
    } catch (e) {
      if (!timers.has(key)) pending.delete(key);
      say(`Home Assistant refused that: ${String(e.message || e).slice(0, 140)}`);
      draw();
    }
  }, delay));
  draw();
}

const lightCommand = (id, pct, dims) => () => [pct > 0
  ? { action: 'light.turn_on', id, data: dims ? { brightness_pct: pct } : {} }
  : { action: 'light.turn_off', id, data: {} }];
const allLights = () => home.zones.flatMap((z) => z.lights);
const dialFor = (key) => [...home.houses.map((h) => h.dial), home.tub.dial].find((d) => d?.key === key);

function range(key, value, done) {
  if (!done) {
    revision++;
    pending.set(key, { value, until: Date.now() + 15000 });
    clearTimeout(timers.get(key));
    timers.delete(key);
    return draw();
  }
  if (key.startsWith('light:')) {
    const l = allLights().find((x) => x.key === key);
    if (value) lastPct.set(key, value);
    return ask(key, value, lightCommand(l.id, value, true), 150);
  }
  const d = dialFor(key);
  ask(key, value, () => shift(d, value), 600);
}

function act(name) {
  const [what, a, b, c] = name.split(':');
  if (what === 'light') {
    const l = allLights().find((x) => x.key === name);
    if (l.on) lastPct.set(name, l.pct);
    const pct = l.on ? 0 : lastPct.get(name) || 100;
    ask(name, pct, lightCommand(l.id, pct, l.dims && lastPct.has(name)));
  } else if (what === 'alloff') {
    for (const l of allLights()) if (l.on && !l.gone) { lastPct.set(l.key, l.pct); ask(l.key, 0, lightCommand(l.id, 0)); }
  } else if (what === 'set') {
    const t = [...home.houses.map((h) => h.boost), home.tub.heat].find((x) => x?.key === a);
    const on = b === 'on';
    if (t.on !== on) ask(a, on, () => [switchCommand(t, on)]);
  } else if (what === 'step') {
    // step:house:main:0.5 or step:tub:-0.5
    const key = c === undefined ? a : `${a}:${b}`;
    const d = dialFor(key);
    range(key, Math.min(d.max, Math.max(d.min, d.value + Number(c ?? b))), true);
  } else if (what === 'hour') {
    clearTimeout(selTimer);
    sel = sel === +a ? null : +a;
    if (sel != null) selTimer = setTimeout(() => { sel = null; draw(); }, 8000);
    draw();
  } else if (what === 'style') {
    const names = Object.keys(STYLES);
    style = names[(names.indexOf(style) + 1) % names.length];
    store.set('style', style);
    app.replaceChildren();
    draw();
    app.querySelector('[data-act=style]').focus({ preventScroll: true });
  } else if (what === 'setup') setup();
}
// ---- colour of a light ------------------------------------------------------------------------

function hold(key) {
  if (sheet.open) return;
  const l = allLights().find((x) => x.key === key);
  if (!l.warm && !l.colour) return say(`${l.name} cannot change colour.`);
  const [lo, hi] = l.kelvin;
  const stops = [0, 0.25, 0.5, 0.75, 1].map((f) => tintCss({ k: lo + f * (hi - lo) })).join(', ');
  show(`<form id="tint" data-light="${esc(l.id)}"><h1><i class="swatch" style="background:${tintCss(l.tint)}"></i>${esc(l.name)}</h1>
    ${l.warm ? `<label>Warm to cool<input type="range" name="k" min="${lo}" max="${hi}" step="50" value="${l.tint?.k ?? 2700}" style="--track:linear-gradient(to right, ${stops})"></label>` : ''}
    ${l.colour ? `<label>Colour<input type="range" name="h" min="0" max="359" step="1" value="${Math.round(l.tint?.h ?? 0)}" style="--track:linear-gradient(to right, red, yellow, lime, cyan, blue, magenta, red)"></label>` : ''}
    <div class="row"><button type="button" data-do="close" class="primary">Done</button></div></form>`);
}
sheet.addEventListener('input', (e) => {
  const form = e.target.closest('#tint');
  if (!form) return;
  const id = form.dataset.light, v = Number(e.target.value);
  const tint = e.target.name === 'k' ? { k: v } : { h: v, s: 100 };
  form.querySelector('.swatch').style.background = tintCss(tint);
  ask(`tint:${id}`, tint, () => [{ action: 'light.turn_on', id, data: tint.k ? { color_temp_kelvin: tint.k } : { hs_color: [tint.h, tint.s] } }], 200);
});
// A tap outside closes it, but only a tap that also began outside: not the end of the long press.
let outside = false;
sheet.addEventListener('pointerdown', (e) => { outside = e.target === sheet && Boolean(sheet.querySelector('#tint')); });
sheet.addEventListener('click', (e) => { if (outside && e.target === sheet) sheet.close(); });

const hands = gestures(app, { act, range, hold });

// ---- settings ----------------------------------------------------------------------------------

function show(html) {
  sheet.innerHTML = html;
  if (!sheet.open) sheet.showModal();
}

async function begin() {
  plan = store.get('plan');
  if (!plan) {
    const all = await transport.entities();
    plan = guess(all);
    entities = all;
    store.set('plan', plan);
    draw();
    await setup(all);
  }
  poll();
}

async function setup(all) {
  if (!all) {
    show('<h1>Settings</h1><p>Reading from Home Assistant.</p><div class="row"><button type="button" data-do="close">Close</button></div>');
    try { all = await transport.entities(); } catch (e) {
      return show(`<h1>Settings</h1><p class="error">${esc(e.message)}</p><div class="row"><button type="button" data-do="close" class="primary">Close</button></div>`);
    }
    if (!sheet.open) return;
  }
  const option = (v, label, now) => `<option value="${esc(v)}"${v === now ? ' selected' : ''}>${esc(label)}</option>`;
  const about = (e) => esc([e.name, e.area].filter((x, i, l) => x && l.indexOf(x) === i).join(', '));
  const rows = (kind, list, places) => list.map((e) => `<label class="pick"><span>${about(e)}<small>${esc(e.id)}</small></span><select name="${kind}|${esc(e.id)}">${places.map(([v, n]) => option(v, n, plan[kind][e.id] ?? 'hide')).join('')}${option('hide', 'Not shown', plan[kind][e.id] ?? 'hide')}</select></label>`).join('');
  const lights = all.filter((e) => e.id.startsWith('light.'));
  const heaters = all.filter((e) => /^(climate|water_heater)\./.test(e.id));
  show(`<form id="plan"><h1>Settings</h1>
    <h2>Lights</h2>${rows('lights', lights, ZONES) || '<p>Home Assistant has no lights that this user can see.</p>'}
    <h2>Heating</h2><p>One dial moves every thermostat in a house by the same amount.</p>${rows('heaters', heaters, HOUSES) || '<p>No thermostats found.</p>'}
    <h2>Switches and sensors</h2>${ROLES.map(([r, label]) => `<label class="pick"><span>${label}</span><select name="roles|${r}">${option('', 'Not shown', plan.roles[r] || '')}${all.filter(fits[r]).map((e) => option(e.id, `${e.name} (${e.id})`, plan.roles[r])).join('')}</select></label>`).join('')}
    ${demo ? '<p class="hint">This is a demo home. Nothing real is being controlled.</p>' : ''}
    <div class="row sticky"><button type="submit" class="primary">Save</button><button type="button" data-do="close">Cancel</button>${inside ? '<button type="button" data-do="leave">Open Home Assistant</button>' : ''}</div></form>`);
}

sheet.addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = new FormData(e.target);
  if (e.target.id === 'plan') {
    const next = { lights: {}, heaters: {}, roles: {} };
    for (const [name, value] of data) {
      const i = name.indexOf('|');
      next[name.slice(0, i)][name.slice(i + 1)] = value;
    }
    plan = next;
    if (!demo) store.set('plan', plan);
    sheet.close();
    revision++;
    await poll();
    return;
  }
});
sheet.addEventListener('click', (e) => {
  const what = e.target.closest('[data-do]')?.dataset.do;
  if (what === 'close') sheet.close();
  if (what === 'leave') window.parent.location.assign('/profile');
});

// ---- starting ---------------------------------------------------------------------------------

document.documentElement.dataset.style = style;
setInterval(poll, POLL);
document.addEventListener('visibilitychange', poll);

if (inside) {
  // Home Assistant announces every change in the house; gather them up a little.
  let due = 0;
  transport = new HassPanel(inside, () => { due ||= setTimeout(() => { due = 0; if (plan) poll(); }, 150); });
  await transport.ready();
  await begin();
} else {
  transport = new Demo();
  entities = await transport.entities();
  plan = guess(entities);
  draw();
}
