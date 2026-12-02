import { SPIRITS, GLASSES, METHODS, GARNISHES, MIX_PACKAGES } from './data.js';
import { pull } from './engine.js';

const $ = (s) => document.querySelector(s);
const card = $('.card');

// Each reel: key, accessible category name (not shown), and the natural-language connector shown before its value.
// Together they read as a drink: "Gin and lemon & simple syrup, then shaken, served in a coupe, with a lemon twist".
const REELS = [
  { k: 'spirit', cat: 'Spirit', say: () => '' },
  { k: 'mix', cat: 'Mix', say: () => 'and' },
  { k: 'method', cat: 'Method', say: () => 'then' },
  { k: 'glass', cat: 'Glass', say: () => 'served in' },
  { k: 'garnish', cat: 'Garnish', say: (id) => (id === 'none' ? '' : 'with') },
];
const LISTS = {
  spirit: SPIRITS, mix: MIX_PACKAGES, method: Object.values(METHODS),
  glass: Object.values(GLASSES), garnish: GARNISHES,
};
const findItem = (k, id) => LISTS[k].find((x) => x.id === id);

// ---- Illustrations: one small replaceable SVG per value, in assets/<folder>/<name>.svg ----
// Swap any file for real art; only the name mapping below matters.
const GARNISH_ART = {
  none: 'none', 'lemon-twist': 'twist', 'orange-twist': 'twist', 'grapefruit-twist': 'twist',
  'lime-wheel': 'wheel', 'orange-slice': 'wheel', cherry: 'cherry', olive: 'olive',
  mint: 'mint', 'salt-rim': 'salt-rim', nutmeg: 'nutmeg',
};
const ART_PATH = {
  spirit: (s) => `assets/bottles/${s.bottleKey}.svg`,
  mix: (m) => `assets/mixes/${m.family}.svg`,
  method: (m) => `assets/methods/${m.id}.svg`,
  glass: (g) => `assets/glasses/${g.id}.svg`,
  garnish: (g) => `assets/garnishes/${GARNISH_ART[g.id]}.svg`,
};
const svgCache = new Map();   // path -> svg text (filled by preload, so spinning can swap art synchronously)
const preloadArt = () => Promise.all(Object.keys(LISTS).flatMap((k) => LISTS[k].map(async (item) => {
  const p = ART_PATH[k](item);
  if (!svgCache.has(p)) svgCache.set(p, await fetch(p).then((r) => (r.ok ? r.text() : '')).catch(() => ''));
}))).then(() => paintAll());

// ---- State ----
const state = { holds: {}, current: null, busy: false, dead: false };
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const SETTLE = { spirit: 260, mix: 340, method: 440, glass: 500, garnish: 620 };
const WILD = { spirit: 900, mix: 1000, method: 1100, glass: 1200, garnish: 1300 };
const hasHolds = () => Object.keys(state.holds).length > 0;
const allHeld = () => REELS.every(({ k }) => state.holds[k]);

// ---- Preferences (kept in memory; the panel only hides, so closing never loses settings) ----
const DEFAULT_BIAS = 0.5;
const prefs = { bias: DEFAULT_BIAS, nudges: [], spirits: [], allergens: [] };
const prefCount = () => (prefs.bias !== DEFAULT_BIAS ? 1 : 0) + prefs.nudges.length + prefs.spirits.length + prefs.allergens.length;
const checked = (g) => [...document.querySelectorAll(`[data-group="${g}"] input:checked`)].map((i) => i.value);
function readPrefs() {
  prefs.bias = Number(document.querySelector('input[name="bias"]:checked')?.value ?? DEFAULT_BIAS);
  prefs.nudges = checked('nudges'); prefs.spirits = checked('spirits'); prefs.allergens = checked('allergens');
  paintPrefs();
}
function paintPrefs() {
  const n = prefCount(), cue = $('#prefs-cue');
  cue.hidden = !n;
  $('#prefs-toggle').setAttribute('aria-label', n ? `Preferences, ${n} changed from default` : 'Preferences');
  $('#prefs-reset').hidden = !n;
}
function resetPrefs() {
  document.querySelectorAll('#prefs input[type="checkbox"]').forEach((i) => { i.checked = false; });
  document.querySelector(`input[name="bias"][value="${DEFAULT_BIAS}"]`).checked = true;
  readPrefs();
  status('Preferences reset. Applies on the next spin.');
}
function setPanel(open) {
  $('#prefs').hidden = !open;
  $('#prefs-toggle').setAttribute('aria-expanded', open);
}
const status = (t) => { $('#status').textContent = t || ''; };
const options = (adventurous) => ({
  riffBias: prefs.bias, holds: { ...state.holds }, excludeSpirits: [...prefs.spirits], excludeAllergens: [...prefs.allergens],
  nudges: Object.fromEntries(prefs.nudges.map((n) => [n, true])), adventurous, previous: state.current || undefined,
});

// ---- Reels ----
function buildReels() {
  $('#reels').innerHTML = REELS.map(({ k }) => `
    <button type="button" class="reel" data-k="${k}" aria-pressed="false">
      <span class="art" aria-hidden="true"></span>
      <span class="box"><span class="conn" aria-hidden="true"></span><span class="stop">&ndash;</span><span class="tag" aria-hidden="true"></span></span>
    </button>`).join('');
  $('#reels').addEventListener('click', (e) => {
    const b = e.target.closest('.reel');
    if (!b || state.busy || !state.current) return;
    const k = b.dataset.k;
    if (state.holds[k]) delete state.holds[k]; else state.holds[k] = state.current.reels[k].id;
    status(''); paintAll();
  });
  $('#clear-holds').addEventListener('click', clearHolds);
}

// Show one value (an {id,label} reel entry) in its slot: art, connector, text, accessible name.
function paint(k, entry) {
  const el = $(`.reel[data-k="${k}"]`), def = REELS.find((r) => r.k === k);
  const item = entry && findItem(k, entry.id);
  el.querySelector('.art').innerHTML = item ? svgCache.get(ART_PATH[k](item)) || '' : '';
  el.querySelector('.conn').textContent = entry ? def.say(entry.id) : '';
  el.querySelector('.stop').textContent = entry ? entry.label : '–';
  el.setAttribute('aria-label', entry ? `${def.cat}: ${entry.label}` : def.cat);
}

// Repaint everything from state: values, held marks, and the Clear holds link.
function paintAll() {
  for (const { k } of REELS) {
    const el = $(`.reel[data-k="${k}"]`), held = !!state.holds[k];   // held marks stay visible while reels move (activation is disabled via busy)
    paint(k, state.current?.reels[k]);
    el.classList.toggle('held', held);
    el.setAttribute('aria-pressed', !!state.holds[k]);
    el.setAttribute('aria-disabled', state.busy);
    el.querySelector('.tag').innerHTML = held ? '<span class="dot"></span>held' : '';
  }
  $('#clear-holds').hidden = !hasHolds();
}

function clearHolds() {
  state.holds = {};
  status('');
  if (state.dead) doPull(false); else paintAll();
}

// ---- Result ----
const KIND = { classic: 'Classic', twist: 'Twist', experimental: 'Experimental' };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const anyFilters = () => prefCount() > 0;
function renderResult(r) {
  const el = $('#result');
  state.dead = !!r.empty;
  if (r.empty) {
    el.innerHTML = `<div class="dead"><p class="kind">Nothing to pour</p><p>${esc(r.reason)}</p>
      <p class="hint">Nothing has been changed. Adjust your preferences or release a hold, then spin again.</p>
      <button type="button" class="link" id="open-prefs">Open Preferences</button>
      ${anyFilters() ? '<button type="button" class="link" id="clear-prefs">Clear filters</button>' : ''}
      ${hasHolds() ? '<button type="button" class="link" id="clear">Clear holds</button>' : ''}</div>`;
    $('#open-prefs').addEventListener('click', () => { setPanel(true); $('#prefs-toggle').focus(); });
    $('#clear-prefs')?.addEventListener('click', () => { resetPrefs(); $('#pull').focus(); });
    $('#clear')?.addEventListener('click', () => { clearHolds(); });
    return;
  }
  const flavor = (r.flavorProfile || []).map(cap);
  const line = [KIND[r.matchKind] || cap(String(r.matchKind || '')), ...flavor].join(' · ');
  el.innerHTML = `
    <h2 class="title">${esc(r.title)}</h2>
    <p class="kind" id="drink-class">${esc(line)}</p>
    <p class="sub">${esc(r.subtitle)}</p>
    <table class="spec"><tbody>${r.specs.map((s) => `<tr><td>${esc(s.name)}</td><td>${esc(s.amount)}</td></tr>`).join('')}</tbody></table>
    <p class="garnish"><b>Garnish</b> &nbsp;${esc(r.reels.garnish.label)}</p>
    ${r.note ? `<p class="note">${esc(r.note)}</p>` : ''}`;
}

// ---- Pull + animation ----
const timers = [];
const clearTimers = () => timers.splice(0).forEach(clearTimeout);
const randomEntry = (k) => { const l = LISTS[k]; const { id, label } = l[Math.floor(Math.random() * l.length)]; return { id, label }; };

function spin(result, times, done) {
  clearTimers();
  const finish = () => { clearTimers(); state.busy = false; card.classList.remove('spinning'); document.querySelectorAll('.reel').forEach((e) => e.classList.remove('ticking')); done(); };
  const free = REELS.map(({ k }) => k).filter((k) => !state.holds[k]);
  if (reduced.matches || !free.length) return finish();
  state.busy = true; card.classList.add('spinning'); paintAll();
  const settled = new Set();
  const tick = () => {
    for (const k of free) if (!settled.has(k)) { paint(k, randomEntry(k)); $(`.reel[data-k="${k}"]`).classList.add('ticking'); }
    timers.push(setTimeout(tick, 70));
  };
  tick();
  for (const k of free) timers.push(setTimeout(() => {
    settled.add(k);
    const el = $(`.reel[data-k="${k}"]`);
    el.classList.remove('ticking'); el.classList.add('settle');
    paint(k, result.reels[k]);
    setTimeout(() => el.classList.remove('settle'), 200);
  }, times[k]));
  timers.push(setTimeout(finish, Math.max(...free.map((k) => times[k])) + 60));
}

// Both spins respect holds and every filter. Adventurous leans exploratory but is never unrestricted.
function doPull(adventurous, shake = false) {
  const held = state.current && allHeld();
  if (!held) status('');
  clearTimers(); state.busy = false; card.classList.remove('spinning');
  const r = pull(options(adventurous));   // always evaluate hard filters, even when everything is held
  if (r.empty) { renderResult(r); paintAll(); status('No drink matches. Open Preferences or clear holds.'); return; }
  if (held) { state.current = r; renderResult(r); paintAll(); status('All five parts are held. Release one to spin the reels.'); return; }
  state.current = r;
  if (shake) shakeLogo();
  spin(r, adventurous ? WILD : SETTLE, () => { renderResult(r); paintAll(); });
}

// Decorative masthead logo: a short four-pose shake, only for a user-initiated ordinary Pull.
function shakeLogo() {
  const el = $('#logo');
  if (!el) return;
  el.classList.remove('shake');
  if (reduced.matches) return;
  void el.offsetWidth;   // restart the animation if it is already running
  el.classList.add('shake');
}
$('#logo').addEventListener('animationend', (e) => e.currentTarget.classList.remove('shake'));

$('#pull').addEventListener('click', () => doPull(false, true));
$('#lucky').addEventListener('click', () => doPull(true));
$('#prefs-toggle').addEventListener('click', () => setPanel($('#prefs').hidden));
$('#prefs').addEventListener('change', () => { readPrefs(); status('Applies on the next spin.'); });
$('#prefs-reset').addEventListener('click', () => { resetPrefs(); $('#prefs-toggle').focus(); });
$('#prefs').addEventListener('keydown', (e) => { if (e.key === 'Escape') { setPanel(false); $('#prefs-toggle').focus(); } });
buildReels(); paintPrefs(); paintAll(); doPull(false); preloadArt();
