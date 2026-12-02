// Small linear-algebra helpers. Matrices are 3×3 arrays of rows: m[r][c].
// Earth frame is ENU: x East, y North, z Up.

export const DEG = Math.PI / 180;

export const mul = (a, b) =>
  a.map((row) => [0, 1, 2].map((c) => row[0] * b[0][c] + row[1] * b[1][c] + row[2] * b[2][c]));

export const transpose = (m) => [0, 1, 2].map((c) => [m[0][c], m[1][c], m[2][c]]);

export const apply = (m, v) => [
  m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
  m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
  m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
];

export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// Rotation about the Up axis by `deg` (counter-clockwise seen from above).
export const rotZ = (deg) => {
  const c = Math.cos(deg * DEG), s = Math.sin(deg * DEG);
  return [[c, -s, 0], [s, c, 0], [0, 0, 1]];
};

// W3C DeviceOrientation (Z-X'-Y'' intrinsic) → matrix whose columns are the device axes in the
// earth frame. With alpha measured from (magnetic or true) north, the frame is ENU.
export function deviceMatrix(alpha, beta, gamma) {
  const a = alpha * DEG, b = beta * DEG, g = gamma * DEG;
  const cA = Math.cos(a), sA = Math.sin(a), cB = Math.cos(b), sB = Math.sin(b), cG = Math.cos(g), sG = Math.sin(g);
  return [
    [cA * cG - sA * sB * sG, -cB * sA, cA * sG + cG * sA * sB],
    [cG * sA + cA * sB * sG, cA * cB, sA * sG - cA * cG * sB],
    [-cB * sG, sB, cB * cG],
  ];
}

// Camera basis (rows: screen-right, screen-up, forward) in the earth frame, for a device matrix
// and the screen's rotation angle (screen.orientation.angle). The view looks out of the back.
export function cameraFromDevice(R, screenAngle) {
  const t = screenAngle * DEG, c = Math.cos(t), s = Math.sin(t);
  const right = apply(R, [c, s, 0]);
  const up = apply(R, [-s, c, 0]);
  const fwd = apply(R, [0, 0, -1]);
  return [right, up, fwd];
}

// Camera basis for drag mode: looking at azimuth `az` (from north, towards east) and altitude `alt`.
export function cameraFromAzAlt(az, alt) {
  const A = az * DEG, H = alt * DEG;
  const fwd = [Math.sin(A) * Math.cos(H), Math.cos(A) * Math.cos(H), Math.sin(H)];
  const right = [Math.cos(A), -Math.sin(A), 0];
  return [right, cross(right, fwd), fwd];
}

// Azimuth (deg, 0 = north, 90 = east) and altitude (deg) of an ENU direction.
export function azAlt(v) {
  const az = Math.atan2(v[0], v[1]) / DEG;
  return [(az + 360) % 360, Math.asin(Math.max(-1, Math.min(1, v[2]))) / DEG];
}

// --- quaternions [w, x, y, z] ------------------------------------------------------------------

export function quatFromMatrix(m) {
  const tr = m[0][0] + m[1][1] + m[2][2];
  let w, x, y, z;
  if (tr > 0) {
    const s = Math.sqrt(tr + 1) * 2;
    w = s / 4; x = (m[2][1] - m[1][2]) / s; y = (m[0][2] - m[2][0]) / s; z = (m[1][0] - m[0][1]) / s;
  } else if (m[0][0] > m[1][1] && m[0][0] > m[2][2]) {
    const s = Math.sqrt(1 + m[0][0] - m[1][1] - m[2][2]) * 2;
    w = (m[2][1] - m[1][2]) / s; x = s / 4; y = (m[0][1] + m[1][0]) / s; z = (m[0][2] + m[2][0]) / s;
  } else if (m[1][1] > m[2][2]) {
    const s = Math.sqrt(1 + m[1][1] - m[0][0] - m[2][2]) * 2;
    w = (m[0][2] - m[2][0]) / s; x = (m[0][1] + m[1][0]) / s; y = s / 4; z = (m[1][2] + m[2][1]) / s;
  } else {
    const s = Math.sqrt(1 + m[2][2] - m[0][0] - m[1][1]) * 2;
    w = (m[1][0] - m[0][1]) / s; x = (m[0][2] + m[2][0]) / s; y = (m[1][2] + m[2][1]) / s; z = s / 4;
  }
  const l = Math.hypot(w, x, y, z);
  return [w / l, x / l, y / l, z / l];
}

export function matrixFromQuat([w, x, y, z]) {
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
  ];
}

export const quatAngle = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3])));

export function slerp(a, b, t) {
  let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  if (d < 0) { b = b.map((v) => -v); d = -d; }
  if (d > 0.9995) {
    const r = a.map((v, i) => v + (b[i] - v) * t);
    const l = Math.hypot(...r);
    return r.map((v) => v / l);
  }
  const th = Math.acos(d), s = Math.sin(th);
  const ka = Math.sin((1 - t) * th) / s, kb = Math.sin(t * th) / s;
  return a.map((v, i) => ka * v + kb * b[i]);
}

// Angle difference a − b wrapped to (−180, 180].
export const angDiff = (a, b) => { let d = (a - b) % 360; if (d > 180) d -= 360; if (d <= -180) d += 360; return d; };

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
