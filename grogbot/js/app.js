import { SPIRITS, GLASSES, METHODS, GARNISHES, MIX_PACKAGES } from './data.js';
import { pull, pullUnfiltered } from './engine.js';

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
const options = () => ({ riffBias: 0.5, holds: { ...state.holds } });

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
    paintAll();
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
    const el = $(`.reel[data-k="${k}"]`), held = !!state.holds[k];
    paint(k, state.current?.reels[k]);
    el.classList.toggle('held', held);
    el.setAttribute('aria-pressed', held);
    el.querySelector('.tag').innerHTML = held ? '<span class="dot"></span>held' : '';
  }
  $('#clear-holds').hidden = !hasHolds();
}

function clearHolds() {
  state.holds = {};
  if (state.dead) doPull(false); else paintAll();
}

// ---- Result ----
const KIND = { classic: 'Classic', riff: 'Riff', unfiltered: 'Unfiltered' };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function renderResult(r) {
  const el = $('#result');
  state.dead = !!r.empty;
  if (r.empty) {
    el.innerHTML = `<div class="dead"><p class="kind">Nothing to pour</p><p>${esc(r.reason)}</p>
      <button type="button" class="link" id="clear">Clear holds</button></div>`;
    $('#clear').addEventListener('click', clearHolds);
    return;
  }
  const unf = r.matchKind === 'unfiltered';
  el.innerHTML = `
    <p class="kind">${esc(KIND[r.matchKind] || r.matchKind)}</p>
    <h2 class="title">${esc(r.title)}</h2>
    <p class="sub">${esc(r.subtitle)}</p>
    ${unf ? `<p class="warn">${esc(r.note)}</p>` : ''}
    <table class="spec"><tbody>${r.specs.map((s) => `<tr><td>${esc(s.name)}</td><td>${esc(s.amount)}</td></tr>`).join('')}</tbody></table>
    <p class="garnish"><b>Garnish</b> &nbsp;${esc(r.reels.garnish.label)}</p>
    ${!unf && r.note ? `<p class="note">${esc(r.note)}</p>` : ''}`;
}

// ---- Pull + animation ----
const timers = [];
const clearTimers = () => timers.splice(0).forEach(clearTimeout);
const randomEntry = (k) => { const l = LISTS[k]; const { id, label } = l[Math.floor(Math.random() * l.length)]; return { id, label }; };

function spin(result, times, ignoreHolds, done) {
  clearTimers();
  const finish = () => { clearTimers(); state.busy = false; card.classList.remove('spinning'); document.querySelectorAll('.reel').forEach((e) => e.classList.remove('ticking')); done(); };
  if (reduced.matches) return finish();
  state.busy = true; card.classList.add('spinning');
  const free = REELS.map(({ k }) => k).filter((k) => ignoreHolds || !state.holds[k]);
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

// Ordinary pull: compatible drink, respects holds. Lucky: independent random values, ignores holds and every rule.
function doPull(lucky) {
  clearTimers(); state.busy = false; card.classList.remove('spinning');
  if (lucky) { state.holds = {}; document.querySelectorAll('.reel.held').forEach((e) => e.classList.remove('held')); }
  const r = lucky ? pullUnfiltered({}) : pull(options());
  if (r.empty) { renderResult(r); paintAll(); return; }
  state.current = r;
  spin(r, lucky ? WILD : SETTLE, lucky, () => { renderResult(r); paintAll(); });
}

$('#pull').addEventListener('click', () => doPull(false));
$('#lucky').addEventListener('click', () => doPull(true));
buildReels(); paintAll(); doPull(false); preloadArt();
