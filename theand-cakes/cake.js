// Smoke and mirrors: simple shapes wearing one photo (see tools/). The photo's
// own light was taken out of the textures, and depth estimated from it pushes
// the surface in and out, so a fixed light can model the piping as it turns.
// The cherries are billboards cut from the photo; their stems are real 3D.
import * as THREE from './vendor/three.module.min.js';
import { RoomEnvironment } from './vendor/RoomEnvironment.js';

const meta = await (await fetch('assets/meta.json')).json();
const { H, hLo, hHi } = meta;

const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.3;

const camera = new THREE.PerspectiveCamera(22, 1, 0.1, 100);
const target = new THREE.Vector3(0, H * 0.5, 0);

// warm key from the upper left, like the kitchen lamp in the photo; it stays
// put while the cake turns, so light and shade sweep across the piping
const key = new THREE.DirectionalLight(0xffe8cc, 1.8);
key.position.set(-3.2, 5.5, 3.6);
key.castShadow = true;
key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -2.2, right: 2.2, top: 2.2, bottom: -2.2, near: 1, far: 15 });
key.shadow.radius = 5;
key.shadow.bias = -0.0004;
key.shadow.normalBias = 0.015;
scene.add(key);
scene.add(new THREE.HemisphereLight(0xfff4ea, 0x8a7060, 0.7));
const rim = new THREE.DirectionalLight(0xffffff, 0.6);
rim.position.set(3, 2, -2);
scene.add(rim);

const loader = new THREE.TextureLoader();
const aniso = renderer.capabilities.getMaxAnisotropy();
const tex = (name, srgb = false, repeat = 1) => {
  const t = loader.load(`assets/${name}`);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat !== 1) { t.wrapS = THREE.RepeatWrapping; t.repeat.set(repeat, 1); }
  return t;
};
const frosting = (pre, repeat, disp) => new THREE.MeshPhysicalMaterial({
  map: tex(`${pre}.jpg`, true, repeat),
  alphaMap: tex(`${pre}_a.png`, false, repeat),
  normalMap: tex(`${pre}_n.jpg`, false, repeat),
  displacementMap: tex(`${pre}_h.png`, false, repeat),
  displacementScale: disp, displacementBias: -disp * 0.5,
  alphaTest: 0.5, roughness: 0.72, sheen: 0.3, sheenRoughness: 0.6, sheenColor: 0xfff0e8,
});

const cake = new THREE.Group();
scene.add(cake);
const add = (obj, cast = true, receive = true) => {
  obj.castShadow = cast; obj.receiveShadow = receive; cake.add(obj); return obj;
};

// ---------- side: skirt (base border), wall, crown (top border) ----------
{
  const SKIRT = 0.13, FLARE = 0.12;
  const prof = [], vs = [];
  const n = 320;
  for (let i = 0; i <= n; i++) {
    const h = hLo + (hHi - hLo) * (i / n);
    let r, y;
    if (h < SKIRT) {
      const s = (h - hLo) / (SKIRT - hLo);
      r = 1 + FLARE * (1 - s) * (1 - s);
      y = s * SKIRT * H;
    } else if (h > 1) {
      const s = (h - 1) / (hHi - 1);
      r = 1 + 0.03 * Math.sin(s * Math.PI) - 0.1 * s * s;    // border bulges, then curls in
      y = H * (1 + (h - 1) * 0.72);
    } else {
      r = 1; y = h * H;
    }
    prof.push(new THREE.Vector2(r, y));
    vs.push((h - hLo) / (hHi - hLo));
  }
  const g = new THREE.LatheGeometry(prof, 720);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, vs[i % (n + 1)]);
  const mat = frosting('side', meta.tiles, meta.dispSide);
  // The crown (top border) of the far side is drawn by the top's own border
  // ring; displaced, it can fold and show slivers, so drop it once it turns away.
  const crownV = (1 - hLo) / (hHi - hLo);
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'varying float vFacing;\n' + sh.vertexShader.replace('#include <defaultnormal_vertex>',
      '#include <defaultnormal_vertex>\nvFacing = normalize(normalMatrix * objectNormal).z;');
    sh.fragmentShader = 'varying float vFacing;\n' + sh.fragmentShader.replace('#include <alphatest_fragment>',
      `#include <alphatest_fragment>\nif (vMapUv.y > ${crownV.toFixed(4)} && vFacing < 0.12) discard;`);
  };
  add(new THREE.Mesh(g, mat));
}

// ---------- top: a dense plate so the border can rise out of it ----------
{
  const g = new THREE.PlaneGeometry(2, 2, 400, 400).rotateX(-Math.PI / 2);
  const m = add(new THREE.Mesh(g, frosting('top', 1, meta.dispTop)));
  m.position.y = H + meta.dispTop * 0.5;
}

// ---------- plate ----------
{
  const R0 = 0.95, R1 = meta.plateR;
  const prof = [
    [0, -0.05], [R0, -0.05], [R1 - 0.3, -0.03], [R1 - 0.08, 0.03], [R1, 0.07],
    [R1 + 0.02, 0.06], [R1 - 0.02, 0.035], [R1 - 0.3, -0.005], [R0, -0.02], [0, -0.02],
  ].map(([x, y]) => new THREE.Vector2(x, y)).reverse();
  const g = new THREE.LatheGeometry(prof, 360);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), r = Math.hypot(x, z);
    if (r < R0 + 0.1) continue;
    const s = Math.pow(Math.abs(Math.cos(7 * Math.atan2(z, x))), 0.35);
    const k = 1 - 0.025 * (1 - s) * Math.min(1, (r - R0 - 0.1) / 0.3);
    p.setX(i, x * k); p.setZ(i, z * k);
  }
  g.computeVertexNormals();
  add(new THREE.Mesh(g, new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(meta.plateColor).multiplyScalar(0.78), roughness: 0.32, clearcoat: 0.6, clearcoatRoughness: 0.2,
  })), false, true).position.y = -0.03;
}

// ---------- stems: generated, since they are too thin to cut out ----------
const stemMat = new THREE.MeshPhysicalMaterial({ color: 0xa8281a, roughness: 0.3, clearcoat: 0.8 });
const tipGeo = new THREE.SphereGeometry(0.014, 12, 8);
const cosE = Math.cos(THREE.MathUtils.degToRad(meta.elev));
function addStem(c, i) {
  const rnd = (k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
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
  add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.0075, 8), stemMat));
  add(new THREE.Mesh(tipGeo, stemMat)).position.copy(curve.getPoint(1));
}

// ---------- cherries: billboards straight from the photo ----------
{
  const atlas = tex('cherries.png', true);
  // a soft shadow under each cherry, since a billboard casts none
  const blob = (() => {
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), grd = g.createRadialGradient(32, 32, 4, 32, 32, 32);
    grd.addColorStop(0, 'rgba(60,20,10,0.45)'); grd.addColorStop(1, 'rgba(60,20,10,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  meta.cherries.forEach((c, i) => {
    const t = atlas.clone();
    t.offset.set(c.uv[0], c.uv[1]);
    t.repeat.set(c.uv[2] - c.uv[0], c.uv[3] - c.uv[1]);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, alphaTest: 0.5 }));
    s.center.set(c.ax, c.ay);
    s.scale.set(c.w, c.h, 1);
    s.position.set(c.u, H + meta.dispTop * 0.3, c.v);
    cake.add(s);
    const sh = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: blob, transparent: true, depthWrite: false }));
    sh.position.set(c.u + 0.04, H + meta.dispTop * 0.5 + 0.003, c.v - 0.03);
    cake.add(sh);
    addStem(c, i);
  });
}

// ---------- ground: shadow catcher plus a soft contact shade ----------
{
  const m = new THREE.Mesh(new THREE.PlaneGeometry(8, 8).rotateX(-Math.PI / 2),
    new THREE.ShadowMaterial({ opacity: 0.16 }));
  m.position.y = -0.055; m.receiveShadow = true;
  scene.add(m);
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d'), grd = g.createRadialGradient(128, 128, 60, 128, 128, 128);
  grd.addColorStop(0, 'rgba(40,25,15,0.28)'); grd.addColorStop(1, 'rgba(40,25,15,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
  const s = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 3.8).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
  s.position.y = -0.054;
  scene.add(s);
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
  if (!still) cake.rotation.y += dt * 0.25;
  renderer.render(scene, camera);
});
