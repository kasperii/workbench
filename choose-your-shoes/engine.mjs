// choose-your-shoes recommendation engine.
// Pure, deterministic, dependency-free ES module. No DOM, no I/O, no clock, no randomness.
// All returned strings are plain text built from sanitised input: render them with
// textContent, never innerHTML.
//
// ── Schema ────────────────────────────────────────────────────────────────────
// @typedef {'dry'|'rain'|'snow'} WeatherTag
// @typedef {'dry'|'rain'|'snow'|'unknown'} Condition
//
// @typedef {Object} ShoeInput            (what the UI stores; anything else is ignored)
// @property {string}  [id]               unique id; generated ("shoe-<index>") if missing/duplicate
// @property {string}  name               1–80 chars after cleaning
// @property {number}  formality          integer 1–5 (1 Casual … 5 Formal); numeric strings accepted
// @property {WeatherTag[]|null} [weather] tags the shoe is suitable for. undefined/null = NOT RECORDED
//                                         (treated as unknown, never as suitable); [] = suitable for none
// @property {boolean|null} [thickSocks]  true = fits thick socks, false = does not, null/undefined = unknown
// @property {string|string[]|null} [trousers]  the owner's own free-text list of trousers this shoe goes with
//                                         ("jeans, chinos" or ["jeans", "chinos"]; split on , ; / | & and newlines;
//                                         up to 20 phrases of 60 chars). undefined/null/empty = NOT RECORDED
//                                         (never inferred from formality)
//
// @typedef {Object} ConditionsInput
// @property {number} formality           integer 1–5 for today (required)
// @property {number|null} [tempC]        °C, finite number in [-90, 60]; null/undefined = unknown
// @property {Condition} [condition]      default 'unknown' (never assumed dry)
// @property {string|null} [trousers]     free text, optional (max 100 chars): what you are wearing today.
//                                         Matched against each shoe's own recorded trousers, not interpreted
//
// @typedef {Object} Result               (one per accepted shoe, best first)
// @property {number} rank                1-based
// @property {string} shoeId
// @property {string} name
// @property {number} score               0–100, one decimal
// @property {'good'|'caution'|'poor'} verdict
// @property {{weather:Part, formality:Part, trousers:Part|null (status 'match'|'no-match'|'unrecorded'), socks:{applied:boolean, points:number}}} breakdown
// @property {string[]} reasons
// @property {string[]} cautions
// @typedef {{status:string, points:number, max:number}} Part
//
// @typedef {Object} Recommendation
// @property {'ok'|'no-shoes'|'no-suitable-shoe'|'invalid-input'} status
// @property {boolean} noSuitableShoe     true unless at least one result has verdict 'good'
// @property {string}  message            human summary, honest about weak matches
// @property {Result[]} results
// @property {{index:number, reason:string}[]} rejected  shoes that could not be used
// @property {string[]} errors            only for invalid-input
// @property {string[]} notes             global notes (unknown weather, trousers nobody lists…)
//
// Trousers matching (only when today's trousers text is given): case-insensitive (NFKC, Unicode
// aware, no diacritic stripping, no stemming). A shoe phrase matches if its words appear as a
// contiguous run of words in today's text ("jeans" matches "black jeans"; "black jeans" does NOT
// match "jeans"). Match = 10/10; not among the shoe's recorded trousers = 0/10; shoe has none
// recorded = 3/10 and a caution. Neither of the latter two can be 'good'. Formality never
// stands in for trousers compatibility.
//
// Scoring: weather 50 pts (safety), formality 40, trousers 10 (only if today's trousers given;
// otherwise score is normalised over the parts that apply). Thick socks add +5 only when
// it is cold (tempC <= 5) and the shoe is marked thick-socks-ok; never a penalty.
// Verdict: 'poor' if weather unfit or formality off by >=3; 'good' only if weather is
// confirmed fit and formality off by <=1; everything else 'caution'.
// Order: verdict (good < caution < poor), score desc (then unclamped score, so the socks boost breaks capped ties), formality gap asc, name, id, input index.

export const FORMALITY_LABELS = Object.freeze({
  1: 'Casual', 2: 'Relaxed', 3: 'Smart casual', 4: 'Business', 5: 'Formal',
});
export const WEATHER_TAGS = Object.freeze(['dry', 'rain', 'snow']);
export const CONDITIONS = Object.freeze(['dry', 'rain', 'snow', 'unknown']);
export const COLD_C = 5;
export const FREEZING_C = 0;
const MAX_NAME = 80;
const MAX_TROUSERS = 100;
const W_WEATHER = 50, W_FORMALITY = 40, W_TROUSERS = 10, SOCK_BONUS = 5;

/** Strip control/format chars (incl. bidi overrides), collapse whitespace, cap by code points. */
export function cleanText(value, max) {
  if (typeof value !== 'string') return '';
  const s = value.normalize('NFC')
    .replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, ' ')
    .replace(/\s+/gu, ' ').trim();
  return Array.from(s).slice(0, max).join('').trim();
}

function toFormality(v) {
  if (typeof v === 'string' && /^\s*[1-5]\s*$/.test(v)) v = Number(v);
  return Number.isInteger(v) && v >= 1 && v <= 5 ? v : null;
}

const MAX_SHOE_TROUSER_PHRASES = 20;
const MAX_TROUSER_PHRASE = 60;

/** Case-insensitive Unicode word list: NFKC, lower-cased, split on anything that is not a letter/number/mark. */
export function trouserWords(text) {
  const t = cleanText(text, MAX_TROUSERS * 2).normalize('NFKC').toLowerCase().normalize('NFC');
  return t.match(/[\p{L}\p{N}\p{M}]+/gu) ?? [];
}

/** Split a shoe's trousers input (string or array of strings) into cleaned phrases; [] = not recorded. */
export function parseShoeTrousers(raw) {
  const parts = typeof raw === 'string' ? [raw] : Array.isArray(raw) ? raw : [];
  const out = [], seen = new Set();
  for (const p of parts) {
    if (typeof p !== 'string') continue;
    for (const piece of p.split(/[,;/|&\n]+/u)) {
      const text = cleanText(piece, MAX_TROUSER_PHRASE);
      const words = trouserWords(text);
      const key = words.join(' ');
      if (!words.length || seen.has(key) || out.length >= MAX_SHOE_TROUSER_PHRASES) continue;
      seen.add(key);
      out.push({ text, words });
    }
  }
  return out;
}

function containsRun(hay, needle) {
  for (let i = 0; i + needle.length <= hay.length; i++) {
    if (needle.every((w, j) => hay[i + j] === w)) return true;
  }
  return false;
}

/**
 * Does any of the shoe's recorded trousers phrases appear in today's trousers text?
 * @returns {'unrecorded'|'match'|'no-match'} (null/absent today's text is the caller's concern)
 */
export function matchTrousers(shoePhrases, todayText) {
  if (!Array.isArray(shoePhrases) || shoePhrases.length === 0) return 'unrecorded';
  const hay = trouserWords(todayText);
  return shoePhrases.some((p) => containsRun(hay, p.words)) ? 'match' : 'no-match';
}

/**
 * Validate and normalise one shoe. Never throws.
 * @returns {{ok:true, shoe:object}|{ok:false, reason:string}}
 */
export function normalizeShoe(raw, index = 0) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, reason: 'not an object' };
  const name = cleanText(raw.name, MAX_NAME);
  if (!name) return { ok: false, reason: 'missing name' };
  const formality = toFormality(raw.formality);
  if (formality === null) return { ok: false, reason: 'formality must be an integer 1–5' };
  let weather = null; // null = not recorded
  if (Array.isArray(raw.weather)) {
    const set = new Set();
    for (const t of raw.weather) {
      const k = typeof t === 'string' ? t.trim().toLowerCase() : '';
      if (WEATHER_TAGS.includes(k)) set.add(k);
    }
    weather = WEATHER_TAGS.filter((t) => set.has(t));
  }
  const thickSocks = raw.thickSocks === true ? true : raw.thickSocks === false ? false : null;
  const id = cleanText(typeof raw.id === 'string' || typeof raw.id === 'number' ? String(raw.id) : '', 64);
  const trousers = parseShoeTrousers(raw.trousers);
  return { ok: true, shoe: { id, name, formality, weather, thickSocks, trousers, index } };
}

/**
 * Validate and normalise today's conditions.
 * @returns {{ok:true, conditions:object, notes:string[]}|{ok:false, errors:string[]}}
 */
export function normalizeConditions(raw) {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, errors: ['conditions must be an object'] };
  const errors = [];
  const formality = toFormality(raw.formality);
  if (formality === null) errors.push('formality must be an integer 1–5');
  const notes = [];
  let tempC = null;
  if (raw.tempC !== null && raw.tempC !== undefined && raw.tempC !== '') {
    const n = typeof raw.tempC === 'number' ? raw.tempC : typeof raw.tempC === 'string' ? Number(raw.tempC) : NaN;
    if (Number.isFinite(n) && n >= -90 && n <= 60) tempC = n;
    else notes.push('Temperature was not a valid number and is treated as unknown.');
  }
  let condition = 'unknown';
  if (typeof raw.condition === 'string' && CONDITIONS.includes(raw.condition.trim().toLowerCase())) {
    condition = raw.condition.trim().toLowerCase();
  } else if (raw.condition !== undefined && raw.condition !== null) {
    notes.push('Weather condition was not recognised and is treated as unknown.');
  }
  const trousersText = cleanText(raw.trousers, MAX_TROUSERS);
  if (raw.trousers !== undefined && raw.trousers !== null && typeof raw.trousers !== 'string') notes.push('Trousers text was not a string and is ignored.');
  const trousers = trouserWords(trousersText).length ? { text: trousersText } : null;
  if (errors.length) return { ok: false, errors };
  return { ok: true, conditions: { formality, tempC, condition, trousers }, notes };
}

const fmtLabel = (n) => `${FORMALITY_LABELS[n]} (${n})`;
const isCold = (c) => c.tempC !== null && c.tempC <= COLD_C;

function weatherFit(shoe, c) {
  const tags = shoe.weather;
  if (c.condition === 'unknown') {
    if (tags === null) return { status: 'unknown', points: 15, why: 'Weather is unknown and this shoe has no weather suitability recorded.' };
    if (WEATHER_TAGS.every((t) => tags.includes(t))) return { status: 'fit', points: W_WEATHER, ok: 'Marked suitable for dry, rain and snow, so fine whatever the weather does.' };
    const missing = WEATHER_TAGS.filter((t) => !tags.includes(t));
    return { status: 'partial', points: 25, why: `Weather is unknown and this shoe is not marked for ${missing.join(' or ')}.` };
  }
  if (tags === null) return { status: 'unknown', points: 15, why: `Suitability for ${c.condition} is not recorded for this shoe, so it is not assumed to be fine.` };
  if (tags.includes(c.condition)) return { status: 'fit', points: W_WEATHER, ok: `Marked suitable for ${c.condition} weather.` };
  return { status: 'unfit', points: 0, why: `Not marked suitable for ${c.condition} weather.` };
}

/**
 * Score one normalised shoe against normalised conditions.
 * @returns {Result-like object without rank}
 */
export function scoreShoe(shoe, c) {
  const reasons = [], cautions = [];
  const w = weatherFit(shoe, c);
  (w.ok ? reasons : cautions).push(w.ok ?? w.why);

  // Cold/ice cautions (never silently assumed fine).
  if (c.tempC !== null && c.tempC <= FREEZING_C && c.condition !== 'snow') {
    if (shoe.weather === null) cautions.push('Freezing: cold/snow suitability is not recorded for this shoe.');
    else if (!shoe.weather.includes('snow')) cautions.push('Freezing: this shoe is not marked for snow/cold, so watch for ice.');
  }

  const gap = Math.abs(shoe.formality - c.formality);
  const fPts = W_FORMALITY * (1 - gap / 4);
  if (gap === 0) reasons.push(`Formality matches today (${fmtLabel(c.formality)}).`);
  else if (gap === 1) reasons.push(`Formality is close: shoe ${fmtLabel(shoe.formality)}, today ${fmtLabel(c.formality)}.`);
  else cautions.push(`Formality is ${gap} steps off: shoe ${fmtLabel(shoe.formality)}, today ${fmtLabel(c.formality)}.`);

  let trousers = null;
  if (c.trousers) {
    const m = matchTrousers(shoe.trousers, c.trousers.text);
    const pts = m === 'match' ? W_TROUSERS : m === 'unrecorded' ? W_TROUSERS * 0.3 : 0;
    trousers = { status: m, points: pts, max: W_TROUSERS };
    if (m === 'match') reasons.push(`Your own notes list this shoe with: ${c.trousers.text}.`);
    else if (m === 'no-match') cautions.push(`Not among the trousers you recorded for this shoe (${shoe.trousers.map((p) => p.text).join(', ')}), so it is not confirmed with "${c.trousers.text}".`);
    else cautions.push(`No trousers recorded for this shoe, so it is unknown whether it goes with "${c.trousers.text}".`);
  }

  const max = W_WEATHER + W_FORMALITY + (trousers ? W_TROUSERS : 0);
  let earned = w.points + fPts + (trousers ? trousers.points : 0);
  let score = (earned / max) * 100;

  const socks = { applied: false, points: 0 };
  if (isCold(c)) {
    if (shoe.thickSocks === true) {
      socks.applied = true; socks.points = SOCK_BONUS; score += SOCK_BONUS;
      reasons.push('Cold today and this shoe fits thick socks (small bonus).');
    } else if (shoe.thickSocks === false) {
      reasons.push('Cold today; this shoe does not fit thick socks (no penalty applied).');
    }
  }
  const raw = score; // unclamped, so the socks boost still breaks ties between capped scores
  score = Math.round(Math.min(100, score) * 10) / 10;

  let verdict;
  if (w.status === 'unfit' || gap >= 3) verdict = 'poor';
  else if (w.status === 'fit' && gap <= 1) verdict = 'good';
  else verdict = 'caution';
  if (verdict === 'good' && trousers && trousers.status !== 'match') verdict = 'caution';

  return {
    shoeId: shoe.id, name: shoe.name, score, verdict, gap, raw,
    breakdown: {
      weather: { status: w.status, points: w.points, max: W_WEATHER },
      formality: { status: gap === 0 ? 'match' : gap === 1 ? 'close' : 'off', points: fPts, max: W_FORMALITY },
      trousers, socks,
    },
    reasons, cautions,
  };
}

const VERDICT_ORDER = { good: 0, caution: 1, poor: 2 };
const cmpStr = (a, b) => (a < b ? -1 : a > b ? 1 : 0); // locale-independent

/**
 * Main entry point. Never throws; does not mutate inputs.
 * @param {ShoeInput[]} shoes
 * @param {ConditionsInput} conditions
 * @returns {Recommendation}
 */
export function recommend(shoes, conditions) {
  const base = { noSuitableShoe: true, results: [], rejected: [], errors: [], notes: [] };
  const nc = normalizeConditions(conditions);
  if (!nc.ok) return { ...base, status: 'invalid-input', message: 'Cannot recommend: ' + nc.errors.join('; ') + '.', errors: nc.errors };
  if (!Array.isArray(shoes)) return { ...base, status: 'invalid-input', message: 'Cannot recommend: shoes must be a list.', errors: ['shoes must be an array'] };
  const c = nc.conditions;
  const notes = [...nc.notes];
  if (c.condition === 'unknown') notes.push('Weather condition unknown: shoes are not assumed to be fine for dry weather.');
  if (c.tempC === null) notes.push('Temperature unknown: cold-weather checks were skipped.');

  const accepted = [], rejected = [], seen = new Set();
  shoes.forEach((raw, i) => {
    const n = normalizeShoe(raw, i);
    if (!n.ok) { rejected.push({ index: i, reason: n.reason }); return; }
    const s = n.shoe;
    if (!s.id || seen.has(s.id)) s.id = `shoe-${i}`;
    while (seen.has(s.id)) s.id += '_';
    seen.add(s.id);
    accepted.push(s);
  });

  if (accepted.length === 0) {
    return { ...base, status: 'no-shoes', rejected, notes, message: shoes.length ? 'None of the entered shoes were usable. Check the rejected list.' : 'No shoes added yet. Add some shoes to get a recommendation.' };
  }

  const scored = accepted.map((s) => ({ s, r: scoreShoe(s, c) }));
  scored.sort((a, b) =>
    VERDICT_ORDER[a.r.verdict] - VERDICT_ORDER[b.r.verdict]
    || b.r.score - a.r.score
    || b.r.raw - a.r.raw
    || a.r.gap - b.r.gap
    || cmpStr(a.s.name.toLowerCase(), b.s.name.toLowerCase())
    || cmpStr(a.s.name, b.s.name)
    || cmpStr(a.s.id, b.s.id)
    || a.s.index - b.s.index);

  if (c.trousers) {
    const sts = scored.map(({ r }) => r.breakdown.trousers.status);
    if (sts.every((x) => x === 'unrecorded')) notes.push('No shoe has trousers recorded, so today\'s trousers could not be checked.');
    else if (!sts.includes('match')) notes.push(`No shoe lists "${c.trousers.text}" among its recorded trousers.`);
  }

  const results = scored.map(({ r }, i) => { const { gap, raw, ...rest } = r; return { rank: i + 1, ...rest }; });
  const good = results.filter((r) => r.verdict === 'good').length;
  const noSuitableShoe = good === 0;
  const message = noSuitableShoe
    ? 'No fully suitable shoe for today. The list below is ordered best-effort; read the cautions before choosing, or consider other footwear.'
    : `${good} suitable shoe${good === 1 ? '' : 's'} found. Best match: ${results[0].name}.`;
  return { status: noSuitableShoe ? 'no-suitable-shoe' : 'ok', noSuitableShoe, message, results, rejected, errors: [], notes };
}
