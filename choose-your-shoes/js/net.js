// Network access. Nothing here runs until a user action calls it. Two endpoints only:
//   api.open-meteo.com          (weather, after the location button)
//   commons.wikimedia.org / upload.wikimedia.org / thumb.wikimedia.org (image search / chosen thumbnail, after the search buttons)
import { cleanText } from '../engine.mjs';
import { htmlToText, safeHttpsUrl, HOSTS } from './safe.js';

export const roundCoord = (n) => Math.round(n * 100) / 100;

export function weatherUrl(lat, lon) {
  const u = new URL('https://api.open-meteo.com/v1/forecast');
  u.searchParams.set('latitude', String(roundCoord(lat)));
  u.searchParams.set('longitude', String(roundCoord(lon)));
  u.searchParams.set('current', 'temperature_2m,precipitation,rain,showers,snowfall,weather_code');
  u.searchParams.set('timezone', 'auto');
  return u.toString();
}

const WMO = {
  0: 'clear sky', 1: 'mainly clear', 2: 'partly cloudy', 3: 'overcast', 45: 'fog', 48: 'rime fog',
  51: 'light drizzle', 53: 'drizzle', 55: 'dense drizzle', 56: 'light freezing drizzle', 57: 'dense freezing drizzle',
  61: 'slight rain', 63: 'rain', 65: 'heavy rain', 66: 'light freezing rain', 67: 'heavy freezing rain',
  71: 'slight snow', 73: 'snow', 75: 'heavy snow', 77: 'snow grains', 80: 'slight rain showers', 81: 'rain showers',
  82: 'violent rain showers', 85: 'slight snow showers', 86: 'heavy snow showers', 95: 'thunderstorm',
  96: 'thunderstorm with slight hail', 99: 'thunderstorm with heavy hail',
};
const SNOW = new Set([71, 73, 75, 77, 85, 86]);
const RAIN = new Set([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99]);
const DRY = new Set([0, 1, 2, 3, 45, 48]);
const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);

/** Validate an Open-Meteo response and reduce it to what this page needs. Never trusts shape. */
export function parseWeather(json) {
  const c = json && typeof json === 'object' ? json.current : null;
  if (!c || typeof c !== 'object') return { ok: false, reason: 'shape' };
  const t = num(c.temperature_2m);
  if (t === null || t < -90 || t > 60) return { ok: false, reason: 'temperature' };
  const code = Number.isInteger(c.weather_code) ? c.weather_code : null;
  const snowfall = num(c.snowfall), rain = num(c.rain), showers = num(c.showers), precip = num(c.precipitation);
  let condition = 'unknown', note = '';
  const snowing = (snowfall ?? 0) > 0 || (code !== null && SNOW.has(code));
  const raining = (rain ?? 0) > 0 || (showers ?? 0) > 0 || (code !== null && RAIN.has(code));
  if (snowing) { condition = 'snow'; if (raining) note = 'Rain and snow were both reported; treated as snow.'; }
  else if (raining) condition = 'rain';
  else if ((precip ?? 0) > 0) condition = 'rain';
  else if (code !== null && DRY.has(code)) condition = 'dry';
  const time = typeof c.time === 'string' && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(c.time) ? c.time.replace('T', ' ') : null;
  const tz = typeof json.timezone_abbreviation === 'string' ? cleanText(json.timezone_abbreviation, 12) : '';
  return {
    ok: true, tempC: Math.round(t * 10) / 10, condition, note, time, tz,
    code, codeText: code === null ? 'no weather code' : (WMO[code] ?? `code ${code}`),
  };
}

export class NetError extends Error {
  constructor(kind, status) { super(kind); this.kind = kind; this.status = status; }
}

export async function fetchJson(url, { timeoutMs = 12000 } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer', mode: 'cors' });
    if (!res.ok) throw new NetError('http', res.status);
    const text = await res.text();
    if (text.length > 1500000) throw new NetError('too-large');
    try { return JSON.parse(text); } catch { throw new NetError('bad-json'); }
  } catch (e) {
    if (e instanceof NetError) throw e;
    throw new NetError(e && e.name === 'AbortError' ? 'timeout' : 'network');
  } finally { clearTimeout(timer); }
}

export async function fetchBlob(url, { timeoutMs = 15000, maxBytes = 3000000 } = {}) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: ctl.signal, credentials: 'omit', referrerPolicy: 'no-referrer', mode: 'cors' });
    if (!res.ok) throw new NetError('http', res.status);
    const blob = await res.blob();
    if (blob.size > maxBytes) throw new NetError('too-large');
    return blob;
  } catch (e) {
    if (e instanceof NetError) throw e;
    throw new NetError(e && e.name === 'AbortError' ? 'timeout' : 'network');
  } finally { clearTimeout(timer); }
}

/** Browser geolocation, only called from a click handler. Rejects with {code}. */
export function getPosition() {
  return new Promise((resolve, reject) => {
    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) return reject({ code: 'unsupported' });
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
      (e) => reject({ code: e.code === 1 ? 'denied' : e.code === 2 ? 'unavailable' : e.code === 3 ? 'timeout' : 'error' }),
      { enableHighAccuracy: false, timeout: 12000, maximumAge: 300000 },
    );
  });
}

// ── Wikimedia Commons ───────────────────────────────────────────────────────
export const cleanSearchTerm = (t) => cleanText(String(t ?? ''), 100);

export function commonsSearchUrl(term, limit = 8) {
  const u = new URL('https://commons.wikimedia.org/w/api.php');
  const p = u.searchParams;
  p.set('action', 'query'); p.set('format', 'json'); p.set('formatversion', '2'); p.set('origin', '*');
  p.set('generator', 'search'); p.set('gsrsearch', cleanSearchTerm(term) + ' filetype:bitmap');
  p.set('gsrnamespace', '6'); p.set('gsrlimit', String(limit));
  p.set('prop', 'imageinfo'); p.set('iiprop', 'url|mime|size|extmetadata'); p.set('iiurlwidth', '360');
  p.set('iiextmetadatafilter', 'ImageDescription|Artist|LicenseShortName|LicenseUrl|ObjectName');
  return u.toString();
}

const IMG_MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

/** Turn a Commons query response into safe, display-ready candidates (all text plain, all URLs host-checked). */
export function parseCommons(json, max = 8) {
  const pages = json && json.query && Array.isArray(json.query.pages) ? json.query.pages : [];
  const out = [];
  for (const pg of pages) {
    const info = pg && Array.isArray(pg.imageinfo) ? pg.imageinfo[0] : null;
    if (!info || typeof info !== 'object' || !IMG_MIME.has(info.mime)) continue;
    const thumbUrl = safeHttpsUrl(info.thumburl, HOSTS.image);
    const fileUrl = safeHttpsUrl(info.descriptionurl, HOSTS.file);
    if (!thumbUrl || !fileUrl) continue;
    const md = info.extmetadata && typeof info.extmetadata === 'object' ? info.extmetadata : {};
    const val = (k) => (md[k] && typeof md[k].value === 'string' ? md[k].value : '');
    const rawTitle = typeof pg.title === 'string' ? pg.title.replace(/^File:/i, '').replace(/\.[A-Za-z0-9]{2,5}$/, '') : '';
    out.push({
      index: Number.isInteger(pg.index) ? pg.index : 999,
      title: htmlToText(rawTitle.replace(/_/g, ' '), 120) || 'Untitled file',
      description: htmlToText(val('ImageDescription'), 160),
      author: htmlToText(val('Artist'), 120),
      license: htmlToText(val('LicenseShortName'), 60),
      licenseUrl: safeHttpsUrl(val('LicenseUrl'), HOSTS.license),
      thumbUrl, fileUrl,
    });
  }
  return out.sort((a, b) => a.index - b.index).slice(0, max);
}
