// Sanitising helpers for untrusted text and URLs (Wikimedia metadata, stored data).
// Everything returned is plain text for textContent / setAttribute; nothing is ever parsed as HTML.
import { cleanText } from '../engine.mjs';

/** Reduce an HTML fragment (Commons metadata arrives as HTML) to plain, bounded text. */
export function htmlToText(input, max = 200) {
  if (typeof input !== 'string') return '';
  let s = input.slice(0, 5000)
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<[^>]*>/g, ' ');
  const named = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  s = s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const n = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isInteger(n) && n > 31 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : ' ';
    }
    return named[e.toLowerCase()] ?? m;
  });
  return cleanText(s, max);
}

export const HOSTS = Object.freeze({
  file: ['commons.wikimedia.org'],
  image: ['upload.wikimedia.org', 'thumb.wikimedia.org'],
  license: ['creativecommons.org', 'commons.wikimedia.org', 'www.gnu.org', 'en.wikipedia.org', 'wikimedia.org'],
});

/** Returns a normalised https URL only if its host is exactly one of `hosts`; otherwise null. */
export function safeHttpsUrl(url, hosts) {
  if (typeof url !== 'string' || url.length > 600) return null;
  const full = url.startsWith('//') ? 'https:' + url : url;
  try {
    const u = new URL(full);
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return null;
    return hosts.includes(u.hostname) ? u.href : null;
  } catch { return null; }
}

export const MAX_PHOTO_CHARS = 200000;
export function isPhotoDataUrl(s) {
  return typeof s === 'string' && s.length <= MAX_PHOTO_CHARS && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(s);
}
