// Which country a point is in, from Natural Earth 1:50m borders (world-atlas, ~750 kB,
// fetched once in the background). Used for flags near cities and borders.
// Precision is a few km: fine for "somewhere near the border".
import countries from 'i18n-iso-countries';
import { feature } from 'topojson-client';
import type { GeometryCollection, Topology } from 'topojson-specification';
import url from 'world-atlas/countries-50m.json?url';

interface Poly {
  a2: string;
  rings: Float64Array[]; // [lon, lat, lon, lat, …]; first ring outer, rest holes
  bbox: [number, number, number, number];
}

/** Places without an ISO number in the data. */
const BY_NAME: Record<string, string> = { Kosovo: 'XK', Somaliland: 'SO', 'N. Cyprus': 'CY' };

const BUCKET = 2; // degrees
let index: Map<number, Poly[]> | null = null;
let loading: Promise<void> | null = null;
const listeners: (() => void)[] = [];

const bucketKey = (bx: number, by: number) => bx * 1000 + by;

/** Start loading (once); `onReady` runs when lookups start working. */
export function loadCountries(onReady?: () => void) {
  if (onReady) index ? onReady() : listeners.push(onReady);
  loading ??= fetch(url)
    .then((r) => r.json())
    .then((topo: Topology) => {
      const fc = feature(topo, topo.objects.countries as GeometryCollection<{ name: string }>);
      const m = new Map<number, Poly[]>();
      for (const f of fc.features) {
        const a2 = (f.id && countries.numericToAlpha2(String(f.id))) || BY_NAME[f.properties?.name ?? ''];
        if (!a2 || !f.geometry) continue;
        const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.type === 'MultiPolygon' ? f.geometry.coordinates : [];
        for (const rings of polys) {
          const flat = rings.map((r) => Float64Array.from(r.flat()));
          const o = flat[0];
          let x0 = 180, y0 = 90, x1 = -180, y1 = -90;
          for (let i = 0; i < o.length; i += 2) {
            x0 = Math.min(x0, o[i]); x1 = Math.max(x1, o[i]);
            y0 = Math.min(y0, o[i + 1]); y1 = Math.max(y1, o[i + 1]);
          }
          const p: Poly = { a2, rings: flat, bbox: [x0, y0, x1, y1] };
          for (let bx = Math.floor(x0 / BUCKET); bx <= Math.floor(x1 / BUCKET); bx++)
            for (let by = Math.floor(y0 / BUCKET); by <= Math.floor(y1 / BUCKET); by++) {
              const k = bucketKey(bx, by);
              (m.get(k) ?? m.set(k, []).get(k)!).push(p);
            }
        }
      }
      index = m;
      for (const f of listeners.splice(0)) f();
    })
    .catch((e) => {
      console.warn('country borders failed to load', e);
      loading = null;
    });
}

function inRing(r: Float64Array, x: number, y: number) {
  let inside = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const xi = r[i], yi = r[i + 1], xj = r[j], yj = r[j + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** ISO alpha-2 code of the country at a point, or null (sea, or borders not loaded yet). */
export function countryAt(lon: number, lat: number): string | null {
  if (!index) return null;
  const list = index.get(bucketKey(Math.floor(lon / BUCKET), Math.floor(lat / BUCKET)));
  if (!list) return null;
  for (const p of list) {
    const [x0, y0, x1, y1] = p.bbox;
    if (lon < x0 || lon > x1 || lat < y0 || lat > y1) continue;
    if (!inRing(p.rings[0], lon, lat)) continue;
    let hole = false;
    for (let k = 1; k < p.rings.length && !hole; k++) hole = inRing(p.rings[k], lon, lat);
    if (!hole) return p.a2;
  }
  return null;
}

export const countriesReady = () => index !== null;

/** 'SE' → 🇸🇪 */
export const flagOf = (a2: string) => String.fromCodePoint(...[...a2.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65));

export const isFlag = (e: string) => {
  const c = e.codePointAt(0)!;
  return c >= 0x1f1e6 && c <= 0x1f1ff;
};
