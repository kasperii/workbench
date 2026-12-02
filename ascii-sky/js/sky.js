// Astronomy core: the J2000 → local horizon (ENU) matrix, and the Sun, Moon and planets.
// Runs about once a second; everything per-star happens in the renderer.
import * as A from '../vendor/astronomy.js';

const DEG = Math.PI / 180;

// Rows of the returned matrix are East, North and Up expressed in J2000 equatorial coordinates,
// so `M · s` turns a catalog unit vector into ENU. Includes precession and nutation.
export function eqToEnu(date, lat, lon) {
  const t = A.MakeTime(date);
  const rot = A.Rotation_EQJ_HOR(t, new A.Observer(lat, lon, 0));
  // Astronomy Engine's horizon frame is x = north, y = west, z = zenith.
  const col = (v) => {
    const h = A.RotateVector(rot, new A.Vector(v[0], v[1], v[2], t));
    return [-h.y, h.x, h.z];
  };
  const ex = col([1, 0, 0]), ey = col([0, 1, 0]), ez = col([0, 0, 1]);
  return [
    [ex[0], ey[0], ez[0]],
    [ex[1], ey[1], ez[1]],
    [ex[2], ey[2], ez[2]],
  ];
}

export const BODIES = [
  { body: 'Sun', name: 'Sun', glyph: '☉', tint: '#ffe9a8' },
  { body: 'Moon', name: 'Moon', glyph: '☽', tint: '#e8ecf4' },
  { body: 'Mercury', name: 'Mercury', glyph: '☿', tint: '#c9c2b8' },
  { body: 'Venus', name: 'Venus', glyph: '♀', tint: '#fff6d8' },
  { body: 'Mars', name: 'Mars', glyph: '♂', tint: '#ff9a6b' },
  { body: 'Jupiter', name: 'Jupiter', glyph: '♃', tint: '#ffe8c4' },
  { body: 'Saturn', name: 'Saturn', glyph: '♄', tint: '#f3d58c' },
  { body: 'Uranus', name: 'Uranus', glyph: '⛢', tint: '#a8f0f0' },
  { body: 'Neptune', name: 'Neptune', glyph: '♆', tint: '#8fb4ff' },
];

// Moon glyph by phase angle (0 new, 90 first quarter, 180 full, 270 last quarter).
export function moonGlyph(phase) {
  if (phase < 22.5 || phase >= 337.5) return '●';
  if (phase >= 157.5 && phase < 202.5) return '○';
  return phase < 180 ? '☽' : '☾';
}

const unit = (raHours, decDeg) => {
  const ra = raHours * 15 * DEG, dec = decDeg * DEG;
  return [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
};

// Solar-system bodies as J2000 unit vectors (topocentric), with magnitude and a few facts.
export function solarSystem(date, lat, lon) {
  const t = A.MakeTime(date);
  const obs = new A.Observer(lat, lon, 0);
  return BODIES.map((b) => {
    const eq = A.Equator(b.body, t, obs, false, true);
    let mag = -26.7, phase = null, illum = null;
    if (b.body !== 'Sun') {
      const il = A.Illumination(b.body, t);
      mag = il.mag;
      illum = il.phase_fraction;
    }
    let glyph = b.glyph;
    if (b.body === 'Moon') {
      phase = A.MoonPhase(t);
      glyph = moonGlyph(phase);
    }
    return { ...b, glyph, v: unit(eq.ra, eq.dec), mag, distAu: eq.dist, phase, illum };
  });
}

export { A as Astronomy };
