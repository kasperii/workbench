// Wires the sky together: settings, location, time, input, the frame loop and the info card.
import { loadCatalog, loadInfo, NEARBY, VARIABLE, MULTIPLE } from './catalog.js';
import { eqToEnu, solarSystem } from './sky.js';
import { Orientation } from './orientation.js';
import { Renderer } from './render.js';
import { THEMES, TINTS } from './glyphs.js';
import { azAlt, apply, DEG, clamp } from './mathx.js';
import { declination } from '../vendor/geomag.js';

const $ = (id) => document.getElementById(id);
const canvas = $('sky');

// --- settings -------------------------------------------------------------------------------
const DEFAULTS = {
  theme: 'colour', glyphs: 'unicode', lines: true, labels: true, nearby: true,
  flicker: !matchMedia('(prefers-reduced-motion: reduce)').matches,
  lat: 59.33, lon: 18.07, locSource: 'default', fov: 60,
};
const store = {
  load() {
    try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem('sky.settings') || '{}') }; } catch { return { ...DEFAULTS }; }
  },
  save(s) { try { localStorage.setItem('sky.settings', JSON.stringify(s)); } catch {} },
};
const S = store.load();
let timeOffsetMin = 0;

// --- state ----------------------------------------------------------------------------------
const orient = new Orientation();
let catalog, renderer, names = null, info = null;
let M = null, bodies = [], lastAstro = 0, selected = null;

const now = () => new Date(Date.now() + timeOffsetMin * 60000);

function updateAstronomy(force = false) {
  const t = performance.now();
  if (!force && t - lastAstro < 1000) return;
  lastAstro = t;
  const d = now();
  M = eqToEnu(d, S.lat, S.lon);
  bodies = solarSystem(d, S.lat, S.lon);
}

function setLocation(lat, lon, source) {
  S.lat = Math.round(lat * 100) / 100;
  S.lon = Math.round(lon * 100) / 100;
  S.locSource = source;
  store.save(S);
  try { orient.declination = declination(S.lat, S.lon, new Date()); } catch { orient.declination = 0; }
  updateAstronomy(true);
  syncSettingsForm();
}

function requestGps() {
  if (!navigator.geolocation) { toast('No location on this device; using ' + fmtLoc()); return; }
  navigator.geolocation.getCurrentPosition(
    (p) => { setLocation(p.coords.latitude, p.coords.longitude, 'gps'); toast('Location: ' + fmtLoc()); },
    () => toast('Location unavailable; using ' + fmtLoc() + '. Change it in settings.'),
    { enableHighAccuracy: false, timeout: 15000, maximumAge: 3600_000 },
  );
}
const fmtLoc = () => `${Math.abs(S.lat).toFixed(2)}°${S.lat >= 0 ? 'N' : 'S'} ${Math.abs(S.lon).toFixed(2)}°${S.lon >= 0 ? 'E' : 'W'}`;

// --- toast & HUD ----------------------------------------------------------------------------
let toastTimer = 0;
function toast(msg, ms = 3500) {
  const el = $('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, ms);
}

const COMPASS = ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'];
let hudText = '';
function updateHud(cam, fov) {
  const [az, alt] = azAlt(cam[2]);
  const d = now();
  const time = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const off = timeOffsetMin ? ` (${timeOffsetMin > 0 ? '+' : '−'}${fmtOffset(Math.abs(timeOffsetMin))})` : '';
  const txt = `${Math.round(az)}° ${COMPASS[Math.round(az / 22.5) % 16]}  alt ${Math.round(alt)}°  fov ${Math.round(fov)}°|${time}${off}`;
  if (txt === hudText) return;
  hudText = txt;
  const [a, b] = txt.split('|');
  $('hud-dir').textContent = a;
  $('hud-time').textContent = b;
}
const fmtOffset = (m) => (m >= 60 ? `${Math.floor(m / 60)}h${m % 60 ? String(m % 60).padStart(2, '0') : ''}` : `${m}m`);

function applyTheme() {
  const th = THEMES[S.theme] || THEMES.colour;
  document.documentElement.style.setProperty('--ui', th.ui);
  document.documentElement.dataset.theme = S.theme;
}

// --- info card ------------------------------------------------------------------------------
const COLOUR_WORD = ['blue-white', 'white', 'yellow-white', 'yellow', 'orange', 'red'];
const LUM = { I: 'supergiant', II: 'bright giant', III: 'giant', IV: 'subgiant', V: 'main-sequence star', VI: 'subdwarf' };

export function describeSpectrum(spect, tint) {
  const s = (spect || '').trim();
  if (/^D/.test(s)) return 'white dwarf';
  const m = s.slice(1).match(/(IV|VI|V|III|II|I)/);
  return `${COLOUR_WORD[tint] ?? ''} ${m ? LUM[m[1]] : 'star'}`.trim();
}

const fmtDist = (pc) => {
  if (pc == null) return 'unknown';
  const ly = pc * 3.26156;
  return ly < 100 ? `${ly.toFixed(1)} light-years` : `${Math.round(ly).toLocaleString()} light-years`;
};

function altAzOf(v) {
  if (!M) return '';
  const [az, alt] = azAlt(apply(M, v));
  return `${Math.round(alt)}° up, ${Math.round(az)}° ${COMPASS[Math.round(az / 22.5) % 16]}`;
}

async function showCard(sel) {
  selected = sel;
  const facts = [];
  let title = '', sub = '';
  if (sel.type === 'star') {
    const i = sel.i;
    info ??= await loadInfo();
    const [proper, desig, spect, dist, con] = info.stars[i];
    title = proper || desig || 'Unnamed star';
    sub = [proper && desig, describeSpectrum(spect, catalog.tint[i])].filter(Boolean).join(' · ');
    const flags = catalog.flags[i];
    facts.push(['Magnitude', catalog.mag[i].toFixed(1) + (flags & VARIABLE ? ' (variable)' : '')]);
    facts.push(['Distance', fmtDist(dist)]);
    if (spect) facts.push(['Spectrum', spect]);
    if (con >= 0) facts.push(['Constellation', info.constellations[con]]);
    if (flags & MULTIPLE) facts.push(['System', 'multiple star']);
    if (flags & NEARBY) facts.push(['Neighbour', 'within 5 parsecs of the Sun']);
    const v = [catalog.xyz[i * 3], catalog.xyz[i * 3 + 1], catalog.xyz[i * 3 + 2]];
    facts.push(['Now', altAzOf(v)]);
  } else {
    const b = bodies.find((x) => x.body === sel.body);
    if (!b) return;
    title = b.name;
    sub = b.body === 'Sun' ? 'our star' : b.body === 'Moon' ? 'moon' : 'planet';
    if (b.body !== 'Sun') facts.push(['Magnitude', b.mag.toFixed(1)]);
    facts.push(['Distance', b.body === 'Moon' ? `${Math.round(b.distAu * 149597870.7).toLocaleString()} km` : `${b.distAu.toFixed(2)} AU`]);
    if (b.illum != null && b.body !== 'Sun') facts.push(['Lit', `${Math.round(b.illum * 100)} %`]);
    if (b.body === 'Moon') facts.push(['Phase', moonPhaseName(b.phase)]);
    facts.push(['Now', altAzOf(b.v)]);
  }
  $('card-title').textContent = title;
  $('card-sub').textContent = sub;
  const dl = $('card-facts');
  dl.replaceChildren(...facts.flatMap(([k, v]) => {
    const dt = document.createElement('dt'); dt.textContent = k;
    const dd = document.createElement('dd'); dd.textContent = v;
    return [dt, dd];
  }));
  $('card').hidden = false;
}
function moonPhaseName(p) {
  const names = ['new', 'waxing crescent', 'first quarter', 'waxing gibbous', 'full', 'waning gibbous', 'last quarter', 'waning crescent'];
  return names[Math.round(p / 45) % 8];
}
function hideCard() { selected = null; $('card').hidden = true; }

// --- input: drag to pan (or align), pinch / wheel to zoom, tap to identify -----------------
const pointers = new Map();
let gesture = null;
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) gesture = { x0: e.clientX, y0: e.clientY, t0: performance.now(), moved: 0, pinch: false };
  else if (pointers.size === 2) { gesture = { ...gesture, pinch: true, dist: pinchDist() }; }
});
canvas.addEventListener('pointermove', (e) => {
  const p = pointers.get(e.pointerId);
  if (!p || !gesture) return;
  const dx = e.clientX - p.x, dy = e.clientY - p.y;
  p.x = e.clientX; p.y = e.clientY;
  if (gesture.pinch) {
    if (pointers.size === 2) {
      const d = pinchDist();
      S.fov = clamp(S.fov * (gesture.dist / d), 20, 100);
      gesture.dist = d;
    }
    return;
  }
  gesture.moved += Math.hypot(dx, dy);
  if (gesture.moved < 6) return;
  const degPerPx = 1 / (Math.min(renderer.W, renderer.H) / 2 / Math.tan((S.fov * DEG) / 2)) / DEG;
  orient.pan(dx * degPerPx, orient.mode === 'drag' ? dy * degPerPx : 0);
});
const endPointer = (e) => {
  if (!pointers.has(e.pointerId)) return;
  pointers.delete(e.pointerId);
  if (pointers.size === 0 && gesture) {
    if (!gesture.pinch && gesture.moved < 8 && performance.now() - gesture.t0 < 500) {
      const hit = renderer.pick(e.clientX, e.clientY);
      if (hit) showCard(hit); else hideCard();
    }
    if (gesture.pinch || gesture.moved >= 8) store.save(S);
    gesture = null;
  }
};
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  S.fov = clamp(S.fov * Math.exp(e.deltaY * 0.001), 20, 100);
}, { passive: false });
function pinchDist() {
  const [a, b] = [...pointers.values()];
  return Math.hypot(a.x - b.x, a.y - b.y) || 1;
}
window.addEventListener('keydown', (e) => {
  if (orient.mode !== 'drag' || $('settings').open) return;
  const step = { ArrowLeft: [-5, 0], ArrowRight: [5, 0], ArrowUp: [0, 5], ArrowDown: [0, -5] }[e.key];
  if (step) { orient.pan(-step[0], step[1]); e.preventDefault(); }
  if (e.key === '+' || e.key === '=') S.fov = clamp(S.fov / 1.15, 20, 100);
  if (e.key === '-') S.fov = clamp(S.fov * 1.15, 20, 100);
  if (e.key === 'Escape') hideCard();
});

// --- modes ----------------------------------------------------------------------------------
let wakeLock = null;
async function enterSensorMode() {
  try {
    await orient.startSensors();
    $('btn-mode').textContent = 'motion';
    $('btn-mode').setAttribute('aria-pressed', 'true');
    try { wakeLock = await navigator.wakeLock?.request('screen'); } catch {}
    if (!orient.absolute) toast('This device gives no compass heading; north may be off. Drag sideways to align.', 6000);
    return true;
  } catch (err) {
    toast(err.message + ' Drag to look around.', 5000);
    enterDragMode();
    return false;
  }
}
function enterDragMode() {
  orient.stopSensors();
  $('btn-mode').textContent = 'drag';
  $('btn-mode').setAttribute('aria-pressed', 'false');
  wakeLock?.release?.().catch(() => {});
  wakeLock = null;
}
$('btn-mode').addEventListener('click', () => (orient.mode === 'sensor' ? enterDragMode() : enterSensorMode()));

$('btn-start').addEventListener('click', async () => {
  $('start').hidden = true;
  if (S.locSource !== 'manual') requestGps();
  await enterSensorMode();
});
$('btn-explore').addEventListener('click', () => {
  $('start').hidden = true;
  orient.lookAt(180, 35);
  toast('Drag to look around · pinch or scroll to zoom · tap a star');
});
$('card-close').addEventListener('click', hideCard);

// --- settings dialog ------------------------------------------------------------------------
const form = $('settings').querySelector('form');
function syncSettingsForm() {
  form.theme.value = S.theme;
  form.glyphs.value = S.glyphs;
  for (const k of ['lines', 'labels', 'nearby', 'flicker']) form[k].checked = !!S[k];
  form.lat.value = S.lat;
  form.lon.value = S.lon;
  form.timeOffset.value = timeOffsetMin;
  $('time-out').textContent = timeOffsetMin ? `${timeOffsetMin > 0 ? '+' : '−'}${fmtOffset(Math.abs(timeOffsetMin))}` : 'now';
  const src = { gps: 'from your device', manual: 'entered by hand', default: 'default (Stockholm)' }[S.locSource] || '';
  $('loc-note').textContent = `${fmtLoc()}, ${src}. Magnetic declination ${orient.declination.toFixed(1)}° ${orient.declination >= 0 ? 'E' : 'W'}.`;
  $('align-note').textContent = orient.yawOffset ? `Current nudge: ${orient.yawOffset.toFixed(1)}°.` : '';
}
$('btn-settings').addEventListener('click', () => { syncSettingsForm(); $('settings').showModal(); });
form.addEventListener('input', (e) => {
  const el = e.target;
  if (el.name === 'timeOffset') { timeOffsetMin = Number(el.value); updateAstronomy(true); syncSettingsForm(); return; }
  if (el.name === 'lat' || el.name === 'lon') {
    const lat = Number(form.lat.value), lon = Number(form.lon.value);
    if (Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) setLocation(lat, lon, 'manual');
    return;
  }
  if (el.type === 'checkbox') S[el.name] = el.checked;
  else if (el.name in S) S[el.name] = el.value;
  store.save(S);
  applyTheme();
  if (el.name === 'labels' && S.labels) loadNames();
});
$('btn-now').addEventListener('click', () => { timeOffsetMin = 0; updateAstronomy(true); syncSettingsForm(); });
$('btn-gps').addEventListener('click', requestGps);
$('btn-align-reset').addEventListener('click', () => { orient.resetAlignment(); syncSettingsForm(); });

function loadNames() {
  if (names) return;
  loadInfo().then((j) => { info = j; names = j.stars.map((s) => s[0]); }).catch(() => {});
}

// --- frame loop -----------------------------------------------------------------------------
let frame = 0, lastHint = 0;
function loop(ts) {
  requestAnimationFrame(loop);
  frame++;
  const cam = orient.step();
  // Nearly still in motion mode: 30 fps is plenty.
  if (orient.mode === 'sensor' && orient.moving < 0.05 && frame % 2) return;
  updateAstronomy();
  renderer.draw({ cam, M, bodies, fov: S.fov, opts: S, t: ts / 1000, names: S.labels ? names : null, selected });
  updateHud(cam, S.fov);
  if (orient.mode === 'sensor' && orient.accuracy != null && (orient.accuracy < 0 || orient.accuracy > 25) && ts - lastHint > 60000) {
    lastHint = ts;
    toast('Compass is unsure: wave the phone in a figure-8 to calibrate.', 5000);
  }
}

async function main() {
  applyTheme();
  try { orient.declination = declination(S.lat, S.lon, new Date()); } catch {}
  catalog = await loadCatalog();
  renderer = new Renderer(canvas, catalog);
  window.addEventListener('resize', () => renderer.resize());
  screen.orientation?.addEventListener?.('change', () => renderer.resize());
  orient.lookAt(180, 35);
  updateAstronomy(true);
  if (S.labels) loadNames();
  syncSettingsForm();
  requestAnimationFrame(loop);
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
}

main().catch((err) => {
  console.error(err);
  toast('Could not load the star catalog: ' + err.message, 10000);
});

// Exposed for debugging from the console.
window.sky = { orient, get S() { return S; }, TINTS };
