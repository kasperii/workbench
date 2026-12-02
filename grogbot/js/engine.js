// Grogbot engine: enumerates valid (spirit, mix) drinks, filters by hard rules, weights by soft ones, names honestly.
import { SPIRITS, GLASSES, METHODS, GARNISHES, FAMILIES, MIX_PACKAGES, CLASSICS } from './data.js';

const byId = (a) => Object.fromEntries(a.map((x) => [x.id, x]));
const S = byId(SPIRITS), M = byId(MIX_PACKAGES), G = byId(GARNISHES);
const ref = ({ id, label }) => ({ id, label });

// ---- Enumeration (runs once on load) ----
const errors = [], shadowedClassics = [], invalidClassics = [];
const exact = new Map();   // "spirit|mix" -> first-listed classic
const byMix = {};          // mix id -> classics on that mix (canonical order)
const close = new Map();   // "spirit|mix" -> classic whose real recipe differs from our spec (never named as exact)
for (const c of CLASSICS) {
  const key = `${c.spirit}|${c.mix}`;
  if (!(M[c.mix]?.spirits[c.spirit] > 0)) invalidClassics.push(c.name);
  else if (c.approx) close.set(key, c);
  else if (exact.has(key)) shadowedClassics.push(`${c.name} (same combo as ${exact.get(key).name})`);
  else { exact.set(key, c); (byMix[c.mix] ??= []).push(c); }
}

const POOL = SPIRITS.flatMap((spirit) => MIX_PACKAGES.filter((m) => m.spirits[spirit.id] > 0).map((mix) => {
  const fam = FAMILIES[mix.family], classic = exact.get(`${spirit.id}|${mix.id}`);
  const c = {
    spirit, mix, fam, classic, closeTo: close.get(`${spirit.id}|${mix.id}`), affinity: mix.spirits[spirit.id],
    kind: classic ? 'classic' : byMix[mix.id] ? 'riff' : 'house',
    method: mix.method || fam?.method,
    glass: classic?.glassOverride || mix.glass || fam?.glass,
    garnishPool: mix.garnishes || fam?.garnishes || [],
  };
  if (!fam) errors.push(`${mix.id}: unknown family ${mix.family}`);
  if (!METHODS[c.method]) errors.push(`${mix.id}: unknown method ${c.method}`);
  if (!GLASSES[c.glass]) errors.push(`${spirit.id}|${mix.id}: unknown glass ${c.glass}`);
  for (const g of c.garnishPool) if (!G[g]) errors.push(`${mix.id}: unknown garnish ${g}`);
  return c;
}));
errors.push(...invalidClassics.map((n) => `classic ${n}: no valid (spirit, mix)`));

// ---- Transparent names for non-classics ----
// "<base> <type>" only where the mix is a truthful example of that type; otherwise "<base> with <mix>".
// A type name is dropped if it would collide with another drink's name (classic or not).
const TYPE_BY_MIX = {
  'lemon-syrup': 'Sour', 'lemon-egg': 'Egg-White Sour', 'lime-syrup': 'Lime Sour', 'lime-agave': 'Lime-Agave Sour', 'lemon-honey': 'Honey Sour',
  tonic: 'Highball', 'ginger-beer': 'Highball', 'soda-lemon': 'Highball', 'cola-lime': 'Highball', 'grapefruit-soda': 'Highball', 'cranberry-lime': 'Highball',
  'lemon-sugar-soda': 'Fizz', 'mint-lime-soda': 'Fizz', 'sugar-bitters': 'Old Fashioned', 'elderflower-spritz': 'Spritz',
};
const BASE_NAME = { 'dark-rum': 'Dark rum', 'white-rum': 'White rum', brandy: 'Brandy', aperitivo: 'Aperitivo' };
const baseName = (s) => BASE_NAME[s.id] || s.label;
const PROPER = /^(Campari|Aperol|Angostura|Prosecco|Champagne|Amaro|Chartreuse)\b/;
const lc1 = (s) => (/^.[a-z]/.test(s) && !PROPER.test(s) ? s[0].toLowerCase() + s.slice(1) : s);   // keeps "Aperol", "Campari"
const withName = (c) => `${baseName(c.spirit)} with ${lc1(c.mix.label)}`;
{
  const count = {};
  const bump = (n) => { count[n.toLowerCase()] = (count[n.toLowerCase()] || 0) + 1; };
  CLASSICS.forEach((k) => bump(k.name));
  for (const c of POOL) if (!c.classic) { const t = TYPE_BY_MIX[c.mix.id]; c.typeName = t && `${baseName(c.spirit)} ${t}`; if (c.typeName) bump(c.typeName); }
  for (const c of POOL) {
    c.title = c.classic ? c.classic.name : c.typeName && count[c.typeName.toLowerCase()] === 1 ? c.typeName : withName(c);
    if (!c.classic && c.title === withName(c)) c.typeName = undefined;
  }
}

export function getStats() {
  const n = (k) => POOL.filter((c) => c.kind === k).length;
  return {
    combinations: POOL.length, classic: n('classic'), riff: n('riff'), house: n('house'),
    classicEntries: CLASSICS.length, spirits: SPIRITS.length, mixes: MIX_PACKAGES.length,
    bySpirit: Object.fromEntries(SPIRITS.map((s) => [s.id, POOL.filter((c) => c.spirit === s).length])),
    shadowedClassics, invalidClassics, errors,
  };
}

// ---- Hard constraints ----
const GROUPS = {
  whiskey: ['bourbon', 'rye', 'scotch'], rum: ['white-rum', 'dark-rum', 'rum-brandy'],
  gin: ['gin', 'gin-calvados'], brandy: ['brandy', 'rum-brandy'],
};
const HOLDS = {
  spirit: (v) => (c) => c.spirit.id === v, mix: (v) => (c) => c.mix.id === v,
  method: (v) => (c) => c.method === v, glass: (v) => (c) => c.glass === v,
  garnish: (v) => (c) => c.garnishPool.includes(v),
};
const HOLD_NAME = (k, v) => ({ spirit: S, mix: M, method: METHODS, glass: GLASSES, garnish: G }[k]?.[v]?.label ?? v);

function constraints(o) {
  return [
    ...(o.excludeSpirits || []).map((g) => {
      const ids = new Set(GROUPS[g] || [g]);
      return { label: `no ${g}`, ok: (c) => !ids.has(c.spirit.id) };
    }),
    ...(o.excludeAllergens || []).map((a) => ({ label: `no ${a}`, ok: (c) => !c.mix.allergens.includes(a) })),
    ...Object.entries(o.holds || {}).filter(([k, v]) => v && HOLDS[k]).map(([k, v]) =>
      ({ label: `${k} held on ${HOLD_NAME(k, v)}`, ok: HOLDS[k](v) })),
  ];
}
const filterPool = (o) => { const cons = constraints(o); return { cons, pool: POOL.filter((c) => cons.every((k) => k.ok(c))) }; };

// Smallest group of constraints (up to 3) that on its own leaves nothing.
function explain(cons) {
  const clash = (idx) => !POOL.some((c) => idx.every((i) => cons[i].ok(c)));
  const search = (k, start = 0, picked = []) => {
    if (picked.length === k) return clash(picked) ? picked : null;
    for (let i = start; i < cons.length; i++) { const r = search(k, i + 1, [...picked, i]); if (r) return r; }
    return null;
  };
  for (let k = 1; k <= Math.min(3, cons.length); k++) {
    const hit = search(k);
    if (hit) {
      const names = hit.map((i) => cons[i].label).join(' + ');
      return k === 1 ? `Nothing in the book fits: ${names}.`
        : `Nothing in the book fits ${names}. Each is possible alone; together they leave no drink.`;
    }
  }
  return `These ${cons.length} constraints together leave no drink: ${cons.map((k) => k.label).join(', ')}.`;
}

export const countAvailable = (o = {}) => filterPool(o).pool.length;

// ---- Soft weighting ----
const NUDGES = { stiff: (m) => m.stiff, sweet: (m) => m.sweet, dry: (m) => 3 - m.sweet, sour: (m) => m.sour, bitter: (m) => m.bitter, long: (m) => m.long };
const tierF = (t, r) => ({ well: 1, back: 0.35, spec: 0.12 }[t] ?? 0.35) ** (1 - r);

function weight(c, o) {
  const r = Math.min(1, Math.max(0, o.riffBias ?? 0.5));
  let w = c.affinity ** 1.5 * tierF(c.spirit.tier, r) * tierF(c.mix.tier, r);
  w *= c.kind === 'classic' ? 40 ** (1 - r) : 1 + 2 * r;   // r=0: classics ×40; r=1: riffs/house ×3
  if (c.spirit.split) w *= 0.3 + 2.2 * r;                  // split bases are an adventurous pick
  for (const [k, on] of Object.entries(o.nudges || {})) if (on && NUDGES[k]) w *= 0.2 + NUDGES[k](c.mix) ** 2;
  return w;
}
function wpick(items, ws, rng) {
  let x = rng() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < items.length; i++) if ((x -= ws[i]) < 0) return items[i];
  return items.at(-1);
}

// ---- Specs ----
const SPLIT = { 'gin-calvados': ['Gin', 'Calvados'], 'rum-brandy': ['Rum', 'Brandy'] };
const SWEET = /syrup|liqueur|triple sec|crème de/i;
const MIX_HAS_APERITIVO = /Campari|Aperol|Prosecco|wine/i;
const fmt = (n) => `${+n.toFixed(2)}`;
const half = (n) => Math.round(n * 2) / 2;
const amt = (i) => (i.cl != null ? `${fmt(i.cl)} cl` : i.dash ? `${i.dash} dash${i.dash > 1 ? 'es' : ''}` : i.text);

function baseLines(spirit, b) {
  if (!SPLIT[spirit.id]) return [{ name: spirit.label, amount: `${fmt(b)} cl` }];
  const a = Math.floor((b / 2) * 2) / 2;
  return SPLIT[spirit.id].map((name, i) => ({ name, amount: `${fmt(i ? b - a : a)} cl` }));
}

// Nudges that change amounts: stiff (+1 cl base), sweet (+0.5 cl sweetener), dry (-0.5 cl syrup, keeping >= 1 cl).
function buildSpecs(c, nudges = {}) {
  const { spirit, mix, fam } = c, mods = [];
  const ings = mix.ingredients.map((i) => ({ ...i }));
  const hasBase = fam.baseCl > 0 && !(spirit.id === 'aperitivo' && ings.some((i) => MIX_HAS_APERITIVO.test(i.name)));
  let base = fam.baseCl;
  if (nudges.stiff && hasBase) { base += 1; mods.push('stiff'); }
  if (nudges.sweet && !nudges.dry) {
    const i = ings.find((i) => i.cl != null && SWEET.test(i.name));
    if (i) { i.cl = half(i.cl + 0.5); mods.push('sweet'); }
  }
  if (nudges.dry && !nudges.sweet) {
    const i = ings.find((i) => i.cl != null && /syrup/i.test(i.name) && i.cl - 0.5 >= 1);
    if (i) { i.cl = half(i.cl - 0.5); mods.push('dry'); }
  }
  const aperitivoBase = spirit.id === 'aperitivo' ? [{ name: 'Aperitivo (Aperol or Campari)', amount: `${fmt(base)} cl` }] : null;
  return {
    mods,
    specs: [...(hasBase ? aperitivoBase || baseLines(spirit, base) : []), ...ings.map((i) => ({ name: i.name, amount: amt(i) }))],
  };
}

// ---- Naming ----
const WORDS = { stiff: 'spirit-forward', sweet: 'a touch sweeter', dry: 'a touch drier' };
const art = (n) => `${/^[aeiou]/i.test(n) ? 'an' : 'a'} ${n}`;
const say = (s) => s.label.toLowerCase().replace(' / aged', '').replace('cognac / ', '');
const glassWord = (g) => { const l = GLASSES[g].label.toLowerCase(); return l.endsWith('glass') ? l : `${l} glass`; };

function build(c, o, rng, availableCount) {
  const { spirit, mix, classic } = c;
  const { specs, mods } = buildSpecs(c, o.nudges);
  const w = mods.length ? ` — ${mods.map((m) => WORDS[m]).join(', ')}` : '';
  const held = o.holds?.garnish;
  const garnish = G[held || c.garnishPool[Math.floor(rng() * c.garnishPool.length)]];
  const method = METHODS[c.method], glass = GLASSES[c.glass];
  const subtitle = `${mix.label} · ${method.label} · ${glass.label}`;
  let matchKind = c.kind, title, orderLine, note;
  if (c.kind === 'classic') {
    title = classic.name; note = classic.note || '';
    orderLine = `Ask for ${art(classic.name)}${w}`;
  } else {
    // Riffs and house drinks are never given a classic's name; the title is the transparent template.
    title = c.title;
    orderLine = `Ask for ${say(spirit)} with ${lc1(mix.label)}, ${method.label.toLowerCase()}, in a ${glassWord(c.glass)}${w}.`;
    if (c.closeTo) note = `Close to the ${c.closeTo.name}, but not the real thing: ${c.closeTo.approx}.`;
    else if (c.kind === 'riff') {
      const ex = new Set((o.excludeSpirits || []).flatMap((g) => GROUPS[g] || [g]));
      const canon = [...byMix[mix.id]].sort((a, b) =>
        (ex.has(a.spirit) - ex.has(b.spirit)) || (mix.spirits[b.spirit] - mix.spirits[a.spirit]))[0];
      note = `Same mix as the ${canon.name}, which is classically made with ${say(S[canon.spirit])}. This is a riff, not that drink.`;
    } else note = 'No classic for this one: order it by spec.';
    matchKind = 'riff';
  }
  return {
    empty: false, availableCount, matchKind, title, subtitle,
    reels: { spirit: ref(spirit), mix: ref(mix), method: ref(method), glass: ref(glass), garnish: ref(garnish) },
    specs, orderLine, note, bottleKey: spirit.bottleKey, glassKey: glass.id,
  };
}

// ---- Public pulls ----
export function pull(o = {}) {
  const rng = o.rng || Math.random;
  const { cons, pool } = filterPool(o);
  if (!pool.length) return { empty: true, availableCount: 0, reason: explain(cons) };
  return build(wpick(pool, pool.map((c) => weight(c, o)), rng), o, rng, pool.length);
}

// Full-random: every compatibility rule and exclusion off; only held reels stick.
export function pullUnfiltered(holds = {}, rng = Math.random) {
  const lists = { spirit: SPIRITS, mix: MIX_PACKAGES, method: Object.values(METHODS), glass: Object.values(GLASSES), garnish: GARNISHES };
  const r = {};
  let availableCount = 1;
  for (const [k, list] of Object.entries(lists)) {
    r[k] = holds[k] ? list.find((x) => x.id === holds[k]) : list[Math.floor(rng() * list.length)];
    if (!r[k]) return { empty: true, availableCount: 0, reason: `Unknown ${k} "${holds[k]}".` };
    if (!holds[k]) availableCount *= list.length;
  }
  const { spirit, mix } = r;
  return {
    empty: false, availableCount, matchKind: 'unfiltered',
    title: withName({ spirit, mix }),   // never a classic name, even on a coincidental match
    subtitle: `${r.method.label} · ${r.glass.label}`,
    reels: { spirit: ref(spirit), mix: ref(mix), method: ref(r.method), glass: ref(r.glass), garnish: ref(r.garnish) },
    specs: [...(spirit.id === 'aperitivo' ? [] : baseLines(spirit, 5)), ...mix.ingredients.map((i) => ({ name: i.name, amount: amt(i) }))],
    orderLine: '',
    note: 'Unfiltered: ignores exclusions and holds, and may not be compatible. Not a validated recipe; the amounts below are placeholders.',
    bottleKey: spirit.bottleKey, glassKey: r.glass.id,
  };
}
