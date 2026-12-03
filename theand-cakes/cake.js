// A vintage piped cake, modelled procedurally: every shell, scroll, swag and
// rosette is a swept star-tip tube, so it looks right from all sides.
import * as THREE from './vendor/three.module.min.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';

const H = 1.15;   // cake height (cake radius is 1)
const R = 1.0;

// ---------- deterministic jitter, so every load looks the same ----------
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const jit = (a) => (rnd() * 2 - 1) * a;

// ---------- renderer / scene ----------
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
const target = new THREE.Vector3(0, 0.55, 0);

const sun = new THREE.DirectionalLight(0xfff3e6, 1.6);
sun.position.set(3, 6, 4);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = sun.shadow.camera.bottom = -2.2;
sun.shadow.camera.right = sun.shadow.camera.top = 2.2;
sun.shadow.radius = 6;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
scene.add(sun);
scene.add(new THREE.HemisphereLight(0xffffff, 0xe8d6c0, 0.35));

// ---------- materials ----------
function creamBump() {
  // spatula-smoothed buttercream: faint horizontal streaks
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#808080'; g.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 900; i++) {
    const v = 110 + Math.floor(rnd() * 40);
    g.strokeStyle = `rgba(${v},${v},${v},0.25)`;
    g.lineWidth = 1 + rnd() * 3;
    const y = rnd() * c.height, x = rnd() * c.width, w = 40 + rnd() * 220;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y + jit(3)); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
const bump = creamBump();
const cream = new THREE.MeshPhysicalMaterial({
  color: 0xf0d98e, roughness: 0.55, sheen: 0.4, sheenColor: 0xffffff,
  bumpMap: bump, bumpScale: 1.2,
});
const pink = new THREE.MeshPhysicalMaterial({
  color: 0xf3a298, roughness: 0.5, sheen: 0.6, sheenColor: 0xffe4e0, sheenRoughness: 0.5,
});
const cherryMat = new THREE.MeshPhysicalMaterial({
  color: 0xc00f16, roughness: 0.18, clearcoat: 1, clearcoatRoughness: 0.05,
});
const stemMat = new THREE.MeshPhysicalMaterial({ color: 0x9a1512, roughness: 0.3, clearcoat: 0.6 });
const plateMat = new THREE.MeshPhysicalMaterial({
  color: 0xa9bbb8, roughness: 0.28, side: THREE.DoubleSide, clearcoat: 0.7, clearcoatRoughness: 0.15,
});

const cake = new THREE.Group();
scene.add(cake);
const add = (geo, mat) => {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true; m.receiveShadow = true;
  cake.add(m); return m;
};

// ---------- swept piping ----------
// pts: Vector3[]; radius(u) -> tube radius; ridges: star-tip grooves (0 = round tip)
function pipe(pts, radius, { ridges = 8, depth = 0.14, twist = 0, seg = 90, radial = 32 } = {}) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const frames = curve.computeFrenetFrames(seg, false);
  const pos = [], idx = [];
  const P = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const u = i / seg;
    curve.getPointAt(u, P);
    const r = Math.max(radius(u), 0.0005);
    const N = frames.normals[i], B = frames.binormals[i];
    for (let j = 0; j <= radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      const rr = ridges ? r * (1 + depth * Math.cos(ridges * a + twist * u)) : r;
      pos.push(
        P.x + rr * (Math.cos(a) * N.x + Math.sin(a) * B.x),
        P.y + rr * (Math.cos(a) * N.y + Math.sin(a) * B.y),
        P.z + rr * (Math.cos(a) * N.z + Math.sin(a) * B.z),
      );
    }
  }
  for (let i = 0; i < seg; i++) for (let j = 0; j < radial; j++) {
    const a = i * (radial + 1) + j, b = a + radial + 1;
    idx.push(a, b, a + 1, b, b + 1, a + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// radius profiles: round start, swell, taper to a tail
const swell = (peak, at = 0.3, tail = 0.9) => (u) =>
  peak * Math.sqrt(Math.sin(Math.PI * 0.5 * Math.min(u / at, 1))) *
  Math.pow(1 - Math.max(0, u - at) / (1 - at), tail);

// local frame on the cake side at angle th
const out = (th) => new THREE.Vector3(Math.cos(th), 0, Math.sin(th));
const tan = (th) => new THREE.Vector3(-Math.sin(th), 0, Math.cos(th));
const UP = new THREE.Vector3(0, 1, 0);
const at = (o, ...terms) => {
  const v = o.clone();
  for (let i = 0; i < terms.length; i += 2) v.addScaledVector(terms[i], terms[i + 1]);
  return v;
};

// ---------- plate ----------
{
  const prof = [
    [0, -0.095], [0.9, -0.095], [0.95, -0.1], [1.02, -0.1], [1.05, -0.07], [1.3, -0.05],
    [1.52, 0.02], [1.63, 0.075], [1.665, 0.085], [1.66, 0.065], [1.5, 0.005], [1.25, -0.005], [0, -0.005],
  ].map(([x, y]) => new THREE.Vector2(x, y)).reverse();
  const g = new THREE.LatheGeometry(prof, 240);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z);
    if (r < 1.2) continue;
    const th = Math.atan2(z, x);
    const s = Math.pow(Math.abs(Math.cos(7 * th)), 0.35);    // 14 scallops
    const k = 1 - 0.03 * (1 - s) * Math.min(1, (r - 1.2) / 0.3);
    p.setX(i, x * k); p.setZ(i, z * k);
  }
  g.computeVertexNormals();
  const m = add(g, plateMat);
  m.castShadow = false;
}

// ---------- cake body ----------
{
  const g = new THREE.CylinderGeometry(R, R, H, 160, 8);
  g.translate(0, H / 2, 0);
  bump.repeat.set(3, 1);
  add(g, cream);
}

// ---------- top edge: big C-scrolls over a row of small shells ----------
{
  const N = 14;
  for (let i = 0; i < N; i++) {
    const th = (i / N) * Math.PI * 2 + jit(0.03);
    const O = out(th), T = tan(th);
    // spiral plane leans outward over the edge
    const Vv = at(UP, O, 0.55).normalize();
    const c = at(new THREE.Vector3(), O, 0.93, UP, H + 0.07);
    const pts = [];
    const turns = 1.15, steps = 26;
    for (let k = 0; k <= steps; k++) {
      const s = k / steps;
      const a = Math.PI * 0.5 + s * turns * Math.PI * 2;
      const rad = 0.04 + 0.1 * s;
      pts.push(at(c, T, -Math.cos(a) * rad, Vv, Math.sin(a) * rad));
    }
    // tail sweeps forward along the edge, toward the next scroll
    const last = pts[pts.length - 1];
    for (let k = 1; k <= 5; k++) {
      const s = k / 5;
      pts.push(at(last, T, 0.06 + 0.16 * s, Vv, -0.06 * s - 0.04 * s * s, O, 0.02 * s));
    }
    add(pipe(pts, (u) => {
      const head = 0.035 + 0.05 * Math.sqrt(Math.min(1, u / 0.15));
      return Math.sqrt(Math.min(1, u / 0.04)) * head * Math.pow(1 - Math.max(0, u - 0.72) / 0.28, 0.8);
    }, { ridges: 9, depth: 0.16, twist: 6, seg: 160 }), pink);
  }

  const M = 28;
  for (let i = 0; i < M; i++) {
    const th = (i / M) * Math.PI * 2 + 0.05;
    const O = out(th), T = tan(th);
    const base = at(new THREE.Vector3(), O, 1.02, UP, H - 0.1 + jit(0.008));
    const pts = [];
    for (let k = 0; k <= 8; k++) {
      const s = k / 8;
      pts.push(at(base, T, 0.22 * s, O, 0.045 * Math.sin(Math.PI * Math.min(1, s * 1.4)), UP, -0.02 * s));
    }
    add(pipe(pts, swell(0.068 + jit(0.004), 0.3, 1.1), { ridges: 8, depth: 0.15, twist: 3 }), pink);
  }
}

// ---------- side: rosettes with double swags ----------
const rosette = (c, nrm, size, turns = 1.4) => {
  // cone swirl standing on the surface along nrm
  const a1 = new THREE.Vector3().crossVectors(nrm, Math.abs(nrm.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : UP).normalize();
  const a2 = new THREE.Vector3().crossVectors(nrm, a1);
  const pts = [];
  const steps = 30, phase = rnd() * Math.PI * 2;
  for (let k = 0; k <= steps; k++) {
    const s = k / steps;
    const a = phase + s * turns * Math.PI * 2;
    const rad = size * (1 - 0.9 * s);
    pts.push(at(c, a1, Math.cos(a) * rad, a2, Math.sin(a) * rad, nrm, size * (0.3 + 1.3 * s)));
  }
  return pipe(pts, swell(size * 0.75, 0.15, 0.6), { ridges: 8, depth: 0.18, twist: 4, seg: 110 });
};
{
  const N = 10, y0 = H * 0.66;
  for (let i = 0; i < N; i++) {
    const th = (i / N) * Math.PI * 2;
    add(rosette(at(new THREE.Vector3(), out(th), R, UP, y0), out(th), 0.085, 1.3), pink);
    const th2 = ((i + 1) / N) * Math.PI * 2;
    for (const [droop, dy] of [[0.11, 0.0], [0.2, -0.03]]) {
      const pts = [];
      for (let k = 0; k <= 24; k++) {
        const s = k / 24;
        const a = th + (th2 - th) * (0.12 + 0.76 * s);
        pts.push(at(new THREE.Vector3(), out(a), R + 0.012, UP, y0 + dy - droop * Math.sin(Math.PI * s)));
      }
      add(pipe(pts, (u) => 0.013 * Math.sqrt(Math.sin(Math.PI * u)), { ridges: 0, seg: 70, radial: 12 }), pink);
    }
  }
}

// ---------- bottom border: two rows of ruffled shells ----------
{
  const rows = [[32, 0.055, 0.075, 0.0], [30, 0.16, 0.06, 0.5]];
  for (const [M, y, size, off] of rows) {
    for (let i = 0; i < M; i++) {
      const th = ((i + off) / M) * Math.PI * 2;
      const O = out(th), T = tan(th);
      const base = at(new THREE.Vector3(), O, R + 0.03, UP, y + jit(0.01));
      const pts = [];
      for (let k = 0; k <= 8; k++) {
        const s = k / 8;
        pts.push(at(base, T, 0.24 * s, O, 0.05 * Math.sin(Math.PI * Math.min(1, s * 1.3)), UP, 0.04 * Math.sin(Math.PI * s)));
      }
      add(pipe(pts, swell(size + jit(0.006), 0.3, 1.0), { ridges: 9, depth: 0.18, twist: 4 }), pink);
    }
  }
}

// ---------- cherries on little rosettes ----------
{
  const spots = [[0.55, 0.3], [0.62, 1.25], [0.5, 2.25], [0.6, 3.2], [0.5, 4.2], [0.62, 5.25]];
  const ball = new THREE.SphereGeometry(0.1, 48, 32);
  {
    // squash slightly and dimple the top where the stem goes in
    const p = ball.attributes.position;
    for (let i = 0; i < p.count; i++) {
      let y = p.getY(i) * 0.92;
      const r = Math.hypot(p.getX(i), p.getZ(i));
      if (y > 0) y -= 0.025 * Math.exp(-(r * r) / 0.0012);
      p.setY(i, y);
    }
    ball.computeVertexNormals();
  }
  for (const [r, th] of spots) {
    const c = new THREE.Vector3(Math.cos(th) * r, H, Math.sin(th) * r);
    add(rosette(c, UP, 0.06, 1.5), pink);
    const cy = H + 0.115;
    const m = add(ball, cherryMat);
    m.position.set(c.x, cy, c.z);
    m.rotation.set(jit(0.3), rnd() * 6, jit(0.3));
    // stem: rises, then bows over
    const dir = new THREE.Vector3(jit(1), 0, jit(1)).normalize();
    const len = 0.32 + jit(0.06), bend = 0.1 + rnd() * 0.12;
    const pts = [];
    for (let k = 0; k <= 10; k++) {
      const s = k / 10;
      pts.push(new THREE.Vector3(c.x, cy + 0.07, c.z)
        .addScaledVector(UP, len * s)
        .addScaledVector(dir, bend * s * s));
    }
    add(pipe(pts, (u) => 0.0075 * (1 - 0.3 * u), { ridges: 0, seg: 30, radial: 10 }), stemMat);
  }
}

// ---------- shadow catcher under the plate ----------
{
  const g = new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.ShadowMaterial({ opacity: 0.12 }));
  m.position.y = -0.1;
  m.receiveShadow = true;
  scene.add(m);
}

// ---------- framing + spin ----------
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  // keep the whole plate in view in portrait too
  const dist = 6.4 * Math.max(1, 1.05 / camera.aspect);
  camera.position.set(0, target.y + dist * 0.42, dist);
  camera.lookAt(target);
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  if (!still) cake.rotation.y += clock.getDelta() * 0.25;
  renderer.render(scene, camera);
});
