// Loads the packed star catalog (see tools/build-catalog.mjs for the format).
export async function loadCatalog(base = './data/') {
  const [bin, lines] = await Promise.all([
    fetch(base + 'stars.bin').then((r) => { if (!r.ok) throw new Error('stars.bin ' + r.status); return r.arrayBuffer(); }),
    fetch(base + 'lines.json').then((r) => r.json()),
  ]);
  return { ...unpack(bin), lines: Uint16Array.from(lines) };
}

export function unpack(buf) {
  const view = new DataView(buf);
  const n = buf.byteLength / 16;
  const xyz = new Float32Array(n * 3), mag = new Float32Array(n);
  const tint = new Uint8Array(n), flags = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const o = i * 16;
    xyz[i * 3] = view.getFloat32(o, true);
    xyz[i * 3 + 1] = view.getFloat32(o + 4, true);
    xyz[i * 3 + 2] = view.getFloat32(o + 8, true);
    mag[i] = view.getInt8(o + 12) / 10;
    tint[i] = view.getUint8(o + 13);
    flags[i] = view.getUint8(o + 14);
  }
  return { n, xyz, mag, tint, flags };
}

export const NEARBY = 1, VARIABLE = 2, MULTIPLE = 4;

// Names, designations, spectra and distances; only needed for tap-to-identify.
let infoPromise = null;
export const loadInfo = (base = './data/') => (infoPromise ??= fetch(base + 'info.json').then((r) => r.json()));
