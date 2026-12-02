// Resize and compress a user-supplied (or Commons-supplied) image in the browser, using only built-ins.
// Re-encoding through a canvas drops EXIF metadata (including GPS position) from the stored copy.
import { MAX_PHOTO_CHARS } from './safe.js';

export class PhotoError extends Error {
  constructor(kind) { super(kind); this.kind = kind; }
}
const OK = /^image\/(jpeg|png|webp|gif)$/;

async function decode(blob) {
  if (typeof createImageBitmap === 'function') {
    try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch { /* try next */ }
    try { return await createImageBitmap(blob); } catch { /* try img element */ }
  }
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new PhotoError('decode')); };
    img.src = url;
  });
}

/** Returns a small JPEG data URL (longest side ≤ 360px, ideally under ~90 kB of text). */
export async function blobToSmallDataUrl(blob) {
  if (!blob || !OK.test(blob.type)) throw new PhotoError('type');
  if (blob.size > 20000000) throw new PhotoError('size');
  let bmp;
  try { bmp = await decode(blob); } catch { throw new PhotoError('decode'); }
  const w = bmp.width || bmp.naturalWidth, h = bmp.height || bmp.naturalHeight;
  if (!w || !h || w * h > 120000000) { bmp.close?.(); throw new PhotoError('decode'); }
  let max = 360, q = 0.75, url = '';
  for (let i = 0; i < 5; i++) {
    const scale = Math.min(1, max / Math.max(w, h));
    const cv = document.createElement('canvas');
    cv.width = Math.max(1, Math.round(w * scale));
    cv.height = Math.max(1, Math.round(h * scale));
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(bmp, 0, 0, cv.width, cv.height);
    url = cv.toDataURL('image/jpeg', q);
    if (url.length <= 90000) break;
    max *= 0.8; q -= 0.08;
  }
  bmp.close?.();
  if (!/^data:image\/jpeg;base64,/.test(url) || url.length > MAX_PHOTO_CHARS) throw new PhotoError('decode');
  return url;
}
