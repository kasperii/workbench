// Grogbot engine: enumerates valid (spirit, mix) drinks, filters by hard rules, weights by soft ones, names honestly.
import { SPIRITS, GLASSES, METHODS, GARNISHES, FAMILIES, MIX_PACKAGES, CLASSICS, VARIANTS, CLASSIC_ALT_GLASSES, SPIRIT_GROUPS, CARBONATED, GLASS_GARNISH_BAN, allergensIn, groupsIn } from './data.js';

const byId = (a) => Object.fromEntries(a.map((x) => [x.id, x]));
const S = byId(SPIRITS), M = byId(MIX_PACKAGES), G = byId(GARNISHES);
const ref = ({ id, label }) => ({ id, label });
const glassWord = (g) => { const l = GLASSES[g].label.toLowerCase(); return l.endsWith('glass') ? l : `${l} glass`; };

// ---- Enumeration (runs once on load) ----
// A recipe is a (spirit, mix) base; each recipe has several serves (classic primary, curated alt glasses/methods, variants).
// Serves are sampled within their recipe, so extra serves never multiply a recipe's odds.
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

const SCORE_KEYS = ['sweet', 'sour', 'bitter', 'stiff', 'long'];
const scoresOf = (m, adj = {}) => Object.fromEntries(SCORE_KEYS.map((k) => [k, Math.min(3, Math.max(0, m[k] + (adj[k] || 0)))]));
const scaleFizz = (ings, f) => ings.map((i) => (f && i.cl != null && CARBONATED.test(i.name) ? { ...i, cl: i.cl * f } : { ...i }));

const RECIPES = SPIRITS.flatMap((spirit) => MIX_PACKAGES.filter((m) => m.spirits[spirit.id] > 0).map((mix) => {
  const fam = FAMILIES[mix.family], key = `${spirit.id}|${mix.id}`, classic = exact.get(key);
  const r = {
    id: key, spirit, mix, fam, classic, closeTo: close.get(key), affinity: mix.spirits[spirit.id], serves: [],
    method: mix.method || fam?.method,
    glass: classic?.glassOverride || mix.glass || fam?.glass,
    garnishPool: mix.garnishes || fam?.garnishes || [],
  };
  if (!fam) { errors.push(`${mix.id}: unknown family ${mix.family}`); return r; }
  if (!METHODS[r.method]) errors.push(`${mix.id}: unknown method ${r.method}`);
  if (!GLASSES[r.glass]) errors.push(`${key}: unknown glass ${r.glass}`);
  for (const g of r.garnishPool) if (!G[g]) errors.push(`${mix.id}: unknown garnish ${g}`);
  const canonGlasses = new Set([r.glass, ...(CLASSIC_ALT_GLASSES[key] || [])]);
  const pool = (glass, list) => {
    const ban = GLASS_GARNISH_BAN[glass] || [];
    const p = list.filter((g) => !ban.includes(g));
    return p.length ? p : ['none'];
  };
  const add = (s) => {
    const serveId = `${key}|${s.method}|${s.glass}|${s.variant?.id || ''}`;
    if (r.serves.some((x) => x.serveId === serveId)) return;
    const ings = s.ings || mix.ingredients.map((i) => ({ ...i }));
    const kindBase = r.classic ? (s.canonical ? 'classic' : 'twist')
      : r.closeTo || byMix[mix.id] || mix.kind === 'twist' ? 'twist' : 'experimental';
    r.serves.push({
      ...s, serveId, recipeId: key, r, spirit, mix, fam, classic, closeTo: r.closeTo, affinity: r.affinity,
      ings, scores: scoresOf(mix, s.variant?.adj), garnishPool: pool(s.glass, s.garnishes || r.garnishPool),
      allergens: [...new Set([...(mix.allergens || []), ...allergensIn(ings)])], contains: groupsIn(ings), alterations: s.alterations || [],
      kind: s.variant?.kind || (mix.kind === 'experimental' && !r.classic ? 'experimental' : kindBase), factor: s.factor ?? 1,
    });
  };
  add({ method: r.method, glass: r.glass, canonical: true, factor: 1 });
  for (const g of canonGlasses) if (g !== r.glass) add({ method: r.method, glass: g, canonical: true, factor: 0.5 });
  for (const g of mix.altGlasses ?? fam.altGlasses ?? []) if (!canonGlasses.has(g))
    add({ method: r.method, glass: g, canonical: false, factor: 0.4, alterations: [`in a ${glassWord(g)} instead of ${glassWord(r.glass)}`] });
  for (const m of mix.altMethods ?? fam.altMethods ?? []) if (m !== r.method && METHODS[m])
    add({ method: m, glass: r.glass, canonical: false, factor: 0.35, alterations: [`${METHODS[m].label.toLowerCase()} instead of ${METHODS[r.method].label.toLowerCase()}`] });
  for (const v of VARIANTS) {
    const ok = v.mixes ? v.mixes.includes(mix.id) : v.families?.includes(mix.family);
    if (!ok || (v.spirits && !v.spirits.includes(spirit.id)) || (v.mixes && v.families && !v.families.includes(mix.family))) continue;
    const ings = [...scaleFizz(mix.ingredients, v.scaleFizz), ...(v.add || []).map((i) => ({ ...i }))];
    add({ method: v.method, glass: v.glasses[0], variant: v, canonical: false, factor: v.factor, ings,
      garnishes: v.garnishes, alterations: [v.label] });
  }
  return r;
}));
const POOL = RECIPES.flatMap((r) => r.serves);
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
  for (const c of RECIPES) if (!c.classic) { const t = c.mix.type || TYPE_BY_MIX[c.mix.id]; c.typeName = t && `${baseName(c.spirit)} ${t}`; if (c.typeName) bump(c.typeName); }
  for (const c of RECIPES) {
    c.title = c.classic ? c.classic.name : c.typeName && count[c.typeName.toLowerCase()] === 1 ? c.typeName : withName(c);
    if (!c.classic && c.title === withName(c)) c.typeName = undefined;
  }
}

export function getStats() {
  const n = (k) => RECIPES.filter((r) => r.serves[0]?.kind === k).length;
  return {
    combinations: RECIPES.length, serves: POOL.length, classic: n('classic'), twist: n('twist'), experimental: n('experimental'),
    classicEntries: CLASSICS.length, spirits: SPIRITS.length, mixes: MIX_PACKAGES.length,
    bySpirit: Object.fromEntries(SPIRITS.map((s) => [s.id, RECIPES.filter((r) => r.spirit === s).length])),
    shadowedClassics, invalidClassics, errors,
  };
}

// ---- Hard constraints ----
const HOLDS = {
  spirit: (v) => (c) => c.spirit.id === v, mix: (v) => (c) => c.mix.id === v,
  method: (v) => (c) => c.method === v, glass: (v) => (c) => c.glass === v,
  garnish: (v) => (c) => c.garnishPool.includes(v),
};
const HOLD_NAME = (k, v) => ({ spirit: S, mix: M, method: METHODS, glass: GLASSES, garnish: G }[k]?.[v]?.label ?? v);

// Is this spirit excluded by id or group? (Same check the filter uses.)
const spiritExcluded = (id, excluded = []) => excluded.some((g) => id === g || (SPIRIT_GROUPS[id] || []).includes(g));

function constraints(o) {
  return [
    ...(o.excludeSpirits || []).map((g) => {
      return { label: `no ${g}`, ok: (c) => !spiritExcluded(c.spirit.id, [g]) && !c.contains.includes(g) };
    }),
    ...(o.excludeAllergens || []).map((a) => ({ label: `no ${a}`, ok: (c) => !c.allergens.includes(a) })),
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

const nRecipes = (pool) => new Set(pool.map((c) => c.recipeId)).size;
export const countAvailable = (o = {}) => nRecipes(filterPool(o).pool);

// ---- Soft weighting ----
const NUDGES = { stiff: (m) => m.stiff, sweet: (m) => m.sweet, dry: (m) => 3 - m.sweet, sour: (m) => m.sour, bitter: (m) => m.bitter, long: (m) => m.long };
const tierF = (t, r) => ({ well: 1, back: 0.35, spec: 0.12 }[t] ?? 0.35) ** (1 - r);

// Category shares [classic, twist, experimental] by bias; categories are weighted on their own, not by recipe count.
const CAT_KEYS = ['classic', 'twist', 'experimental'];
const CAT_POINTS = [[0, [80, 15, 5]], [0.5, [32, 32, 36]], [1, [10, 24, 66]]];
const ADVENTUROUS = [5, 18, 77];
function catShares(o) {
  if (o.adventurous) return ADVENTUROUS;
  const r = Math.min(1, Math.max(0, o.riffBias ?? 0.5));
  const i = r < 0.5 ? 0 : 1, [x0, a] = CAT_POINTS[i], [x1, b] = CAT_POINTS[i + 1], t = (r - x0) / (x1 - x0);
  return a.map((v, k) => v + (b[k] - v) * t);
}
// Recipe weight (serves share it, so a recipe's odds don't grow with its variants).
function recipeWeight(c, o) {
  const r = Math.min(1, Math.max(0, o.riffBias ?? 0.5));
  let w = c.affinity ** 1.5 * tierF(c.spirit.tier, r) * tierF(c.mix.tier, r);
  if (c.spirit.split) w *= 0.3 + 2.2 * r;                  // split bases are an adventurous pick
  for (const [k, on] of Object.entries(o.nudges || {})) if (on && NUDGES[k]) w *= 0.2 + NUDGES[k](c.scores) ** 2;
  return w;
}
function wpick(items, ws, rng) {
  let x = rng() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < items.length; i++) if ((x -= ws[i]) < 0) return items[i];
  return items.at(-1);
}
function choose(pool, o, rng) {
  // Group eligible serves by recipe: each serve's weight is its recipe's weight times its share of the recipe's serves.
  const total = {};
  for (const c of pool) total[c.recipeId] = (total[c.recipeId] || 0) + c.factor;
  const w = new Map(pool.map((c) => [c, recipeWeight(c, o) * c.factor / total[c.recipeId]]));
  const sh = catShares(o);
  const cats = CAT_KEYS.map((k, i) => ({ items: pool.filter((c) => c.kind === k), share: sh[i] })).filter((x) => x.items.length);
  const cat = wpick(cats, cats.map((x) => x.share), rng);
  return wpick(cat.items, cat.items.map((c) => w.get(c)), rng);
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
// Carbonated ingredients in a shaken, stirred or rolled drink are listed for adding after, never put in the shaker.
function buildSpecs(c, nudges = {}) {
  const { spirit, mix, fam } = c, mods = [];
  const ings = c.ings.map((i) => ({ ...i }));
  const skipBase = mix.noBase || (spirit.id === 'aperitivo' && ings.some((i) => MIX_HAS_APERITIVO.test(i.name)));
  const hasBase = fam.baseCl > 0 && !skipBase;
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
  const after = c.method !== 'built' ? ings.filter((i) => CARBONATED.test(i.name)).map((i) => i.name) : [];
  const line = (i) => ({ name: after.includes(i.name) ? `${i.name} (add after)` : i.name, amount: amt(i) });
  const ordered = [...ings.filter((i) => !after.includes(i.name)), ...ings.filter((i) => after.includes(i.name))];
  return { mods, after, specs: [...(hasBase ? aperitivoBase || baseLines(spirit, base) : []), ...ordered.map(line)] };
}

function flavorOf(c, mods) {
  const s = { ...c.scores };
  if (mods.includes('stiff')) s.stiff = Math.min(3, s.stiff + 1);
  if (mods.includes('sweet')) s.sweet = Math.min(3, s.sweet + 1);
  if (mods.includes('dry')) s.sweet = Math.max(0, s.sweet - 1);
  const out = ['sweet', 'sour', 'bitter', 'stiff', 'long'].filter((k) => s[k] >= 2);
  if (s.sweet <= 1 && (mods.includes('dry') || s.sweet === 0) && c.fam.baseCl > 0 && !out.includes('sweet')) out.unshift('dry');
  if (!out.length) { const top = Object.entries(s).sort((a, b) => b[1] - a[1])[0]; out.push(top[1] > 0 ? top[0] : 'balanced'); }
  return out;
}

// ---- Naming ----
const WORDS = { stiff: 'spirit-forward', sweet: 'a touch sweeter', dry: 'a touch drier' };
const art = (n) => `${/^[aeiou]/i.test(n) ? 'an' : 'a'} ${n}`;
const say = (s) => s.label.toLowerCase().replace(' / aged', '').replace('cognac / ', '');

function build(c, o, rng, availableCount) {
  const { spirit, mix, classic } = c;
  const { specs, mods, after } = buildSpecs(c, o.nudges);
  const w = mods.length ? ` — ${mods.map((m) => WORDS[m]).join(', ')}` : '';
  const method = METHODS[c.method], glass = GLASSES[c.glass];
  const prev = o.previous?.reels?.garnish?.id;
  let gp = c.garnishPool;
  if (o.holds?.garnish) gp = [o.holds.garnish];
  else if (gp.length > 1 && o.previous && o.previous.recipeId === c.recipeId) gp = gp.filter((g) => g !== prev);
  const garnish = G[gp[Math.floor(rng() * gp.length)]];
  const subtitle = `${mix.label} · ${method.label} · ${glass.label}`;
  const alt = c.alterations.length ? `, ${c.alterations.join(', ')}` : '';
  const exactClassic = c.kind === 'classic' && classic && !mods.length;
  let matchKind = c.kind, title, orderLine, note = mix.blurb || '';
  if (c.variant?.blurb) {
    // Curated variant: its own honest name, kind and instructions; never the classic's name.
    title = `${baseName(spirit)} ${c.variant.type}`;
    orderLine = `Ask for ${say(spirit)} with ${lc1(mix.label)}, ${method.label.toLowerCase()}, in a ${glassWord(c.glass)}${w}.`;
    note = c.variant.blurb;
  } else if (exactClassic) {
    title = classic.name; note = classic.note || mix.blurb || '';
    orderLine = `Ask for ${art(classic.name)}${w}`;
  } else if (classic) {
    // Altered classic: honest twist, never the exact name.
    matchKind = 'twist';
    const what = [...c.alterations, ...mods.map((m) => WORDS[m])];
    title = `${classic.name} twist`;
    orderLine = `Ask for ${say(spirit)} with ${lc1(mix.label)}, ${method.label.toLowerCase()}, in a ${glassWord(c.glass)}${w}.`;
    note = `A twist on the ${classic.name} (${what.join(', ')}); not the classic as usually made.`;
  } else {
    title = c.alterations.length && c.r.title ? `${c.r.title}${c.variant || c.alterations.some((a) => !/^in a /.test(a)) ? alt : ''}` : c.r.title;
    orderLine = `Ask for ${say(spirit)} with ${lc1(mix.label)}, ${method.label.toLowerCase()}, in a ${glassWord(c.glass)}${w}.`;
    if (c.closeTo) note = `Close to the ${c.closeTo.name}, but not the real thing: ${c.closeTo.approx}.`;
    else if (matchKind === 'twist' && mix.twistOf) note = `A twist: ${mix.twistOf}.${mix.blurb ? ' ' + mix.blurb : ''}`;
    else if (matchKind === 'twist' && byMix[mix.id]) {
      const ex = o.excludeSpirits || [];
      const canon = [...byMix[mix.id]].filter((a) => !spiritExcluded(a.spirit, ex))
        .sort((a, b) => mix.spirits[b.spirit] - mix.spirits[a.spirit])[0];
      note = canon
        ? `Same mix as the ${canon.name}, which is classically made with ${say(S[canon.spirit])}. This is a riff, not that drink.`
        : `Same mix as a familiar classic, styled with ${say(spirit)} instead. This is a riff, not that drink.`;
    } else if (!note) note = matchKind === 'twist' ? 'A twist on a familiar format: order it by spec.' : 'No classic for this one: order it by spec.';
    // Mix prep applies only on the mix's own method (never on generated method variants); the caveat always shows.
    const extra = [!c.variant && c.method === c.r.method && mix.prep, mix.caveat].filter(Boolean);
    if (extra.length) note = `${note} ${extra.join(' ')}`;
  }
  if (after.length) {
    const verb = { shaken: ['shaking and straining', 'shake'], 'dry-shake': ['shaking and straining', 'shake'], stirred: ['stirring and straining', 'stir'], thrown: ['rolling', 'roll'] }[c.method] || ['mixing', 'mix'];
    note = `${note ? note + ' ' : ''}Top with ${after.join(' and ')} after ${verb[0]}. Do not ${verb[1]} sparkling drinks.`;
  }
  return {
    empty: false, availableCount, matchKind, title, subtitle, recipeId: c.recipeId, serveId: c.serveId,
    flavorProfile: flavorOf(c, mods),
    reels: { spirit: ref(spirit), mix: ref(mix), method: ref(method), glass: ref(glass), garnish: ref(garnish) },
    specs, orderLine, note, bottleKey: spirit.bottleKey, glassKey: glass.id,
  };
}

// ---- Public pulls ----
export function pull(o = {}) {
  const rng = o.rng || Math.random;
  const { cons, pool } = filterPool(o);
  if (!pool.length) return { empty: true, availableCount: 0, reason: explain(cons) };
  let pick = pool;
  const p = o.previous;
  if (p) {
    const rid = p.recipeId || (p.reels && `${p.reels.spirit?.id}|${p.reels.mix?.id}`);
    const notRecipe = pool.filter((c) => c.recipeId !== rid);
    const notServe = pool.filter((c) => p.serveId ? c.serveId !== p.serveId
      : !(c.recipeId === rid && c.method === p.reels?.method?.id && c.glass === p.reels?.glass?.id));
    pick = notRecipe.length ? notRecipe : notServe.length ? notServe : pool;
  }
  return build(choose(pick, o, rng), o, rng, nRecipes(pool));
}
