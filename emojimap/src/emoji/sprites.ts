// Twemoji SVGs, loaded once and pre-rendered to bitmaps per pixel size.
export const TWEMOJI_BASE = 'https://cdn.jsdelivr.net/gh/jdecked/twemoji@latest/assets/svg/';

export function twemojiFile(emoji: string): string {
  const cps = [...emoji].map((ch) => ch.codePointAt(0)!);
  // Twemoji drops the U+FE0F variation selector unless the sequence contains a ZWJ.
  const keep = cps.includes(0x200d) ? cps : cps.filter((c) => c !== 0xfe0f);
  return keep.map((c) => c.toString(16)).join('-') + '.svg';
}

const images = new Map<string, Promise<HTMLImageElement | null>>();
const bitmaps = new Map<number, Map<string, HTMLCanvasElement | null>>();

function loadImage(emoji: string): Promise<HTMLImageElement | null> {
  let p = images.get(emoji);
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = TWEMOJI_BASE + twemojiFile(emoji);
    });
    images.set(emoji, p);
  }
  return p;
}

/** Make sure every emoji is loaded and rasterised at `size` device pixels. */
export async function prepareSprites(emojis: Iterable<string>, size: number): Promise<void> {
  let bySize = bitmaps.get(size);
  if (bySize) { bitmaps.delete(size); bitmaps.set(size, bySize); } // LRU touch
  // Each window resize / emoji-size change adds a set of sizes; forget the oldest.
  while (bitmaps.size > 40) bitmaps.delete(bitmaps.keys().next().value!);
  if (!bySize) bitmaps.set(size, (bySize = new Map()));
  const m = bySize;
  await Promise.all(
    [...new Set(emojis)].map(async (e) => {
      if (m.has(e)) return;
      const img = await loadImage(e);
      if (!img) return void m.set(e, null);
      const c = document.createElement('canvas');
      c.width = c.height = size;
      c.getContext('2d')!.drawImage(img, 0, 0, size, size);
      m.set(e, c);
    }),
  );
}

export function sprite(emoji: string, size: number): HTMLCanvasElement | null {
  return bitmaps.get(size)?.get(emoji) ?? null;
}
