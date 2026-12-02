import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  deviceMatrix, cameraFromDevice, cameraFromAzAlt, azAlt, rotZ, mul, apply, quatFromMatrix, matrixFromQuat, slerp, quatAngle, DEG,
} from '../js/mathx.js';
import { eqToEnu, solarSystem, moonGlyph } from '../js/sky.js';
import { band, glyphSize, magLimit, horizonFade } from '../js/glyphs.js';
import { unpack } from '../js/catalog.js';
import * as A from '../vendor/astronomy.js';
import { declination } from '../vendor/geomag.js';

const close = (a, b, eps = 1e-6, msg) => assert.ok(Math.abs(a - b) <= eps, `${msg ?? ''} ${a} ≉ ${b}`);
const closeVec = (a, b, eps = 1e-6) => a.forEach((v, i) => close(v, b[i], eps, `[${i}]`));

test('flat phone, alpha 0: top edge points north, back points down', () => {
  const R = deviceMatrix(0, 0, 0);
  closeVec(apply(R, [0, 1, 0]), [0, 1, 0]);
  closeVec(apply(R, [0, 0, -1]), [0, 0, -1]);
});

test('upright phone looks along its back; alpha turns it counter-clockwise', () => {
  const [, up, fwd] = cameraFromDevice(deviceMatrix(0, 90, 0), 0);
  closeVec(fwd, [0, 1, 0]); // north
  closeVec(up, [0, 0, 1]);
  const [, , west] = cameraFromDevice(deviceMatrix(90, 90, 0), 0);
  closeVec(west, [-1, 0, 0]);
});

test('landscape (screen angle 90): screen up is the device left edge', () => {
  const R = deviceMatrix(0, 0, -90); // lying on the long edge, back facing north… check via basis
  const [right, up] = cameraFromDevice(R, 90);
  closeVec(right, apply(R, [0, 1, 0]));
  closeVec(up, apply(R, [-1, 0, 0]));
});

test('declination rotation turns magnetic north into true azimuth = +declination', () => {
  const R = mul(rotZ(-10), deviceMatrix(0, 90, 0));
  const [, , fwd] = cameraFromDevice(R, 0);
  close(azAlt(fwd)[0], 10, 1e-9);
});

test('drag camera looks where asked and is a proper basis', () => {
  const [right, up, fwd] = cameraFromAzAlt(135, 20);
  const [az, alt] = azAlt(fwd);
  close(az, 135, 1e-9); close(alt, 20, 1e-9);
  close(up[2] > 0 ? 1 : 0, 1, 0);
  close(right[2], 0);
});

test('quaternion round trip and slerp', () => {
  const m = mul(rotZ(33), deviceMatrix(12, 70, -20));
  const q = quatFromMatrix(m);
  matrixFromQuat(q).forEach((row, r) => closeVec(row, m[r], 1e-9));
  const q0 = quatFromMatrix(rotZ(0)), q1 = quatFromMatrix(rotZ(80));
  close(quatAngle(q0, slerp(q0, q1, 0.25)) / DEG, 20, 1e-6);
});

test('eqToEnu agrees with Astronomy Engine Horizon() for Vega', () => {
  const date = new Date('2026-12-02T21:00:00Z'), lat = 59.33, lon = 18.07;
  const M = eqToEnu(date, lat, lon);
  const ra = 279.2347 * DEG, dec = 38.7837 * DEG;
  const [az, alt] = azAlt(apply(M, [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)]));
  // Horizon() wants of-date coordinates; convert the J2000 position first.
  const t = A.MakeTime(date);
  const eqd = A.RotateVector(A.Rotation_EQJ_EQD(t), A.VectorFromSphere(new A.Spherical(38.7837, 279.2347, 1), t));
  const sd = A.EquatorFromVector(eqd);
  const h = A.Horizon(t, new A.Observer(lat, lon, 0), sd.ra, sd.dec, null);
  close(az, h.azimuth, 0.01, 'az'); close(alt, h.altitude, 0.01, 'alt');
});

test('Polaris stands at about the observer latitude', () => {
  const M = eqToEnu(new Date('2026-06-01T00:00:00Z'), 57.7, 11.97);
  const ra = 37.95 * DEG, dec = 89.264 * DEG;
  const [, alt] = azAlt(apply(M, [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)]));
  close(alt, 57.7, 1.0);
});

test('solar system bodies come back as unit vectors with magnitudes', () => {
  const b = solarSystem(new Date('2026-12-02T21:00:00Z'), 59.33, 18.07);
  assert.equal(b.length, 9);
  for (const x of b) { close(Math.hypot(...x.v), 1, 1e-9); assert.ok(Number.isFinite(x.mag)); }
  assert.equal(moonGlyph(0), '●'); assert.equal(moonGlyph(180), '○');
  assert.equal(moonGlyph(90), '☽'); assert.equal(moonGlyph(270), '☾');
});

test('glyph size is continuous and shrinks with magnitude', () => {
  let prev = glyphSize(-1.5);
  for (let m = -1.5; m <= 6.5; m += 0.05) {
    const s = glyphSize(m);
    assert.ok(s <= prev + 1e-9); assert.ok(prev - s < 0.5, `jump at ${m}`);
    prev = s;
  }
  assert.equal(band(-1.44), 0); assert.equal(band(0.03), 1); assert.equal(band(1.97), 3); assert.equal(band(5), 6);
  assert.equal(magLimit(60), 6.5); close(magLimit(100), 5.0);
  assert.equal(horizonFade(-1), 0); assert.equal(horizonFade(20), 1);
});

test('packed catalog: brightest first, unit vectors, Sirius on top', () => {
  const buf = readFileSync(new URL('../data/stars.bin', import.meta.url));
  const cat = unpack(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
  assert.ok(cat.n > 8000 && cat.n < 10000);
  close(cat.mag[0], -1.4, 0.05);
  for (let i = 1; i < cat.n; i++) assert.ok(cat.mag[i] >= cat.mag[i - 1]);
  for (let i = 0; i < cat.n; i += 97) close(Math.hypot(cat.xyz[i * 3], cat.xyz[i * 3 + 1], cat.xyz[i * 3 + 2]), 1, 1e-5);
  const info = JSON.parse(readFileSync(new URL('../data/info.json', import.meta.url)));
  assert.equal(info.stars.length, cat.n);
  assert.equal(info.stars[0][0], 'Sirius');
  const lines = JSON.parse(readFileSync(new URL('../data/lines.json', import.meta.url)));
  assert.ok(lines.length > 1000 && lines.every((i) => i < cat.n));
});

test('declination is a few degrees east around Stockholm', () => {
  const d = declination(59.33, 18.07, new Date('2026-12-02'));
  assert.ok(d > 4 && d < 10, String(d));
});
