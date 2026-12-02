import { SPIRITS, GLASSES, METHODS, GARNISHES, MIX_PACKAGES } from './data.js';
import { pull, pullUnfiltered, countAvailable, getStats } from './engine.js';

const $ = (s) => document.querySelector(s);
const REELS = [
  ['spirit', 'Spirit', 'free'], ['mix', 'Mix', 'free'], ['method', 'Method', 'derived'],
  ['glass', 'Glass', 'derived'], ['garnish', 'Garnish', 'free'],
];
const LISTS = {
  spirit: SPIRITS, mix: MIX_PACKAGES, method: Object.values(METHODS),
  glass: Object.values(GLASSES), garnish: GARNISHES,
};
// settle time (ms) per reel: Spirit & Mix first, Method & Glass drop in, Garnish last
const SETTLE = { spirit: 260, mix: 340, method: 440, glass: 500, garnish: 620 };
const WILD = { spirit: 900, mix: 1000, method: 1100, glass: 1200, garnish: 1300 };
const HOLD_MS = 3000, HOLD_SHOW = 350;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

const state = {
  holds: {}, riffBias: 0.5, nudges: {}, excl: {}, current: null, busy: false, pulledUnfiltered: false,
};
const EXCLUDES = [['vodka', 'No vodka', 's'], ['gin', 'No gin', 's'], ['rum', 'No rum', 's'], ['tequila', 'No tequila', 's'],
  ['whiskey', 'No whiskey', 's'], ['brandy', 'No brandy', 's'], ['egg', 'No egg', 'a'], ['dairy', 'No dairy', 'a']];
const NUDGES = ['stiff', 'sweet', 'dry', 'sour', 'bitter', 'long'];

// ---- SVG loader with in-memory cache ----
const svgCache = new Map();
function loadSvg(path) {
  if (!svgCache.has(path)) {
    svgCache.set(path, fetch(path).then((r) => (r.ok ? r.text() : '')).catch(() => ''));
  }
  return svgCache.get(path);
}
async function showArt(bottleKey, glassKey) {
  const [b, g] = await Promise.all([loadSvg(`assets/bottles/${bottleKey}.svg`), loadSvg(`assets/glasses/${glassKey}.svg`)]);
  $('#bottle').innerHTML = b; $('#glass').innerHTML = g;
}

// ---- Options ----
function options() {
  const o = { riffBias: state.riffBias, holds: { ...state.holds }, nudges: { ...state.nudges } };
  o.excludeSpirits = EXCLUDES.filter(([k, , t]) => t === 's' && state.excl[k]).map(([k]) => k);
  o.excludeAllergens = EXCLUDES.filter(([k, , t]) => t === 'a' && state.excl[k]).map(([k]) => k);
  return o;
}
const anyActive = () => Object.keys(state.holds).length || Object.values(state.nudges).some(Boolean)
  || Object.values(state.excl).some(Boolean) || state.riffBias !== 0.5;

// ---- Reels UI ----
function buildReels() {
  $('#reels').innerHTML = REELS.map(([k, label]) => `
    <button type="button" class="reel" data-k="${k}" aria-pressed="false">
      <span class="role">${label}</span><span class="stop">&ndash;</span><span class="tag"></span>
    </button>`).join('');
  $('#reels').addEventListener('click', (e) => {
    const b = e.target.closest('.reel'); if (!b || state.busy) return;
    const k = b.dataset.k;
    if (state.holds[k]) delete state.holds[k];
    else if (state.current && !state.current.empty) state.holds[k] = state.current.reels[k].id;
    renderReels(); renderReset(); updateCount();
  });
}
function renderReels(labels = {}) {
  for (const [k, , kind] of REELS) {
    const el = $(`.reel[data-k="${k}"]`), held = !!state.holds[k];
    const r = state.current && !state.current.empty ? state.current.reels[k] : null;
    el.classList.toggle('held', held);
    el.setAttribute('aria-pressed', held);
    el.querySelector('.stop').textContent = labels[k] ?? r?.label ?? '–';
    el.querySelector('.tag').innerHTML = held ? '<span class="dot"></span>held'
      : kind === 'free' ? (k === 'garnish' ? '' : 'free')
      : state.pulledUnfiltered ? 'free' : 'derived';
  }
}

// ---- Result ----
const KIND = { classic: 'Classic', riff: 'Riff', house: 'House spec', unfiltered: 'Unfiltered pull — house rules suspended' };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function renderResult(r) {
  const el = $('#result');
  if (r.empty) {
    el.innerHTML = `<div class="dead"><p class="kind">Nothing to pour</p><p>${esc(r.reason)}</p>
      <button type="button" class="link" id="clear">Clear holds &amp; notes</button></div>`;
    $('#clear').addEventListener('click', resetAll);
    return;
  }
  el.innerHTML = `
    <p class="kind">${esc(KIND[r.matchKind] || r.matchKind)}</p>
    <h2 class="title">${esc(r.title)}</h2>
    <p class="sub">${esc(r.subtitle)}</p>
    <table class="spec"><tbody>${r.specs.map((s) => `<tr><td>${esc(s.name)}</td><td>${esc(s.amount)}</td></tr>`).join('')}</tbody></table>
    <p class="garnish"><b>Garnish</b> &nbsp;${esc(r.reels.garnish.label)}</p>
    <div class="atbar"><b>At the bar</b><p>${esc(r.orderLine)}</p></div>
    ${r.note && r.matchKind !== 'unfiltered' ? `<p class="note">${esc(r.note)}</p>` : ''}`;
}
function updateCount() {
  const n = countAvailable(options());
  $('#count').textContent = anyActive() && n !== getStats().combinations ? `${n} of ${getStats().combinations}` : `${getStats().combinations}`;
}
function renderReset() { $('#reset').hidden = !anyActive(); }

// ---- Pull + animation ----
const timers = [];
function clearTimers() { timers.splice(0).forEach(clearTimeout); }
function animate(result, times, done) {
  const fin = () => { clearTimers(); renderReels(); state.busy = false; $('#pull').parentElement.classList.remove('spinning'); done?.(); };
  if (reduced.matches || result.empty) return fin();
  state.busy = true;
  document.querySelector('.card').classList.add('spinning');
  const settled = {};
  const tick = () => {
    const labels = {};
    for (const [k] of REELS) if (!settled[k] && !state.holds[k]) {
      const l = LISTS[k]; labels[k] = l[Math.floor(Math.random() * l.length)].label;
      $(`.reel[data-k="${k}"]`).classList.add('ticking');
    }
    renderReelsPartial(labels, settled);
    timers.push(setTimeout(tick, 70));
  };
  tick();
  let last = 0;
  for (const [k] of REELS) {
    const t = state.holds[k] ? 0 : times[k]; last = Math.max(last, t);
    timers.push(setTimeout(() => {
      settled[k] = true;
      const el = $(`.reel[data-k="${k}"]`);
      el.classList.remove('ticking'); el.classList.add('settle');
      el.querySelector('.stop').textContent = result.reels[k].label;
      setTimeout(() => el.classList.remove('settle'), 200);
    }, t));
  }
  timers.push(setTimeout(() => { document.querySelector('.card').classList.remove('spinning'); fin(); }, last + 60));
}
function renderReelsPartial(labels, settled) {
  for (const [k] of REELS) if (!settled[k] && labels[k]) $(`.reel[data-k="${k}"] .stop`).textContent = labels[k];
}

function doPull(unfiltered = false) {
  if (state.busy) { clearTimers(); state.busy = false; document.querySelector('.card').classList.remove('spinning'); }
  const r = unfiltered ? pullUnfiltered(state.holds) : pull(options());
  state.current = r.empty ? state.current : r;
  state.pulledUnfiltered = unfiltered && !r.empty;
  animate(r, unfiltered ? WILD : SETTLE, () => {
    renderResult(r);
    if (!r.empty) showArt(r.bottleKey, r.glassKey);
    renderReels(); renderReset(); updateCount();
  });
  if (r.empty) { renderResult(r); }
}

// ---- Pull button: tap = pull, 3s hold = unfiltered ----
function setupPull() {
  const btn = $('#pull'), hair = $('#hairline');
  let start = 0, raf = 0, fired = false, active = false;
  const reset = () => {
    cancelAnimationFrame(raf); active = false; btn.classList.remove('down');
    hair.style.opacity = 0; hair.style.transform = 'scaleX(0)';
  };
  const frame = () => {
    if (!active) return;
    const t = performance.now() - start;
    if (t >= HOLD_SHOW) { hair.style.opacity = 1; hair.style.transform = `scaleX(${Math.min(1, t / HOLD_MS)})`; }
    if (t >= HOLD_MS) { fired = true; reset(); navigator.vibrate?.(25); doPull(true); return; }
    raf = requestAnimationFrame(frame);
  };
  const down = () => { if (active) return; fired = false; active = true; start = performance.now(); btn.classList.add('down'); raf = requestAnimationFrame(frame); };
  const up = () => { const was = active; const f = fired; reset(); if (was && !f) doPull(false); fired = false; };
  const cancel = () => { reset(); };
  btn.addEventListener('pointerdown', (e) => { if (e.button > 0) return; e.preventDefault(); down(); });
  btn.addEventListener('pointerup', up);
  btn.addEventListener('pointercancel', cancel);
  btn.addEventListener('pointerleave', cancel);
  btn.addEventListener('contextmenu', (e) => e.preventDefault());
  btn.addEventListener('click', (e) => e.preventDefault());
  btn.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) down(); }
  });
  btn.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); up(); } });
  btn.addEventListener('blur', cancel);
}

// ---- Preferences ----
function buildPrefs() {
  const styles = [['Classics', 0], ['Balanced', 0.5], ['Riffs', 1]];
  $('#style').innerHTML = styles.map(([l, v]) => `<button type="button" data-v="${v}">${l}</button>`).join('');
  $('#nudges').innerHTML = NUDGES.map((k) => `<button type="button" data-k="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('');
  $('#excludes').innerHTML = EXCLUDES.map(([k, l]) => `<button type="button" data-k="${k}">${l}</button>`).join('');
  $('#style').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { state.riffBias = +b.dataset.v; syncPrefs(); } });
  $('#nudges').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { state.nudges[b.dataset.k] = !state.nudges[b.dataset.k]; syncPrefs(); } });
  $('#excludes').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { state.excl[b.dataset.k] = !state.excl[b.dataset.k]; syncPrefs(); } });
  $('#reset').addEventListener('click', resetAll);
}
function syncPrefs() {
  document.querySelectorAll('#style button').forEach((b) => b.setAttribute('aria-pressed', +b.dataset.v === state.riffBias));
  document.querySelectorAll('#nudges button').forEach((b) => b.setAttribute('aria-pressed', !!state.nudges[b.dataset.k]));
  document.querySelectorAll('#excludes button').forEach((b) => b.setAttribute('aria-pressed', !!state.excl[b.dataset.k]));
  renderReels(); renderReset(); updateCount();
}
function resetAll() {
  state.holds = {}; state.nudges = {}; state.excl = {}; state.riffBias = 0.5;
  syncPrefs(); doPull(false);
}

buildReels(); buildPrefs(); setupPull(); syncPrefs(); doPull(false);
