// Builds data/stars.bin, data/info.json and data/lines.json from the HYG database
// and d3-celestial's constellation lines. Run once; the outputs are committed.
//
//   node tools/build-catalog.mjs <hygdata_v41.csv> <constellations.lines.json> <constellations.json>
//
// stars.bin: 16 bytes per star, little-endian, sorted brightest first:
//   f32 x, f32 y, f32 z   unit vector, J2000 equatorial
//   i8  mag × 10
//   u8  tint (0 O/B, 1 A, 2 F, 3 G, 4 K, 5 M)
//   u8  flags (1 nearby < 5 pc, 2 variable ≥ 0.3 mag, 4 in a multiple system)
//   u8  reserved
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const [csvPath, linesPath, consPath] = process.argv.slice(2);
if (!consPath) {
  console.error('usage: node tools/build-catalog.mjs <hyg.csv> <constellations.lines.json> <constellations.json>');
  process.exit(1);
}
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
const MAG_LIMIT = 6.5;

// Minimal CSV parser for HYG's quoting (quotes never contain newlines).
function parseLine(line) {
  const cells = [];
  let cur = '', q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) {
      if (c === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (c === '"') q = false;
      else cur += c;
    } else if (c === '"') q = true;
    else if (c === ',') { cells.push(cur); cur = ''; }
    else cur += c;
  }
  cells.push(cur);
  return cells;
}

const GREEK = {
  Alp: 'α', Bet: 'β', Gam: 'γ', Del: 'δ', Eps: 'ε', Zet: 'ζ', Eta: 'η', The: 'θ', Iot: 'ι', Kap: 'κ',
  Lam: 'λ', Mu: 'μ', Nu: 'ν', Xi: 'ξ', Omi: 'ο', Pi: 'π', Rho: 'ρ', Sig: 'σ', Tau: 'τ', Ups: 'υ',
  Phi: 'φ', Chi: 'χ', Psi: 'ψ', Ome: 'ω',
};

function tintFor(spect, ci) {
  // Composite spectra ("M1: comp" for Capella) are unreliable; fall back to B–V.
  const c = /comp/.test(spect || '') ? '' : (spect || '').trim()[0];
  if (c === 'O' || c === 'B' || c === 'W') return 0;
  if (c === 'A' || c === 'D') return 1;
  if (c === 'F') return 2;
  if (c === 'G') return 3;
  if (c === 'K') return 4;
  if (c === 'M' || c === 'C' || c === 'N' || c === 'S') return 5;
  const bv = parseFloat(ci);
  if (!Number.isFinite(bv)) return 1;
  if (bv < 0) return 0;
  if (bv < 0.3) return 1;
  if (bv < 0.58) return 2;
  if (bv < 0.81) return 3;
  if (bv < 1.4) return 4;
  return 5;
}

const cons = JSON.parse(readFileSync(consPath, 'utf8')).features;
const conIndex = new Map(cons.map((f, i) => [f.id, i]));
const conNames = cons.map((f) => f.properties.name);
const conGen = new Map(cons.map((f) => [f.id, f.properties.gen]));

const lines = readFileSync(csvPath, 'utf8').split('\n');
const head = parseLine(lines[0]);
const col = Object.fromEntries(head.map((h, i) => [h, i]));
const stars = [];
for (let li = 1; li < lines.length; li++) {
  if (!lines[li]) continue;
  const r = parseLine(lines[li]);
  if (r[col.id] === '0') continue; // the Sun
  const mag = parseFloat(r[col.mag]);
  if (!(mag <= MAG_LIMIT)) continue;
  const ra = parseFloat(r[col.rarad]), dec = parseFloat(r[col.decrad]);
  const dist = parseFloat(r[col.dist]);
  const vmin = parseFloat(r[col.var_min]), vmax = parseFloat(r[col.var_max]);
  const con = r[col.con];
  const bayer = r[col.bayer], flam = r[col.flam];
  let desig = '';
  if (bayer && con) desig = `${GREEK[bayer.replace(/-\d+$/, '')] ?? bayer}${/-\d+$/.test(bayer) ? bayer.match(/-(\d+)$/)[1].replace(/\d/g, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'[d]) : ''} ${conGen.get(con) ?? con}`;
  else if (flam && con) desig = `${flam} ${conGen.get(con) ?? con}`;
  else if (r[col.hr]) desig = `HR ${r[col.hr]}`;
  else if (r[col.hd]) desig = `HD ${r[col.hd]}`;
  else if (r[col.hip]) desig = `HIP ${r[col.hip]}`;
  stars.push({
    x: Math.cos(dec) * Math.cos(ra), y: Math.cos(dec) * Math.sin(ra), z: Math.sin(dec),
    mag,
    tint: tintFor(r[col.spect], r[col.ci]),
    flags: (dist > 0 && dist < 5 ? 1 : 0)
      | (r[col.var] && Number.isFinite(vmin) && Number.isFinite(vmax) && vmax - vmin >= 0.3 ? 2 : 0)
      | (r[col.base] ? 4 : 0),
    info: [
      r[col.proper] || '',
      desig,
      r[col.spect] || '',
      dist > 0 && dist < 100000 ? Math.round(dist * 10) / 10 : null,
      conIndex.has(con) ? conIndex.get(con) : -1,
    ],
  });
}
stars.sort((a, b) => a.mag - b.mag);

const buf = Buffer.alloc(stars.length * 16);
stars.forEach((s, i) => {
  const o = i * 16;
  buf.writeFloatLE(s.x, o); buf.writeFloatLE(s.y, o + 4); buf.writeFloatLE(s.z, o + 8);
  buf.writeInt8(Math.round(s.mag * 10), o + 12);
  buf.writeUInt8(s.tint, o + 13);
  buf.writeUInt8(s.flags, o + 14);
});
writeFileSync(join(out, 'stars.bin'), buf);

// Constellation lines → pairs of star indices. Each vertex snaps to the nearest catalog star.
const vec = (raDeg, decDeg) => {
  const ra = (raDeg * Math.PI) / 180, dec = (decDeg * Math.PI) / 180;
  return [Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec)];
};
const cosTol = Math.cos((0.3 * Math.PI) / 180);
function nearest([vx, vy, vz]) {
  let best = -1, bestDot = cosTol;
  for (let i = 0; i < stars.length; i++) {
    const s = stars[i];
    const d = s.x * vx + s.y * vy + s.z * vz;
    if (d > bestDot) { bestDot = d; best = i; }
  }
  return best;
}
const pairs = [];
let missed = 0;
for (const f of JSON.parse(readFileSync(linesPath, 'utf8')).features) {
  for (const path of f.geometry.coordinates) {
    const idx = path.map(([ra, dec]) => nearest(vec(ra < 0 ? ra + 360 : ra, dec)));
    for (let i = 1; i < idx.length; i++) {
      if (idx[i - 1] < 0 || idx[i] < 0) { missed++; continue; }
      if (idx[i - 1] !== idx[i]) pairs.push(idx[i - 1], idx[i]);
    }
  }
}
writeFileSync(join(out, 'lines.json'), JSON.stringify(pairs));
writeFileSync(join(out, 'info.json'), JSON.stringify({ constellations: conNames, stars: stars.map((s) => s.info) }));
console.log(`${stars.length} stars, ${pairs.length / 2} line segments (${missed} unmatched)`);
