// Smoke and mirrors: the cake is a few simple shapes wearing pieces of one
// photo (see tools/unwrap.py). The side band is the visible front of the cake,
// unwrapped and tiled around; the piped borders are cut out with alpha; the
// cherries are billboards cut straight from the photo, so they always face
// the camera exactly as they were photographed.
import * as THREE from './vendor/three.module.min.js';

const meta = await (await fetch('assets/meta.json')).json();
const { H, hLo, hHi } = meta;

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(22, 1, 0.1, 100);
const target = new THREE.Vector3(0, H * 0.5, 0);

// light rides with the camera: front stays as photographed, edges fall off
scene.add(new THREE.AmbientLight(0xffffff, 0.7 * Math.PI));
const key = new THREE.DirectionalLight(0xffffff, 0.34 * Math.PI);
camera.add(key);
key.position.set(0, 0, 1);
scene.add(camera);

const loader = new THREE.TextureLoader();
const tex = (name) => {
  const t = loader.load(`assets/${name}`);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return t;
};

const cake = new THREE.Group();
scene.add(cake);

// ---------- side: skirt (base border) + wall (body and top border) ----------
{
  const SKIRT = 0.13, FLARE = 0.13;
  const prof = [], vs = [];
  const n = 80;
  for (let i = 0; i <= n; i++) {
    const h = hLo + (hHi - hLo) * (i / n);
    let r, y;
    if (h < SKIRT) {
      const s = (h - hLo) / (SKIRT - hLo);      // 0 at plate, 1 where it meets the wall
      r = 1 + FLARE * (1 - s) * (1 - s);
      y = s * SKIRT * H;
    } else {
      r = h > 1 ? 1 - 0.12 * Math.pow((h - 1) / (hHi - 1), 1.5) : 1;   // crown leans in over the top
      y = h > 1 ? H * (1 + (h - 1) * 0.72) : h * H;   // squash the crown a little
    }
    prof.push(new THREE.Vector2(r, y));
    vs.push((h - hLo) / (hHi - hLo));
  }
  const g = new THREE.LatheGeometry(prof, 256);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, vs[i % (n + 1)]);
  const t = tex('side.png');
  t.wrapS = THREE.RepeatWrapping;
  cake.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({
    map: t, alphaTest: 0.5,      // front faces only: from inside, the top's own border shows
  })));
}

// ---------- top ----------
{
  const g = new THREE.CircleGeometry(1.0, 128).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex('top.png'), alphaTest: 0.5 }));
  m.position.y = H;
  cake.add(m);
}

// ---------- plate: a shallow dish, textured as a polar strip ----------
{
  const r0 = meta.plateR0, r1 = meta.plateR1;
  const prof = [];
  const n = 24;
  for (let i = 0; i <= n; i++) {        // outer rim first (v = 0) to inner (v = 1)
    const r = r1 + (r0 - r1) * (i / n);
    const k = Math.max(0, (r - 1.05) / (r1 - 1.05));
    prof.push(new THREE.Vector2(r, -0.03 + 0.07 * k * k));
  }
  const g = new THREE.LatheGeometry(prof, 256);
  const t = tex('plate.png');
  t.wrapS = THREE.RepeatWrapping;
  cake.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({
    map: t, side: THREE.DoubleSide, alphaTest: 0.5,
  })));
}

// ---------- stems: generated, since they are too thin to cut out ----------
// A billboard's point at screen height d sits at world height d / cos(elev)
// above its base; starting there, the stem appears to leave the cherry's top.
const stemMat = new THREE.MeshLambertMaterial({ color: 0xb02a1c, emissive: 0x3a0804 });
const tipGeo = new THREE.SphereGeometry(0.014, 12, 8);
function addStem(c, i) {
  const rnd = (k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  const cosE = Math.cos(THREE.MathUtils.degToRad(meta.elev));
  const start = new THREE.Vector3(c.u + c.tx, H + (c.top * 0.9) / cosE, c.v);
  const L = 0.36 + 0.14 * rnd(1);
  const a = rnd(2) * Math.PI * 2;
  const dir = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
  const lean = 0.25 + 0.35 * rnd(3);
  const curve = new THREE.CubicBezierCurve3(
    start,
    start.clone().add(new THREE.Vector3(0, L * 0.5, 0)),
    start.clone().add(new THREE.Vector3(0, L * 0.95, 0)).addScaledVector(dir, L * lean * 0.5),
    start.clone().add(new THREE.Vector3(0, L * (0.95 - lean * 0.4), 0)).addScaledVector(dir, L * lean),
  );
  cake.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.0075, 8), stemMat));
  const tip = new THREE.Mesh(tipGeo, stemMat);
  tip.position.copy(curve.getPoint(1));
  cake.add(tip);
}

// ---------- cherries: billboards straight from the photo ----------
{
  const atlas = tex('cherries.png');
  let i = 0;
  for (const c of meta.cherries) {
    const t = atlas.clone();
    t.offset.set(c.uv[0], c.uv[1]);
    t.repeat.set(c.uv[2] - c.uv[0], c.uv[3] - c.uv[1]);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, alphaTest: 0.5 }));
    s.center.set(c.ax, c.ay);
    s.scale.set(c.w, c.h, 1);
    s.position.set(c.u, H, c.v);
    cake.add(s);
    addStem(c, i++);
  }
}

// ---------- soft contact shadow ----------
{
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(128, 128, 40, 128, 128, 128);
  grd.addColorStop(0, 'rgba(0,0,0,0.22)');
  grd.addColorStop(0.6, 'rgba(0,0,0,0.08)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(4, 4).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  m.position.y = -0.06;
  scene.add(m);
}

// ---------- camera at the photo's own elevation ----------
const elev = THREE.MathUtils.degToRad(meta.elev);
function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  const dist = 9.5 * Math.max(1, 1.0 / camera.aspect);
  camera.position.set(0, target.y + dist * Math.sin(elev), dist * Math.cos(elev));
  camera.lookAt(target);
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);
resize();

const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = clock.getDelta();
  if (!still) cake.rotation.y += dt * 0.3;
  renderer.render(scene, camera);
});
