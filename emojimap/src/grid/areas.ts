// Area pass: rasterise polygons per class onto a hidden canvas (SS×SS subpixels per cell)
// and accumulate how much of each cell every class covers, honouring class priority.
import type { GridFeature } from '../data/tiles';
import { AREA_CLASSES } from '../emoji/table';

export const SS = 4;

export interface AreaCoverage {
  /** coverage[cell * nClasses + classIndex] in 0..1 */
  coverage: Float32Array;
  nClasses: number;
}

export function rasterAreas(features: GridFeature[], cols: number, rows: number): AreaCoverage {
  const nClasses = AREA_CLASSES.length;
  const byClass: GridFeature[][] = AREA_CLASSES.map(() => []);
  for (const f of features) {
    if (f.type !== 3) continue;
    const i = AREA_CLASSES.findIndex((c) => c.match(f));
    if (i >= 0) byClass[i].push(f);
  }

  const w = cols * SS;
  const h = rows * SS;
  const canvas = new OffscreenCanvas(w, h);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const remaining = new Float32Array(w * h).fill(1);
  const coverage = new Float32Array(cols * rows * nClasses);
  const sub = 1 / (SS * SS);

  for (let ci = 0; ci < nClasses; ci++) {
    if (byClass[ci].length === 0) continue;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    for (const f of byClass[ci]) {
      for (const ring of f.rings) {
        ring.forEach((p, k) => (k === 0 ? ctx.moveTo(p.x * SS, p.y * SS) : ctx.lineTo(p.x * SS, p.y * SS)));
        ctx.closePath();
      }
    }
    ctx.fill('nonzero');
    const px = ctx.getImageData(0, 0, w, h).data;
    for (let y = 0; y < h; y++) {
      const row = ((y / SS) | 0) * cols;
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const a = px[i * 4 + 3] / 255;
        if (a === 0) continue;
        const cov = a * remaining[i];
        remaining[i] -= cov;
        coverage[(row + ((x / SS) | 0)) * nClasses + ci] += cov * sub;
      }
    }
  }
  return { coverage, nClasses };
}
