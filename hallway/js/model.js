// Turns a flat list of entities plus the saved room plan into the home the three designs draw.

import { FLOORS, floorOf, roomIn } from './plan.js';

export const ZONES = [
  ['ground', 'Ground floor'], ['up', 'Upper floor'], ['small', 'Small house'], ['small2', 'Small house 2'], ['spa', 'Hot tub & sauna'], ['out', 'Outdoors'],
];
export const HOUSES = [['main', 'Main house'], ['small', 'Small house'], ['small2', 'Small house 2'], ['spa', 'Hot tub']];
export const ROLES = [
  ['eco', 'Eco mode, main house'], ['boostMain', 'Extra heating, main house'],
  ['boostSmall', 'Heating, small house'], ['boostSmall2', 'Heating, small house 2'],
  ['tempMain', 'Temperature, main house'], ['tempSmall', 'Temperature, small house'], ['tempSmall2', 'Temperature, small house 2'],
  ['tubHeat', 'Hot tub heating'], ['tubTemp', 'Hot tub temperature'], ['sauna', 'Sauna heater (only shown, never switched)'],
  ['outdoor', 'Outdoor temperature'], ['power', 'Electricity use now'],
  ['music', 'Music'], ['energyToday', 'Electricity use today'], ['price', 'Electricity price'],
];

const domain = (e) => e.id.split('.')[0];
const unit = (e) => e.a.unit_of_measurement || '';
const isNumber = (e) => ['number', 'input_number'].includes(domain(e));
const isThermostat = (e) => ['climate', 'water_heater'].includes(domain(e));
/** Anything a dial can turn: a thermostat, a target temperature, or a heat pump's curve offset. */
export const isHeater = (e) => isThermostat(e) || isNumber(e);
/** A number that can go below zero and is not in degrees moves the heat pump's curve in steps. */
const isOffset = (e) => isNumber(e) && !unit(e).includes('°') && e.a.min < 0;
const isSelect = (e) => ['select', 'input_select'].includes(domain(e));
const isSwitch = (e) => ['switch', 'input_boolean'].includes(domain(e));
const HEATS = /heat|värm|manual|boost|^on$|^på$/i;
const isTemp = (e) => e.a.device_class === 'temperature';
const canBoost = (e) => (e.a.preset_modes || []).includes('boost');

/** Which entities can fill a role; used for the menus and for guessing. */
export const fits = {
  eco: isSwitch,
  music: (e) => domain(e) === 'media_player',
  boostMain: (e) => isSwitch(e) || isSelect(e) || canBoost(e),
  boostSmall: (e) => isSwitch(e) || isSelect(e) || canBoost(e),
  boostSmall2: (e) => isSwitch(e) || isSelect(e) || canBoost(e),
  tempMain: isTemp, tempSmall: isTemp, tempSmall2: isTemp, tubTemp: isTemp,
  tubHeat: (e) => isSwitch(e) || isSelect(e) || isThermostat(e),
  sauna: (e) => isSwitch(e) || isThermostat(e) || e.a.device_class === 'power',
  outdoor: (e) => isTemp(e) || domain(e) === 'weather',
  power: (e) => e.a.device_class === 'power',
  energyToday: (e) => e.a.device_class === 'energy',
  price: (e) => /\/kwh/i.test(unit(e)),
};

const SPA = /hot.?tub|\btub\b|\bspa\b|sauna|bastu|badtunna|jacuzzi/;
const SMALL = /small.?house|guest|cottage|annex|gäst|lillstuga|attefall|friggebod|lilla.?huset/;
const SMALL2 = /(small.?house|guest.?house|cottage|annex|gäststuga|lillstuga|attefall\w*|friggebod|lilla.?huset) ?(2|b)\b/;
const UP = /upper|upstairs|övervåning|övre|second floor|(floor|våning|plan).?2/;
const GROUND = /ground|downstairs|botten|nedre|entréplan|(floor|våning|plan).?1/;
const SAUNA = /sauna|bastu/;
/** Things worth a line at the top of the panel, and the ones shown without being asked for. */
const URGENT = ['moisture', 'smoke', 'carbon_monoxide', 'gas'];
export const isAlert = (e) => domain(e) === 'binary_sensor' && [...URGENT, 'cold', 'heat', 'problem', 'safety', 'battery'].includes(e.a.device_class);
const OUT = /outdoor|outside|utomhus|\bute\b|facade|fasad|parking|parkering|garden|trädgård|garage|carport|driveway|uppfart/;
const words = (e) => `${e.floor} ${e.area} ${e.name} ${e.id.split('.')[1].replaceAll('_', ' ')}`.toLowerCase();

function zoneOf(e) {
  const w = words(e);
  return SPA.test(w) ? 'spa' : SMALL2.test(w) ? 'small2' : SMALL.test(w) ? 'small' : OUT.test(w) ? 'out' : UP.test(w) ? 'up' : GROUND.test(w) ? 'ground' : floorOf(w) || 'ground';
}

/** A light's place is saved as 'zone' or 'zone/room'. */
const place = (zone, e) => [zone, roomIn(zone, words(e))].filter(Boolean).join('/');
export const PLACES = ZONES.flatMap(([z, name]) => {
  const rooms = Object.entries(FLOORS[z].rooms);
  return rooms.length ? rooms.map(([r, [label]]) => [`${z}/${r}`, `${name}: ${label.toLowerCase()}`]) : [[z, name]];
});
export const placeOf = (saved, e) => {
  if (!saved || saved === 'hide') return saved;
  const [zone, room] = saved.split('/');
  return FLOORS[zone]?.rooms[room] ? saved : place(zone, e);
};

/** 'Kitchen ceiling 1' in the group Kitchen is just 'Ceiling 1' in a list that names the group anyway. */
function shortName(name, group) {
  const rest = group && name.toLowerCase().startsWith(`${group.toLowerCase()} `) ? name.slice(group.length).trim() : '';
  return rest && !/^\d+$/.test(rest) ? rest[0].toUpperCase() + rest.slice(1) : name;
}

/** Hue rooms and zones, and light groups made in Home Assistant. */
export const isGroup = (e) => Boolean(e.a.is_hue_group || (domain(e) === 'light' && e.a.entity_id?.length));

/** First guess at the plan. Everything here can be corrected in Rooms and sensors. */
export function guess(entities) {
  const plan = { lights: {}, heaters: {}, roles: {}, alerts: {}, names: {} };
  const lights = entities.filter((e) => domain(e) === 'light');
  for (const e of lights.filter((x) => !isGroup(x))) plan.lights[e.id] = place(zoneOf(e), e);
  // Rooms are shown; Hue zones cut across them, so they are left out when there are rooms.
  // Small groups first, so that one with nothing new to add, such as a whole floor, is left out too.
  const size = (e) => e.a.entity_id?.length || 0;
  const groups = lights.filter(isGroup).sort((a, b) => size(a) - size(b));
  const taken = new Set();
  for (const e of lights.filter(isGroup)) plan.lights[e.id] = 'hide'; // keeps the order Home Assistant has them in
  const rooms = groups.some((e) => e.a.hue_type !== 'zone');
  for (const e of groups) {
    const lamps = e.a.entity_id || [];
    const nothingNew = lamps.length > 0 && lamps.every((id) => taken.has(id));
    plan.lights[e.id] = nothingNew || (rooms && e.a.hue_type === 'zone') ? 'hide' : place(zoneOf(e), e);
    if (plan.lights[e.id] !== 'hide') {
      for (const id of lamps) {
        if (id in plan.lights && !taken.has(id)) plan.lights[id] = plan.lights[e.id];
        taken.add(id);
      }
    }
  }
  for (const e of entities.filter(isHeater)) {
    // Which number is the right one is for the owner to say, and a sauna is never the hot tub.
    const z = zoneOf(e);
    plan.heaters[e.id] = isNumber(e) || z === 'out' || SAUNA.test(words(e)) ? 'hide' : z === 'ground' || z === 'up' ? 'main' : z;
  }
  for (const e of entities.filter(isAlert)) plan.alerts[e.id] = URGENT.includes(e.a.device_class) ? 'show' : 'hide';
  const pick = (role, test) => {
    const hit = entities.find((e) => fits[role](e) && test(e, words(e)));
    if (hit) plan.roles[role] = hit.id;
  };
  const extra = /boost|extra|tillskott|elpatron|heater|element/;
  pick('boostSmall', (e, w) => zoneOf(e) === 'small' && extra.test(w));
  pick('boostSmall2', (e, w) => zoneOf(e) === 'small2' && extra.test(w));
  pick('boostMain', (e, w) => !['small', 'small2', 'spa', 'out'].includes(zoneOf(e)) && extra.test(w));
  pick('tubHeat', (e, w) => (isThermostat(e) || (isSelect(e) && e.a.options?.some((o) => HEATS.test(o)))) && SPA.test(w) && !/sauna|bastu/.test(w));
  if (!plan.roles.tubHeat) pick('tubHeat', (e, w) => isSwitch(e) && SPA.test(w) && !/sauna|bastu|light|lamp|pump|jet|bubb/.test(w));
  pick('tubTemp', (e, w) => SPA.test(w) && !/sauna|bastu/.test(w));
  pick('eco', (e, w) => /\beco\b|ekonomi|economi|economy|sparläge/.test(w));
  pick('music', (e, w) => /sonos|speaker|högtalare/.test(w));
  pick('sauna', (e, w) => SAUNA.test(w) && !/light|lamp|fan|fläkt/.test(w));
  pick('outdoor', (e, w) => /outdoor|outside|utomhus|\bute\b/.test(w));
  if (!plan.roles.outdoor) pick('outdoor', (e) => domain(e) === 'weather');
  const inside = (house) => (e, w) => zoneOf(e) === house && !/fridge|freezer|kyl|frys|water|vatten|flow|return|cpu/.test(w);
  pick('tempSmall', inside('small'));
  pick('tempSmall2', inside('small2'));
  if (!Object.values(plan.heaters).includes('main')) pick('tempMain', (e, w) => /indoor|inomhus|living|vardagsrum|main house/.test(w) && !/outdoor|outside|utomhus/.test(w));
  pick('power', (e, w) => /total|home|house|grid|meter|tibber|\bp1\b|hus/.test(w) && !SPA.test(w) && !SMALL.test(w));
  pick('energyToday', (e, w) => /today|daily|idag|dygn/.test(w));
  pick('price', (e) => Boolean(e.a.prices));
  if (!plan.roles.price) pick('price', () => true);
  return plan;
}

/**
 * Settings given in Home Assistant's own configuration. A section that is there replaces the guess
 * for that section, so what it leaves out is not shown. Lights are the exception: only groups can be
 * left out. A lamp follows its group, and one that is in no group and not mentioned is still shown.
 */
export function configured(entities, config = {}) {
  const plan = guess(entities);
  for (const k of ['lights', 'heaters', 'roles', 'alerts', 'names', 'radio']) if (config[k]) plan[k] = { ...config[k] };
  plan.spotify = config.spotify || ''; // what to start when changing from radio to Spotify
  plan.normal = config.normal ?? 0; // the offset that counts as normal heat
  if (config.lights) {
    for (const e of entities.filter(isGroup)) {
      const at = plan.lights[e.id];
      if (at && at !== 'hide') for (const id of (e.a.entity_id || [])) plan.lights[id] ??= at;
    }
    for (const e of entities) if (domain(e) === 'light' && !isGroup(e)) plan.lights[e.id] ??= place(zoneOf(e), e);
  }
  return plan;
}

export function wanted(plan) {
  const shown = (o) => Object.keys(o).filter((id) => o[id] !== 'hide');
  return [...new Set([...shown(plan.lights), ...shown(plan.heaters), ...shown(plan.alerts || {}), ...Object.values(plan.roles).filter(Boolean)])];
}

const num = (x) => { const n = parseFloat(x); return Number.isFinite(n) ? n : null; };
/** What a dial reads and may set, whichever kind of entity is behind it. */
const aim = (e) => (isNumber(e)
  ? { value: num(e.state), min: e.a.min, max: e.a.max, step: e.a.step || 0.5 }
  : { value: num(e.a.temperature), min: e.a.min_temp, max: e.a.max_temp, step: e.a.target_temp_step || 0.5 });
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const snap = (v, step) => Math.round(Math.round(v / step) * step * 100) / 100;
export const HOUR = 36e5;
export const TUB_KW = 3; // what the hot tub draws while heating
const COLOUR = ['hs', 'xy', 'rgb', 'rgbw', 'rgbww'];

/** The colour a light has: {k} for a white in kelvin, {h, s} for a real colour, null if unknown. */
function tintOf(e) {
  if (COLOUR.includes(e.a.color_mode) && e.a.hs_color) return { h: e.a.hs_color[0], s: e.a.hs_color[1] };
  return e.a.color_temp_kelvin ? { k: e.a.color_temp_kelvin } : null;
}
export const sameTint = (a, b) => Boolean(a && b && (a.k ? b.k && Math.abs(a.k - b.k) < 80 : b.h != null && Math.abs(a.h - b.h) < 5 && Math.abs(a.s - b.s) < 5));

/** What the heating is doing about the difference between the room and the dial. */
function status(now, d, on) {
  if (!d) return '';
  const to = `${String(d.value)}°`;
  if (d.offset) {
    const by = snap(d.value - d.normal, d.step), n = Math.abs(by);
    return n ? `${n} ${n === 1 ? 'step' : 'steps'} ${by > 0 ? 'warmer' : 'cooler'}` : 'normal heat';
  }
  if (!on) return `set to ${to}, heating off`;
  if (now == null) return `set to ${to}`;
  return d.value > now + 0.05 ? `heating to ${to}` : d.value < now - 0.05 ? `lowering to ${to}` : `holding ${to}`;
}
export const hourOf = (t) => Math.floor(t / HOUR) * HOUR;

/** Average price per hour, whether the source is hourly or quarterly. */
export function hourlyPrices(e) {
  if (!e?.a.prices) return new Map();
  const [first, second, values] = e.a.prices;
  const ms = (s) => new Date(String(s).replace(' ', 'T')).getTime();
  const t0 = ms(first), step = ms(second) - t0;
  const sums = new Map();
  if (!(step > 0)) return sums;
  values.forEach((v, i) => {
    if (v == null) return;
    const h = hourOf(t0 + i * step);
    const s = sums.get(h) || [0, 0];
    sums.set(h, [s[0] + Number(v), s[1] + 1]);
  });
  return new Map([...sums].map(([h, [sum, n]]) => [h, sum / n]));
}

/**
 * @param pending what has been asked for but not confirmed yet, so the panel answers at once
 * @param tuner   {view: 'radio' or 'record' if chosen, last: the station last tuned to}
 * @param open    zones showing their single lights instead of groups
 * @param log     hourly {w: [sum, count], p: price} kept by the panel itself
 */
export function build(entities, plan, pending = new Map(), log = {}, now = Date.now(), open = new Set(), tuner = {}) {
  const by = new Map(entities.map((e) => [e.id, e]));
  const role = (r) => by.get(plan.roles[r]);
  const ask = (key, real) => (pending.has(key) ? pending.get(key).value : real);
  const gone = (e) => !e || ['unavailable', 'unknown'].includes(e.state);

  const covered = new Map(entities.filter((e) => isGroup(e) && (plan.lights[e.id] || 'hide') !== 'hide').flatMap((e) => (e.a.entity_id || []).map((lid) => [lid, e.name])));
  const called = (id, name) => plan.names?.[id] || name;
  const zones = ZONES.map(([id, given]) => {
    const name = called(id, given);
    const all = Object.entries(plan.lights).filter(([lid, z]) => z.split('/')[0] === id && by.has(lid)).map(([lid, z]) => {
      const e = by.get(lid);
      const modes = e.a.supported_color_modes;
      const real = e.state !== 'on' ? 0 : e.a.brightness == null ? 100 : Math.max(1, Math.round(e.a.brightness / 2.55));
      const pct = ask(`light:${lid}`, real);
      return { id: lid, group: isGroup(e), room: placeOf(z, e).split('/')[1] || '', key: `light:${lid}`, name: e.name, real, pct, on: pct > 0, gone: gone(e), dims: !modes || modes.some((m) => m !== 'onoff'),
        realTint: tintOf(e), tint: ask(`tint:${lid}`, tintOf(e)),
        warm: Boolean(modes?.includes('color_temp')), colour: Boolean(modes?.some((m) => COLOUR.includes(m))),
        kelvin: [e.a.min_color_temp_kelvin || 2000, e.a.max_color_temp_kelvin || 6500] };
    });
    // `lights` are the groups, plus any light that is in none. `singles` are the lamps themselves.
    const singles = all.filter((l) => !l.group).map((l) => {
      const within = covered.get(l.id) || '';
      return { ...l, within, short: shortName(l.name, within) };
    }).sort((a, b) => `${a.within || a.name} ${a.short}`.localeCompare(`${b.within || b.name} ${b.short}`, 'sv', { numeric: true }));
    return { id, name, lights: [...all.filter((l) => l.group), ...all.filter((l) => !l.group && !covered.has(l.id))], singles, more: singles.some((l) => covered.has(l.id)), open: open.has(id) };
  });

  const toggle = (r) => {
    const e = role(r);
    if (!e) return null;
    if (isSelect(e)) {
      const mode = ask(r, e.state);
      const label = (o) => (o[0] || '').toUpperCase() + o.slice(1).replaceAll('_', ' ');
      return { key: r, id: e.id, entity: e, real: e.state, on: HEATS.test(mode), gone: gone(e), modes: (e.a.options || []).map((o) => ({ value: o, label: label(o), on: o === mode, heats: HEATS.test(o) })) };
    }
    const real = r !== 'tubHeat' && canBoost(e) ? e.a.preset_mode === 'boost' : !['off', 'unavailable', 'unknown'].includes(e.state);
    return { key: r, id: e.id, entity: e, real, on: Boolean(ask(r, real)), gone: gone(e) };
  };

  const dial = (key, heaters, lo, hi) => {
    const live = heaters.filter((e) => !gone(e) && aim(e).value != null);
    const degrees = live.filter((e) => !isOffset(e));
    const offset = !degrees.length;
    const set = offset ? live.slice(0, 1) : degrees;
    if (!set.length) return null;
    const normal = offset ? num(plan.normal) ?? 0 : 0;
    if (offset) [lo, hi] = [normal - 5, normal + 5]; // further than this is for the heat pump's own menu
    const aims = set.map(aim);
    const step = Math.max(offset ? 0 : 0.5, ...aims.map((a) => a.step));
    const real = snap(aims.reduce((s, a) => s + a.value, 0) / set.length, step);
    const min = Math.min(real, Math.max(lo, ...aims.map((a) => a.min ?? lo)));
    const max = Math.max(real, Math.min(hi, ...aims.map((a) => a.max ?? hi)));
    return { key, offset, normal, unit: offset ? 'steps' : 'degrees', min, max, step, real, value: clamp(ask(key, real), min, max), turning: pending.has(key), heaters: set };
  };

  const houses = HOUSES.slice(0, 3).map(([id, given]) => {
    const end = id[0].toUpperCase() + id.slice(1); // tempMain, boostSmall2 …
    const heaters = Object.entries(plan.heaters).filter(([, h]) => h === id).map(([hid]) => by.get(hid)).filter(Boolean);
    const sensed = heaters.map((e) => num(e.a.current_temperature)).filter((t) => t != null);
    const temp = num(role(`temp${end}`)?.state) ?? (sensed.length ? sensed.reduce((a, b) => a + b) / sensed.length : null);
    const d = dial(`house:${id}`, heaters, id === 'main' ? 14 : 5, 26);
    const boost = toggle(`boost${end}`);
    return {
      id, name: called(id, given), now: temp, dial: d, boost,
      // A small house with nothing working in it is left out.
      shown: id === 'main' || temp != null || Boolean(d) || Boolean(boost && !boost.gone) || zones.some((z) => z.id === id && z.lights.length > 0),
      status: status(temp, d, heaters.some((e) => e.state !== 'off')) || (temp == null ? '' : 'now'),
    };
  });

  const tubHeat = toggle('tubHeat');
  const tubHeater = [tubHeat?.entity, ...Object.keys(plan.heaters).filter((id) => plan.heaters[id] === 'spa').map((id) => by.get(id))]
    .find((e) => e && isHeater(e));
  const tubNow = num(role('tubTemp')?.state) ?? num(tubHeater?.a.current_temperature) ?? num(Object.keys(plan.heaters).filter((id) => plan.heaters[id] === 'spa').map((id) => by.get(id)?.a.current_temperature).find((t) => t != null));
  const tubDial = tubHeater ? dial('tub', [tubHeater], 20, 45) : null;
  const tub = { name: called('tub', 'Hot tub'), now: tubNow, heat: tubHeat, dial: tubDial, status: status(tubNow, tubDial, tubHeat ? tubHeat.on : true) || (tubNow == null ? '' : 'now') };

  const power = role('power');
  const watts = num(power?.state) == null ? null : num(power.state) * (/^kw$/i.test(unit(power)) ? 1000 : 1);
  const energy = role('energyToday');
  const kwh = num(energy?.state) == null ? null : num(energy.state) / (/^wh$/i.test(unit(energy)) ? 1000 : 1);
  const priced = role('price');
  const forecast = hourlyPrices(priced);
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  const hours = Array.from({ length: 24 }, (_, i) => {
    const t = hourOf(new Date(midnight).setHours(i));
    const l = log[t];
    return { hour: i, price: forecast.get(t) ?? l?.p ?? null, use: l?.w ? l.w[0] / l.w[1] / 1000 : null };
  });

  const player = role('music');
  const music = gone(player) ? null : {
    entity: player, id: player.id, name: called('music', player.name),
    title: player.a.media_title || '', artist: player.a.media_artist || '', album: player.a.media_album_name || '',
    // Only pictures Home Assistant serves itself; the page may not fetch from anywhere else.
    art: /^\/(?!\/)/.test(player.a.entity_picture || '') ? player.a.entity_picture : '',
    through: through(player, now),
    real: player.state === 'playing', playing: ask('music', player.state === 'playing'),
    realVolume: Math.round((player.a.volume_level ?? 0) * 100), volume: ask('volume', Math.round((player.a.volume_level ?? 0) * 100)),
    turning: pending.has('volume'),
  };
  if (music) {
    // Stations are names with something the speaker can play. A stream has no length, a song has.
    const live = !(player.a.media_duration > 0) && ['playing', 'paused', 'buffering'].includes(player.state);
    const says = `${player.a.media_channel || ''} ${player.a.source || ''} ${player.a.media_title || ''}`.toLowerCase();
    music.stations = Object.entries(plan.radio || {}).map(([name, media]) => ({ name, media: String(media) }));
    const known = music.stations.findIndex((s) => says.includes(s.name.toLowerCase()));
    const last = music.stations.findIndex((s) => s.name === tuner.last);
    music.spotify = plan.spotify || '';
    music.loaded = player.a.media_duration > 0; // there is a song to go on with
    music.live = live && music.stations.length > 0;
    music.station = ask('station', Math.max(0, known >= 0 && live ? known : last));
    music.radio = music.stations.length > 0 && (tuner.view ? tuner.view === 'radio' : live);
  }
  const outdoor = role('outdoor');
  const sauna = role('sauna');
  const hot = sauna && !gone(sauna) && (num(sauna.state) == null ? sauna.state !== 'off' : num(sauna.state) * (/^kw$/i.test(unit(sauna)) ? 1000 : 1) > 100);
  const notes = Object.entries(plan.alerts || {}).filter(([id, as]) => as !== 'hide' && by.get(id)?.state === 'on')
    .map(([id, as]) => (as === 'show' ? by.get(id).name : as));
  if (hot) notes.push('Sauna is on');
  return {
    now, zones, houses, tub, notes, music, eco: toggle('eco'),
    anyLight: zones.some((z) => z.lights.some((l) => l.on)),
    outdoor: outdoor ? num(domain(outdoor) === 'weather' ? outdoor.a.temperature : outdoor.state) : null,
    energy: {
      watts, kwh, hours, hour: new Date(now).getHours(),
      price: num(priced?.state),
      unit: unit(priced || { a: {} }).replace('SEK', 'kr'),
      cheapest: cheapest(forecast, now),
    },
  };
}

/** The cheapest three hours in a row still to come, if prices are known that far. */
export function cheapest(prices, now) {
  let best = null;
  for (const t of prices.keys()) {
    if (t < hourOf(now)) continue;
    const run = [0, 1, 2].map((i) => prices.get(t + i * HOUR));
    if (run.some((p) => p == null)) continue;
    const sum = run[0] + run[1] + run[2];
    if (!best || sum < best.sum) best = { sum, from: t };
  }
  return best && { from: best.from, to: best.from + 3 * HOUR };
}

/** How far into the song it is, 0 to 1, or null. Home Assistant tells the position only now and then. */
function through(e, now) {
  const { media_duration: length, media_position: at, media_position_updated_at: since } = e.a;
  if (!(length > 0) || at == null) return null;
  const more = e.state === 'playing' && since ? (now - new Date(since)) / 1000 : 0;
  return clamp((at + Math.max(0, more)) / length, 0, 1);
}

/** What to send when a dial moves. Several thermostats in one house keep their differences. */
export function shift(dial, value) {
  const delta = value - dial.real;
  return dial.heaters.map((e) => {
    const a = aim(e);
    const to = clamp(snap(a.value + delta, a.step), a.min ?? -50, a.max ?? 100);
    return isNumber(e)
      ? { action: `${domain(e)}.set_value`, id: e.id, data: { value: to } }
      : { action: `${domain(e)}.set_temperature`, id: e.id, data: { temperature: to } };
  });
}

/** Plays a Sonos favourite (FV:2/31), a Radio Browser station, a Spotify link or the address of a stream. */
export const playMedia = (m, media) => ({
  action: 'media_player.play_media', id: m.id,
  data: { media_content_type: media.startsWith('FV:') ? 'favorite_item_id' : 'music', media_content_id: media },
});
export const tune = (m, i) => playMedia(m, m.stations[i].media);

export function switchCommand(t, on) {
  const e = t.entity;
  if (isSelect(e)) return { action: `${domain(e)}.select_option`, id: e.id, data: { option: on } };
  if (t.key !== 'tubHeat' && canBoost(e)) {
    const rest = e.a.preset_modes.includes('none') ? 'none' : e.a.preset_modes.find((p) => p !== 'boost');
    return { action: 'climate.set_preset_mode', id: e.id, data: { preset_mode: on ? 'boost' : rest } };
  }
  if (domain(e) === 'climate') {
    const modes = (e.a.hvac_modes || ['heat']).filter((m) => m !== 'off');
    return { action: 'climate.set_hvac_mode', id: e.id, data: { hvac_mode: !on ? 'off' : modes.includes('heat') ? 'heat' : modes[0] } };
  }
  return { action: `${domain(e)}.turn_${on ? 'on' : 'off'}`, id: e.id, data: {} };
}
