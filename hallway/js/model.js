// Turns a flat list of entities plus the saved room plan into the home the three designs draw.

import { FLOORS, floorOf, roomIn } from './plan.js';

export const ZONES = [
  ['ground', 'Ground floor'], ['up', 'Upper floor'], ['small', 'Small house'], ['spa', 'Hot tub & sauna'],
];
export const HOUSES = [['main', 'Main house'], ['small', 'Small house'], ['spa', 'Hot tub']];
export const ROLES = [
  ['boostMain', 'Extra heating, main house'], ['boostSmall', 'Extra heating, small house'],
  ['tempMain', 'Temperature, main house'], ['tempSmall', 'Temperature, small house'],
  ['tubHeat', 'Hot tub heating'], ['tubTemp', 'Hot tub temperature'],
  ['outdoor', 'Outdoor temperature'], ['power', 'Electricity use now'],
  ['energyToday', 'Electricity use today'], ['price', 'Electricity price'],
];

const domain = (e) => e.id.split('.')[0];
const unit = (e) => e.a.unit_of_measurement || '';
const isHeater = (e) => ['climate', 'water_heater'].includes(domain(e));
const isSwitch = (e) => ['switch', 'input_boolean'].includes(domain(e));
const isTemp = (e) => e.a.device_class === 'temperature';
const canBoost = (e) => (e.a.preset_modes || []).includes('boost');

/** Which entities can fill a role; used for the menus and for guessing. */
export const fits = {
  boostMain: (e) => isSwitch(e) || canBoost(e),
  boostSmall: (e) => isSwitch(e) || canBoost(e),
  tempMain: isTemp, tempSmall: isTemp, tubTemp: isTemp,
  tubHeat: (e) => isSwitch(e) || isHeater(e),
  outdoor: (e) => isTemp(e) || domain(e) === 'weather',
  power: (e) => e.a.device_class === 'power',
  energyToday: (e) => e.a.device_class === 'energy',
  price: (e) => /\/kwh/i.test(unit(e)),
};

const SPA = /hot.?tub|\btub\b|\bspa\b|sauna|bastu|badtunna|jacuzzi/;
const SMALL = /small.?house|guest|cottage|annex|gäst|lillstuga|attefall|friggebod|lilla.?huset/;
const UP = /upper|upstairs|övervåning|övre|second floor|(floor|våning|plan).?2/;
const GROUND = /ground|downstairs|botten|nedre|entréplan|(floor|våning|plan).?1/;
const words = (e) => `${e.floor} ${e.area} ${e.name} ${e.id.split('.')[1].replaceAll('_', ' ')}`.toLowerCase();

function zoneOf(e) {
  const w = words(e);
  return SPA.test(w) ? 'spa' : SMALL.test(w) ? 'small' : UP.test(w) ? 'up' : GROUND.test(w) ? 'ground' : floorOf(w) || 'ground';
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
  const plan = { lights: {}, heaters: {}, roles: {} };
  const lights = entities.filter((e) => domain(e) === 'light');
  for (const e of lights.filter((x) => !isGroup(x))) plan.lights[e.id] = place(zoneOf(e), e);
  // Rooms are shown; Hue zones cut across them, so they are left out when there are rooms.
  const groups = lights.filter(isGroup);
  const rooms = groups.some((e) => e.a.hue_type !== 'zone');
  for (const e of groups) {
    plan.lights[e.id] = rooms && e.a.hue_type === 'zone' ? 'hide' : place(zoneOf(e), e);
    if (plan.lights[e.id] !== 'hide') for (const id of e.a.entity_id || []) if (id in plan.lights) plan.lights[id] = plan.lights[e.id];
  }
  for (const e of entities.filter(isHeater)) {
    const z = zoneOf(e);
    plan.heaters[e.id] = z === 'spa' || z === 'small' ? z : 'main';
  }
  const pick = (role, test) => {
    const hit = entities.find((e) => fits[role](e) && test(e, words(e)));
    if (hit) plan.roles[role] = hit.id;
  };
  const extra = /boost|extra|tillskott|elpatron|heater|element/;
  pick('boostSmall', (e, w) => zoneOf(e) === 'small' && extra.test(w));
  pick('boostMain', (e, w) => !['small', 'spa'].includes(zoneOf(e)) && extra.test(w));
  pick('tubHeat', (e, w) => isHeater(e) && SPA.test(w) && !/sauna|bastu/.test(w));
  if (!plan.roles.tubHeat) pick('tubHeat', (e, w) => isSwitch(e) && SPA.test(w) && !/sauna|bastu|light|lamp|pump|jet|bubb/.test(w));
  pick('tubTemp', (e, w) => SPA.test(w) && !/sauna|bastu/.test(w));
  pick('outdoor', (e, w) => /outdoor|outside|utomhus|\bute\b/.test(w));
  if (!plan.roles.outdoor) pick('outdoor', (e) => domain(e) === 'weather');
  pick('power', (e, w) => /total|home|house|grid|meter|tibber|\bp1\b|hus/.test(w) && !SPA.test(w) && !SMALL.test(w));
  pick('energyToday', (e, w) => /today|daily|idag|dygn/.test(w));
  pick('price', (e) => Boolean(e.a.prices));
  if (!plan.roles.price) pick('price', () => true);
  return plan;
}

export function wanted(plan) {
  const shown = (o) => Object.keys(o).filter((id) => o[id] !== 'hide');
  return [...new Set([...shown(plan.lights), ...shown(plan.heaters), ...Object.values(plan.roles).filter(Boolean)])];
}

const num = (x) => { const n = parseFloat(x); return Number.isFinite(n) ? n : null; };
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
 * @param open    zones showing their single lights instead of groups
 * @param log     hourly {w: [sum, count], p: price} kept by the panel itself
 */
export function build(entities, plan, pending = new Map(), log = {}, now = Date.now(), open = new Set()) {
  const by = new Map(entities.map((e) => [e.id, e]));
  const role = (r) => by.get(plan.roles[r]);
  const ask = (key, real) => (pending.has(key) ? pending.get(key).value : real);
  const gone = (e) => !e || ['unavailable', 'unknown'].includes(e.state);

  const covered = new Map(entities.filter((e) => isGroup(e) && (plan.lights[e.id] || 'hide') !== 'hide').flatMap((e) => (e.a.entity_id || []).map((lid) => [lid, e.name])));
  const zones = ZONES.map(([id, name]) => {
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
    const real = r !== 'tubHeat' && canBoost(e) ? e.a.preset_mode === 'boost' : !['off', 'unavailable', 'unknown'].includes(e.state);
    return { key: r, id: e.id, entity: e, real, on: Boolean(ask(r, real)), gone: gone(e) };
  };

  const dial = (key, heaters, lo, hi) => {
    const set = heaters.filter((e) => num(e.a.temperature) != null && !gone(e));
    if (!set.length) return null;
    const step = Math.max(0.5, ...set.map((e) => e.a.target_temp_step || 0.5));
    const real = snap(set.reduce((s, e) => s + num(e.a.temperature), 0) / set.length, step);
    const min = Math.min(real, Math.max(lo, ...set.map((e) => e.a.min_temp ?? lo)));
    const max = Math.max(real, Math.min(hi, ...set.map((e) => e.a.max_temp ?? hi)));
    return { key, min, max, step, real, value: clamp(ask(key, real), min, max), turning: pending.has(key), heaters: set };
  };

  const houses = HOUSES.slice(0, 2).map(([id, name]) => {
    const heaters = Object.entries(plan.heaters).filter(([, h]) => h === id).map(([hid]) => by.get(hid)).filter(Boolean);
    const sensed = heaters.map((e) => num(e.a.current_temperature)).filter((t) => t != null);
    const given = num(role(id === 'main' ? 'tempMain' : 'tempSmall')?.state);
    const temp = given ?? (sensed.length ? sensed.reduce((a, b) => a + b) / sensed.length : null);
    const d = dial(`house:${id}`, heaters, 14, 26);
    return {
      id, name, now: temp, dial: d,
      status: status(temp, d, heaters.some((e) => e.state !== 'off')),
      boost: toggle(id === 'main' ? 'boostMain' : 'boostSmall'),
    };
  });

  const tubHeat = toggle('tubHeat');
  const tubHeater = [tubHeat?.entity, ...Object.keys(plan.heaters).filter((id) => plan.heaters[id] === 'spa').map((id) => by.get(id))]
    .find((e) => e && isHeater(e));
  const tubNow = num(role('tubTemp')?.state) ?? num(tubHeater?.a.current_temperature);
  const tubDial = tubHeater ? dial('tub', [tubHeater], 20, 40) : null;
  const tub = { now: tubNow, heat: tubHeat, dial: tubDial, status: status(tubNow, tubDial, tubHeat ? tubHeat.on : true) };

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

  const outdoor = role('outdoor');
  return {
    now, zones, houses, tub,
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

/** What to send when a dial moves. Several thermostats in one house keep their differences. */
export function shift(dial, value) {
  const delta = value - dial.real;
  return dial.heaters.map((e) => ({
    action: `${domain(e)}.set_temperature`, id: e.id,
    data: { temperature: clamp(snap(num(e.a.temperature) + delta, e.a.target_temp_step || 0.5), e.a.min_temp ?? -50, e.a.max_temp ?? 100) },
  }));
}

export function switchCommand(t, on) {
  const e = t.entity;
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
