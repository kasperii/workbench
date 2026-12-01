// OpenFreeMap vector tiles (OpenMapTiles schema), fetched live and cached in memory.
import { VectorTile } from '@mapbox/vector-tile';
import { PbfReader } from 'pbf';
import type { GridGeo } from '../grid/geo';

const TILEJSON = 'https://tiles.openfreemap.org/planet';

let template: Promise<string> | null = null;
const cache = new Map<string, Promise<VectorTile | null>>();
const MAX_TILES = 96; // per worker; z14 city tiles can be ~1 MB

function tileTemplate(): Promise<string> {
  template ??= fetchRetry(TILEJSON)
    .then((r) => r.json())
    .then((j: { tiles: string[] }) => j.tiles[0])
    .catch((e) => {
      template = null; // don't remember a failure: the next tile asks again
      throw e;
    });
  return template;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** fetch with retries for network errors, 429 (rate limited) and 5xx. */
async function fetchRetry(url: string, tries = 4): Promise<Response> {
  for (let k = 0; ; k++) {
    try {
      const r = await fetch(url);
      if (r.ok || r.status === 404 || r.status === 204 || k >= tries - 1) return r;
      if (r.status !== 429 && r.status < 500) return r;
    } catch (e) {
      if (k >= tries - 1) throw e;
    }
    await sleep(400 * 2 ** k + Math.random() * 300);
  }
}

/**
 * A decoded tile, or null when the server says there is no tile (404/204: empty sea, etc.).
 * Any other failure rejects, so the chunk fails and is retried instead of being built
 * (and cached) as empty land.
 */
export function getTile(z: number, x: number, y: number): Promise<VectorTile | null> {
  const key = `${z}/${x}/${y}`;
  let p = cache.get(key);
  if (!p) {
    p = tileTemplate()
      .then((t) => fetchRetry(t.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y))))
      .then(async (r) => {
        if (r.status === 404 || r.status === 204) return null;
        if (!r.ok) throw new Error(`tile ${key}: HTTP ${r.status}`);
        return new VectorTile(new PbfReader(new Uint8Array(await r.arrayBuffer())));
      });
    p.catch(() => cache.delete(key)); // let the next request try again
    cache.set(key, p);
    while (cache.size > MAX_TILES) cache.delete(cache.keys().next().value!);
  } else {
    cache.delete(key);
    cache.set(key, p); // LRU touch
  }
  return p;
}

export interface TileRef {
  z: number;
  x: number;
  y: number;
}

export function tilesFor(g: GridGeo, z: number): TileRef[] {
  const n = 2 ** z;
  const x0 = Math.floor(g.x0 * n);
  const x1 = Math.floor((g.x0 + g.cell * g.cols) * n);
  const y0 = Math.floor(g.y0 * n);
  const y1 = Math.floor((g.y0 + g.cell * g.rows) * n);
  const out: TileRef[] = [];
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) out.push({ z, x, y });
  return out;
}

/** A feature with its geometry converted to grid coordinates (1 unit = 1 cell). */
export interface GridFeature {
  layer: string;
  props: Record<string, number | string | boolean>;
  type: 1 | 2 | 3; // point, line, polygon
  rings: { x: number; y: number }[][];
}

export async function loadFeatures(
  g: GridGeo,
  z: number,
  layers: string[],
  onProgress?: (done: number, total: number) => void,
): Promise<GridFeature[]> {
  const refs = tilesFor(g, z);
  let done = 0;
  const n0 = 2 ** z;
  const tiles = await Promise.all(
    refs.map((ref) =>
      // x wraps around the date line; y outside the world has no tile.
      (ref.y < 0 || ref.y >= n0 ? Promise.resolve(null) : getTile(ref.z, ((ref.x % n0) + n0) % n0, ref.y)).then((t) => {
        onProgress?.(++done, refs.length);
        return { ref, t };
      }),
    ),
  );
  const n = 2 ** z;
  const out: GridFeature[] = [];
  for (const { ref, t } of tiles) {
    if (!t) continue;
    for (const name of layers) {
      const layer = t.layers[name];
      if (!layer) continue;
      const ext = layer.extent;
      for (let i = 0; i < layer.length; i++) {
        const f = layer.feature(i);
        if (f.type === 0) continue;
        const rings = f.loadGeometry().map((ring) =>
          ring.map((p) => ({
            x: ((ref.x + p.x / ext) / n - g.x0) / g.cell,
            y: ((ref.y + p.y / ext) / n - g.y0) / g.cell,
          })),
        );
        out.push({ layer: name, props: f.properties, type: f.type, rings });
      }
    }
  }
  return out;
}
