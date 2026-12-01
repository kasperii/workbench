// The global cell lattice. At zoom Z a cell is 2^-Z of the Web Mercator world square,
// so cell (gx, gy) is the same place forever, whatever the camera does.
import { normToLonLat, type GridGeo } from './geo';

export const CHUNK = 32; // cells per chunk side
export const MARGIN = 4; // extra cells built around a chunk, then cropped
export const REGION = 128; // landmark region side, in cells

const EARTH_CIRCUMFERENCE = 40075016.686;
const TARGET_CELL_M = 210; // auto zoom keeps cells within about 150–300 m

export const MIN_Z = 15;
/** Closest zoom you can go to (~10 m cells in Stockholm). */
export const MAX_Z = 21;
/** The starting zoom is never closer than this (~40 m cells in Stockholm). */
const BASE_MAX_Z = 19;

/** Zoom that gives roughly TARGET_CELL_M per cell at this latitude. */
export function baseZoomForLat(lat: number): number {
  const z = Math.round(Math.log2((EARTH_CIRCUMFERENCE * Math.cos((lat * Math.PI) / 180)) / TARGET_CELL_M));
  return Math.max(MIN_Z, Math.min(BASE_MAX_Z, z));
}

/** Tile zoom for cell zoom Z: tiles are 2^offset cells wide (16 or 32), capped at the max tile zoom 14. */
export const tileZoomFor = (Z: number, offset = 4) => Math.max(0, Math.min(14, Z - offset));

export function globalToLonLat(Z: number, gx: number, gy: number): [number, number] {
  const s = 2 ** Z;
  return normToLonLat(gx / s, gy / s);
}

/** Global cell coordinates (fractional) of a lon/lat at zoom Z. */
export function lonLatToGlobal(Z: number, lon: number, lat: number): [number, number] {
  const n = 2 ** Z, r = (lat * Math.PI) / 180;
  return [((lon + 180) / 360) * n, ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n];
}

export function cellMetersAt(Z: number, gy: number): number {
  const lat = globalToLonLat(Z, 0, gy)[1];
  return (EARTH_CIRCUMFERENCE * Math.cos((lat * Math.PI) / 180)) / 2 ** Z;
}

/** Geometry for building chunk (cx, cy) including its margin, in the format the raster passes use. */
export function chunkGeo(Z: number, cx: number, cy: number): GridGeo {
  const cell = 2 ** -Z;
  return {
    x0: (cx * CHUNK - MARGIN) * cell,
    y0: (cy * CHUNK - MARGIN) * cell,
    cell,
    cols: CHUNK + 2 * MARGIN,
    rows: CHUNK + 2 * MARGIN,
    cellMeters: cellMetersAt(Z, cy * CHUNK + CHUNK / 2),
  };
}

export const chunkKey = (Z: number, cx: number, cy: number) => `${Z}/${cx}/${cy}`;
