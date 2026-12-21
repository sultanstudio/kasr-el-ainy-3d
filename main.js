import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const D = window.MAPDATA;
const CFG = window.APP_CONFIG || {};

// keep a small record of unexpected errors so a stray one can be traced instead of guessed
window.__errs = window.__errs || [];
window.addEventListener('error', (e) => {
  if (e.message) window.__errs.push({ m: e.message, f: e.filename || '', l: e.lineno || 0, c: e.colno || 0 });
});
window.addEventListener('unhandledrejection', (e) => {
  const r = e.reason;
  window.__errs.push({ m: 'unhandled rejection: ' + (r && (r.message || r.code) || r), f: 'promise', l: 0, c: 0 });
});
const params = new URLSearchParams(location.search);
const REDUCED = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ------------------------------------------------------------------ *
 *  palette
 * ------------------------------------------------------------------ */
const C = {
  ink: 0x06091c, blue: 0x3072c1, light: 0x8bbaee,
  ground: 0xdbe6f4, water: 0x9cc4e8, green: 0xcfe0d4,
  roadMain: 0xb7c6d9, roadMid: 0xc3d1e3, roadMinor: 0xcfdae8,
  pave: 0xe8edf4, kerb: 0x93a3b8, dash: 0xf8fbfe,
  cap: 0xffffff
};
const TYPE_COLOR = {
  hospital: 0x9dc2e9, academic: 0xb2cfef, worship: 0xc3d8ee,
  commercial: 0xd2dff1, residential: 0xe6edf7, industrial: 0xcbd7e7,
  minor: 0xd6e0ee, other: 0xcfdcee
};
const TYPE_LABEL = {
  hospital: ['Hospital', 'مستشفى'], academic: ['Faculty building', 'مبنى جامعي'],
  worship: ['Place of worship', 'دار عبادة'], commercial: ['Commercial', 'تجاري'],
  residential: ['Residential', 'سكني'], industrial: ['Industrial', 'صناعي'],
  minor: ['Structure', 'منشأة'], other: ['Building', 'مبنى']
};

/* ------------------------------------------------------------------ *
 *  renderer / scene
 * ------------------------------------------------------------------ */
const canvas = document.getElementById('scene');
const COARSE = (window.matchMedia && matchMedia('(pointer: coarse)').matches) || window.innerWidth < 760;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !COARSE, alpha: true, powerPreference: 'high-performance' });
const DPR_CAP = COARSE ? 1.25 : 2;
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, DPR_CAP));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.setClearColor(0x000000, 0);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xe9f1fc, 2000, 3600);

const ASPECT = window.innerWidth / window.innerHeight;
const camera = new THREE.PerspectiveCamera(ASPECT < 0.8 ? 52 : 42, ASPECT, 1, 7000);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.rotateSpeed = 0.44;
controls.zoomSpeed = 0.7;
controls.panSpeed = 0.6;
controls.screenSpacePanning = false;
controls.minDistance = 55;
controls.maxDistance = 2100;
controls.maxPolarAngle = Math.PI * 0.485;
controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };
controls.addEventListener('start', () => { intro = 1; });

const HOME = { r: Math.round(900 * (ASPECT < 0.8 ? 1.45 : 1)), phi: 0.79, theta: -0.55 };
function setCameraFromSpherical(r, phi, theta, target) {
  const s = new THREE.Spherical(r, phi, theta);
  camera.position.copy(target).add(new THREE.Vector3().setFromSpherical(s));
  controls.target.copy(target);
  camera.lookAt(target);
}
const homeTarget = new THREE.Vector3((D.focus && D.focus[0]) || 0, 0, (D.focus && D.focus[1]) || 0);
setCameraFromSpherical(REDUCED ? HOME.r : HOME.r * 1.18, REDUCED ? HOME.phi : HOME.phi * 1.06, HOME.theta, homeTarget);
controls.update();

/* lights */
const hemi = new THREE.HemisphereLight(0xf2f8ff, 0xa8bed9, 1.05);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff6e8, 2.05);
sun.position.set(-460, 820, 560);
scene.add(sun);
const fill = new THREE.DirectionalLight(0xc7dcf4, 0.5);
fill.position.set(620, 320, -520);
scene.add(fill);

/* ------------------------------------------------------------------ *
 *  ground
 * ------------------------------------------------------------------ */
function groundMesh() {
  const size = 512;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#dbe6f4';
  ctx.fillRect(0, 0, size, size);
  // subtle paper grain so the flat ground is not dead
  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 7;
    img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
  // soft blotches: paving/soil variation at map scale
  for (let i = 0; i < 260; i++) {
    const x = Math.random() * size, y = Math.random() * size;
    const r = 12 + Math.random() * 90;
    const g2 = ctx.createRadialGradient(x, y, 0, x, y, r);
    const a = 0.05 + Math.random() * 0.09;
    const dark = Math.random() < 0.55;
    g2.addColorStop(0, dark ? `rgba(150,168,190,${a})` : `rgba(255,255,255,${a})`);
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
  // fade the rim to nothing
  ctx.globalCompositeOperation = 'destination-in';
  const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.24, size / 2, size / 2, size * 0.5);
  g.addColorStop(0, 'rgba(0,0,0,1)');
  g.addColorStop(0.72, 'rgba(0,0,0,1)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = COARSE ? 1 : 4;
  const geo = new THREE.PlaneGeometry(4600, 4600);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({
    map: tex, transparent: true, roughness: 1, metalness: 0,
    depthWrite: false
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.y = -0.4;
  m.renderOrder = -10;
  return m;
}
scene.add(groundMesh());

/* ------------------------------------------------------------------ *
 *  flat polygons (water, green)
 * ------------------------------------------------------------------ */
function polygonGeometry(rings) {
  const pos = [], idx = [];
  let vOff = 0;
  for (const r of rings) {
    const pts = r.p;
    if (pts.length < 6) continue;
    const shape = new THREE.Shape();
    shape.moveTo(pts[0], -pts[1]);
    for (let i = 2; i < pts.length; i += 2) shape.lineTo(pts[i], -pts[i + 1]);
    shape.closePath();
    let g;
    try { g = new THREE.ShapeGeometry(shape, 1); } catch (e) { continue; }
    const p = g.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) {
      pos.push(p[i], 0, -p[i + 1]);
      idx.push(vOff++);
    }
    g.dispose();
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function addFlat(rings, color, y, order) {
  if (!rings.length) return;
  const geo = polygonGeometry(rings);
  const mat = new THREE.MeshStandardMaterial({
    color, roughness: 1, metalness: 0, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
  });
  const m = new THREE.Mesh(geo, mat);
  m.position.y = y;
  m.renderOrder = order;
  scene.add(m);
}
addFlat(D.green, C.green, 0.06, -8);
addFlat(D.water, C.water, 0.1, -7);

/* ------------------------------------------------------------------ *
 *  roads
 * ------------------------------------------------------------------ */
function buildRoads() {
  const pos = [], col = [];
  const tmp = new THREE.Color(), pave = new THREE.Color(C.pave), kerb = new THREE.Color(C.kerb), dash = new THREE.Color(C.dash);
  const push = (x, y, z, c) => { pos.push(x, y, z); col.push(c.r, c.g, c.b); };
  const quad = (ax, az, bx, bz, hw, y, c) => {
    const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    if (len < 0.4) return;
    const ux = dx / len, uz = dz / len;
    const nx = -uz * hw, nz = ux * hw;
    const ex = ux * hw * 0.9, ez = uz * hw * 0.9;
    const x1 = ax - nx - ex, z1 = az - nz - ez, x2 = ax + nx - ex, z2 = az + nz - ez;
    const x3 = bx + nx + ex, z3 = bz + nz + ez, x4 = bx - nx + ex, z4 = bz - nz + ez;
    push(x1, y, z1, c); push(x2, y, z2, c); push(x3, y, z3, c);
    push(x1, y, z1, c); push(x3, y, z3, c); push(x4, y, z4, c);
  };
  for (const road of D.roads) {
    const p = road.p, hw = road.w / 2;
    const isMain = road.k === 'trunk' || road.k === 'primary' || road.k === 'motorway';
    const isMid = road.k === 'secondary' || road.k === 'tertiary' || road.k.endsWith('_link');
    tmp.setHex(isMain ? C.roadMain : isMid ? C.roadMid : C.roadMinor);
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3];
      const len = Math.hypot(bx - ax, bz - az);
      if (len < 0.4) continue;
      if (road.w >= 5) quad(ax, az, bx, bz, hw + 3.6, 0.06, pave);   // pavement band
      quad(ax, az, bx, bz, hw + 0.55, 0.10, kerb);                   // kerb line
      quad(ax, az, bx, bz, hw, 0.14, tmp);                            // asphalt
      if ((isMain || isMid) && road.w >= 7) {                         // centre dashes
        const ux = (bx - ax) / len, uz = (bz - az) / len;
        for (let d = 3; d < len - 2; d += 8) {
          quad(ax + ux * d, az + uz * d, ax + ux * (d + 3.4), az + uz * (d + 3.4), 0.16, 0.16, dash);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 1, metalness: 0,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4
  });
  const m = new THREE.Mesh(geo, mat);
  m.renderOrder = -6;
  scene.add(m);
}
buildRoads();

/* ------------------------------------------------------------------ *
 *  buildings  (one merged mesh, face ranges map back to buildings)
 * ------------------------------------------------------------------ */
const capFaceStart = [], capFaceCount = [], wallFaceStart = [], wallFaceCount = [];
const capTriBuilding = [], wallTriBuilding = [];
let capsMesh = null, wallsMesh = null;
const IMG = D.img;

function buildBuildings() {
  const capPos = [], capUv = [], capIdx = [];
  const wallPos = [], wallNor = [], wallCol = [], wallIdx = [];
  const wallHgt = [];
  let cv = 0, ci = 0, wv = 0, wi = 0;
  const base = new THREE.Color(), tmp = new THREE.Color();

  for (let bi = 0; bi < D.buildings.length; bi++) {
    const b = D.buildings[bi];
    const p = b.p;
    if (p.length < 6) { capFaceStart.push(capIdx.length / 3); capFaceCount.push(0); wallFaceStart.push(wallIdx.length / 3); wallFaceCount.push(0); continue; }
    const shape = new THREE.Shape();
    shape.moveTo(p[0], -p[1]);
    for (let i = 2; i < p.length; i += 2) shape.lineTo(p[i], -p[i + 1]);
    shape.closePath();
    let geo;
    try { geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(b.h, 1.2), bevelEnabled: false, curveSegments: 1, steps: 1 }); }
    catch (e) { capFaceStart.push(capIdx.length / 3); capFaceCount.push(0); wallFaceStart.push(wallIdx.length / 3); wallFaceCount.push(0); continue; }
    geo.rotateX(-Math.PI / 2);
    geo.computeVertexNormals();
    const P = geo.attributes.position.array, N = geo.attributes.normal.array;
    const I = geo.index ? geo.index.array : null;
    base.setHex(TYPE_COLOR[b.t] || TYPE_COLOR.other);
    base.multiplyScalar(0.96 + ((bi * 37) % 17) / 17 * 0.08);

    const cs = capIdx.length / 3, ws = wallIdx.length / 3;
    const tris = I ? I.length : (P.length / 3);
    for (let k = 0; k < tris; k += 3) {
      const a = I ? I[k] : k, bb = I ? I[k + 1] : k + 1, c = I ? I[k + 2] : k + 2;
      const ny = (N[a * 3 + 1] + N[bb * 3 + 1] + N[c * 3 + 1]) / 3;
      if (Math.abs(ny) > 0.72) {
        capTriBuilding.push(bi);
        for (const v of [a, bb, c]) {
          const x = P[v * 3], z = P[v * 3 + 2];
          capPos.push(x, P[v * 3 + 1], z);
          capUv.push((x - IMG.x0) / (IMG.x1 - IMG.x0), 1 - (z - IMG.z0) / (IMG.z1 - IMG.z0));
          capIdx.push(cv++);
        }
      } else {
        wallTriBuilding.push(bi);
        for (const v of [a, bb, c]) {
          const y = P[v * 3 + 1];
          const t = Math.min(1, Math.max(0, y / Math.max(b.h, 1.2)));
          tmp.copy(base).multiplyScalar(0.76 + 0.30 * t);
          wallPos.push(P[v * 3], y, P[v * 3 + 2]);
          wallNor.push(N[v * 3], N[v * 3 + 1], N[v * 3 + 2]);
          wallCol.push(tmp.r, tmp.g, tmp.b);
          wallHgt.push(b.h);
          wallIdx.push(wv++);
        }
      }
    }
    capFaceStart.push(cs); capFaceCount.push(capIdx.length / 3 - cs);
    wallFaceStart.push(ws); wallFaceCount.push(wallIdx.length / 3 - ws);
    geo.dispose();
  }

  const cg = new THREE.BufferGeometry();
  cg.setAttribute('position', new THREE.Float32BufferAttribute(capPos, 3));
  cg.setAttribute('uv', new THREE.Float32BufferAttribute(capUv, 2));
  cg.setIndex(capIdx);
  cg.computeVertexNormals();
  cg.computeBoundingSphere();
  const capMat = new THREE.MeshLambertMaterial({ color: 0xd9d2c6 });
  capsMesh = new THREE.Mesh(cg, capMat);
  capsMesh.renderOrder = 1;
  scene.add(capsMesh);

  const wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.Float32BufferAttribute(wallPos, 3));
  wg.setAttribute('normal', new THREE.Float32BufferAttribute(wallNor, 3));
  wg.setAttribute('color', new THREE.Float32BufferAttribute(wallCol, 3));
  wg.setAttribute('aHgt', new THREE.Float32BufferAttribute(wallHgt, 1));
  wg.setIndex(wallIdx);
  wg.computeBoundingSphere();
  const wallMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  wallMat.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute float aHgt;\nvarying float vHgt;\nvarying vec3 vWPos;\nvarying vec3 vWNor;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
       vHgt = aHgt;
       vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
       vWNor = normalize(mat3(modelMatrix) * objectNormal);`
    );
    sh.fragmentShader = 'varying float vHgt;\nvarying vec3 vWPos;\nvarying vec3 vWNor;\n' + sh.fragmentShader.replace(
      '#include <color_fragment>',
      `#include <color_fragment>
       vec2 n2 = normalize(vWNor.xz + vec2(1e-5, 1e-5));
       vec2 t2 = vec2(-n2.y, n2.x);
       float u = dot(vWPos.xz, t2);
       float hy = vWPos.y;
       float wy = mod(hy - 1.5, 3.6);
       float wu = mod(u, 3.4);
       float fade = 1.0 - smoothstep(0.35, 1.1, max(fwidth(u), fwidth(hy)));
       float win = step(1.05, wy) * step(wy, 2.65) * step(0.85, wu) * step(wu, 2.55);
       win *= step(1.3, hy) * step(hy, vHgt - 1.15) * fade;
       float base = 1.0 - step(1.3, hy);
       diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.80, 0.78, 0.73), base * 0.45);
       float cor = step(vHgt - 1.15, hy) * step(hy, vHgt - 0.25) * fade;
       diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.90, 0.88, 0.84), cor * 0.5);
       diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.20, 0.25, 0.33), win * 0.62);`
    );
  };
  wallsMesh = new THREE.Mesh(wg, wallMat);
  scene.add(wallsMesh);
  console.log('[map] ' + D.buildings.length + ' buildings, roof tris ' + ((capIdx.length / 3) | 0) + ', wall tris ' + ((wallIdx.length / 3) | 0));
}
buildBuildings();

/* ------------------------------------------------------------------ *
 *  landmarks (modelled from Google Maps reference photos)
 * ------------------------------------------------------------------ */
const LANDMARK_MAT = {
  ochre: 0xc9a24a, ochreLight: 0xd8b465, cream: 0xe8dfc9, stone: 0xd8cfb8,
  bronze: 0x6f7a56, dark: 0x2a2620,
  terracotta: 0xb0563c, iron: 0x1c1f24, green: 0x2f5a3a, glass: 0xdfe9f2, white: 0xf6f2e8
};
function lmMat(hex, rough = 0.9) {
  return new THREE.MeshLambertMaterial({ color: hex });
}
function boxAt(g, w, h, d, x, y, z, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y + h / 2, z);
  g.add(m);
  return m;
}
function cylAt(g, rt, rb, h, seg, x, y, z, mat) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  m.position.set(x, y + h / 2, z);
  g.add(m);
  return m;
}

/* merge meshes that share a material into one mesh each: landmarks are made of
   many small boxes, and one draw call per material keeps phones happy. */
function mergeGeos(list) {
  let n = 0;
  for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, o * 3);
    nor.set(g.attributes.normal.array, o * 3);
    o += g.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.computeBoundingSphere();
  return out;
}
function mergeByMaterial(root) {
  root.updateMatrixWorld(true);
  const byMat = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const key = o.material.uuid;
    if (!byMat.has(key)) byMat.set(key, { mat: o.material, geos: [] });
    const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    geo.applyMatrix4(o.matrixWorld);
    byMat.get(key).geos.push(geo);
  });
  const out = new THREE.Group();
  for (const v of byMat.values()) out.add(new THREE.Mesh(mergeGeos(v.geos), v.mat));
  return out;
}
/* Kasr El Ainy main gate: two cream gatehouses with terracotta hip roofs,
   stone piers with black lamps, an iron arch, green iron gates. */
function buildGate() {
  const g = new THREE.Group();
  const cream = lmMat(LANDMARK_MAT.cream), stone = lmMat(LANDMARK_MAT.stone);
  const terra = lmMat(LANDMARK_MAT.terracotta), iron = lmMat(LANDMARK_MAT.iron);
  const green = lmMat(LANDMARK_MAT.green);

  for (const sx of [-1, 1]) {
    // gatehouse
    boxAt(g, 7, 5.2, 6, sx * 9.6, 0, 0, cream);
    // hip roof
    const roof = new THREE.Mesh(new THREE.ConeGeometry(6.2, 3.2, 4), terra);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(sx * 9.6, 5.2 + 1.6, 0);
    g.add(roof);
    // low wall with a coping
    boxAt(g, 6.2, 2.4, 1.0, sx * 16.4, 0, 0, cream);
    boxAt(g, 6.4, 0.25, 1.2, sx * 16.4, 2.4, 0, stone);
    // pier
    boxAt(g, 1.5, 6.4, 1.5, sx * 3.6, 0, 0, stone);
    // lamp finial
    cylAt(g, 0.34, 0.46, 1.1, 8, sx * 3.6, 6.4, 0, iron);
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), iron);
    globe.position.set(sx * 3.6, 7.9, 0);
    g.add(globe);
    // open gate leaf
    const leaf = boxAt(g, 2.9, 3.1, 0.14, sx * 5.2, 0.2, 2.2, green);
    leaf.rotation.y = sx * 0.5;
  }
  // iron arch between the piers
  const arch = new THREE.Mesh(new THREE.TorusGeometry(3.6, 0.16, 6, 24, Math.PI), iron);
  arch.position.set(0, 6.2, 0);
  g.add(arch);
  // lettering band across the top of the arch
  const band = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.9, 0.3), iron);
  band.position.set(0, 8.6, 0);
  g.add(band);
  return g;
}
/* clock tower, from the Google Maps place photo of the old Kasr Al-Aini hospital
   building: square coursed-stone shaft with corner quoins and a clock face on each
   side, heavy cornice, round colonnade drum with a balustrade, upper drum, ribbed
   bronze dome, lantern and crescent finial. Height ~35 m at scale 1. */
function buildClockTower(scale = 1) {
  const g = new THREE.Group();
  const ochre = lmMat(LANDMARK_MAT.ochre), light = lmMat(LANDMARK_MAT.ochreLight);
  const stone = lmMat(LANDMARK_MAT.stone), bronze = lmMat(LANDMARK_MAT.bronze);
  const dark = lmMat(LANDMARK_MAT.dark), white = lmMat(LANDMARK_MAT.white);
  const iron = lmMat(LANDMARK_MAT.iron);

  // plinth
  boxAt(g, 8.8, 1.1, 8.8, 0, 0, 0, stone);
  // square shaft with corner quoins
  boxAt(g, 7.2, 17, 7.2, 0, 1.1, 0, ochre);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) boxAt(g, 1.1, 17, 1.1, sx * 3.15, 1.1, sz * 3.15, light);
  // stone string courses
  for (const y of [4.4, 7.7, 11.0, 14.3, 17.4]) boxAt(g, 7.5, 0.28, 7.5, 0, y, 0, stone);
  // clock face on each of the four sides: stone surround, dark dial, hour marks, hands
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2, nx = Math.sin(a), nz = Math.cos(a);
    const frame = boxAt(g, 5.4, 5.4, 0.45, nx * 3.55, 12.5, nz * 3.55, stone);
    frame.rotation.y = a;
    const face = new THREE.Group();
    face.position.set(nx * 3.8, 15.2, nz * 3.8);
    face.rotation.y = a;
    face.add(new THREE.Mesh(new THREE.CircleGeometry(2.05, 28), dark));
    face.add(new THREE.Mesh(new THREE.RingGeometry(2.05, 2.35, 28), white));
    for (let t = 0; t < 12; t++) {
      const ta = t * Math.PI / 6;
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.36, 0.1), white);
      tick.position.set(Math.sin(ta) * 1.75, Math.cos(ta) * 1.75, 0.02);
      face.add(tick);
    }
    const hh = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.1, 0.1), white);
    hh.position.set(0.24, 0.5, 0.03); hh.rotation.z = 0.5; face.add(hh);
    const mh = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.6, 0.1), white);
    mh.position.set(-0.18, 0.78, 0.03); mh.rotation.z = -0.22; face.add(mh);
    g.add(face);
  }
  // cornice over the shaft
  boxAt(g, 9.4, 1.0, 9.4, 0, 18.1, 0, stone);
  boxAt(g, 8.4, 0.5, 8.4, 0, 19.1, 0, light);
  // round colonnade drum
  cylAt(g, 3.7, 3.7, 0.6, 20, 0, 19.6, 0, light);
  cylAt(g, 2.4, 2.4, 5.4, 16, 0, 20.2, 0, dark);
  for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    cylAt(g, 0.27, 0.27, 5.4, 8, Math.sin(a) * 3.15, 20.2, Math.cos(a) * 3.15, light);
  }
  for (let i = 0; i < 16; i++) {                      // balustrade round the drum
    const a = i * Math.PI / 8;
    boxAt(g, 0.2, 0.85, 0.2, Math.sin(a) * 3.45, 20.2, Math.cos(a) * 3.45, stone);
  }
  cylAt(g, 3.9, 3.9, 0.9, 20, 0, 25.6, 0, stone);
  cylAt(g, 3.4, 3.4, 0.45, 20, 0, 26.5, 0, light);
  // upper drum with dark openings
  cylAt(g, 2.5, 2.5, 2.4, 16, 0, 26.95, 0, ochre);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4;
    const w = boxAt(g, 0.55, 1.3, 0.12, Math.sin(a) * 2.45, 27.4, Math.cos(a) * 2.45, dark);
    w.rotation.y = a;
  }
  cylAt(g, 2.95, 2.95, 0.5, 16, 0, 29.35, 0, stone);
  // ribbed bronze dome
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2.7, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), bronze);
  dome.position.set(0, 29.85, 0); dome.scale.y = 0.95; g.add(dome);
  for (let i = 0; i < 8; i++) {                       // ribs
    const a = i * Math.PI / 4;
    const rib = new THREE.Mesh(new THREE.TorusGeometry(2.72, 0.07, 4, 10, Math.PI / 2), bronze);
    rib.position.set(0, 29.85, 0);
    rib.rotation.set(0, a, -Math.PI / 2);
    g.add(rib);
  }
  // lantern, finial and crescent
  cylAt(g, 0.62, 0.62, 1.5, 10, 0, 32.35, 0, stone);
  cylAt(g, 0.85, 0.85, 0.22, 10, 0, 33.85, 0, stone);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 8), stone);
  ball.position.set(0, 34.6, 0); g.add(ball);
  const cres = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.11, 6, 18, Math.PI * 1.25), iron);
  cres.position.set(0, 35.5, 0); cres.rotation.z = -Math.PI * 0.62; g.add(cres);
  g.scale.setScalar(scale);
  return mergeByMaterial(g);
}
window.__view = (cx, cy, cz, tx, tz) => { intro = 1; camera.position.set(cx, cy, cz); controls.target.set(tx, 1.5, tz); camera.lookAt(controls.target); controls.update(); };
window.__view3 = (cx, cy, cz, tx, ty, tz) => { intro = 1; camera.position.set(cx, cy, cz); controls.target.set(tx, ty, tz); camera.lookAt(controls.target); controls.update(); };
const gateGroup = mergeByMaterial(buildGate());
// grounded: Google Maps place "المدخل الرئيسي كلية طب القصر العيني" (main entrance, Faculty of Medicine)
// 30.030748, 31.2295336 -> world (253.8, 72.6); the avenue runs west into the campus
gateGroup.position.set(253.8, 0, 72.6);
gateGroup.rotation.y = 0;
scene.add(gateGroup);

/* clock tower: the Google Maps place "Kasr Al-Aini Hospital" (30.0323593,
   31.2268882) names this block; the place photo shows the tower centred on the
   street-facing facade, so it stands at the midpoint of that facade, not the
   block centroid. Facade edge (-31,-120)-(-47,-85), 38.5 m long, faces WNW. */
const clockTower = buildClockTower(1);
clockTower.position.set(-34.0, 25.6, -100.2);
clockTower.rotation.y = -1.999;
scene.add(clockTower);


/* roofs: flat colour sampled from the imagery, photographic texture only on big roofs */
(function loadRoofs() {
  const im = new Image();
  im.onload = () => {
    const cv2 = document.createElement('canvas');
    cv2.width = IMG.px; cv2.height = IMG.px;
    const ctx = cv2.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(im, 0, 0, IMG.px, IMG.px);
    let px;
    try { px = ctx.getImageData(0, 0, IMG.px, IMG.px).data; } catch (e) { console.warn('[map] imagery not readable'); return; }
    const W = IMG.x1 - IMG.x0, H = IMG.z1 - IMG.z0;

    function sampleAt(x, z) {
      const u = (x - IMG.x0) / W, v = (z - IMG.z0) / H;
      if (u < 0 || u > 1 || v < 0 || v > 1) return null;
      const ix = Math.round(u * (IMG.px - 1)), iy = Math.round(v * (IMG.px - 1));
      const o = (iy * IMG.px + ix) * 4;
      return [px[o], px[o + 1], px[o + 2]];
    }

    const cols = new Array(D.buildings.length);
    let sampled = 0;
    for (let bi = 0; bi < D.buildings.length; bi++) {
      const b = D.buildings[bi];
      const typeCol = new THREE.Color(TYPE_COLOR[b.t] || TYPE_COLOR.other);
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (let k = 0; k < b.p.length; k += 2) {
        const x = b.p[k], z = b.p[k + 1];
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (z < z0) z0 = z; if (z > z1) z1 = z;
      }
      const stepX = Math.max(1.2, (x1 - x0) / 5), stepZ = Math.max(1.2, (z1 - z0) / 5);
      const acc = [0, 0, 0]; let n = 0, green = 0, dark = 0;
      for (let x = x0 + stepX * 0.5; x < x1; x += stepX) {
        for (let z = z0 + stepZ * 0.5; z < z1; z += stepZ) {
          if (!pointInPoly(x, z, b.p)) continue;
          const c = sampleAt(x, z);
          if (!c) continue;
          acc[0] += c[0]; acc[1] += c[1]; acc[2] += c[2]; n++;
          if (c[1] - (c[0] + c[2]) / 2 > 14) green++;
          if ((c[0] + c[1] + c[2]) / 3 < 58) dark++;
        }
      }
      if (n >= 3 && green / n < 0.34 && dark / n < 0.34) {
        const col = new THREE.Color(acc[0] / n / 255, acc[1] / n / 255, acc[2] / n / 255);
        col.convertSRGBToLinear();
        col.lerp(typeCol, 0.30);
        col.multiplyScalar(1.55);
        cols[bi] = col; sampled++;
      } else {
        cols[bi] = typeCol.clone();
      }
    }
    console.log('[map] roof colours sampled for ' + sampled + '/' + D.buildings.length);

    const cg = capsMesh.geometry;
    const posA = cg.attributes.position, uvA = cg.attributes.uv, idx = cg.index.array;
    const cc = new Float32Array(posA.count * 3);
    const lpos = [], luv = [], lidx = [];
    let lv = 0;
    for (let t = 0; t < capTriBuilding.length; t++) {
      const b = D.buildings[capTriBuilding[t]];
      const col = cols[capTriBuilding[t]];
      const big = b.a >= 1300;
      for (let k = 0; k < 3; k++) {
        const vi = idx[t * 3 + k];
        cc[vi * 3] = col.r; cc[vi * 3 + 1] = col.g; cc[vi * 3 + 2] = col.b;
        if (big) {
          lpos.push(posA.getX(vi), posA.getY(vi) + 0.05, posA.getZ(vi));
          luv.push(uvA.getX(vi), uvA.getY(vi));
          lidx.push(lv++);
        }
      }
    }
    cg.setAttribute('color', new THREE.BufferAttribute(cc, 3));
    capsMesh.material.vertexColors = true;
    capsMesh.material.color.setHex(0xffffff);
    capsMesh.material.needsUpdate = true;

    const wg = wallsMesh.geometry;
    const wp = wg.attributes.position, wc = wg.attributes.color;
    const wi = wg.index.array;
    for (let t = 0; t < wallTriBuilding.length; t++) {
      const b = D.buildings[wallTriBuilding[t]];
      const base = cols[wallTriBuilding[t]];
      for (let k = 0; k < 3; k++) {
        const vi = wi[t * 3 + k];
        const y = wp.getY(vi);
        const f = 0.80 + 0.26 * Math.min(1, Math.max(0, y / Math.max(b.h, 1.2)));
        wc.setXYZ(vi, base.r * f, base.g * f, base.b * f);
      }
    }
    wc.needsUpdate = true;

    if (lidx.length) {
      ctx.fillStyle = 'rgba(255,255,255,0.46)';
      ctx.fillRect(0, 0, IMG.px, IMG.px);
      ctx.fillStyle = 'rgba(226,236,250,0.16)';
      ctx.fillRect(0, 0, IMG.px, IMG.px);
      const lg = new THREE.BufferGeometry();
      lg.setAttribute('position', new THREE.Float32BufferAttribute(lpos, 3));
      lg.setAttribute('uv', new THREE.Float32BufferAttribute(luv, 2));
      lg.setIndex(lidx);
      lg.computeVertexNormals();
      const tex = new THREE.CanvasTexture(cv2);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      tex.minFilter = THREE.LinearMipmapLinearFilter;
      const lm = new THREE.Mesh(lg, new THREE.MeshStandardMaterial({
        map: tex, roughness: 0.95, metalness: 0,
        polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3
      }));
      lm.renderOrder = 2;
      scene.add(lm);
      console.log('[map] textured roofs tris ' + (lidx.length / 3));
    }
  };
  im.onerror = () => console.warn('[map] roof imagery failed');
  im.src = 'data/campus.jpg';
})();

/* selection highlight ------------------------------------------------- */
const selGroup = new THREE.Group();
scene.add(selGroup);
let selectedId = null;

function highlightGeometry(b) {
  const p = b.p;
  const shape = new THREE.Shape();
  shape.moveTo(p[0], -p[1]);
  for (let i = 2; i < p.length; i += 2) shape.lineTo(p[i], -p[i + 1]);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(b.h, 1.2), bevelEnabled: false, curveSegments: 1, steps: 1 });
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function selectBuilding(b, opts = {}) {
  labelsDirty = true;
  selectedId = b ? b.id : null;
  while (selGroup.children.length) {
    const c = selGroup.children.pop();
    c.geometry.dispose(); c.material.dispose();
  }
  if (!b) { closePanel(); return; }
  const geo = highlightGeometry(b);
  const mat = new THREE.MeshStandardMaterial({
    color: C.blue, emissive: C.blue, emissiveIntensity: 0.28,
    roughness: 0.65, metalness: 0.05, transparent: true, opacity: 0.97,
    polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6
  });
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(1.006, 1.004, 1.006);
  selGroup.add(m);
  const edges = new THREE.LineSegments(
    new THREE.EdgesGeometry(geo, 22),
    new THREE.LineBasicMaterial({ color: 0x1d4f8f, transparent: true, opacity: 0.55 })
  );
  edges.scale.copy(m.scale);
  selGroup.add(edges);
  openPanel(b);
  if (opts.fly !== false) {
    const target = new THREE.Vector3(b.c[0], Math.min(b.h * 0.6, 40), b.c[1]);
    flyTo(target, Math.max(240, Math.min(430, Math.sqrt(b.a) * 8)));
  }
}

/* ------------------------------------------------------------------ *
 *  camera flight
 * ------------------------------------------------------------------ */
let flight = null;
function flyTo(target, distance, dur = 950) {
  intro = 1;
  if (REDUCED) dur = 1;
  const fromTarget = controls.target.clone();
  const fromPos = camera.position.clone();
  const dir = fromPos.clone().sub(fromTarget);
  if (dir.lengthSq() < 1) dir.set(0.6, 0.9, 0.7);
  dir.normalize();
  const toPos = target.clone().add(dir.multiplyScalar(distance));
  flight = { fromTarget, fromPos, toTarget: target.clone(), toPos, t0: performance.now(), dur };
}
function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

/* ------------------------------------------------------------------ *
 *  panel
 * ------------------------------------------------------------------ */
const panel = document.getElementById('panel');
const pAr = document.getElementById('p-ar');
const pEn = document.getElementById('p-en');
const pType = document.getElementById('p-type');
const pH = document.getElementById('p-h');
const pA = document.getElementById('p-a');
const pD = document.getElementById('p-d');
const pDLabel = document.getElementById('p-dlabel');
const pTags = document.getElementById('p-tags');

function fmtArea(a) { return a >= 10000 ? (a / 10000).toFixed(1) + ' ha' : Math.round(a).toLocaleString('en-US') + ' m²'; }

function openPanel(b) {
  const tl = TYPE_LABEL[b.t] || TYPE_LABEL.other;
  pType.textContent = tl[0];
  pAr.textContent = b.ar || b.en || 'Unnamed building';
  pEn.textContent = (b.ar && b.en) ? b.en : (b.en ? '' : 'No name in OpenStreetMap');
  pH.textContent = Math.round(b.h) + ' m';
  pA.textContent = fmtArea(b.a);
  const dist = myPos ? Math.hypot(b.c[0] - myPos.x, b.c[1] - myPos.z) : Math.hypot(b.c[0], b.c[1]);
  pD.textContent = dist < 1000 ? Math.round(dist) + ' m' : (dist / 1000).toFixed(1) + ' km';
  pDLabel.textContent = myPos ? 'from you' : 'from centre';
  pTags.innerHTML = '';
  const tags = b.tags || {};
  const add = (t) => { const s = document.createElement('span'); s.className = 'p-tag'; s.textContent = t; pTags.appendChild(s); };
  add(tl[1]);
  if (tags.operator) add(tags.operator);
  if (tags['healthcare:speciality']) add(tags['healthcare:speciality']);
  if (tags['addr:street']) add(tags['addr:street']);
  if (!b.en && !b.ar) add('unnamed in OSM');
  panel.classList.add('open');
}
function closePanel() {
  labelsDirty = true;
  panel.classList.remove('open');
  selectedId = null;
  while (selGroup.children.length) {
    const c = selGroup.children.pop();
    c.geometry.dispose(); c.material.dispose();
  }
}
document.getElementById('panelClose').addEventListener('click', closePanel);

/* ------------------------------------------------------------------ *
 *  picking
 * ------------------------------------------------------------------ */
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

function buildingAt(clientX, clientY) {
  if (!capsMesh) return null;
  const r = canvas.getBoundingClientRect();
  ndc.x = ((clientX - r.left) / r.width) * 2 - 1;
  ndc.y = -((clientY - r.top) / r.height) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects([capsMesh, wallsMesh], false);
  if (!hits.length) return null;
  const h = hits[0];
  const isCap = h.object === capsMesh;
  const f = h.faceIndex;
  if (f == null) return null;
  const starts = isCap ? capFaceStart : wallFaceStart;
  const counts = isCap ? capFaceCount : wallFaceCount;
  let lo = 0, hi = starts.length - 1, found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const st = starts[mid];
    if (st < 0) { lo = mid + 1; continue; }
    if (f < st) hi = mid - 1;
    else if (f >= st + counts[mid]) lo = mid + 1;
    else { found = mid; break; }
  }
  return found >= 0 ? D.buildings[found] : null;
}

let downPt = null;
canvas.addEventListener('pointerdown', (e) => { downPt = { x: e.clientX, y: e.clientY, t: performance.now() }; });
canvas.addEventListener('pointerup', (e) => {
  if (!downPt) return;
  const moved = Math.hypot(e.clientX - downPt.x, e.clientY - downPt.y);
  const dt = performance.now() - downPt.t;
  downPt = null;
  if (moved > 7 || dt > 700) return;          // a drag, not a tap
  const b = buildingAt(e.clientX, e.clientY);
  if (b) selectBuilding(b);
  else closePanel();
});

window.__pick = buildingAt;
window.__dbg = { get caps() { return capsMesh; }, get walls() { return wallsMesh; }, get cam() { return camera; }, get ray() { return raycaster; }, get ndc() { return ndc; }, get ws() { return wallFaceStart; }, get wc() { return wallFaceCount; }, get cs() { return capFaceStart; }, get cc() { return capFaceCount; }, get B() { return D.buildings; } };
let hoverT = 0;
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  const now = performance.now();
  if (now - hoverT < 90) return;
  hoverT = now;
  canvas.style.cursor = buildingAt(e.clientX, e.clientY) ? 'pointer' : 'grab';
});

/* ------------------------------------------------------------------ *
 *  occlusion (coarse height grid, used to keep labels honest)
 * ------------------------------------------------------------------ */
const OCC = (() => {
  const cell = 8, x0 = -1560, z0 = -1520, nx = 390, nz = 380;
  const g = new Float32Array(nx * nz);
  const inside = (p, x, z) => {
    let c = false;
    for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
      const xi = p[i], zi = p[i + 1], xj = p[j], zj = p[j + 1];
      if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi) + xi)) c = !c;
    }
    return c;
  };
  for (const b of D.buildings) {
    if (!(b.h > 2) || !b.p || b.p.length < 6) continue;
    let minx = 1e9, maxx = -1e9, minz = 1e9, maxz = -1e9;
    for (let i = 0; i < b.p.length; i += 2) {
      const x = b.p[i], z = b.p[i + 1];
      if (x < minx) minx = x; if (x > maxx) maxx = x;
      if (z < minz) minz = z; if (z > maxz) maxz = z;
    }
    const i0 = Math.max(0, Math.floor((minx - x0) / cell)), i1 = Math.min(nx - 1, Math.ceil((maxx - x0) / cell));
    const j0 = Math.max(0, Math.floor((minz - z0) / cell)), j1 = Math.min(nz - 1, Math.ceil((maxz - z0) / cell));
    for (let i = i0; i <= i1; i++) {
      for (let j = j0; j <= j1; j++) {
        const cx = x0 + (i + 0.5) * cell, cz = z0 + (j + 0.5) * cell;
        if (inside(b.p, cx, cz)) { const k = j * nx + i; if (b.h > g[k]) g[k] = b.h; }
      }
    }
  }
  return {
    at(x, z) {
      const i = Math.floor((x - x0) / cell), j = Math.floor((z - z0) / cell);
      if (i < 0 || j < 0 || i >= nx || j >= nz) return 0;
      return g[j * nx + i];
    }
  };
})();
function occluded(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dz = bz - az;
  const len = Math.hypot(dx, dz);
  const steps = Math.min(72, Math.max(6, Math.round(len / 6)));
  const end = Math.max(2, Math.floor(steps * 0.8));   // stop short of the target's own footprint
  for (let s = 1; s < end; s++) {
    const t = s / steps;
    if (OCC.at(ax + dx * t, az + dz * t) > ay + (by - ay) * t + 0.9) return true;
  }
  return false;
}

/* ------------------------------------------------------------------ *
 *  labels
 * ------------------------------------------------------------------ */
const labelLayer = document.getElementById('labels');
const labelItems = [];
for (const b of D.buildings) {
  if (!b.en && !b.ar) continue;
  const el = document.createElement('div');
  el.className = 'lbl hidden';
  el.innerHTML = `<span>${escapeHtml(b.ar || b.en)}</span>` + (b.ar && b.en ? `<em>${escapeHtml(b.en)}</em>` : '');
  labelLayer.appendChild(el);
  labelItems.push({ b, el, w: 0, h: 0, prio: (b.t === 'hospital' ? 3 : b.t === 'academic' ? 2 : 1) + Math.min(b.a / 4000, 1) });
}
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

function measureLabels() {
  for (const it of labelItems) { it.w = it.el.offsetWidth; it.h = it.el.offsetHeight; }
}
setTimeout(measureLabels, 120);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measureLabels(); updateLabels(true); });
window.addEventListener('load', () => setTimeout(() => { measureLabels(); updateLabels(true); }, 400));

const v3 = new THREE.Vector3();
let lastLabelUpdate = 0;
function updateLabels(force) {
  const now = performance.now();
  if (!force && now - lastLabelUpdate < 90) return;
  lastLabelUpdate = now;
  const W = window.innerWidth, H = window.innerHeight;
  const list = [];
  const streetish = camera.position.y < 45;
  const maxDist = streetish ? 320 : (window.innerWidth < 760 ? 900 : 1750);
  for (const it of labelItems) {
    const b = it.b;
    v3.set(b.c[0], b.h + (streetish ? 0.4 : 5), b.c[1]);
    const dist = camera.position.distanceTo(v3);
    v3.project(camera);
    if (v3.z > 1) { it.el.classList.add('hidden'); continue; }
    const sx = (v3.x * 0.5 + 0.5) * W;
    const sy = (-v3.y * 0.5 + 0.5) * H;
    let sy2 = sy;
    // a big building right in front of you: its roofline is above the frame, keep the name pinned at the top
    if (streetish && dist < 140 && sy2 < 56) sy2 = 56;
    if (sx < -120 || sx > W + 120 || sy2 < -60 || sy2 > H + 80) { it.el.classList.add('hidden'); continue; }
    if (dist > maxDist) { it.el.classList.add('hidden'); continue; }
    list.push({ it, sx, sy: sy2, dist });
  }
  list.sort((a, b) => (a.dist - b.dist) || (b.it.prio - a.it.prio));
  const placed = [];
  const maxLabels = streetish ? 12 : (window.innerWidth < 760 ? 9 : 26);
  let shown = 0;
  for (const e of list) {
    const it = e.it;
    if (shown >= maxLabels) { it.el.classList.add('hidden'); continue; }
    // at eye level a label over a building we cannot see reads as a mistake
    if (streetish && occluded(camera.position.x, camera.position.y, camera.position.z, e.it.b.c[0], e.it.b.h + 0.4, e.it.b.c[1])) {
      it.el.classList.add('hidden'); continue;
    }
    if (!it.w) { it.w = it.el.offsetWidth; it.h = it.el.offsetHeight; }
    const w = it.w || 90, h = it.h || 26;
    if (e.sx < w / 2 + 10 || e.sx > W - w / 2 - 10) { it.el.classList.add('hidden'); continue; }
    const rect = { x: e.sx - w / 2 - 5, y: e.sy - h - 6, w: w + 10, h: h + 10 };
    let clash = false;
    for (const r of placed) {
      if (rect.x < r.x + r.w && rect.x + rect.w > r.x && rect.y < r.y + r.h && rect.y + rect.h > r.y) { clash = true; break; }
    }
    if (clash) { it.el.classList.add('hidden'); continue; }
    placed.push(rect);
    shown++;
    const tx = Math.round(e.sx), ty = Math.round(e.sy);
    if (it.tx !== tx || it.ty !== ty) {
      it.el.style.transform = `translate(-50%,-100%) translate(${tx}px,${ty}px)`;
      it.tx = tx; it.ty = ty;
    }
    it.el.classList.remove('hidden');
    const selNow = it.b.id === selectedId;
    if (it.sel !== selNow) { it.el.classList.toggle('sel', selNow); it.sel = selNow; }
    const op = Math.round(Math.max(streetish ? 0.12 : 0.28, Math.min(1, 1.25 - e.dist / (streetish ? 220 : 1500))) * 100) / 100;
    if (it.op !== op) { it.el.style.opacity = String(op); it.op = op; }
  }
}

/* ------------------------------------------------------------------ *
 *  search
 * ------------------------------------------------------------------ */
const searchEl = document.getElementById('search');
const resultsEl = document.getElementById('results');
const clearEl = document.getElementById('searchClear');

const norm = (s) => String(s || '').toLowerCase()
  .replace(/[\u064B-\u065F\u0670]/g, '')
  .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
  .replace(/\s+/g, ' ').trim();

const searchIndex = D.buildings
  .filter((b) => b.en || b.ar)
  .map((b) => ({ b, key: norm(b.en + ' ' + b.ar), keyEn: norm(b.en), keyAr: norm(b.ar) }));

function runSearch(q) {
  const nq = norm(q);
  if (!nq) return [];
  const scored = [];
  for (const s of searchIndex) {
    let score = 0;
    if (s.keyEn.startsWith(nq) || s.keyAr.startsWith(nq)) score = 3;
    else if (s.key.includes(nq)) score = 2;
    else if (nq.length > 3 && s.key.split(' ').some((w) => w.startsWith(nq))) score = 1;
    if (score) scored.push({ ...s, score });
  }
  scored.sort((a, b) => b.score - a.score || b.b.a - a.b.a);
  return scored.slice(0, 8).map((s) => s.b);
}

function renderResults(items, q) {
  resultsEl.innerHTML = '';
  if (!items.length) {
    resultsEl.innerHTML = `<div class="res-empty">No building in the OpenStreetMap data matches “${escapeHtml(q)}”.</div>`;
    resultsEl.hidden = false;
    return;
  }
  for (const b of items) {
    const row = document.createElement('div');
    row.className = 'res-item';
    row.setAttribute('role', 'option');
    row.innerHTML = `<span class="res-dot"></span><div><div class="res-name">${escapeHtml(b.en || b.ar)}</div>` +
      (b.ar && b.en ? `<div class="res-ar">${escapeHtml(b.ar)}</div>` : '') + `</div>`;
    row.addEventListener('click', () => {
      resultsEl.hidden = true;
      searchEl.value = b.en || b.ar;
      clearEl.hidden = false;
      selectBuilding(b);
      searchEl.blur();
    });
    resultsEl.appendChild(row);
  }
  resultsEl.hidden = false;
}

searchEl.addEventListener('input', () => {
  const q = searchEl.value.trim();
  clearEl.hidden = !q;
  if (!q) { resultsEl.hidden = true; return; }
  renderResults(runSearch(q), q);
});
searchEl.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { resultsEl.hidden = true; searchEl.blur(); }
  if (e.key === 'Enter') {
    const items = runSearch(searchEl.value.trim());
    if (items.length) { resultsEl.hidden = true; clearEl.hidden = false; selectBuilding(items[0]); }
  }
});
clearEl.addEventListener('click', () => {
  searchEl.value = ''; clearEl.hidden = true; resultsEl.hidden = true; searchEl.focus();
});
document.addEventListener('pointerdown', (e) => {
  if (!document.getElementById('searchWrap').contains(e.target)) resultsEl.hidden = true;
});

/* ------------------------------------------------------------------ *
 *  geolocation
 * ------------------------------------------------------------------ */
let myPos = null;          // {x, z, lat, lon, acc}
let hadFix = false;
let myHeading = null;
let watchId = null;
let geoState = 'idle';     // idle | asking | on | denied | lost
let followMode = false;
let headingMode = false;

const btnLocate = document.getElementById('btnLocate');
const btnFollow = document.getElementById('btnFollow');
const btnRotate = document.getElementById('btnRotate');
const btnReset = document.getElementById('btnReset');
const btnWalk = document.getElementById('btnWalk');
const toastEl = document.getElementById('toast');

let toastTimer = null;
function toast(msg, ms = 3200) {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, ms);
}

function startGeo() {
  if (!navigator.geolocation) {
    geoState = 'denied';
    toast('This browser has no GPS access. The map still works.');
    renderPeople();
    return;
  }
  geoState = 'asking';
  btnLocate.classList.add('asking');
  watchId = navigator.geolocation.watchPosition(onFix, onGeoError, {
    enableHighAccuracy: true, maximumAge: 2000, timeout: 20000
  });
}
function onFix(pos) {
  const { latitude, longitude, accuracy, heading } = pos.coords;
  const x = (longitude - D.center[1]) * 111320 * Math.cos(D.center[0] * Math.PI / 180);
  const z = -(latitude - D.center[0]) * 111320;
  myPos = { x, z, lat: latitude, lon: longitude, acc: accuracy || 30, ts: Date.now() };
  geoState = 'on';
  btnLocate.classList.remove('asking');
  btnLocate.setAttribute('aria-pressed', 'true');
  if (typeof heading === 'number' && !isNaN(heading)) myHeading = heading;
  if (!hadFix) { hadFix = true; flyTo(new THREE.Vector3(x, 0, z), ASPECT < 0.8 ? 950 : 520); }
  updateGeoVisuals();
  pushMyPresence();
  renderPeople();
}
function onGeoError(err) {
  btnLocate.classList.remove('asking');
  if (err.code === 1) {
    geoState = 'denied';
    toast('Location is blocked. You can still browse the map.');
  } else {
    geoState = 'lost';
    toast('No GPS signal right now. The map still works.');
  }
  updateGeoVisuals();
  renderPeople();
}
btnLocate.addEventListener('click', () => {
  if (geoState === 'on' && watchId != null) {
    // second press recentres on me
    if (myPos) flyTo(new THREE.Vector3(myPos.x, 0, myPos.z), 190);
    return;
  }
  startGeo();
});
btnFollow.addEventListener('click', () => {
  followMode = !followMode;
  btnFollow.setAttribute('aria-pressed', String(followMode));
  if (followMode && !myPos) { startGeo(); }
});
btnRotate.addEventListener('click', () => {
  headingMode = !headingMode;
  btnRotate.setAttribute('aria-pressed', String(headingMode));
  if (headingMode && geoState !== 'on') startGeo();
});
btnReset.addEventListener('click', () => {
  followMode = false; btnFollow.setAttribute('aria-pressed', 'false');
  flyTo(homeTarget.clone(), HOME.r);
});

if (window.DeviceOrientationEvent) {
  window.addEventListener('deviceorientationabsolute', onOrient, true);
  window.addEventListener('deviceorientation', onOrient, true);
}
function onOrient(e) {
  if (e.webkitCompassHeading != null) myHeading = e.webkitCompassHeading;
  else if (e.absolute && e.alpha != null) myHeading = (360 - e.alpha) % 360;
}

/* ------------------------------------------------------------------ *
 *  street level: walk between the buildings
 * ------------------------------------------------------------------ */
let walk = false, walkForward = false;
const keys = Object.create(null);
const CELL = 60;
const grid = new Map();
for (let i = 0; i < D.buildings.length; i++) {
  const b = D.buildings[i];
  if (b.h < 2) continue;
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let k = 0; k < b.p.length; k += 2) {
    const x = b.p[k], z = b.p[k + 1];
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  for (let gx = Math.floor(x0 / CELL); gx <= Math.floor(x1 / CELL); gx++) {
    for (let gz = Math.floor(z0 / CELL); gz <= Math.floor(z1 / CELL); gz++) {
      const k = gx + ',' + gz;
      let arr = grid.get(k);
      if (!arr) { arr = []; grid.set(k, arr); }
      arr.push(i);
    }
  }
}
function pointInPoly(x, z, p) {
  let inside = false;
  const n = p.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = p[2 * i], zi = p[2 * i + 1], xj = p[2 * j], zj = p[2 * j + 1];
    if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / (zj - zi + 1e-12) + xi)) inside = !inside;
  }
  return inside;
}
function blocked(x, z) {
  const arr = grid.get(Math.floor(x / CELL) + ',' + Math.floor(z / CELL));
  if (!arr) return false;
  for (const i of arr) {
    const b = D.buildings[i];
    if (b.h < 2.2) continue;
    if (pointInPoly(x, z, b.p)) return true;
  }
  return false;
}

window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  keys[k] = true;
  if (walk && ['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
});
window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

function enterWalk() {
  intro = 1;
  walk = true;
  followMode = false; btnFollow.setAttribute('aria-pressed', 'false');
  btnWalk.setAttribute('aria-pressed', 'true');
  document.body.classList.add('walking');
  const gx = controls.target.x, gz = controls.target.z;
  controls.minDistance = 0.06;
  controls.maxDistance = 900;
  controls.maxPolarAngle = Math.PI * 0.93;
  controls.rotateSpeed = 0.3;
  camera.near = 0.5; camera.updateProjectionMatrix();
  const free = findFreeSpot(gx, gz);
  controls.target.set(free.x, 1.7, free.z);
  const fwd = new THREE.Vector3();
  if (free.dx || free.dz) fwd.set(free.dx, 0, free.dz).normalize();
  else { camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize(); }
  camera.position.set(free.x - fwd.x * 0.06, 1.7, free.z - fwd.z * 0.06);
}

const roadPts = [];
for (const r of D.roads) {
  if (r.w < 5) continue;
  for (let i = 0; i + 3 < r.p.length; i += 2) roadPts.push([r.p[i], r.p[i + 1], r.p[i + 2], r.p[i + 3]]);
}
function findFreeSpot(x, z) {
  let best = null, bd = 1e12;
  for (const sg of roadPts) {
    const dx = sg[2] - sg[0], dz = sg[3] - sg[1];
    const L2 = dx * dx + dz * dz || 1;
    let t = ((x - sg[0]) * dx + (z - sg[1]) * dz) / L2;
    t = Math.max(0.12, Math.min(0.88, t));
    const px = sg[0] + dx * t, pz = sg[1] + dz * t;
    const d = (px - x) * (px - x) + (pz - z) * (pz - z);
    if (d < bd) { bd = d; best = { x: px, z: pz, dx, dz }; }
  }
  if (best && bd < 22500) return best;
  if (!blocked(x, z)) return { x, z };
  for (let r = 3; r < 220; r += 3) {
    for (let a = 0; a < 24; a++) {
      const ang = a * Math.PI / 12;
      const nx = x + Math.cos(ang) * r, nz = z + Math.sin(ang) * r;
      if (!blocked(nx, nz)) return { x: nx, z: nz };
    }
  }
  return { x, z };
}
function exitWalk() {
  walk = false;
  btnWalk.setAttribute('aria-pressed', 'false');
  document.body.classList.remove('walking');
  controls.minDistance = 55;
  controls.maxDistance = 2100;
  controls.maxPolarAngle = Math.PI * 0.485;
  controls.rotateSpeed = 0.44;
  camera.near = 1; camera.updateProjectionMatrix();
  flyTo(homeTarget.clone(), HOME.r);
}
btnWalk.addEventListener('click', () => { walk ? exitWalk() : enterWalk(); });

const walkPad = document.createElement('button');
walkPad.className = 'walkpad glass';
walkPad.innerHTML = '<svg viewBox="0 0 24 24" width="22" height="22"><path d="m6 14 6-6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
document.body.appendChild(walkPad);
walkPad.addEventListener('pointerdown', (e) => { e.preventDefault(); walkForward = true; });
walkPad.addEventListener('pointerup', () => { walkForward = false; });
walkPad.addEventListener('pointercancel', () => { walkForward = false; });
walkPad.addEventListener('pointerleave', () => { walkForward = false; });

/* my marker ---------------------------------------------------------- */
const meGroup = new THREE.Group();
meGroup.visible = false;
scene.add(meGroup);

const mePulse = new THREE.Mesh(
  new THREE.RingGeometry(0.92, 1, 48),
  new THREE.MeshBasicMaterial({ color: C.blue, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false })
);
mePulse.rotation.x = -Math.PI / 2; mePulse.position.y = 0.9;
meGroup.add(mePulse);

const meDisc = new THREE.Mesh(
  new THREE.CircleGeometry(4.6, 40),
  new THREE.MeshBasicMaterial({ color: C.blue, transparent: true, opacity: 0.98, depthWrite: false })
);
meDisc.rotation.x = -Math.PI / 2; meDisc.position.y = 1.05;
meGroup.add(meDisc);

const meRing = new THREE.Mesh(
  new THREE.RingGeometry(4.6, 6.1, 44),
  new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false })
);
meRing.rotation.x = -Math.PI / 2; meRing.position.y = 1.07;
meGroup.add(meRing);

const wedgeShape = new THREE.Shape();
wedgeShape.moveTo(0, 12.5); wedgeShape.lineTo(-3.4, 5.2); wedgeShape.lineTo(3.4, 5.2);
wedgeShape.closePath();
const wedgeGeo = new THREE.ShapeGeometry(wedgeShape);
wedgeGeo.rotateX(-Math.PI / 2);
const meWedge = new THREE.Mesh(wedgeGeo, new THREE.MeshBasicMaterial({
  color: C.blue, transparent: true, opacity: 0.82, side: THREE.DoubleSide, depthWrite: false
}));
meWedge.position.y = 1.02;
meGroup.add(meWedge);

/* accuracy lives in its own unscaled group so the radius stays true */
const meAccGroup = new THREE.Group();
meAccGroup.visible = false;
scene.add(meAccGroup);
const meAcc = new THREE.Mesh(
  new THREE.CircleGeometry(1, 64),
  new THREE.MeshBasicMaterial({ color: C.blue, transparent: true, opacity: 0.1, depthWrite: false })
);
meAcc.rotation.x = -Math.PI / 2; meAcc.position.y = 0.55;
meAccGroup.add(meAcc);
const meAccRing = new THREE.Mesh(
  new THREE.RingGeometry(0.975, 1, 72),
  new THREE.MeshBasicMaterial({ color: C.blue, transparent: true, opacity: 0.42, side: THREE.DoubleSide, depthWrite: false })
);
meAccRing.rotation.x = -Math.PI / 2; meAccRing.position.y = 0.57;
meAccGroup.add(meAccRing);

function updateGeoVisuals() {
  if (!myPos) { meGroup.visible = false; meAccGroup.visible = false; return; }
  meGroup.visible = true;
  meAccGroup.visible = true;
  meGroup.position.set(myPos.x, 0, myPos.z);
  meAccGroup.position.set(myPos.x, 0, myPos.z);
  const r = Math.max(8, Math.min(myPos.acc, 300));
  meAcc.scale.set(r, r, 1);
  meAccRing.scale.set(r, r, 1);
}

/* ------------------------------------------------------------------ *
 *  presence (multi-user)
 * ------------------------------------------------------------------ */
const roomEl = document.getElementById('room');
const peopleEl = document.getElementById('people');
const roomCountEl = document.getElementById('roomCount');
const liveDot = document.getElementById('liveDot');
const roomToggle = document.getElementById('roomToggle');
const roomHead = document.getElementById('roomHead');

const ROOM_RE = /^[A-Za-z0-9_-]{22,64}$/;
function resolveRoom() {
  const q = params.get('room');
  if (q && ROOM_RE.test(q)) return q;
  let r = null;
  try { r = localStorage.getItem('kasr.room'); } catch (e) {}
  if (!r || !ROOM_RE.test(r)) {
    r = (window.crypto && crypto.randomUUID)
      ? crypto.randomUUID().replace(/-/g, '')
      : Array.from(crypto.getRandomValues(new Uint8Array(16))).map((b) => b.toString(16).padStart(2, '0')).join('');
    try { localStorage.setItem('kasr.room', r); } catch (e) {}
  }
  return r;
}
const ROOM = resolveRoom();
const MY_NAME = params.get('name') || 'You';
const DEMO = params.get('demo') === '1';
const peers = new Map();      // id -> {name, x, z, acc, ts, color}
const peerMarkers = new Map();
let presenceBackend = 'offline';
let sharing = false;          // nothing is written until the person opts in
let shareTimer = null;
const shareBtn = document.getElementById('shareBtn');
const privacyNote = document.getElementById('privacyNote');
function updateShareUI() {
  if (!shareBtn) return;
  shareBtn.setAttribute('aria-pressed', String(sharing));
  shareBtn.textContent = sharing ? 'Stop sharing my location' : 'Share my location with this room';
  if (privacyNote) {
    privacyNote.textContent = sharing
      ? 'Sharing on. Whoever is in this room can see your position. Turn it off and your entry disappears.'
      : 'Sharing off. You see the map and your own dot; nobody sees you. Whoever is in this room can see the positions of everyone who turned sharing on.';
  }
}
if (shareBtn) shareBtn.addEventListener('click', () => {
  if (!window.__fb) { toast('Sharing is not available right now.'); return; }
  if (sharing) window.__fb.stop(); else window.__fb.start();
});

roomToggle.addEventListener('click', () => roomEl.classList.toggle('collapsed'));
roomHead.addEventListener('click', (e) => {
  if (e.target.closest('.room-toggle')) return;
  roomEl.classList.toggle('collapsed');
});

const PEER_COLORS = [0x6b7fa3, 0x2f6f7a, 0x6a5a8f, 0x8a6a4f];

function peerMarker(id) {
  let g = peerMarkers.get(id);
  if (g) return g;
  g = new THREE.Group();
  const dot = new THREE.Mesh(new THREE.CircleGeometry(4.6, 32),
    new THREE.MeshBasicMaterial({ color: PEER_COLORS[peerMarkers.size % PEER_COLORS.length], transparent: true, opacity: 0.95 }));
  dot.rotation.x = -Math.PI / 2; dot.position.y = 0.9;
  g.add(dot);
  const ring = new THREE.Mesh(new THREE.RingGeometry(5.6, 6.9, 32),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.95;
  g.add(ring);
  const acc = new THREE.Mesh(new THREE.CircleGeometry(1, 48),
    new THREE.MeshBasicMaterial({ color: 0x33405a, transparent: true, opacity: 0.12, depthWrite: false }));
  acc.rotation.x = -Math.PI / 2; acc.position.y = 0.8;
  g.add(acc);
  g.userData = { dot, ring, acc };
  scene.add(g);
  peerMarkers.set(id, g);
  return g;
}

function bearingTo(px, pz) {
  if (!myPos) return null;
  const dx = px - myPos.x, dz = pz - myPos.z;
  return (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360;
}

function fmtDist(d) { return d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(d < 10000 ? 1 : 0) + ' km'; }

function renderPeople() {
  const now = Date.now();
  const rows = [];
  // me
  rows.push({ me: true, name: 'You', x: myPos ? myPos.x : null, z: myPos ? myPos.z : null, acc: myPos ? myPos.acc : null, ts: myPos ? myPos.ts : 0 });
  for (const [id, p] of peers) rows.push({ id, ...p });
  roomCountEl.textContent = String(rows.length);

  peopleEl.innerHTML = '';
  for (const r of rows) {
    const li = document.createElement('li');
    li.className = 'person' + (r.me ? ' me' : ' peer');
    const age = (now - (r.ts || 0)) / 1000;
    const hasFix = r.x != null && r.z != null;
    const stale = hasFix && age > 30;
    if (stale) li.classList.add('stale');
    if (!hasFix) li.classList.add('nofix');
    const initial = String(r.name || '?').trim().charAt(0).toUpperCase() || '?';
    let dist = '—', arrow = '';
    if (hasFix && myPos) {
      const d = Math.hypot(r.x - myPos.x, r.z - myPos.z);
      dist = fmtDist(d);
      const brg = bearingTo(r.x, r.z);
      arrow = `<span class="p-arrow" style="transform:rotate(${brg.toFixed(0)}deg)">
        <svg viewBox="0 0 24 24" width="15" height="15"><path d="M12 3.4 18 20l-6-3.6L6 20 12 3.4Z" fill="currentColor"/></svg></span>`;
    } else if (hasFix && !myPos) {
      dist = '—';
    } else {
      dist = 'no location';
    }
    let sub = '';
    if (hasFix && r.acc != null) sub = `±${Math.round(r.acc)} m`;
    if (stale) sub = (sub ? sub + ' · ' : '') + `last seen ${age > 90 ? Math.round(age / 60) + ' min' : Math.round(age) + ' s'} ago`;
    if (r.me && !sharing) sub = sub ? sub + ' · not sharing' : 'not sharing';
    if (r.me && geoState === 'denied') sub = 'location blocked';
    if (r.me && geoState === 'lost') sub = 'no GPS signal';
    if (r.me && geoState === 'asking') sub = 'locating…';
    li.innerHTML = `<span class="p-avatar">${escapeHtml(initial)}</span>
      <div><div class="p-name">${escapeHtml(r.name)}</div><div class="p-sub">${escapeHtml(sub)}</div></div>
      <div class="p-meta"><span class="p-dist">${escapeHtml(dist)}</span>${arrow}</div>`;
    if (!r.me) {
      li.addEventListener('click', () => { if (hasFix) flyTo(new THREE.Vector3(r.x, 0, r.z), 180); });
    }
    peopleEl.appendChild(li);
  }

  // markers
  for (const [id, p] of peers) {
    const age = (now - (p.ts || 0)) / 1000;
    const g = peerMarker(id);
    if (p.x == null || age > 120) { g.visible = false; continue; }
    g.visible = true;
    g.position.set(p.x, 0, p.z);
    const r = Math.max(5, Math.min(p.acc || 20, 200));
    g.userData.acc.scale.set(r, r, 1);
    const fade = age > 30 ? Math.max(0.15, 1 - (age - 30) / 90) : 1;
    g.userData.dot.material.opacity = 0.95 * fade;
    g.userData.ring.material.opacity = 0.85 * fade;
    g.userData.acc.material.opacity = 0.12 * fade;
  }
  liveDot.classList.toggle('off', presenceBackend === 'offline');
}

/* --- demo backend -------------------------------------------------- */
function demoStart() {
  presenceBackend = 'demo';
  const base = [[38, -64, 12, 'Nour', 0], [-52, 41, 26, 'Omar', 1], [86, 118, 0, 'Hala', 2]];
  const t0 = Date.now();
  const tick = () => {
    const t = (Date.now() - t0) / 1000;
    for (const [dx, dz, acc, name, i] of base) {
      if (!acc) { peers.set('p' + i, { name, x: null, z: null, acc: null, ts: Date.now() - 40000 }); continue; }
      peers.set('p' + i, {
        name, x: dx + Math.sin(t * 0.16 + i) * 16, z: dz + Math.cos(t * 0.12 + i * 2) * 16,
        acc, ts: i === 1 ? Date.now() - 46000 : Date.now()
      });
    }
    renderPeople();
  };
  tick();
  setInterval(tick, 2500);
  roomEl.dataset.mode = 'demo';
}

/* --- firebase backend ---------------------------------------------- */
async function firebaseStart(cfg) {
  const { initializeApp } = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js');
  const { getDatabase, ref, set, onValue, onDisconnect, remove, serverTimestamp } =
    await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-database.js');
  const { getAuth, signInAnonymously } = await import('https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js');
  const app = initializeApp(cfg);
  const db = getDatabase(app);
  const auth = getAuth(app);
  if (!auth.currentUser) await signInAnonymously(auth);
  const myId = auth.currentUser.uid;   // node key = auth uid so security rules can pin it
  const myRef = ref(db, `rooms/${ROOM}/people/${myId}`);
  presenceBackend = 'firebase';
  liveDot.classList.remove('off');
  onValue(ref(db, `rooms/${ROOM}/people`), (snap) => {
    const v = snap.val() || {};
    peers.clear();
    for (const [id, p] of Object.entries(v)) {
      if (id === myId) continue;
      // retention: any signed-in client may drop a node nobody has updated for 2 minutes
      if (p.ts && Date.now() - p.ts > 120000) { remove(ref(db, `rooms/${ROOM}/people/${id}`)).catch(() => {}); continue; }
      peers.set(id, { name: p.name || 'Someone', x: p.x ?? null, z: p.z ?? null, acc: p.acc ?? null, ts: p.ts || Date.now() });
    }
    renderPeople();
  });
  window.__pushMyPresence = () => {
    if (!sharing || !myPos) return;                     // never publish without an explicit opt-in
    set(myRef, { name: MY_NAME, x: myPos.x, z: myPos.z, acc: Math.round(myPos.acc), ts: serverTimestamp() }).catch(() => {});
  };
  window.__fb = {
    async start() {
      if (sharing) return;
      sharing = true;
      try {
        await set(myRef, { name: MY_NAME, ts: serverTimestamp(), x: null, z: null, acc: null });
        onDisconnect(myRef).remove();
      } catch (e) {
        sharing = false;
        updateShareUI();
        toast('Could not start sharing. Try again in a moment.');
        return;
      }
      if (myPos) window.__pushMyPresence();
      clearInterval(shareTimer);
      shareTimer = setInterval(() => { if (myPos) window.__pushMyPresence(); }, 8000);
      updateShareUI();
    },
    async stop() {
      sharing = false;
      clearInterval(shareTimer);
      shareTimer = null;
      try { await onDisconnect(myRef).cancel(); } catch (e) {}
      try { await remove(myRef); } catch (e) {}
      updateShareUI();
    }
  };
  updateShareUI();
  window.__fbDbg = { myId, peers, room: ROOM, isSharing: () => sharing };
}

function pushMyPresence() {
  if (window.__pushMyPresence) window.__pushMyPresence();
}

/* ------------------------------------------------------------------ *
 *  loop
 * ------------------------------------------------------------------ */
const clock = new THREE.Clock();
const compassEl = document.getElementById('compassRose');
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _north = new THREE.Vector3();
let lastCamKey = '', lastCompassAng = null, labelsDirty = true;
const PERF = params.get('perf') === '1';
const perfStat = { frames: 0, render: 0, labels: 0, total: 0 };
let intro = REDUCED ? 1 : 0;
const introFrom = camera.position.clone();
const introTo = (() => { const c = camera.position.clone(); return c; })();

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  const now = performance.now();

  // intro ease
  if (intro < 1) {
    intro = Math.min(1, intro + dt / 1.4);
    const e = easeInOut(intro);
    const s = new THREE.Spherical(HOME.r * (1.18 - 0.18 * e), HOME.phi * (1.06 - 0.06 * e), HOME.theta);
    if (!flight) {
      camera.position.copy(homeTarget).add(new THREE.Vector3().setFromSpherical(s));
      controls.target.copy(homeTarget);
    }
  }

  if (flight) {
    const t = Math.min(1, (now - flight.t0) / flight.dur);
    const e = easeInOut(t);
    controls.target.lerpVectors(flight.fromTarget, flight.toTarget, e);
    camera.position.lerpVectors(flight.fromPos, flight.toPos, e);
    if (t >= 1) flight = null;
  }

  if (followMode && myPos) {
    const want = new THREE.Vector3(myPos.x, 0, myPos.z);
    const delta = want.clone().sub(controls.target).multiplyScalar(0.1);
    controls.target.add(delta);
    camera.position.add(delta);
  }

  if (headingMode && myHeading != null) {
    const off = camera.position.clone().sub(controls.target);
    const sph = new THREE.Spherical().setFromVector3(off);
    let target = -myHeading * Math.PI / 180;
    let diff = ((target - sph.theta + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    sph.theta += diff * 0.08;
    camera.position.copy(controls.target).add(new THREE.Vector3().setFromSpherical(sph));
  }

  if (walk) {
    const speed = ((keys['shift'] ? 16 : 6.5)) * dt;
    let fz = 0, fx = 0;
    if (keys['w'] || keys['arrowup'] || walkForward) fz += 1;
    if (keys['s'] || keys['arrowdown']) fz -= 1;
    if (keys['d'] || keys['arrowright']) fx += 1;
    if (keys['a'] || keys['arrowleft']) fx -= 1;
    if (fz || fx) {
      const fwd = new THREE.Vector3();
      camera.getWorldDirection(fwd); fwd.y = 0; fwd.normalize();
      const right = new THREE.Vector3().crossVectors(fwd, new THREE.Vector3(0, 1, 0)).normalize();
      const mv = new THREE.Vector3().addScaledVector(fwd, fz).addScaledVector(right, fx).normalize().multiplyScalar(speed);
      const tz0 = controls.target.z;
      if (!blocked(controls.target.x + mv.x, tz0)) { controls.target.x += mv.x; camera.position.x += mv.x; }
      if (!blocked(controls.target.x, tz0 + mv.z)) { controls.target.z += mv.z; camera.position.z += mv.z; }
      controls.target.y = 1.7;
    }
  }

  controls.update();

  // marker scale so it reads at every zoom
  if (myPos) {
    const d = camera.position.distanceTo(meGroup.position);
    meGroup.scale.setScalar(Math.max(0.9, Math.min(4.5, d / 430)));
    if (myHeading != null) meWedge.rotation.y = -myHeading * Math.PI / 180;
    const pt = (now / 2400) % 1;
    mePulse.scale.setScalar(1 + pt * 1.7);
    mePulse.material.opacity = 0.3 * (1 - pt);
  }
  for (const [, g] of peerMarkers) {
    if (!g.visible) continue;
    const d = camera.position.distanceTo(g.position);
    g.scale.setScalar(Math.max(0.9, Math.min(4.5, d / 430)));
  }

  const camKey = camera.position.x.toFixed(2) + ',' + camera.position.y.toFixed(2) + ',' + camera.position.z.toFixed(2)
    + ',' + camera.quaternion.x.toFixed(3) + ',' + camera.quaternion.y.toFixed(3) + ',' + camera.quaternion.z.toFixed(3) + ',' + camera.quaternion.w.toFixed(3)
    + ',' + controls.target.x.toFixed(1) + ',' + controls.target.z.toFixed(1);
  const moved = camKey !== lastCamKey;
  if (moved) {
    lastCamKey = camKey;
    // compass
    _north.set(0, 0, -1).multiplyScalar(100).add(controls.target);
    _v1.copy(controls.target).project(camera);
    _v2.copy(_north).project(camera);
    const ang = Math.atan2((_v2.x - _v1.x) * window.innerWidth, (_v2.y - _v1.y) * window.innerHeight) * 180 / Math.PI;
    const angR = Math.round(ang);
    if (angR !== lastCompassAng) { compassEl.style.transform = `rotate(${angR}deg)`; lastCompassAng = angR; }
  }

  const t0 = PERF ? performance.now() : 0;
  renderer.render(scene, camera);
  const t1 = PERF ? performance.now() : 0;
  if (moved || labelsDirty) { updateLabels(true); labelsDirty = false; }
  if (PERF) {
    perfStat.frames++; perfStat.render += t1 - t0; perfStat.labels += performance.now() - t1;
    window.__perf = { frames: perfStat.frames, renderMs: +(perfStat.render / perfStat.frames).toFixed(2), labelsMs: +(perfStat.labels / perfStat.frames).toFixed(2), calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
  }
}
animate();

/* presence tick */
setInterval(() => { if (presenceBackend !== 'firebase') renderPeople(); }, 5000);

/* resize */
window.addEventListener('resize', () => {
  const a = window.innerWidth / window.innerHeight;
  camera.aspect = a;
  camera.fov = a < 0.8 ? 52 : 42;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, DPR_CAP));
  renderer.setSize(window.innerWidth, window.innerHeight);
  measureLabels();
  updateLabels(true);
});

/* ------------------------------------------------------------------ *
 *  boot presence + preview hooks
 * ------------------------------------------------------------------ */
if (window.innerWidth < 760) roomEl.classList.add('collapsed');

if (CFG.firebase) firebaseStart(CFG.firebase).catch((e) => { console.warn('presence offline', e); renderPeople(); });
else if (DEMO) demoStart();
else renderPeople();

window.__map = { selectBuilding, flyTo, runSearch, camera, controls, D };

const q = params.get('q');
if (q) {
  searchEl.value = q;
  clearEl.hidden = false;
  const items = runSearch(q);
  if (items.length) setTimeout(() => { resultsEl.hidden = true; selectBuilding(items[0]); }, 1600);
}
const sel = params.get('select');
if (sel) {
  const b = D.buildings.find((x) => x.id === sel);
  if (b) setTimeout(() => selectBuilding(b), 1600);
}
