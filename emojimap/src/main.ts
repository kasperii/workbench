// Emoji map: explore anywhere at city zoom. Wires the chunk stream, camera, view,
// agents, capture game and UI together.
import { World } from './alive/agents';
import type { AliveOptions, Wind } from './alive/animate';
import { isNightAt, seasonAt, type Season } from './alive/climate';
import { isChristmasTime } from './alive/nature';
import { loadCountries } from './data/countries';
import { WEATHER_EMOJI, WeatherFx, type SkyState } from './alive/weather';
import { fetchWeather, SKY_EMOJI, type Sky, type WeatherNow } from './data/weather';
import { geocode } from './data/geocode';
import { CELL_CLASSES, LINE_CLASSES } from './emoji/table';
import { Collection } from './game/capture';
import type { ChunkData, ChunkOptions } from './grid/chunk';
import { baseZoomForLat, cellMetersAt, CHUNK, globalToLonLat, REGION } from './grid/global';
import { MapView, type LineMode, type ViewOptions } from './render/view';
import { openAtlas } from './ui/atlas';
import { buildPanel } from './ui/debug';
import { buildHeader } from './ui/header';
import { Camera, type Viewport } from './world/camera';
import { ChunkStore } from './world/chunks';
import { LandmarkStore } from './world/landmarkStore';

const HEADER_PX = 34;

// ---------- Settings panel ----------
const canvas = document.getElementById('map') as HTMLCanvasElement;
const panelEl = document.getElementById('panel')!;
const ui = buildPanel(
  panelEl,
  'Settings',
  [
    { key: 'hConditions', label: 'Conditions', kind: 'heading', button: '↺ all live' },
    { key: 'season', label: 'Season', kind: 'select', options: ['auto', 'spring', 'summer', 'autumn', 'winter'], value: 'auto' },
    { key: 'weather', label: 'Weather', kind: 'select', options: ['live', 'clear', 'cloudy', 'fog', 'drizzle', 'rain', 'snow', 'storm'], value: 'live' },
    { key: 'temp', label: 'Temperature (°C)', kind: 'select', options: ['live', '-20', '-10', '-5', '-2', '0', '5', '10', '15', '20', '25', '30', '35'], value: 'live' },
    { key: 'snowCover', label: 'Snow on the ground', kind: 'select', options: ['auto', 'yes', 'no'], value: 'auto' },
    { key: 'ice', label: 'Lake ice', kind: 'select', options: ['auto', 'none', 'edges', 'frozen'], value: 'auto' },
    { key: 'christmas', label: 'Christmas', kind: 'select', options: ['auto', 'on', 'off'], value: 'auto' },
    { key: 'daylight', label: 'Day / night', kind: 'select', options: ['auto', 'day', 'night'], value: 'auto' },
    { key: 'windSpeed', label: '· wind (m/s, if not live)', kind: 'range', min: 0, max: 20, step: 1, value: 5 },
    { key: 'windDeg', label: '· wind from (°, if not live)', kind: 'range', min: 0, max: 345, step: 15, value: 225 },
    { key: 'clouds', label: '· drifting clouds', kind: 'check', value: true },
    { key: 'windDashes', label: '· wind dashes 💨', kind: 'check', value: true },
    { key: 'hMap', label: 'Map', kind: 'heading' },
    { key: 'cols', label: 'Columns', kind: 'range', min: 40, max: 200, step: 4, value: 124 },
    { key: 'lineMode', label: 'Lines', kind: 'select', options: ['ascii', 'strokes', 'emoji', 'off'], value: 'ascii' },
    { key: 'merge', label: 'Big emoji', kind: 'select', options: ['2', '2+4', 'off'], value: '2' },
    { key: 'mergeSlack', label: '· may differ (of 4)', kind: 'range', min: 0, max: 2, step: 1, value: 1 },
    { key: 'essential', label: 'Essential 4×4 / region', kind: 'range', min: 0, max: 8, step: 1, value: 3 },
    { key: 'maxLandmarks', label: 'Landmarks / region', kind: 'range', min: 0, max: 80, step: 5, value: 35 },
    { key: 'pois', label: 'Places (POIs)', kind: 'check', value: true },
    { key: 'poiMinWeight', label: '· min interest (1–6)', kind: 'range', min: 1, max: 6, step: 1, value: 3 },
    { key: 'tint', label: 'Tint cells', kind: 'check', value: true },
    { key: 'emojiScale', label: 'Emoji size', kind: 'range', min: 0.5, max: 1, step: 0.05, value: 0.9 },
    { key: 'gridLines', label: 'Grid lines', kind: 'check', value: false },
    { key: 'flags', label: 'Flags (cities, borders)', kind: 'check', value: true },
    { key: 'hAlive', label: 'Animation', kind: 'heading' },
    { key: 'animate', label: 'Animate', kind: 'check', value: true },
    { key: 'waves', label: '· waves', kind: 'check', value: true },
    { key: 'tide', label: '· tide/surf', kind: 'check', value: true },
    { key: 'sway', label: '· plants sway', kind: 'check', value: true },
    { key: 'vehicles', label: '· trains & cars', kind: 'check', value: true },
    { key: 'animals', label: '· animals', kind: 'check', value: true },
    { key: 'hData', label: 'Map data', kind: 'heading' },
    { key: 'waterThreshold', label: 'Water threshold', kind: 'range', min: 0.2, max: 0.8, step: 0.05, value: 0.5 },
    { key: 'keepIslets', label: 'Keep islets', kind: 'check', value: true },
    { key: 'keepChannels', label: 'Keep channels', kind: 'check', value: true },
    { key: 'thinLines', label: 'Thin lines', kind: 'check', value: true },
    { key: 'cityDensity', label: 'City density', kind: 'range', min: 5, max: 40, step: 1, value: 22 },
    { key: 'tileOffset', label: 'Tile detail (5 = lighter)', kind: 'range', min: 4, max: 5, step: 1, value: 5 },
    { key: 'prefetch', label: 'Prefetch ring (chunks)', kind: 'range', min: 1, max: 3, step: 1, value: 2 },
    { key: 'chunkCache', label: 'Keep chunks between visits', kind: 'check', value: true },
    { key: 'hAbout', label: 'About', kind: 'heading', button: '🔤 Emoji atlas' },
  ],
  (key) => onSetting(key),
);
const v = ui.values;
const toggle = document.createElement('button');
toggle.id = 'panel-toggle';
toggle.textContent = '⚙️';
toggle.title = 'Settings';
toggle.setAttribute('aria-label', 'Settings');
toggle.onclick = () => panelEl.classList.toggle('open');
document.body.append(toggle);

const chunkOptions = (): ChunkOptions => ({
  waterThreshold: v.waterThreshold as number,
  keepIslets: v.keepIslets as boolean,
  keepChannels: v.keepChannels as boolean,
  thinLines: v.thinLines as boolean,
  cityDensity: v.cityDensity as number,
  pois: v.pois as boolean,
  poiMinWeight: v.poiMinWeight as number,
  tileOffset: v.tileOffset as number,
});
const viewOptions = (): ViewOptions => ({
  lineMode: v.lineMode as LineMode,
  tint: v.tint as boolean,
  emojiScale: v.emojiScale as number,
  merge: v.merge as ViewOptions['merge'],
  mergeSlack: v.mergeSlack as number,
  gridLines: v.gridLines as boolean,
  flags: v.flags as boolean,
});

// ---------- World state ----------
const params = new URLSearchParams(location.search);
const startLat = Number(params.get('lat') ?? 59.327);
const startLon = Number(params.get('lon') ?? 18.07);
const startZ = params.has('z') ? Number(params.get('z')) : baseZoomForLat(startLat);

const viewport = (): Viewport => ({ x: 0, y: HEADER_PX, w: canvas.clientWidth, h: canvas.clientHeight - HEADER_PX });
const cellPxFor = () => Math.max(6, Math.floor(canvas.clientWidth / (v.cols as number)));
const cam = Camera.at(startLon, startLat, startZ, cellPxFor());

const store = new ChunkStore(chunkOptions());
store.useCache = v.chunkCache as boolean;
const landmarks = new LandmarkStore({ essential: v.essential as number, maxSmall: v.maxLandmarks as number });
const chunkAt = (cx: number, cy: number): ChunkData | undefined => store.get(cam.Z, cx, cy);
const world = new World(
  { get Z() { return cam.Z; }, chunk: chunkAt, isLandmark: (gx, gy) => !!landmarks.at(gx, gy) },
  { vehicles: v.vehicles as boolean, animals: v.animals as boolean },
);
const view = new MapView(canvas, viewOptions());
const bag = new Collection();

const header = buildHeader(document.getElementById('header')!, {
  onSearch: async (q) => {
    header.setStatus('Searching…');
    try {
      const p = await geocode(q);
      if (!p) return header.setStatus(`No place called “${q}”`);
      jumpTo(p.lon, p.lat);
      header.setStatus('');
    } catch (e) {
      header.setStatus((e as Error).message);
    }
  },
}, bag);

function jumpTo(lon: number, lat: number) {
  const fresh = Camera.at(lon, lat, baseZoomForLat(lat), cam.cellPx);
  cam.Z = fresh.Z;
  cam.scale = 1;
  cam.gx = fresh.gx;
  cam.gy = fresh.gy;
}

const CONDITION_DEFAULTS: Record<string, string> = { season: 'auto', weather: 'live', temp: 'live', snowCover: 'auto', ice: 'auto', christmas: 'auto', daylight: 'auto' };

function onSetting(key: string) {
  if (key === 'hAbout') return openAtlas();
  if (key === 'hConditions') {
    for (const [k, x] of Object.entries(CONDITION_DEFAULTS)) ui.set(k, x);
    return;
  }
  if (['waterThreshold', 'keepIslets', 'keepChannels', 'thinLines', 'cityDensity', 'pois', 'poiMinWeight', 'tileOffset'].includes(key)) {
    store.setOptions(chunkOptions());
    world.reset();
    view.invalidate();
    lastWantKey = '';
  } else if (key === 'essential' || key === 'maxLandmarks') {
    landmarks.setOptions({ essential: v.essential as number, maxSmall: v.maxLandmarks as number });
  } else if (key === 'vehicles' || key === 'animals') {
    world.opts = { vehicles: v.vehicles as boolean, animals: v.animals as boolean };
    world.reset();
  } else if (key === 'chunkCache') {
    store.useCache = v.chunkCache as boolean;
    if (!store.useCache) store.clearPersistent();
  } else if (key === 'cols') {
    resize();
  } else if (['lineMode', 'tint', 'emojiScale', 'merge', 'mergeSlack', 'gridLines', 'flags'].includes(key)) {
    view.setOptions(viewOptions());
    spritesReady = view.ensureSprites(cam.cellPx, spriteNeeds());
  }
}

let spritesReady: Promise<void> = Promise.resolve();
function spriteNeeds(): Map<number, string[]> {
  const m = World.spriteNeeds();
  const add = (sc: number, list: string[]) => m.set(sc, [...(m.get(sc) ?? []), ...list]);
  add(0.8, ['❄️']);
  add(0.6, ['💧', '🍃', '🍂']);
  add(1, ['💨']);
  add(2.2, ['⚡']);
  add(4.5, ['☁️', '🌫️']);
  void WEATHER_EMOJI;
  return m;
}

// ---------- Weather ----------
loadCountries(() => view.invalidate()); // borders for flags, in the background
const fx = new WeatherFx();
const TREE_KEYS = new Set(['forest', 'park', 'orchard', 'cemetery']);
fx.treeAt = (gx, gy) => {
  const c = store.cell(cam.Z, gx, gy);
  return !!c && TREE_KEYS.has(CELL_CLASSES[c.d.cls[c.i]].key);
};
let live: WeatherNow | null = null;
let liveAt = { lat: 999, lon: 999, t: 0 };
let liveBusy = false;
async function refreshWeather(lat: number, lon: number) {
  // Weather changes slowly: refresh hourly, or after moving ~50 km.
  const far = Math.abs(lat - liveAt.lat) > 0.45 || Math.abs(lon - liveAt.lon) > 0.6;
  if (liveBusy || (!far && performance.now() - liveAt.t < 60 * 60e3)) return;
  liveBusy = true;
  try {
    live = await fetchWeather(lat, lon);
    liveAt = { lat, lon, t: performance.now() };
  } catch (e) {
    console.warn(e);
    liveAt = { lat, lon, t: performance.now() - 55 * 60e3 }; // try again in ~5 min
  }
  liveBusy = false;
}

const MANUAL: Record<Exclude<Sky, never>, { intensity: number; cloud: number; temp: number | null }> = {
  clear: { intensity: 0, cloud: 0, temp: null },
  cloudy: { intensity: 0.6, cloud: 80, temp: null },
  fog: { intensity: 0.8, cloud: 100, temp: null },
  drizzle: { intensity: 0.3, cloud: 90, temp: null },
  rain: { intensity: 0.7, cloud: 95, temp: 12 },
  snow: { intensity: 0.7, cloud: 95, temp: -4 },
  storm: { intensity: 1, cloud: 100, temp: 18 },
};

/**
 * Sky, wind, temperature and ground state right now. Each part is live unless the
 * Conditions settings override it; `manual` lists the overridden parts for the header.
 */
function skyNow(lon: number): { sky: SkyState; temp: number | null; snow: boolean; frozen: number; manual: string[] } {
  const manual: string[] = [];
  const liveSky = v.weather === 'live' && live;
  const sliderWind: Wind = { fromDeg: v.windDeg as number, speed: v.windSpeed as number };
  let night = v.daylight === 'night' || (v.daylight === 'auto' && (liveSky ? !live!.isDay : isNightAt(lon)));
  if (v.daylight === 'day') night = false;
  if (v.daylight !== 'auto') manual.push(v.daylight as string);
  let sky: SkyState;
  let temp: number | null;
  if (liveSky) {
    const w = live!;
    sky = { sky: w.sky, intensity: w.intensity, cloudCover: w.cloudCover, wind: { fromDeg: w.windFrom, speed: w.windSpeed }, night };
    temp = w.temp;
  } else {
    const k = (v.weather === 'live' ? 'clear' : v.weather) as Sky;
    const m = MANUAL[k];
    sky = { sky: k, intensity: m.intensity, cloudCover: m.cloud, wind: sliderWind, night };
    temp = m.temp ?? live?.temp ?? null; // a preset's own temperature, else the real one
    if (v.weather !== 'live') manual.push('weather');
  }
  if (v.temp !== 'live') { temp = Number(v.temp); manual.push('temperature'); }
  if (v.season !== 'auto') manual.push(v.season as string);

  // Snow on the ground: live snow depth, snowing in the cold, or set by hand.
  let snow = liveSky ? live!.snowDepth > 0.01 || (live!.sky === 'snow' && (temp ?? 0) < 1.5) : sky.sky === 'snow';
  if (v.snowCover !== 'auto') { snow = v.snowCover === 'yes'; manual.push('snow'); }
  // Lake ice follows the temperature: edges at −1 °C, frozen over at −4 °C.
  let frozen = temp === null ? 0 : temp <= -4 ? 2 : temp <= -1 ? 1 : 0;
  if (v.ice !== 'auto') { frozen = v.ice === 'frozen' ? 2 : v.ice === 'edges' ? 1 : 0; manual.push('ice'); }
  return { sky, temp, snow, frozen, manual };
}

let envKey = '';
function resize() {
  view.resize();
  cam.cellPx = cellPxFor();
  spritesReady = view.ensureSprites(cam.cellPx, spriteNeeds());
}
window.addEventListener('resize', resize);
resize();

// ---------- Input: drag, wheel, keys, click ----------
// One finger or the mouse drags; two fingers pinch-zoom around their midpoint and pan.
let drag: { x: number; y: number; moved: boolean } | null = null;
const pointers = new Map<number, { x: number; y: number }>();
let pinch: { dist: number; x: number; y: number } | null = null;
const pinchState = () => {
  const [a, b] = [...pointers.values()];
  return { dist: Math.hypot(a.x - b.x, a.y - b.y) || 1, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
};
canvas.addEventListener('pointerdown', (e) => {
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  canvas.setPointerCapture(e.pointerId);
  if (pointers.size === 1) drag = { x: e.clientX, y: e.clientY, moved: false };
  else if (pointers.size === 2) {
    pinch = pinchState();
    if (drag) drag.moved = true; // a pinch is never a tap
  }
});
const endPointer = (e: PointerEvent) => {
  if (!pointers.delete(e.pointerId)) return false;
  if (pointers.size < 2) pinch = null;
  if (pointers.size === 1) {
    // Back to one finger: keep panning from where it is now, without a jump.
    const [p] = [...pointers.values()];
    drag = { x: p.x, y: p.y, moved: true };
  }
  return pointers.size === 0;
};
canvas.addEventListener('pointercancel', (e) => { if (endPointer(e)) { drag = null; canvas.style.cursor = ''; } });
// Over something you can catch, the cursor becomes a catching hand (🫴).
const NET_CURSOR = `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><text x="2" y="26" font-size="26">🫴</text></svg>')}") 16 16, pointer`;
let mouse: { x: number; y: number } | null = null;
canvas.addEventListener('pointerleave', () => { mouse = null; });
function updateCursor() {
  if (drag?.moved) return;
  let net = false;
  if (mouse) {
    const [gx, gy] = cam.toGlobal(viewport(), mouse.x, mouse.y);
    net = !!world.hit(gx, gy, 0.9);
  }
  const c = net ? NET_CURSOR : '';
  if (canvas.style.cursor !== c) canvas.style.cursor = c;
}
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'mouse') mouse = { x: e.offsetX, y: e.offsetY };
  if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && pointers.size >= 2) {
    const now = pinchState();
    cam.pan(now.x - pinch.x, now.y - pinch.y);
    cam.zoomBy(now.dist / pinch.dist, viewport(), now.x, now.y);
    pinch = now;
    wheelAt.x = now.x;
    wheelAt.y = now.y;
    lastWheel = performance.now(); // settles to a sharp level once the fingers stop
    return;
  }
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 4) return;
  drag.moved = true;
  cam.pan(dx, dy);
  drag.x = e.clientX;
  drag.y = e.clientY;
  canvas.style.cursor = 'grabbing';
});
canvas.addEventListener('pointerup', (e) => {
  const wasClick = drag && !drag.moved && pointers.size === 1;
  if (!endPointer(e)) return; // other fingers still down
  drag = null;
  canvas.style.cursor = '';
  if (wasClick) click(e.offsetX, e.offsetY);
});

// Smooth zoom: the wheel (or trackpad pinch) scales the emojis; past 2× they split into 4.
let lastWheel = -1e9;
const wheelAt = { x: 0, y: 0 };
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY; // lines → px
  cam.zoomBy(Math.exp(-dy * (e.ctrlKey ? 0.01 : 0.0025)), viewport(), e.offsetX, e.offsetY);
  wheelAt.x = e.offsetX;
  wheelAt.y = e.offsetY;
  lastWheel = performance.now();
}, { passive: false });

const keys = new Set<string>();
const typing = () => ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName ?? '');
window.addEventListener('keydown', (e) => { if (!typing() && !document.getElementById('atlas')?.checkVisibility()) keys.add(e.key.toLowerCase()); });
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener('blur', () => keys.clear());

function click(sx: number, sy: number) {
  const [gx, gy] = cam.toGlobal(viewport(), sx, sy);
  const a = world.hit(gx, gy, 0.9);
  if (a) {
    world.capture(a);
    bag.add(a.sp.name);
    header.caught();
    flash(`${a.sp.group === 'food' ? 'Got' : 'Caught'} a ${a.sp.name}! ${a.sp.emoji}`);
    return;
  }
  inspect(Math.floor(gx), Math.floor(gy));
}

function inspect(gx: number, gy: number) {
  const cx = Math.floor(gx / CHUNK), cy = Math.floor(gy / CHUNK);
  const d = chunkAt(cx, cy);
  if (!d) return;
  const i = (gy - cy * CHUNK) * CHUNK + (gx - cx * CHUNK);
  const [lon, lat] = globalToLonLat(cam.Z, gx + 0.5, gy + 0.5);
  const cls = CELL_CLASSES[d.cls[i]];
  const poi = d.pois.find((p) => p.i === i);
  const lm = landmarks.at(gx, gy);
  ui.inspect.textContent = [
    `${cls.emoji} ${cls.key}  [${gx}, ${gy}]`,
    `${lat.toFixed(5)}, ${lon.toFixed(5)}`,
    `water ${d.waterPct[i]}%${d.waterKind[i] ? (d.sea[i] ? ' (sea)' : ' (lake/river)') : ''} · roads ${d.density[i].toFixed(1)} km/km²`,
    d.line[i] >= 0 ? `line: ${LINE_CLASSES[d.line[i]].key}` : '',
    poi ? `place: ${poi.emoji} ${poi.name || poi.kind}` : '',
    lm ? `landmark: ${lm.emoji} ${lm.name}` : '',
  ].filter(Boolean).join('\n');
}

// ---------- Place name for the header ----------
function placeName(): string {
  const ccx = Math.floor(cam.gx / CHUNK), ccy = Math.floor(cam.gy / CHUNK);
  let city: { name: string; d: number } | null = null;
  let local: { name: string; d: number } | null = null;
  let water: { name: string; d: number } | null = null;
  const cityRank: Record<string, number> = { city: 0, town: 1, village: 2 };
  for (let cy = ccy - 3; cy <= ccy + 3; cy++) {
    for (let cx = ccx - 3; cx <= ccx + 3; cx++) {
      const d = chunkAt(cx, cy);
      if (!d) continue;
      for (const p of d.places) {
        const dist = Math.hypot(p.gx - cam.gx, p.gy - cam.gy);
        if (p.kind in cityRank) {
          const score = dist * (1 + cityRank[p.kind]); // prefer cities over villages
          if (!city || score < city.d) city = { name: p.name, d: score };
        } else if (['suburb', 'quarter', 'neighbourhood', 'island'].includes(p.kind) && dist < 20) {
          if (!local || dist < local.d) local = { name: p.name, d: dist };
        }
      }
      for (const w of d.waterNames) {
        const dist = Math.hypot(w.gx - cam.gx, w.gy - cam.gy);
        if (!water || dist < water.d) water = { name: w.name, d: dist };
      }
    }
  }
  const c = chunkAt(ccx, ccy);
  const onWater = c ? c.waterKind[(Math.floor(cam.gy) - ccy * CHUNK) * CHUNK + (Math.floor(cam.gx) - ccx * CHUNK)] > 0 : false;
  if (onWater && water && water.d < 60) return city ? `${water.name}, ${city.name}` : water.name;
  if (local && city && local.name !== city.name) return `${local.name}, ${city.name}`;
  return city?.name ?? local?.name ?? water?.name ?? '…';
}

const compass = (deg: number) => ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round((((deg % 360) + 360) % 360) / 45) % 8];

// ---------- Main loop ----------
const KEY_SPEED = 20; // cells per second
let flashUntil = 0;
/** A short message in the header (e.g. a catch), gone after a few seconds. */
function flash(text: string) {
  header.setStatus(text);
  flashUntil = performance.now() + 3000;
}
let last = performance.now();
let lastWantKey = '';
let lastHeader = 0;
let lastUrl = '';
const stats = { missing: 0, drawMs: 0, updateMs: 0 };

function aliveOptions(wind: Wind): AliveOptions | null {
  if (!v.animate) return null;
  return { waves: v.waves as boolean, tide: v.tide as boolean, sway: v.sway as boolean, wind };
}

function frame(now: number) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const vp = viewport();

  // Keyboard movement.
  const kx = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
  const ky = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
  if (kx || ky) cam.pan(-kx * KEY_SPEED * dt * cam.px, -ky * KEY_SPEED * dt * cam.px);
  // When zooming stops, ease to a crisp level so emojis are drawn at their natural size.
  if (now - lastWheel > 220) cam.settle(dt, vp, wheelAt.x || vp.x + vp.w / 2, wheelAt.y || vp.y + vp.h / 2);

  // Ask for chunks and landmark regions when the set of chunks in view changes.
  const wanted = cam.chunks(vp, 1);
  const wantKey = `${cam.Z}:${Math.floor(cam.gx / CHUNK)}:${Math.floor(cam.gy / CHUNK)}:${wanted.length}`;
  if (wantKey !== lastWantKey) {
    lastWantKey = wantKey;
    // Visible + 1 ring are needed now; the outer prefetch ring makes panning feel instant.
    // POIs (heavy z14 tiles) only for chunks on screen.
    const onScreen = new Set(cam.chunks(vp, 0).map((c) => `${c.cx},${c.cy}`));
    store.want(cam.chunks(vp, v.prefetch as number).map((c) => ({ Z: cam.Z, cx: c.cx, cy: c.cy, prio: c.dist, places: onScreen.has(`${c.cx},${c.cy}`) })));
    const regions = new Map<string, { rx: number; ry: number; prio: number }>();
    for (const c of cam.chunks(vp, 0)) {
      const rx = Math.floor((c.cx * CHUNK) / REGION), ry = Math.floor((c.cy * CHUNK) / REGION);
      const k = `${rx},${ry}`;
      if (!regions.has(k) || regions.get(k)!.prio > c.dist) regions.set(k, { rx, ry, prio: c.dist });
    }
    landmarks.want(cam.Z, [...regions.values()]);
  }
  // Weather, season and day/night → nature on the ground, which species are out, sky effects.
  const [clon] = cam.lonLat();
  const sk = skyNow(clon);
  const season = v.season === 'auto' ? null : (v.season as Season);
  const christmas = v.christmas === 'on' || (v.christmas === 'auto' && isChristmasTime());
  view.setNature({ season, snow: sk.snow, frozen: sk.frozen, christmas, cold: sk.snow || sk.sky.sky === 'snow' || (sk.temp !== null && sk.temp < 0) });
  const ek = `${season}:${sk.temp}:${sk.frozen}`;
  world.env = { season, temp: sk.temp, frozen: sk.frozen > 0, night: sk.sky.night };
  if (ek !== envKey) { envKey = ek; world.reset(); }
  world.sync(wanted);

  const tU = performance.now();
  const alive = aliveOptions(sk.sky.wind);
  let sprites = alive ? world.sprites() : [];
  if (alive) {
    world.update(dt, alive.wind);
    updateCursor(); // animals move under a still mouse too
    const r = cam.cellRange(vp);
    fx.clouds = v.clouds as boolean;
    fx.wind = v.windDashes as boolean;
    // Leaves blow off leafy trees: 🍂 mixed in during autumn, none on bare or snowy trees.
    const ss = season ?? seasonAt(cam.lonLat()[1]);
    fx.leaves = sk.snow || ss === 'winter' ? [] : ss === 'autumn' ? ['🍂', '🍃', '🍂'] : ['🍃'];
    fx.update(dt, sk.sky, r.c0, r.r0, r.c1, r.r1);
    sprites = sprites.concat(fx.sprites(sk.sky.wind));
  }
  const tD = performance.now();
  const missing = view.draw(cam, vp, chunkAt, landmarks, now / 1000, alive, sprites, alive ? fx.overlay(sk.sky) : sk.sky.night ? 'rgba(18,28,70,0.22)' : null);
  stats.updateMs = stats.updateMs * 0.9 + (tD - tU) * 0.1;
  stats.drawMs = stats.drawMs * 0.9 + (performance.now() - tD) * 0.1;

  if (now - lastHeader > 250) {
    lastHeader = now;
    const [lon, lat] = cam.lonLat();
    header.setPlace(placeName());
    header.setCoords(lat, lon, cellMetersAt(cam.Z, cam.gy));
    if (v.weather === 'live' || v.temp === 'live') refreshWeather(lat, lon);
    {
      const e = SKY_EMOJI[sk.sky.sky][sk.sky.night ? 1 : 0];
      const t = sk.temp === null ? '' : ` ${Math.round(sk.temp)}°C`;
      const src = sk.manual.length ? ` (set: ${sk.manual.join(', ')})` : live ? '' : ' (loading weather)';
      const ice = sk.frozen >= 2 ? ' · 🧊 lakes frozen' : sk.frozen === 1 ? ' · 🧊 lakes freezing at the edges' : '';
      header.setWeather(`${e}${t} · ${sk.sky.wind.speed.toFixed(0)} m/s from ${compass(sk.sky.wind.fromDeg)}${ice}${src}`);
    }
    stats.missing = missing;
    // The header only says "loading…"; details are in the Settings panel.
    if (now > flashUntil) header.setStatus(missing ? 'loading…' : '');
    const detail = [
      missing ? `loading ${missing} chunk${missing === 1 ? '' : 's'}` : '',
      store.loadingPlaces ? `adding places (${store.loadingPlaces})` : '',
      landmarks.lastError ? `landmarks: ${landmarks.lastError}` : '',
    ].filter(Boolean).join(' · ');
    if (ui.status.textContent !== detail) ui.status.textContent = detail;
    const url = `?lat=${lat.toFixed(5)}&lon=${lon.toFixed(5)}&z=${cam.Z}`;
    if (url !== lastUrl) {
      lastUrl = url;
      const rest = new URLSearchParams(location.search);
      ['lat', 'lon', 'z'].forEach((k) => rest.delete(k));
      history.replaceState(null, '', url + (rest.toString() ? '&' + rest : ''));
    }
  }
  requestAnimationFrame(frame);
}

store.onChunk = () => { lastWantKey = ''; }; // queue the POI pass for chunks that just arrived
// Credits live at the bottom of the Settings panel.
panelEl.append(document.getElementById('credits')!);
if (params.has('atlas')) openAtlas();
spritesReady.then(() => requestAnimationFrame(frame));
(window as any).emojimap = { cam, store, world, landmarks, view, stats };
