// Choose Your Shoes: UI. All untrusted text reaches the page only through textContent/append(String)
// or setAttribute on fixed attribute names; there is no innerHTML anywhere.
import { recommend, FORMALITY_LABELS } from '../engine.mjs';
import {
  getLocalStorage, load, save, enable, revoke, sanitizeShoe, newId, MAX_SHOES, KEY_SHOES, KEY_CONSENT,
} from './store.js';
import {
  roundCoord, weatherUrl, parseWeather, fetchJson, fetchBlob, getPosition, NetError,
  commonsSearchUrl, parseCommons, cleanSearchTerm,
} from './net.js';
import { blobToSmallDataUrl, PhotoError } from './photo.js';
import { DEMO_SHOES } from './demo.js';

// ── tiny DOM helpers ─────────────────────────────────────────────────────────
const $ = (s, r = document) => r.querySelector(s);
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k.startsWith('on') && typeof v === 'function') e.addEventListener(k.slice(2), v);
    else if ((k === 'href' || k === 'src') && !/^(https:\/\/|data:image\/(jpeg|png|webp);base64,)/.test(String(v))) continue;
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const kid of kids.flat(Infinity)) {
    if (kid == null || kid === false) continue;
    e.append(kid instanceof Node ? kid : String(kid));
  }
  return e;
}
function announce(msg) {
  const l = $('#live');
  l.textContent = '';
  setTimeout(() => { l.textContent = msg; }, 40);
}
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const pts = (x) => Math.round(x * 10) / 10;

// ── state ────────────────────────────────────────────────────────────────────
const storage = getLocalStorage();
const state = {
  view: 'today', step: 1,
  formality: null,
  w: { tempText: '', condition: 'unknown', source: 'none', meta: null },
  trousers: '',
  shoes: [],
  useDemo: false,
  mode: storage ? 'undecided' : 'unavailable', // undecided | session | saved | unavailable
  last: null,    // result of the latest save attempt
  notice: null,  // {kind:'err'|'info', text}
};
const ERR_TEXT = {
  quota: 'the browser storage is full',
  blocked: 'the browser refused access to storage (private browsing or a privacy setting)',
  error: 'the browser reported an unexpected storage error',
};

function initStorage() {
  if (!storage) return;
  const r = load(storage);
  if (r.consent) {
    state.mode = 'saved';
    state.shoes = r.shoes;
    state.last = { ok: true, photosDropped: false, loaded: true };
    if (r.problem === 'unreadable') state.notice = { kind: 'err', text: 'The saved collection on this browser could not be read, so the list starts empty. The unreadable copy stays in storage until your next save replaces it, or until you erase it in Privacy & storage.' };
    else if (r.problem === 'partial') state.notice = { kind: 'info', text: 'Some saved entries were invalid and were skipped.' };
  } else if (r.problem === 'read-failed') {
    state.mode = 'unavailable';
  }
}

function persist() {
  if (state.mode !== 'saved' || !storage) return;
  state.last = save(storage, state.shoes);
  if (!state.last.ok) {
    state.notice = { kind: 'err', text: `Your latest change was NOT saved: ${ERR_TEXT[state.last.error] ?? ERR_TEXT.error}. Your shoes are still in this page until you close or refresh it; an older saved copy may remain in storage.` };
  } else if (state.last.photosDropped) {
    state.notice = { kind: 'err', text: 'Storage is full, so your shoes were saved WITHOUT their photos. Photos stay in this page until you close or refresh it. Removing photos or shoes frees space.' };
  } else if (state.notice && state.notice.kind === 'err') state.notice = null;
  updateChrome();
}

function statusText() {
  switch (state.mode) {
    case 'saved':
      if (!state.last || !state.last.ok) return 'Not saved: last change failed. Shoes are in this page only.';
      return state.last.photosDropped ? 'Saved on this browser, without photos (storage full).' : 'Saved on this browser only.';
    case 'session': return 'This visit only. Nothing is saved; refreshing loses your shoes.';
    case 'unavailable': return 'Saving is unavailable here. This visit only; refreshing loses your shoes.';
    default: return 'No storage choice yet. Nothing is saved; refreshing loses your shoes.';
  }
}
function saveWording() {
  if (state.mode === 'saved' && state.last && state.last.ok) return state.last.photosDropped ? 'saved on this browser (photos not saved)' : 'saved on this browser';
  if (state.mode === 'saved') return 'NOT saved (storage failed); kept for this visit only';
  return 'kept for this visit only';
}

// ── chrome: bar, consent, nav ────────────────────────────────────────────────
function updateChrome() {
  $('#save-status').textContent = statusText();
  $('#count').textContent = state.shoes.length ? String(state.shoes.length) : '';
  document.querySelectorAll('.tab[data-view]').forEach((b) => {
    if (b.dataset.view === state.view) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  renderConsent();
}

function disclosureList(full) {
  return h('ul', {},
    h('li', {}, 'Saved shoes, and any photos you add, are stored in this browser’s localStorage on this device. There is no account and no server copy.'),
    h('li', {}, 'Nothing syncs. Another browser, another profile in the same browser, or another device starts with its own, empty collection.'),
    h('li', {}, 'This page lives on the shared address kasperii.github.io. Other pages on that address can technically read this browser storage. This page keeps its data under its own “kasperii.choose-your-shoes.” keys and never touches anything else.'),
    h('li', {}, 'You can turn saving off at any time with “Privacy & storage” at the top. That erases the saved collection.'),
    full && h('li', {}, '“This visit only” keeps everything in this page’s memory. Refreshing or closing the tab loses it. Nothing is written, not even this choice, so you will be asked again next time.'),
    full && h('li', {}, 'GitHub Pages, which hosts this page, logs visitor IP addresses like any web host.'),
  );
}

function networkNotice() {
  return [
    h('h3', { class: 'lst-h' }, 'Network use'),
    h('ul', { class: 'lst' },
      h('li', {}, 'Weather: only when you press “Use my location”. Your coordinates (rounded to 2 decimals) and IP address go to Open-Meteo.'),
      h('li', {}, 'Image search: only when you press a Commons search button. The search words (which start as your shoe’s name and may contain shoe details) and your IP address go to Wikimedia Commons. Once results appear, your browser automatically requests their preview thumbnails from Wikimedia (upload.wikimedia.org or thumb.wikimedia.org), and choosing an image downloads a small copy.'),
      h('li', {}, 'Nothing else is requested. Your whole collection, your photos and your answers are never uploaded; only the search words you submit are. Loading this page reveals your IP address to GitHub Pages.'))
  ];
}

function renderConsent() {
  const box = $('#consent');
  const kids = [];
  if (state.notice) {
    kids.push(h('div', { class: 'alert', role: state.notice.kind === 'err' ? 'alert' : 'status' },
      h('strong', {}, state.notice.kind === 'err' ? 'Storage problem' : 'Note'),
      state.notice.text,
      h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn btn-sm', onclick: () => { state.notice = null; renderConsent(); } }, 'Dismiss'))));
  }
  if (state.mode === 'undecided') {
    kids.push(h('div', { class: 'consent' },
      h('p', { class: 'kicker' }, 'Before you start'),
      h('h2', { id: 'consent-h' }, 'Keep your shoes on this browser?'),
      h('p', { class: 'consent-brief' },
        'If you save, your shoes and any photos are stored in this browser on this device, shared by everyone using the same browser profile. There is no account and nothing syncs. “This visit only” keeps them in memory and stores nothing. You can turn saving off and delete everything any time under “Privacy & storage”. This page shares the address kasperii.github.io, so other pages there can technically read this browser’s local storage.'),
      h('div', { class: 'choices' },
        h('button', { type: 'button', class: 'btn', onclick: optIn }, 'Save on this browser'),
        h('button', { type: 'button', class: 'btn', onclick: optSession }, 'This visit only')),
      h('details', { class: 'consent-more' },
        h('summary', {}, 'More about privacy'),
        disclosureList(true),
        networkNotice())));
  } else if (state.mode === 'unavailable') {
    kids.push(h('p', { class: 'small', id: 'consent-h' }, 'Saving is not available in this browser (private mode or blocked storage), so shoes you add last only until you refresh or close this page.'));
  }
  box.replaceChildren(...kids);
}

function optIn() {
  if (!storage) return;
  const r = enable(storage, state.shoes);
  if (!r.ok) {
    state.mode = 'session';
    state.last = null;
    state.notice = { kind: 'err', text: `Could not save on this browser: ${ERR_TEXT[r.error] ?? ERR_TEXT.error}. Nothing was stored; this visit only.` };
    updateChrome(); renderCurrent();
    announce('Could not save on this browser. This visit only.');
    return;
  }
  state.mode = 'saved'; state.last = r;
  state.notice = r.photosDropped ? { kind: 'err', text: 'Storage is full, so your shoes were saved WITHOUT their photos.' } : null;
  updateChrome(); renderCurrent();
  announce(r.photosDropped ? 'Saving on this browser is on, but photos could not be saved.' : 'Saving on this browser is on.');
}
function optSession() {
  state.mode = 'session'; // memory only: nothing written, not even this choice
  state.notice = null;
  updateChrome();
  announce('This visit only. Nothing will be saved.');
}

async function stopSaving() {
  const ok = await confirmBox('Stop saving and erase?',
    'This deletes the saved collection (including photos) from this browser and also empties the list in this page. Only this app’s own entries are removed. This cannot be undone.', 'Erase and stop saving');
  if (!ok) return false;
  const r = revoke(storage);
  if (!r.ok) {
    state.notice = { kind: 'err', text: `Could not erase saved data: ${ERR_TEXT[r.error] ?? 'the saved entries are still present'}. Saving remains on.` };
    updateChrome(); return false;
  }
  state.mode = 'session'; state.shoes = []; state.last = null; state.notice = null;
  updateChrome(); renderCurrent();
  announce('Saving turned off. Saved shoes erased.');
  return true;
}
async function deleteAllShoes() {
  const ok = await confirmBox('Delete all your shoes?',
    state.mode === 'saved' ? 'This removes every shoe from this page and from the copy saved on this browser.' : 'This removes every shoe from this page.', 'Delete all');
  if (!ok) return false;
  state.shoes = []; persist(); updateChrome(); renderCurrent(); announce('All shoes deleted.');
  return true;
}

// ── dialogs ──────────────────────────────────────────────────────────────────
function confirmBox(title, body, okLabel) {
  return new Promise((resolve) => {
    const d = $('#dlg-confirm');
    d.replaceChildren(h('div', { class: 'dlg' },
      h('h2', { id: 'dlg-confirm-h' }, title), h('p', {}, body),
      h('div', { class: 'actions' },
        h('button', { type: 'button', class: 'btn', onclick: () => d.close('cancel') }, 'Cancel'),
        h('button', { type: 'button', class: 'btn btn-danger', onclick: () => d.close('ok') }, okLabel))));
    d.addEventListener('close', () => resolve(d.returnValue === 'ok'), { once: true });
    d.returnValue = '';
    d.showModal();
  });
}

function openSettings() {
  const d = $('#dlg-settings');
  const draw = () => {
    const acts = [];
    if (state.mode === 'undecided' || state.mode === 'session') acts.push(h('button', { type: 'button', class: 'btn', onclick: () => { optIn(); draw(); } }, 'Save on this browser'));
    if (state.mode === 'undecided') acts.push(h('button', { type: 'button', class: 'btn', onclick: () => { optSession(); draw(); } }, 'This visit only'));
    if (state.mode === 'saved') acts.push(h('button', { type: 'button', class: 'btn btn-danger', onclick: async () => { await stopSaving(); draw(); } }, 'Stop saving and erase'));
    if (state.shoes.length) acts.push(h('button', { type: 'button', class: 'btn btn-danger', onclick: async () => { await deleteAllShoes(); draw(); } }, 'Delete all shoes'));
    acts.push(h('button', { type: 'button', class: 'btn btn-primary', onclick: () => d.close() }, 'Close'));
    d.replaceChildren(h('div', { class: 'dlg' },
      h('p', { class: 'kicker' }, 'Settings'),
      h('h2', { id: 'dlg-settings-h' }, 'Privacy & storage'),
      h('p', {}, h('strong', {}, 'Now: '), statusText()),
      state.mode === 'session' || state.mode === 'undecided' ? h('p', { class: 'small' }, `Choosing “Save on this browser” would save the ${state.shoes.length} shoe${state.shoes.length === 1 ? '' : 's'} currently in this page.`) : null,
      disclosureList(true),
      networkNotice(),
      h('div', { class: 'actions' }, acts)));
  };
  draw();
  d.showModal();
}

// ── navigation / render ──────────────────────────────────────────────────────
function go(view, step, focus = true) {
  state.view = view;
  if (step) state.step = step;
  renderCurrent(focus);
}
function renderCurrent(focus = false) {
  updateChrome();
  const view = $('#view');
  view.replaceChildren(state.view === 'shoes' ? renderShoes() : renderToday());
  if (focus) {
    const t = view.querySelector('[data-focus]');
    if (t) { t.focus({ preventScroll: false }); t.scrollIntoView({ block: 'start' }); }
  }
}

const STEPS = ['Formality', 'Weather', 'Trousers', 'Result'];
function stepper() {
  return h('ol', { class: 'steps', 'aria-label': 'Progress' },
    STEPS.map((s, i) => h('li', { 'aria-current': state.step === i + 1 ? 'step' : null }, h('b', {}, String(i + 1)), h('span', {}, s))));
}
function renderToday() {
  const body = [stepFormality, stepWeather, stepTrousers, stepResult][state.step - 1]();
  return h('div', { class: 'today' }, stepper(), body);
}
const heading = (kicker, text) => [
  h('p', { class: 'kicker' }, kicker),
  h('h2', { class: 'step-h', tabindex: '-1', 'data-focus': '' }, text),
];

// Step 1: formality
const FORMALITY_DESC = {
  1: 'Errands, the park, a day nobody is watching.',
  2: 'Lunch with friends, a relaxed office.',
  3: 'Dinner out, a good-day office, a first date.',
  4: 'Meetings, clients, an interview.',
  5: 'Weddings, black tie, a funeral.',
};
function stepFormality() {
  const err = h('p', { class: 'err-msg', role: 'alert' });
  const radios = [1, 2, 3, 4, 5].map((n) => h('label', { class: 'choice' },
    h('input', { type: 'radio', name: 'formality', value: String(n), required: n === 1, checked: state.formality === n, onchange: () => { state.formality = n; err.textContent = ''; } }),
    h('span', { class: 'choice-body' },
      h('span', { class: 'num', 'aria-hidden': 'true' }, String(n)),
      h('span', { class: 'cname' }, h('span', { class: 'sr' }, `${n}: `), FORMALITY_LABELS[n]),
      h('span', { class: 'cdesc' }, FORMALITY_DESC[n]),
      h('span', { class: 'tick' }, 'Selected'))));
  return h('section', { 'aria-labelledby': 'q1' },
    ...heading('Question one of three', 'How formal is today?'),
    h('p', { class: 'lede' }, 'Choose the level that suits the most dressed-up moment of your day. One is the most casual, five the most formal.'),
    h('fieldset', {}, h('legend', { class: 'sr', id: 'q1' }, 'Formality today, from 1 (casual) to 5 (formal)'), h('div', { class: 'formality' }, radios)),
    err,
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn btn-primary', onclick: () => {
        if (!state.formality) { err.textContent = 'Choose a formality level first.'; return; }
        go('today', 2);
      } }, 'Continue to weather')));
}

// Step 2: weather
const COND_LABEL = { dry: 'Dry', rain: 'Rain', snow: 'Snow', unknown: 'Unknown' };
function tempValue() {
  const t = state.w.tempText.trim();
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) && n >= -90 && n <= 60 ? n : null;
}
function sourceText() {
  const w = state.w, m = w.meta;
  const blank = w.tempText === '' && w.condition === 'unknown';
  if (w.source === 'none' || (w.source === 'manual' && blank)) return 'Source: nothing entered. Unknown weather is never assumed to be dry.';
  if (w.source === 'manual') return 'Source: entered by you.';
  const base = `Open-Meteo current conditions near ${m.lat}, ${m.lon} (coordinates rounded to 2 decimals)${m.time ? `, observed ${m.time}${m.tz ? ' ' + m.tz : ''}` : ''}; it reported “${m.codeText}”.`;
  const tail = ` This page mapped that to “${COND_LABEL[m.mapped]}”${m.note ? ' (' + m.note + ')' : ''}; check it against what you see.`;
  return w.source === 'open-meteo' ? `Source: ${base}${tail}` : `Source: started from an Open-Meteo reading (${base}) and then changed by you.`;
}
function weatherSummaryNodes() {
  const n = tempValue();
  const bad = state.w.tempText.trim() !== '' && n === null;
  const temp = n === null ? (bad ? 'Temperature invalid, treated as unknown' : 'Temperature unknown') : `${n}°C`;
  const cond = state.w.condition === 'unknown' ? 'conditions unknown' : COND_LABEL[state.w.condition].toLowerCase();
  return [h('p', { class: 'kicker' }, 'Weather being used'), h('p', { class: 'wsum-big' }, `${temp}, ${cond}`), h('p', { class: 'small' }, sourceText())];
}

function stepWeather() {
  const status = h('p', { class: 'wstatus', role: 'status' });
  const sum = h('div', { class: 'wsum', 'aria-live': 'polite' }, weatherSummaryNodes());
  const refresh = () => sum.replaceChildren(...weatherSummaryNodes());
  const touched = () => { if (state.w.source === 'open-meteo') state.w.source = 'edited'; else if (state.w.source === 'none') state.w.source = 'manual'; refresh(); };

  const tempErr = h('p', { class: 'err-msg' });
  const temp = h('input', { class: 'input input-narrow', id: 'w-temp', type: 'number', inputmode: 'decimal', step: '0.1', min: '-90', max: '60', value: state.w.tempText, autocomplete: 'off',
    oninput: () => {
      state.w.tempText = temp.validity.badInput ? 'x' : temp.value;
      tempErr.textContent = state.w.tempText !== '' && tempValue() === null ? 'Enter a number between -90 and 60. Until then temperature counts as unknown.' : '';
      touched();
    } });
  const radios = ['dry', 'rain', 'snow', 'unknown'].map((c) => h('label', { class: 'opt' },
    h('input', { type: 'radio', name: 'cond', value: c, checked: state.w.condition === c, onchange: () => { state.w.condition = c; touched(); } }),
    h('span', {}, c === 'unknown' ? 'Don’t know' : COND_LABEL[c])));

  const btn = h('button', { type: 'button', class: 'btn btn-primary', onclick: async () => {
    btn.disabled = true;
    status.className = 'wstatus';
    status.textContent = 'Waiting for your browser to share your location…';
    let lat, lon;
    try {
      const pos = await getPosition();
      lat = roundCoord(pos.lat); lon = roundCoord(pos.lon);
    } catch (e) {
      btn.disabled = false;
      const why = { denied: 'Location permission was denied', unavailable: 'Your device could not work out its position', timeout: 'Finding your position took too long', unsupported: 'This browser has no location support' }[e && e.code] ?? 'Location could not be read';
      status.className = 'wstatus err';
      status.textContent = `${why}. Nothing was sent to Open-Meteo. Enter the weather yourself on the right, or leave it unknown.`;
      return;
    }
    status.textContent = `Asking Open-Meteo for current weather near ${lat}, ${lon}…`;
    try {
      const r = parseWeather(await fetchJson(weatherUrl(lat, lon)));
      if (!r.ok) throw new NetError('bad-data');
      state.w = { tempText: String(r.tempC), condition: r.condition, source: 'open-meteo', meta: { lat, lon, time: r.time, tz: r.tz, codeText: r.codeText, mapped: r.condition, note: r.note } };
      temp.value = state.w.tempText; tempErr.textContent = '';
      radios.forEach((l) => { const i = l.querySelector('input'); i.checked = i.value === r.condition; });
      refresh();
      status.className = 'wstatus';
      status.textContent = r.condition === 'unknown' ? 'Open-Meteo gave a temperature but no usable rain/snow information, so conditions stay unknown. Set them yourself if you can.' : 'Weather loaded from Open-Meteo. You can still change anything below.';
      announce(status.textContent);
    } catch (e) {
      const why = e instanceof NetError
        ? ({ http: `Open-Meteo answered with an error (HTTP ${e.status})`, timeout: 'Open-Meteo did not answer in time', network: 'Open-Meteo could not be reached (you may be offline, or a blocker stopped the request)', 'bad-json': 'Open-Meteo replied with data this page could not read', 'bad-data': 'Open-Meteo replied with data this page could not use', 'too-large': 'Open-Meteo replied with unexpectedly large data' }[e.kind] ?? 'The weather request failed')
        : 'The weather request failed';
      status.className = 'wstatus err';
      status.textContent = `${why}. No weather was set. Enter it yourself on the right, or leave it unknown.`;
    }
    btn.disabled = false;
  } }, 'Use my location');

  return h('section', {},
    ...heading('Question two of three', 'What is it like outside?'),
    h('p', { class: 'lede' }, 'Fetch the current weather, or tell us yourself. Anything you leave blank stays unknown, and the ranking treats unknown weather with caution.'),
    h('div', { class: 'w-grid' },
      h('div', { class: 'w-col' },
        h('p', { class: 'label' }, 'Automatic'),
        h('p', { class: 'notice' }, 'Pressing the button asks your browser for your location, then sends your coordinates, rounded to 2 decimals (about 1 km), to Open-Meteo (open-meteo.com) to get the current weather. Open-Meteo also sees your IP address. Nothing is saved, and nothing is sent unless you press it.'),
        btn, status),
      h('div', { class: 'w-col' },
        h('p', { class: 'label' }, 'Or enter it yourself'),
        h('div', { class: 'field' }, h('label', { class: 'label', for: 'w-temp' }, 'Temperature, °C (optional)'), temp, tempErr),
        h('fieldset', { class: 'field' }, h('legend', { class: 'label' }, 'Conditions'), h('div', { class: 'seg four' }, radios)))),
    sum,
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn', onclick: () => go('today', 1) }, 'Back'),
      h('button', { type: 'button', class: 'btn btn-primary', onclick: () => go('today', 3) }, 'Continue to trousers')));
}

// Step 3: trousers
function stepTrousers() {
  const inp = h('input', { class: 'input', id: 't-in', type: 'text', maxlength: '100', value: state.trousers, autocomplete: 'off', oninput: () => { state.trousers = inp.value; } });
  return h('section', {},
    ...heading('Question three of three — optional', 'And below the waist?'),
    h('p', { class: 'lede' }, 'Name what you are wearing, such as “black jeans”. It is compared, word for word, with the trousers you wrote down for each shoe: “jeans” matches “black jeans”, but “black jeans” does not match plain “jeans”. Skip it and trousers play no part.'),
    h('div', { class: 'field' }, h('label', { class: 'label', for: 't-in' }, 'Trousers today'), inp,
      h('span', { class: 'hint' }, 'This is not style advice. A shoe only counts as matching if you recorded those trousers for it.')),
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn', onclick: () => go('today', 2) }, 'Back'),
      h('button', { type: 'button', class: 'btn btn-primary', onclick: () => go('today', 4) }, 'Show my recommendation')));
}

// Step 4: result
const VERDICT = { good: 'Suitable', caution: 'Possible, with cautions', poor: 'Poor fit' };
function engineShoes(list) {
  return list.map((s) => ({ id: s.id, name: s.name, formality: s.formality, weather: s.weather, thickSocks: s.thickSocks, trousers: s.trousers }));
}
function photoNode(shoe, large) {
  if (shoe && shoe.photo) return h('img', { class: 'thumb' + (large ? ' lg' : ''), src: shoe.photo.src, alt: `Photo of ${shoe.name}`, width: '160', height: '160' });
  return h('div', { class: 'thumb' + (large ? ' lg' : ''), 'aria-hidden': 'true' }, 'No photo');
}
function creditNode(shoe) {
  const p = shoe && shoe.photo;
  if (!p) return null;
  if (p.source === 'upload') return h('p', { class: 'credit' }, 'Photo added by you.');
  const c = p.credit;
  return h('p', { class: 'credit' },
    h('span', { class: 'tag' }, 'Possible match, not verified'), h('br'),
    `Wikimedia Commons file “${c.title}”`, c.author ? `, by ${c.author}` : '', c.license ? `, ${c.license}` : '', '. ',
    c.licenseUrl ? [h('a', { href: c.licenseUrl, target: '_blank', rel: 'noopener noreferrer' }, 'License'), ' · '] : null,
    h('a', { href: c.fileUrl, target: '_blank', rel: 'noopener noreferrer' }, 'File page and credit'));
}

function stepResult() {
  const real = state.shoes.length > 0;
  const shoes = real ? state.shoes : state.useDemo ? DEMO_SHOES : [];
  const t = tempValue();
  const rec = recommend(engineShoes(shoes), {
    formality: state.formality, tempC: t, condition: state.w.condition, trousers: state.trousers.trim() || null,
  });
  const byId = new Map(shoes.map((s) => [s.id, s]));
  const out = [...heading('Your edit', 'Today’s recommendation')];

  out.push(h('dl', { class: 'basis' },
    h('div', {}, h('dt', {}, 'Formality'), h('dd', {}, state.formality ? `${state.formality}, ${FORMALITY_LABELS[state.formality]}` : 'Not chosen'),
      h('button', { type: 'button', class: 'linkish', onclick: () => go('today', 1) }, 'Change')),
    h('div', {}, h('dt', {}, 'Weather'), h('dd', {}, `${t === null ? 'Temp unknown' : t + '°C'}, ${state.w.condition === 'unknown' ? 'conditions unknown' : COND_LABEL[state.w.condition].toLowerCase()}`),
      h('p', { class: 'small' }, sourceText()), h('button', { type: 'button', class: 'linkish', onclick: () => go('today', 2) }, 'Change')),
    h('div', {}, h('dt', {}, 'Trousers'), h('dd', {}, state.trousers.trim() || 'Not given'),
      h('p', { class: 'small' }, state.trousers.trim() ? 'Matched against what you recorded per shoe.' : 'Not used in the ranking.'),
      h('button', { type: 'button', class: 'linkish', onclick: () => go('today', 3) }, 'Change'))));

  if (rec.status === 'invalid-input') {
    out.push(h('div', { class: 'alert' }, h('strong', {}, 'Something is missing'), rec.message));
  } else if (rec.status === 'no-shoes') {
    out.push(emptyState(rec));
  } else {
    if (!real) out.push(h('p', { class: 'demo-band' }, 'Sample shoes: these are not yours, were not saved, and are shown only so you can see how this works.'));
    if (rec.rejected.length) out.push(h('p', { class: 'small' }, `${rec.rejected.length} entr${rec.rejected.length === 1 ? 'y' : 'ies'} could not be used and ${rec.rejected.length === 1 ? 'was' : 'were'} skipped.`));
    if (rec.noSuitableShoe) {
      out.push(h('div', { class: 'alert', role: 'status' }, h('strong', {}, 'No fully suitable pair'), rec.message,
        real ? h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn btn-sm', onclick: () => openShoeDialog(null) }, 'Add another pair')) : null));
    } else {
      out.push(heroNode(rec.results[0], byId.get(rec.results[0].shoeId), rec.message));
    }
    const rest = rec.noSuitableShoe ? rec.results : rec.results.slice(1);
    if (rest.length) {
      out.push(h('h3', { class: 'sec-h' }, rec.noSuitableShoe ? 'Closest options, best effort — read the cautions' : 'The rest, in order'));
      out.push(h('ol', { class: 'rows' }, rest.map((r) => rowNode(r, byId.get(r.shoeId)))));
    }
    if (rec.notes.length) out.push(h('div', { class: 'notes' }, h('p', { class: 'lst-h' }, 'Notes'), h('ul', { class: 'lst' }, rec.notes.map((n) => h('li', {}, n)))));
    if (!real) out.push(h('div', { class: 'actions' }, h('button', { type: 'button', class: 'btn btn-primary', onclick: () => openShoeDialog(null) }, 'Add your own first pair'),
      h('button', { type: 'button', class: 'btn', onclick: () => { state.useDemo = false; renderCurrent(true); } }, 'Hide the samples')));
  }
  out.push(h('div', { class: 'actions' },
    h('button', { type: 'button', class: 'btn btn-primary', onclick: startOver }, 'Start over'),
    h('button', { type: 'button', class: 'btn', onclick: () => go('shoes') }, 'Edit your shoes')));
  return h('section', {}, out);
}
function startOver() {
  state.formality = null; state.w = { tempText: '', condition: 'unknown', source: 'none', meta: null }; state.trousers = '';
  go('today', 1);
  announce('Starting over.');
}

function reasonLists(r) {
  return [
    r.reasons.length ? [h('p', { class: 'lst-h' }, 'Why'), h('ul', { class: 'lst' }, r.reasons.map((x) => h('li', {}, x)))] : null,
    r.cautions.length ? [h('p', { class: 'lst-h c' }, 'Cautions'), h('ul', { class: 'lst c' }, r.cautions.map((x) => h('li', {}, x)))] : null,
  ];
}
function breakdownNode(r) {
  const b = r.breakdown;
  return h('details', {}, h('summary', {}, 'How this was scored'),
    h('dl', { class: 'bd' },
      h('dt', {}, 'Weather'), h('dd', {}, `${b.weather.status}, ${pts(b.weather.points)} of ${b.weather.max}`),
      h('dt', {}, 'Formality'), h('dd', {}, `${b.formality.status}, ${pts(b.formality.points)} of ${b.formality.max}`),
      b.trousers ? [h('dt', {}, 'Trousers'), h('dd', {}, `${b.trousers.status}, ${pts(b.trousers.points)} of ${b.trousers.max}`)] : null,
      h('dt', {}, 'Thick socks'), h('dd', {}, b.socks.applied ? `+${b.socks.points} (cold day, shoe fits them)` : 'no adjustment')),
    h('p', { class: 'small' }, 'The score is a ranking aid built from the answers above, not a measurement.'));
}
function heroNode(r, shoe, message) {
  return h('article', { class: 'hero', 'aria-label': 'Top pick' },
    h('div', {}, h('p', { class: 'kicker' }, 'Today’s pick'), h('h3', { class: 'hero-name' }, r.name),
      h('p', {}, h('span', { class: 'verdict good' }, VERDICT[r.verdict])), h('p', { class: 'lede', style: null }, message),
      h('p', { class: 'score' }, String(r.score), ' ', h('small', {}, 'of 100')), breakdownNode(r)),
    h('div', {}, photoNode(shoe, true), creditNode(shoe), reasonLists(r)));
}
function rowNode(r, shoe) {
  return h('li', { class: 'row' },
    h('p', { class: 'rank', 'aria-label': `Rank ${r.rank}` }, String(r.rank)),
    h('div', { class: 'row-body' }, h('h3', {}, r.name),
      h('p', {}, h('span', { class: 'verdict ' + r.verdict }, VERDICT[r.verdict])),
      h('p', { class: 'score' }, String(r.score), ' ', h('small', {}, 'of 100')), breakdownNode(r)),
    h('div', { class: 'row-side' }, shoe && shoe.photo ? [photoNode(shoe, false), creditNode(shoe)] : null, reasonLists(r)));
}

function emptyState() {
  return h('div', { class: 'empty' },
    h('h3', {}, 'There are no shoes to choose from yet'),
    h('p', {}, 'The recommendation only ever uses shoes you add, and only what you tell it about them. Nothing is guessed. A few minutes now means every later morning takes seconds.'),
    h('ol', {},
      h('li', {}, 'Add each pair with a name and how formal it is, from 1 to 5.'),
      h('li', {}, 'Mark which weather it is suitable for. Leave it unrecorded if you are unsure; it will then never count as weatherproof.'),
      h('li', {}, 'Say whether it takes thick socks, and list the trousers you actually wear it with.'),
      h('li', {}, 'Optionally add a photo of your own, or look for a lookalike on Wikimedia Commons.')),
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn btn-primary', onclick: () => openShoeDialog(null) }, 'Add your first pair'),
      h('button', { type: 'button', class: 'btn', onclick: () => { state.useDemo = true; renderCurrent(true); announce('Showing sample shoes.'); } }, 'Preview with sample shoes')),
    h('p', { class: 'small' }, 'Sample shoes are labelled as samples, are never added to your collection and are never saved.'));
}

// ── Your shoes ───────────────────────────────────────────────────────────────
const fmtWeather = (w) => (w === null ? 'Not recorded' : w.length ? w.map(cap).join(', ') : 'None of dry, rain or snow');
const fmtSocks = (v) => (v === true ? 'Yes' : v === false ? 'No' : 'Unknown');

function renderShoes() {
  const n = state.shoes.length;
  const top = [
    ...heading('The collection', n ? `Your shoes, ${n}` : 'Your shoes'),
    h('p', { class: 'lede' }, `${statusText()} Changes here apply to the recommendation straight away.`),
    h('div', { class: 'actions', style: null }, h('button', { type: 'button', class: 'btn btn-primary', onclick: () => openShoeDialog(null) }, 'Add a pair'),
      n ? h('button', { type: 'button', class: 'btn', onclick: () => go('today', state.formality ? 4 : 1) }, 'Back to recommendation') : null),
  ];
  if (!n) {
    return h('div', { class: 'shoes-view' }, top, emptyState());
  }
  return h('div', { class: 'shoes-view' }, top,
    h('ul', { class: 'rows', style: null }, state.shoes.map((s) => h('li', { class: 'shoe' },
      photoNode(s, false),
      h('div', {}, h('h3', {}, s.name),
        h('dl', { class: 'facts' },
          h('dt', {}, 'Formality'), h('dd', {}, `${s.formality}, ${FORMALITY_LABELS[s.formality]}`),
          h('dt', {}, 'Weather'), h('dd', {}, fmtWeather(s.weather)),
          h('dt', {}, 'Thick socks'), h('dd', {}, fmtSocks(s.thickSocks)),
          h('dt', {}, 'Trousers'), h('dd', {}, s.trousers || 'Not recorded')),
        creditNode(s)),
      h('div', { class: 'shoe-actions' },
        h('button', { type: 'button', class: 'btn btn-sm', 'aria-label': `Edit ${s.name}`, onclick: () => openShoeDialog(s) }, 'Edit'),
        h('button', { type: 'button', class: 'btn btn-sm btn-danger', 'aria-label': `Delete ${s.name}`, onclick: () => deleteShoe(s) }, 'Delete'))))));
}
async function deleteShoe(s) {
  const ok = await confirmBox(`Delete “${s.name}”?`, state.mode === 'saved' ? 'It will be removed from this page and from the copy saved on this browser.' : 'It will be removed from this page.', 'Delete');
  if (!ok) return;
  state.shoes = state.shoes.filter((x) => x.id !== s.id);
  persist(); renderCurrent(true);
  announce(`Deleted ${s.name}.`);
}

// ── shoe form (add / edit) ───────────────────────────────────────────────────
function photoErrorText(e) {
  if (e instanceof PhotoError) return { type: 'That file is not a JPEG, PNG, WebP or GIF image.', size: 'That image is over 20 MB. Choose a smaller one.', decode: 'This browser could not read that image.' }[e.kind];
  if (e instanceof NetError) return { http: `Wikimedia answered with an error (HTTP ${e.status}).`, timeout: 'Wikimedia did not answer in time.', network: 'Wikimedia could not be reached (you may be offline, or a blocker stopped the request).', 'too-large': 'The image was too large to use.', 'bad-json': 'Wikimedia replied with data this page could not read.' }[e.kind] ?? 'The request failed.';
  return 'Something went wrong with that image.';
}

function openShoeDialog(existing) {
  const d = $('#dlg-shoe');
  const live = { closed: false };
  d.addEventListener('close', () => { live.closed = true; }, { once: true });
  let photo = existing && existing.photo ? existing.photo : null;
  const cs = { open: false, term: '', busy: false, msg: '', cands: null };

  const name = h('input', { class: 'input', id: 'f-name', type: 'text', required: true, maxlength: '80', value: existing ? existing.name : '', autocomplete: 'off' });
  const fRadios = [1, 2, 3, 4, 5].map((n) => h('label', { class: 'opt' },
    h('input', { type: 'radio', name: 'f-form', value: String(n), required: n === 1, checked: existing ? existing.formality === n : false }),
    h('span', {}, h('b', {}, String(n)), FORMALITY_LABELS[n])));
  const unrec = h('input', { type: 'checkbox', id: 'w-unrec', checked: existing ? existing.weather === null : true });
  const wBoxes = ['dry', 'rain', 'snow'].map((t) => h('input', { type: 'checkbox', value: t, checked: !!(existing && existing.weather && existing.weather.includes(t)), disabled: unrec.checked }));
  unrec.addEventListener('change', () => wBoxes.forEach((b) => { b.disabled = unrec.checked; if (unrec.checked) b.checked = false; }));
  const socks = [['yes', 'Yes'], ['no', 'No'], ['unknown', 'Don’t know']].map(([v, l]) => h('label', { class: 'opt' },
    h('input', { type: 'radio', name: 'f-socks', value: v, checked: (existing ? (existing.thickSocks === true ? 'yes' : existing.thickSocks === false ? 'no' : 'unknown') : 'unknown') === v }), h('span', {}, l)));
  const trousers = h('input', { class: 'input', id: 'f-tr', type: 'text', maxlength: '400', value: existing ? existing.trousers : '', autocomplete: 'off' });
  const formErr = h('p', { class: 'err-msg', role: 'alert' });
  const photoHost = h('div', {});
  const file = h('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp,image/gif', hidden: true, onchange: async () => {
    const f = file.files && file.files[0];
    file.value = '';
    if (!f) return;
    photoMsg.textContent = 'Resizing…';
    try { photo = { src: await blobToSmallDataUrl(f), source: 'upload' }; photoMsg.textContent = ''; } catch (e) { photoMsg.textContent = photoErrorText(e); }
    drawPhoto();
  } });
  const photoMsg = h('p', { class: 'err-msg', role: 'status' });

  function drawPhoto() {
    const shown = { name: name.value.trim() || 'this shoe', photo };
    photoHost.replaceChildren(
      h('div', { class: 'photo-box' }, photoNode(shown, false),
        h('div', {}, creditNode(shown) ?? h('p', { class: 'small' }, 'No photo. Optional.'),
          h('div', { class: 'actions', style: null },
            h('button', { type: 'button', class: 'btn btn-sm', onclick: () => file.click() }, photo ? 'Replace with my photo' : 'Upload my photo'),
            h('button', { type: 'button', class: 'btn btn-sm', 'aria-expanded': String(cs.open), onclick: () => { cs.open = !cs.open; if (cs.open && !cs.term) cs.term = cleanSearchTerm(`${name.value} shoe`); drawPhoto(); if (cs.open) $('#cs-term').focus(); } }, 'Search Wikimedia Commons'),
            photo ? h('button', { type: 'button', class: 'btn btn-sm btn-danger', onclick: () => { photo = null; photoMsg.textContent = ''; drawPhoto(); } }, 'Remove photo') : null))),
      photoMsg, ...(cs.open ? [commonsPanel()] : []));
  }

  function commonsPanel() {
    const term = h('input', { class: 'input', id: 'cs-term', type: 'text', maxlength: '100', value: cs.term, autocomplete: 'off', oninput: () => { cs.term = term.value; },
      onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); search(); } } });
    const msg = h('p', { class: cs.msgErr ? 'err-msg' : 'small', role: 'status' }, cs.msg);
    return h('div', { class: 'cs' },
      h('p', { class: 'notice' }, 'Pressing Search sends the search words below, and your IP address, to Wikimedia Commons (commons.wikimedia.org). The words start from your shoe’s name, so check them: they may contain shoe details. Your collection is not uploaded. When results appear, your browser automatically fetches their preview thumbnails from Wikimedia’s servers (upload.wikimedia.org or thumb.wikimedia.org), and choosing an image downloads a small copy. Nothing is requested before you press.'),
      h('div', { class: 'field' }, h('label', { class: 'label', for: 'cs-term' }, 'Search words (editable)'), term),
      h('div', { class: 'actions', style: null },
        h('button', { type: 'button', class: 'btn btn-sm btn-primary', disabled: cs.busy, onclick: search }, cs.busy ? 'Searching…' : 'Search'),
        h('button', { type: 'button', class: 'btn btn-sm', onclick: () => { cs.open = false; cs.cands = null; cs.msg = ''; drawPhoto(); } }, 'Skip, use no image from Commons')),
      msg,
      cs.cands && cs.cands.length ? h('div', {},
        h('p', { class: 'alert' }, h('strong', {}, 'Possible matches only'), 'Commons results are found by keyword. An image may show a different shoe, brand or colour than yours, and nothing here is chosen until you press “Use this image”. Check the file page for the licence and credit.'),
        h('ul', { class: 'cands' }, cs.cands.map(candNode))) : null);
  }
  function candNode(c) {
    const img = h('img', { src: c.thumbUrl, alt: `Candidate image: ${c.title}`, loading: 'lazy', referrerpolicy: 'no-referrer', width: '112', height: '112' });
    img.addEventListener('error', () => img.replaceWith(h('div', { class: 'thumb' }, 'Preview failed')));
    return h('li', { class: 'cand' }, img,
      h('div', {}, h('p', { class: 'ct' }, c.title), c.description ? h('p', {}, c.description) : null,
        h('p', {}, `Credit: ${c.author || 'not given in metadata'} · License: ${c.license || 'not given in metadata'}`),
        h('p', {}, c.licenseUrl ? [h('a', { href: c.licenseUrl, target: '_blank', rel: 'noopener noreferrer' }, 'License'), ' · '] : null,
          h('a', { href: c.fileUrl, target: '_blank', rel: 'noopener noreferrer' }, 'File page on Commons')),
        h('button', { type: 'button', class: 'btn btn-sm', 'aria-label': `Use image: ${c.title}`, onclick: () => pick(c) }, 'Use this image')));
  }
  async function search() {
    const term = cleanSearchTerm(cs.term);
    if (!term) { cs.msg = 'Enter some search words first.'; cs.msgErr = true; drawPhoto(); return; }
    cs.busy = true; cs.msg = 'Searching Wikimedia Commons…'; cs.msgErr = false; cs.cands = null; drawPhoto();
    try {
      const list = parseCommons(await fetchJson(commonsSearchUrl(term)));
      cs.cands = list;
      cs.msg = list.length ? `${list.length} possible match${list.length === 1 ? '' : 'es'} for “${term}”.` : 'No usable images found. Try other words, or upload your own photo.';
      cs.msgErr = false;
    } catch (e) { cs.msg = `${photoErrorText(e)} Nothing was chosen. You can upload your own photo instead.`; cs.msgErr = true; }
    cs.busy = false;
    if (live.closed) return;
    drawPhoto();
    announce(cs.msg);
  }
  async function pick(c) {
    cs.msg = 'Downloading a small copy…'; cs.msgErr = false; drawPhoto();
    try {
      const url = await blobToSmallDataUrl(await fetchBlob(c.thumbUrl));
      if (live.closed) return;
      photo = { src: url, source: 'commons', credit: { title: c.title, author: c.author, license: c.license, licenseUrl: c.licenseUrl, fileUrl: c.fileUrl } };
      cs.open = false; cs.cands = null; cs.msg = ''; photoMsg.textContent = '';
      drawPhoto(); announce('Image chosen. It is marked as an unverified match.');
    } catch (e) {
      if (live.closed) return;
      cs.msg = `${photoErrorText(e)} No image was chosen.`; cs.msgErr = true; drawPhoto();
    }
  }
  drawPhoto();

  const submit = (ev) => {
    ev.preventDefault();
    const f = d.querySelector('input[name="f-form"]:checked');
    const used = new Set(state.shoes.filter((s) => !existing || s.id !== existing.id).map((s) => s.id));
    if (!existing && state.shoes.length >= MAX_SHOES) { formErr.textContent = `You can keep up to ${MAX_SHOES} shoes. Delete one first.`; return; }
    const shoe = sanitizeShoe({
      id: existing ? existing.id : newId(), name: name.value, formality: f ? Number(f.value) : null,
      weather: unrec.checked ? null : wBoxes.filter((b) => b.checked).map((b) => b.value),
      thickSocks: { yes: true, no: false, unknown: null }[d.querySelector('input[name="f-socks"]:checked')?.value ?? 'unknown'],
      trousers: trousers.value, photo,
    }, used);
    if (!shoe) { formErr.textContent = 'Give the shoe a name and a formality from 1 to 5.'; return; }
    state.shoes = existing ? state.shoes.map((s) => (s.id === existing.id ? shoe : s)) : [...state.shoes, shoe];
    state.useDemo = false;
    persist();
    d.close();
    if (state.view === 'today' && state.step !== 4) state.view = 'shoes';
    renderCurrent(true);
    announce(`${existing ? 'Updated' : 'Added'} ${shoe.name}: ${saveWording()}.`);
  };

  d.replaceChildren(h('form', { class: 'dlg', onsubmit: submit },
    h('div', { class: 'dlg-top' }, h('div', {}, h('p', { class: 'kicker' }, existing ? 'Edit' : 'New pair'), h('h2', { id: 'dlg-shoe-h' }, existing ? 'Edit this shoe' : 'Add a shoe'))),
    state.mode === 'undecided' ? h('p', { class: 'alert' }, 'You have not chosen whether to save on this browser yet, so this shoe will vanish when you refresh. Use the choice at the top of the page, or “Privacy & storage”.') : null,
    h('div', { class: 'field' }, h('label', { class: 'label', for: 'f-name' }, 'Name'), name),
    h('fieldset', { class: 'field' }, h('legend', { class: 'label' }, 'Formality (1 casual, 5 formal)'), h('div', { class: 'seg five' }, fRadios)),
    h('fieldset', { class: 'field' }, h('legend', { class: 'label' }, 'Suitable for'),
      h('div', { class: 'seg four' },
        ['dry', 'rain', 'snow'].map((t, i) => h('label', { class: 'opt' }, wBoxes[i], h('span', {}, cap(t)))),
        h('label', { class: 'opt' }, unrec, h('span', {}, 'Not recorded'))),
      h('span', { class: 'hint' }, 'Not recorded shoes are never assumed weatherproof. Tick nothing at all to say it suits none of them.')),
    h('fieldset', { class: 'field' }, h('legend', { class: 'label' }, 'Fits thick socks?'), h('div', { class: 'seg three' }, socks)),
    h('div', { class: 'field' }, h('label', { class: 'label', for: 'f-tr' }, 'Trousers it goes with'), trousers,
      h('span', { class: 'hint' }, 'Your own words, separated by commas, for example: jeans, grey chinos, suit trousers. Leave blank if you have not decided.')),
    h('div', { class: 'field' }, h('p', { class: 'label' }, 'Photo (optional)'),
      h('p', { class: 'hint' }, 'A photo you upload is shrunk in your browser to a small copy; location data in it is dropped. It stays on your device' + (state.mode === 'saved' ? ' (saved with your shoes, because you chose to save).' : ' and lasts only for this visit.')),
      file, photoHost),
    formErr,
    h('div', { class: 'actions' },
      h('button', { type: 'button', class: 'btn', onclick: () => d.close() }, 'Cancel'),
      h('button', { type: 'submit', class: 'btn btn-primary' }, existing ? 'Save changes' : 'Add shoe'))));
  d.showModal();
}

// ── boot ─────────────────────────────────────────────────────────────────────
function boot() {
  initStorage();
  $('#today-date').textContent = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  document.querySelectorAll('.tab[data-view]').forEach((b) => b.addEventListener('click', () => go(b.dataset.view, null, true)));
  $('#btn-settings').addEventListener('click', openSettings);
  window.addEventListener('storage', (e) => {
    if (!storage || e.storageArea !== storage || (e.key !== null && e.key !== KEY_CONSENT && e.key !== KEY_SHOES)) return;
    if (state.mode !== 'saved') return;
    const r = load(storage);
    if (!r.consent) { state.mode = 'session'; state.shoes = []; state.notice = { kind: 'info', text: 'Saving was turned off in another tab, so the saved shoes were erased.' }; }
    else state.shoes = r.shoes;
    renderCurrent();
  });
  renderCurrent();
}
boot();
