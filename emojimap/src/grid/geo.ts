// Web Mercator helpers. "Norm" coordinates are mercator in 0..1 (x east, y south).

const EARTH_CIRCUMFERENCE = 40075016.686;

export interface View {
  lon: number;
  lat: number;
  /** ground width of the view in km */
  km: number;
  cols: number;
  rows: number;
}

export interface GridGeo {
  x0: number; // norm x of left edge
  y0: number; // norm y of top edge
  cell: number; // norm size of one cell
  cols: number;
  rows: number;
  cellMeters: number;
}

export function lonLatToNorm(lon: number, lat: number): [number, number] {
  const r = (lat * Math.PI) / 180;
  return [(lon + 180) / 360, (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2];
}

export function normToLonLat(x: number, y: number): [number, number] {
  const lon = x * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI;
  return [lon, lat];
}

export function makeGeo(v: View): GridGeo {
  const [cx, cy] = lonLatToNorm(v.lon, v.lat);
  const cellMeters = (v.km * 1000) / v.cols;
  const cell = cellMeters / (EARTH_CIRCUMFERENCE * Math.cos((v.lat * Math.PI) / 180));
  return {
    x0: cx - (cell * v.cols) / 2,
    y0: cy - (cell * v.rows) / 2,
    cell,
    cols: v.cols,
    rows: v.rows,
    cellMeters,
  };
}

export function cellToLonLat(g: GridGeo, col: number, row: number): [number, number] {
  return normToLonLat(g.x0 + (col + 0.5) * g.cell, g.y0 + (row + 0.5) * g.cell);
}
