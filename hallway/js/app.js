import { HassPanel, host } from './hass.js';
import { Demo, HEATERS, RADIO } from './demo.js';
import { HOUSES, PLACES, ROLES, build, configured, fits, isAlert, isHeater, placeOf, sameTint, tune, playMedia, hourOf, isGroup, shift, switchCommand, wanted } from './model.js';
import { clock, esc, gestures, patch } from './ui.js';
import { panton, pantonPick } from './panton.js';
import { blueprint, blueprintPick } from './blueprint.js';
import { rams, ramsPick } from './rams.js';

const STYLES = { panton, blueprint, rams };
const PICKERS = { panton: pantonPick, blueprint: blueprintPick, rams: ramsPick };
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
let picking = ''; // the light whose colour is being chosen
let pickMode = 'white';
const tuner = { view: '', last: store.get('station', '') };
const open = new Set(); // zones showing their single lights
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
  home = build(entities, plan, pending, demo ? demoLog() : log, now, open, tuner);
  patch(app, STYLES[style](home, sel));
  if (picking) {
    const l = allLights().find((x) => x.key === picking);
    if (l) patch(sheet, PICKERS[style](l, pickMode)); else sheet.close();
  }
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
  real.zones.forEach((z) => [...z.lights, ...z.singles].forEach((l) => { known.set(l.key, l.real); if (l.real) lastPct.set(l.key, l.real); }));
  [...real.houses.map((h) => h.dial), real.tub.dial].forEach((d) => d && known.set(d.key, d.real));
  toggles(real).forEach((t) => known.set(t.key, t.real));
  if (real.music) known.set('music', real.music.real).set('volume', real.music.realVolume);
  for (const l of real.zones.flatMap((z) => [...z.lights, ...z.singles])) {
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
const allLights = () => home.zones.flatMap((z) => [...z.lights, ...z.singles]);
const toggles = (h) => [h.eco, h.tub.heat, ...h.houses.map((x) => x.boost)].filter(Boolean);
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
  if (key === 'volume') return ask(key, value, () => [{ action: 'media_player.volume_set', id: home.music.id, data: { volume_level: value / 100 } }], 200);
  if (key === 'station') return station(value);
  const d = dialFor(key);
  ask(key, value, () => shift(d, value), 600);
}

/** Tunes in, after a moment, so that passing a station on the way to another does not start it. */
function station(i) {
  const m = home.music, to = Math.min(m.stations.length - 1, Math.max(0, i));
  tuner.view = 'radio';
  tuner.last = m.stations[to].name;
  store.set('station', tuner.last);
  pending.set('music', { value: true, until: Date.now() + 15000 });
  ask('station', to, () => [tune(m, to)], 500);
}

/** From radio to Spotify. A speaker that played radio has no song to go back to, so it needs one to start. */
function spotify() {
  const m = home.music;
  if (m.spotify) ask('music', true, () => [playMedia(m, m.spotify)]);
  else {
    if (m.live && m.playing) ask('music', false, () => [{ action: 'media_player.media_stop', id: m.id, data: {} }]);
    say('Start Spotify from your phone and choose this speaker.');
  }
}

function act(name) {
  const [what, a, b, c] = name.split(':');
  if (what === 'light') {
    const l = allLights().find((x) => x.key === name);
    if (l.on) lastPct.set(name, l.pct);
    const pct = l.on ? 0 : lastPct.get(name) || 100;
    ask(name, pct, lightCommand(l.id, pct, l.dims && lastPct.has(name)));
  } else if (what === 'alloff') {
    for (const l of home.zones.flatMap((z) => z.lights)) if (l.on && !l.gone) { lastPct.set(l.key, l.pct); ask(l.key, 0, lightCommand(l.id, 0)); }
  } else if (what === 'set') {
    const t = toggles(home).find((x) => x.key === a);
    const on = b === 'on';
    if (t.on !== on) ask(a, on, () => [switchCommand(t, on)]);
  } else if (what === 'mode') {
    const t = toggles(home).find((x) => x.key === a);
    const m = t.modes[+b];
    if (!m.on) ask(a, m.value, () => [switchCommand(t, m.value)]);
  } else if (what === 'music') {
    const { id, playing, radio, live, station: at } = home.music;
    const send = (service) => () => [{ action: `media_player.${service}`, id, data: {} }];
    if (a === 'radio' || a === 'spotify') {
      if (radio === (a === 'radio')) return;
      tuner.view = a === 'radio' ? 'radio' : 'record';
      // Music that is on goes on, from the other source. A silent speaker stays silent.
      if (!playing) draw();
      else if (a === 'radio') station(at);
      else spotify();
      draw();
    }
    else if (!radio && a === 'toggle' && !playing && !home.music.loaded && (home.music.spotify || tuner.last)) spotify();
    else if (radio && a !== 'toggle') station(at + (a === 'next' ? 1 : -1));
    else if (radio && !(playing && live)) station(at);
    else if (live && playing) ask('music', false, send('media_stop')); // a stream cannot be paused
    else if (a === 'toggle') ask('music', !playing, send(playing ? 'media_pause' : 'media_play'));
    else ask('skip', a, send(a === 'next' ? 'media_next_track' : 'media_previous_track'));
  } else if (what === 'volume') {
    range('volume', Math.min(100, Math.max(0, home.music.volume + Number(a))), true);
  } else if (what === 'step') {
    // step:house:main:0.5 or step:tub:-0.5
    const key = c === undefined ? a : `${a}:${b}`;
    const d = dialFor(key);
    range(key, Math.min(d.max, Math.max(d.min, d.value + Number(c ?? b))), true);
  } else if (what === 'open') {
    if (!open.delete(a)) open.add(a);
    draw();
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
  picking = key;
  pickMode = l.colour ? 'colour' : 'white';
  sheet.dataset.kind = 'colour';
  sheet.replaceChildren();
  draw();
  sheet.showModal();
}
gestures(sheet, {
  act(name) { if (name.startsWith('pick:')) { pickMode = name.slice(5); draw(); } },
  hold() {},
  range(key, value) {
    const i = key.indexOf(':'), id = key.slice(i + 1);
    const tint = key.slice(0, i) === 'warm' ? { k: value } : value;
    ask(`tint:${id}`, tint, () => [{ action: 'light.turn_on', id, data: tint.k ? { color_temp_kelvin: tint.k } : { hs_color: [tint.h, tint.s] } }], 200);
  },
});
sheet.addEventListener('close', () => { picking = ''; });
// A tap outside closes it, but only a tap that also began outside: not the end of the long press.
let outside = false;
sheet.addEventListener('pointerdown', (e) => { outside = e.target === sheet && Boolean(picking); });
sheet.addEventListener('click', (e) => { if (outside && e.target === sheet) sheet.close(); });

const hands = gestures(app, { act, range, hold });

// ---- settings ----------------------------------------------------------------------------------

function show(html) {
  picking = '';
  delete sheet.dataset.kind;
  sheet.innerHTML = html;
  if (!sheet.open) sheet.showModal();
}

async function begin() {
  // Settings saved on this tablet hold until the ones in configuration.yaml change.
  const { config } = transport, from = config ? JSON.stringify(config) : '';
  plan = store.get('plan2');
  if (plan && (plan.from || '') !== from && from) plan = null;
  if (!plan) {
    const all = await transport.entities();
    plan = { ...configured(all, config || {}), from };
    entities = all;
    store.set('plan2', plan);
    draw();
    if (!config) await setup(all);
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
  // Whatever is in use stays in the lists, even if it would not have been offered.
  const listed = new Set(all.map((e) => e.id));
  all = [...all, ...(await transport.entities(wanted(plan))).filter((e) => !listed.has(e.id))];
  const option = (v, label, chosen) => `<option value="${esc(v)}"${v === chosen ? ' selected' : ''}>${esc(label)}</option>`;
  const about = (e) => esc([e.name, e.area].filter((x, i, l) => x && l.indexOf(x) === i).join(', '));
  const now = (kind, e) => (kind === 'lights' ? placeOf(plan.lights[e.id], e) : plan.heaters[e.id]) ?? 'hide';
  const rows = (kind, list, places) => list.map((e) => `<label class="pick"><span>${about(e)}<small>${esc(e.id)}</small></span><select name="${kind}|${esc(e.id)}">${places.map(([v, n]) => option(v, n, now(kind, e))).join('')}${option('hide', 'Not shown', now(kind, e))}</select></label>`).join('');
  const every = all.filter((e) => e.id.startsWith('light.'));
  const groups = every.filter(isGroup), lights = every.filter((e) => !isGroup(e));
  const heaters = all.filter(isHeater);
  const alerts = all.filter((e) => isAlert(e) || plan.alerts?.[e.id]);
  show(`<form id="plan"><h1>Settings</h1>
    ${groups.length ? `<h2>Light groups</h2>${rows('lights', groups, PLACES)}` : ''}
    <h2>Single lights</h2>${rows('lights', lights, PLACES) || '<p>Home Assistant has no lights that this user can see.</p>'}
    <h2>Heating</h2><p>One dial moves every thermostat in a house by the same amount.</p>${rows('heaters', heaters, HOUSES) || '<p>No thermostats found.</p>'}
    <h2>Switches and sensors</h2>${ROLES.map(([r, label]) => `<label class="pick"><span>${label}</span><select name="roles|${r}">${option('', 'Not shown', plan.roles[r] || '')}${all.filter(fits[r]).map((e) => option(e.id, `${e.name} (${e.id})`, plan.roles[r])).join('')}</select></label>`).join('')}
    ${alerts.length ? `<h2>Warnings</h2><p>One line at the top of the panel, only while something is wrong.</p>${alerts.map((e) => {
    const as = plan.alerts?.[e.id] || 'hide';
    return `<label class="pick"><span>${about(e)}<small>${esc(e.id)}</small></span><select name="alerts|${esc(e.id)}">${option(as === 'hide' ? 'show' : as, 'Shown', as)}${option('hide', 'Not shown', as)}</select></label>`;
  }).join('')}` : ''}
    ${demo ? '<p class="hint">This is a demo home. Nothing real is being controlled.</p>' : ''}
    <div class="row sticky"><button type="submit" class="primary">Save</button><button type="button" data-do="close">Cancel</button>${inside ? '<button type="button" data-do="leave">Open Home Assistant</button>' : ''}</div></form>`);
}

sheet.addEventListener('submit', async (e) => {
  e.preventDefault();
  const data = new FormData(e.target);
  if (e.target.id === 'plan') {
    const next = { lights: {}, heaters: {}, roles: {}, alerts: {}, names: plan.names || {}, normal: plan.normal || 0, radio: plan.radio || {}, spotify: plan.spotify || '', from: plan.from || '' };
    for (const [name, value] of data) {
      const i = name.indexOf('|');
      next[name.slice(0, i)][name.slice(i + 1)] = value;
    }
    plan = next;
    if (!demo) store.set('plan2', plan);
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
  plan = configured(entities, { heaters: HEATERS, radio: RADIO, spotify: 'spotify' });
  draw();
}
