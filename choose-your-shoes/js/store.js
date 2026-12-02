// Browser storage for the shoe collection. Privacy rules enforced here:
//  - nothing is ever written (no probe key either) until enable() is called after an explicit opt-in;
//  - every key lives under PREFIX, and revoke() deletes only keys under PREFIX;
//  - stored data is untrusted: load() re-validates every field;
//  - save()/enable() report failure honestly (quota, blocked) and never claim success they did not have.
// All functions take the Storage object as a parameter so they can be tested with a fake.
import { cleanText } from '../engine.mjs';
import { safeHttpsUrl, htmlToText, isPhotoDataUrl, HOSTS } from './safe.js';

export const PREFIX = 'kasperii.choose-your-shoes.';
export const KEY_CONSENT = PREFIX + 'v1:consent';
export const KEY_SHOES = PREFIX + 'v1:shoes';
export const MAX_SHOES = 60;
export const WEATHER_TAGS = ['dry', 'rain', 'snow'];

/** Returns window.localStorage if it can be READ, else null. Never writes. */
export function getLocalStorage() {
  try {
    const s = globalThis.localStorage;
    if (!s) return null;
    s.getItem(KEY_CONSENT);
    return s;
  } catch { return null; }
}

export function classify(e) {
  const n = e && e.name;
  if (n === 'QuotaExceededError' || n === 'NS_ERROR_DOM_QUOTA_REACHED' || (e && (e.code === 22 || e.code === 1014))) return 'quota';
  if (n === 'SecurityError') return 'blocked';
  return 'error';
}

export function newId() {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return 's' + c.randomUUID().replace(/-/g, '').slice(0, 16);
  return 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

export function sanitizePhoto(p) {
  if (!p || typeof p !== 'object' || !isPhotoDataUrl(p.src)) return null;
  if (p.source === 'upload') return { src: p.src, source: 'upload' };
  if (p.source !== 'commons') return null;
  const c = p.credit && typeof p.credit === 'object' ? p.credit : {};
  const fileUrl = safeHttpsUrl(c.fileUrl, HOSTS.file);
  if (!fileUrl) return null; // never keep a Commons image without a link back to its file page
  return {
    src: p.src, source: 'commons',
    credit: {
      title: htmlToText(String(c.title ?? ''), 160),
      author: htmlToText(String(c.author ?? ''), 160),
      license: htmlToText(String(c.license ?? ''), 80),
      licenseUrl: safeHttpsUrl(c.licenseUrl, HOSTS.license),
      fileUrl,
    },
  };
}

/** Validate/normalise one shoe in the single stored format. Returns null if unusable. */
export function sanitizeShoe(raw, usedIds = new Set()) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const name = cleanText(raw.name, 80);
  const f = typeof raw.formality === 'string' ? Number(raw.formality) : raw.formality;
  if (!name || !Number.isInteger(f) || f < 1 || f > 5) return null;
  let weather = null; // null = not recorded
  if (Array.isArray(raw.weather)) weather = WEATHER_TAGS.filter((t) => raw.weather.includes(t));
  const thickSocks = raw.thickSocks === true ? true : raw.thickSocks === false ? false : null;
  let trousers = '';
  if (typeof raw.trousers === 'string') trousers = cleanText(raw.trousers, 400);
  else if (Array.isArray(raw.trousers)) trousers = cleanText(raw.trousers.filter((x) => typeof x === 'string').join(', '), 400);
  let id = typeof raw.id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(raw.id) ? raw.id : '';
  if (!id || usedIds.has(id)) id = newId();
  usedIds.add(id);
  return { id, name, formality: f, weather, thickSocks, trousers, photo: sanitizePhoto(raw.photo) };
}

export function sanitizeList(arr) {
  const used = new Set();
  return (Array.isArray(arr) ? arr : []).slice(0, MAX_SHOES).map((r) => sanitizeShoe(r, used)).filter(Boolean);
}

/** Read saved state. Reads only; consent counts only if the flag is exactly "1". */
export function load(storage) {
  try {
    if (storage.getItem(KEY_CONSENT) !== '1') return { consent: false, shoes: [] };
    const raw = storage.getItem(KEY_SHOES);
    if (raw == null) return { consent: true, shoes: [] };
    let data;
    try { data = JSON.parse(raw); } catch { return { consent: true, shoes: [], problem: 'unreadable' }; }
    if (!data || data.v !== 1 || !Array.isArray(data.shoes)) return { consent: true, shoes: [], problem: 'unreadable' };
    const shoes = sanitizeList(data.shoes);
    return { consent: true, shoes, problem: shoes.length < data.shoes.length ? 'partial' : undefined };
  } catch { return { consent: false, shoes: [], problem: 'read-failed' }; }
}

const toStored = (s, withPhotos) => ({
  id: s.id, name: s.name, formality: s.formality, weather: s.weather, thickSocks: s.thickSocks,
  trousers: s.trousers, photo: withPhotos ? s.photo ?? null : null,
});

/** Persist the collection. On quota failure retries without photos. A failed write leaves the previous stored value untouched. */
export function save(storage, shoes) {
  const write = (withPhotos) => storage.setItem(KEY_SHOES, JSON.stringify({ v: 1, shoes: shoes.map((s) => toStored(s, withPhotos)) }));
  try { write(true); return { ok: true, photosDropped: false }; } catch (e) {
    const kind = classify(e);
    if (kind === 'quota' && shoes.some((s) => s.photo)) {
      try { write(false); return { ok: true, photosDropped: true }; } catch (e2) { return { ok: false, error: classify(e2) }; }
    }
    return { ok: false, error: kind };
  }
}

/** Opt in: write the consent flag, then the collection. If the collection cannot be written the flag is rolled back. */
export function enable(storage, shoes) {
  try { storage.setItem(KEY_CONSENT, '1'); } catch (e) { return { ok: false, error: classify(e) }; }
  const r = save(storage, shoes);
  if (!r.ok) { try { storage.removeItem(KEY_CONSENT); } catch { /* nothing more to do */ } }
  return r;
}

/** Revoke: delete every key under this app's prefix and nothing else. */
export function revoke(storage) {
  try {
    const keys = [];
    for (let i = 0; i < storage.length; i++) { const k = storage.key(i); if (k && k.startsWith(PREFIX)) keys.push(k); }
    keys.forEach((k) => storage.removeItem(k));
    return { ok: storage.getItem(KEY_CONSENT) === null && storage.getItem(KEY_SHOES) === null, removed: keys.length };
  } catch (e) { return { ok: false, error: classify(e) }; }
}
