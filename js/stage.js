// The Brion Stage — a stage after Carlo Scarpa's Tomba Brion (San Vito d'Altivole, 1969–78).
// Part 1 · "Constantly changing garden": rain and the visitor's gestures keep rewriting the garden and the pieces on it.
// Part 2 · "Show all states of one element": one piece fanned out, from new to a hundred years, with NOW in between.
// Both parts work as solid objects and as a point cloud (P).
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildFurniture } from './furniture3d.js';
import { applyAgingShader, setUniforms, kindOf, emptyState, erodeOf, AGING_LABEL } from './aging.js';
import { buildExhibitParticles } from './particles.js';

const PIECES = [ // id, x, z, rotation (front faces the viewer at +x +z)
  ['M235', -3.0, 3.55, 0.6], ['M033', 0.4, 3.1, 0.9], ['M094', 3.3, 1.7, 0.5], ['M135', -0.9, 0.7, 0.8],
  ['M017', 2.1, -0.35, 0.7], ['M079', -2.9, -0.7, 1.0], ['M274', -1.2, -4.3, 0.6], ['M128', 4.3, 4.1, 0.4],
];
const POOL = { x0: 0.9, x1: 4.3, z0: -4.3, z1: -0.9, bottom: -0.7 };
const ARCH = { x: -3.0, z: 3.6, hw: 2.0, hd: 0.95 };
const HALF = 6, INNER = 5.3, BASE = -1.6;
const FAN = new THREE.Vector3(80, 0, 0); // the "all states" room, far enough to be out of the garden's fog
const AGES = [[0, 'NEW'], [0.25, '3 MONTHS'], [1, '1 YEAR'], [3, '3 YEARS'], [10, '10 YEARS'], [30, '30 YEARS'], [100, '100 YEARS']];
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const inPool = (x, z) => x > POOL.x0 && x < POOL.x1 && z > POOL.z0 && z < POOL.z1;
const underArch = (x, z) => Math.abs(x - ARCH.x) < ARCH.hw && Math.abs(z - ARCH.z) < ARCH.hd;

// how a piece looks after `years` in a climate that is `wet` and `sun` (0..1)
export function project(years, wet, sun) {
  const sat = (r) => 1 - Math.exp(-r * years);
  const st = { moss: sat(0.35 * wet), mould: sat(0.22 * wet), rust: sat(0.45 * wet + 0.05), fade: sat(0.3 * sun), yellow: sat(0.18 * sun + 0.04 * wet), crack: sat(0.06 + 0.08 * sun + 0.05 * wet), fungus: 0 };
  st.fungus = Math.min(sat(0.15 * wet), st.moss * 1.2 + st.mould * 0.4);
  return st;
}
const severity = (st) => st.moss + st.mould + st.rust + st.fade + st.yellow + st.crack + st.fungus;

function canvasTex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep[0], rep[1]); } return t; }
function concreteTex() { // board-marked béton brut, Scarpa's horizontal bands
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#a7a59d'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) { const v = 150 + Math.random() * 30; g.fillStyle = `rgb(${v},${v - 2},${v - 8})`; g.fillRect(0, y, w, 30); g.fillStyle = 'rgba(60,55,50,.35)'; g.fillRect(0, y + 30, w, 2); }
    for (let i = 0; i < 9000; i++) { const v = Math.random() * 90 + 90; g.fillStyle = `rgba(${v},${v},${v - 6},.25)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  }, [2, 2]);
}
function mosaicTex() { // the blue-and-gold tesserae under the arch
  return canvasTex(256, 256, (g, w, h) => {
    const C = ['#1f3f78', '#2a5196', '#16305e', '#c8a24a', '#e0c070', '#284d8c'];
    for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) { g.fillStyle = C[(Math.random() * (Math.random() < 0.18 ? 6 : 3) + (Math.random() < 0.18 ? 3 : 0)) | 0] || C[0]; g.fillRect(x + 0.5, y + 0.5, 7, 7); }
  }, [3, 2]);
}
function label(text, sub = '') { // white text; the sprite colour tints it (ink on the concrete, light in the point cloud)
  const t = canvasTex(768, 160, (g, w, h) => {
    g.font = '500 50px "IBM Plex Mono", monospace'; g.textAlign = 'center'; g.fillStyle = '#fff'; g.fillText(text, w / 2, 66);
    if (sub) { g.font = '32px "IBM Plex Mono", monospace'; g.fillStyle = 'rgba(255,255,255,.72)'; g.fillText(sub, w / 2, 124); }
  });
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false })); s.scale.set(3.0, 0.625, 1); return s;
}
function prep(model) { // clone the materials and put the weathering shader on them
  const mats = [];
  model.traverse((o) => { if (!o.isMesh || !o.material || !o.material.isMeshStandardMaterial) return; const kind = kindOf(o.material.userData.kind || ''); o.material = o.material.clone(); const u = applyAgingShader(o.material, kind); mats.push({ u, kind, mesh: o }); o.castShadow = o.receiveShadow = true; });
  return mats;
}
function setToEx(g, mats) { g.updateMatrixWorld(true); const inv = g.matrixWorld.clone().invert(); for (const m of mats) m.u.uToEx.value.multiplyMatrices(inv, m.mesh.matrixWorld); }
function tintPts(pts, st) { const u = pts.material.uniforms; u.uErode.value = erodeOf(st); u.uMoss.value = st.moss; u.uRust.value = st.rust; u.uMould.value = st.mould; u.uFade.value = Math.max(st.fade, st.yellow); }

export class BrionStage {
  constructor(collection, opts = {}) {
    this.items = collection; this.toast = opts.toast || (() => {}); this.onExit = opts.onExit || (() => {});
    this.active = false; this.view = 'garden'; this.cloud = false; this.speed = 1; this.rainMode = 'live'; this.liveRain = 0; this.day = 1;
    this.SU = { uTime: { value: 0 }, uScan: { value: 0 }, uRain: { value: 0 }, uWind: { value: new THREE.Vector3(0.35, 0, -0.15) }, uHand: { value: new THREE.Vector3(0, -99, 0) } };
    this.water = 0.35; this.grass = 0.45; this.moist = 0.5; this.conc = emptyState(); this.concWet = 0; this.gardenDays = 0;
    this.keys = {}; this.mouse = new THREE.Vector2(9, 9); this.cloudPos = new THREE.Vector3(0, 0, 0); this.cloudK = 0; this.sunPos = new THREE.Vector3(); this.sunK = 0;
    this.hand = { cloud: null, sun: null, pinchN: 0, pause: 0, needOpen: false, pointOn: null, pointT0: 0, palmT0: 0 };
    this.buildDom(); this.buildScene();
  }

  // ---------------- DOM ----------------
  buildDom() {
    const d = this.dom = document.createElement('div'); d.id = 'brion'; d.hidden = true;
    d.innerHTML = `<div id="brCanvas"></div>
<div id="brTitle"><div class="k">A STAGE AFTER CARLO SCARPA · TOMBA BRION</div><h1>The <em>Constantly Changing</em> Garden</h1><div id="brSub">Part 1 · rain and your gestures keep rewriting the garden</div></div>
<div id="brPanel">
  <div class="lab">RAIN</div><div class="seg" id="brRain"><button data-r="live">Live London</button><button data-r="on">Rain</button><button data-r="off">Dry</button></div>
  <div class="lab">GARDEN TIME</div><div class="seg" id="brSpeed"><button data-s="1">×1</button><button data-s="4">×4</button><button data-s="12">×12</button></div>
  <div class="lab">VIEW</div><div class="seg" id="brView"><button data-v="solid">Solid</button><button data-v="cloud">Point cloud (P)</button></div>
  <div id="brMeters"></div>
  <div class="row"><button id="brRestore">Restore garden</button><button id="brExit" class="primary">← Glasshouse (B)</button></div>
</div>
<div id="brCard" hidden><button class="x" id="brCardX">×</button><div class="cid" id="brCid"></div><h2 id="brName"></h2><div class="by" id="brBy"></div><div id="brWhere"></div><div id="brBars"></div><button id="brStates" class="primary">Show all states (S)</button></div>
<div id="brStatesBar" hidden><div><div class="k">PART 2 · SHOW ALL STATES OF ONE ELEMENT</div><b id="brStName"></b><small id="brStSub"></small></div><div class="row"><button id="brStView">Point cloud (P)</button><button id="brBack" class="primary">← Garden (Esc)</button></div></div>
<div id="brHint"><span><b>Mouse</b> drag a piece = move · click = select · hold <b>R</b> = rain cloud under the mouse · hold <b>F</b> = sun · <b>S</b> = all states · <b>P</b> = point cloud · drag empty space = turn · scroll = zoom</span><span><b>Hands</b> ✋ open palm = rain follows your hand · ✊ fist = sun · 🤏 pinch = pick up / pinch again = place · ☝ point &amp; hold = all states</span></div>`;
    document.body.appendChild(d); const $ = (s) => d.querySelector(s); this.$ = $;
    $('#brRain').onclick = (e) => { const b = e.target.closest('button'); if (b) this.setRain(b.dataset.r); };
    $('#brSpeed').onclick = (e) => { const b = e.target.closest('button'); if (b) { this.speed = +b.dataset.s; this.syncButtons(); } };
    $('#brView').onclick = (e) => { const b = e.target.closest('button'); if (b) this.setCloud(b.dataset.v === 'cloud'); };
    $('#brStView').onclick = () => this.setCloud(!this.cloud);
    $('#brRestore').onclick = () => this.restore();
    $('#brExit').onclick = () => this.close();
    $('#brCardX').onclick = () => this.select(null);
    $('#brStates').onclick = () => { if (this.sel) this.openStates(this.sel); };
    $('#brBack').onclick = () => this.closeStates();
    d.addEventListener('click', (e) => { if (e.target.tagName === 'BUTTON') e.target.blur(); });
    addEventListener('keydown', (e) => this.onKey(e, true), true);
    addEventListener('keyup', (e) => this.onKey(e, false), true);
    addEventListener('blur', () => { this.keys = {}; });
  }
  syncButtons() {
    this.dom.querySelectorAll('#brRain button').forEach((b) => b.classList.toggle('on', b.dataset.r === this.rainMode));
    this.dom.querySelectorAll('#brSpeed button').forEach((b) => b.classList.toggle('on', +b.dataset.s === this.speed));
    this.dom.querySelectorAll('#brView button').forEach((b) => b.classList.toggle('on', (b.dataset.v === 'cloud') === this.cloud));
    this.$('#brStView').textContent = this.cloud ? 'Solid (P)' : 'Point cloud (P)';
    this.dom.classList.toggle('cloud', this.cloud);
  }

  // ---------------- scene ----------------
  buildScene() {
    const host = this.$('#brCanvas');
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; host.appendChild(r.domElement);
    const scene = this.scene = new THREE.Scene(); scene.background = new THREE.Color(0xdcd8cc); scene.fog = new THREE.Fog(0xdcd8cc, 26, 62);
    scene.environment = new THREE.PMREMGenerator(r).fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.45;
    const cam = this.camera = new THREE.PerspectiveCamera(42, 1, 0.05, 400); cam.position.set(11.1, 10.5, 13.9);
    const c = this.controls = new OrbitControls(cam, r.domElement); c.target.set(-1.4, 0, 1.4); c.enableDamping = true; c.dampingFactor = 0.08;
    c.maxPolarAngle = 1.38; c.minDistance = 3; c.maxDistance = 34;
    this.hemi = new THREE.HemisphereLight(0xfff3e2, 0x5d6650, 1.1); scene.add(this.hemi);
    const sun = this.sunL = new THREE.DirectionalLight(0xffe4bd, 2.4); sun.position.set(9, 16, 5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 1, far: 50 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; scene.add(sun);
    this.spot = new THREE.SpotLight(0xffc77a, 0, 18, 0.42, 0.65, 0); this.spot.castShadow = false; scene.add(this.spot, this.spot.target);

    this.concMat = new THREE.MeshStandardMaterial({ map: concreteTex(), color: 0xc9c5ba, roughness: 0.9 }); this.concU = applyAgingShader(this.concMat, 'stone');
    const concDark = new THREE.MeshStandardMaterial({ color: 0x8d8a82, roughness: 0.95 });
    this.arch = new THREE.Group(); scene.add(this.arch); // everything that becomes the garden's point cloud
    const box = (w, h, d, x, y, z, m = this.concMat) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.castShadow = b.receiveShadow = true; this.arch.add(b); return b; };
    // the plinth: a square seen from its corner (the diamond of the sketch); stepped underneath, Scarpa-style
    const ringH = 0.84, ringY = -0.8 + ringH / 2, bw = HALF - INNER;
    box(HALF * 2, ringH, bw, 0, ringY, HALF - bw / 2); box(HALF * 2, ringH, bw, 0, ringY, -HALF + bw / 2);
    box(bw, ringH, HALF * 2 - bw * 2, HALF - bw / 2, ringY, 0); box(bw, ringH, HALF * 2 - bw * 2, -HALF + bw / 2, ringY, 0);
    for (let i = 0; i < 4; i++) { const s = HALF * 2 - 0.34 * (i + 1); box(s, 0.2, s, 0, -0.9 - 0.2 * i, 0, i % 2 ? concDark : this.concMat); }
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) for (let k = 0; k < 3; k++) { const s = 0.62 - k * 0.18; box(s, 0.12, s, sx * (HALF - 0.36), 0.1 + k * 0.12, sz * (HALF - 0.36)); } // stepped corners
    // the lawn, with the pool and the L-shaped water channel cut out of it
    const P = (x, z) => new THREE.Vector2(x, -z);
    const sh = new THREE.Shape([P(-INNER, -INNER), P(INNER, -INNER), P(INNER, INNER), P(-INNER, INNER)]);
    sh.holes.push(new THREE.Path([P(POOL.x0, POOL.z0), P(POOL.x1, POOL.z0), P(POOL.x1, POOL.z1), P(POOL.x0, POOL.z1)]));
    sh.holes.push(new THREE.Path([P(-4.82, -2.82), P(0.88, -2.82), P(0.88, -2.38), P(-4.38, -2.38), P(-4.38, 2.2), P(-4.82, 2.2)]));
    const lawnG = new THREE.ShapeGeometry(sh); lawnG.rotateX(-Math.PI / 2);
    this.lawnMat = new THREE.MeshStandardMaterial({ color: 0x5f7d34, roughness: 0.95 });
    const lawn = new THREE.Mesh(lawnG, this.lawnMat); lawn.receiveShadow = true; this.arch.add(lawn);
    // pool: walls, three stepped rings going down, a floor
    const pw = POOL.x1 - POOL.x0, pd = POOL.z1 - POOL.z0, pcx = (POOL.x0 + POOL.x1) / 2, pcz = (POOL.z0 + POOL.z1) / 2;
    box(pw + 0.24, 0.84, 0.12, pcx, -0.38, POOL.z0 - 0.06); box(pw + 0.24, 0.84, 0.12, pcx, -0.38, POOL.z1 + 0.06);
    box(0.12, 0.84, pd, POOL.x0 - 0.06, -0.38, pcz); box(0.12, 0.84, pd, POOL.x1 + 0.06, -0.38, pcz);
    box(pw, 0.1, pd, pcx, POOL.bottom - 0.05, pcz, concDark);
    for (let k = 1; k <= 3; k++) { const inset = 0.28 * k, top = -0.16 * k, h = top - POOL.bottom; const w = pw - 2 * (inset - 0.28), dd = pd - 2 * (inset - 0.28), t = 0.28;
      box(w, h, t, pcx, POOL.bottom + h / 2, POOL.z0 + inset - t / 2); box(w, h, t, pcx, POOL.bottom + h / 2, POOL.z1 - inset + t / 2);
      box(t, h, dd - 2 * t, POOL.x0 + inset - t / 2, POOL.bottom + h / 2, pcz); box(t, h, dd - 2 * t, POOL.x1 - inset + t / 2, POOL.bottom + h / 2, pcz); }
    // channel: floor and walls
    box(5.7, 0.06, 0.44, (-4.82 + 0.88) / 2, -0.21, -2.6, concDark); box(0.44, 0.06, 4.58, -4.6, -0.21, (-2.38 + 2.2) / 2 - 0.22, concDark);
    box(5.82, 0.22, 0.06, (-4.88 + 0.88) / 2, -0.1, -2.85); box(5.26, 0.22, 0.06, (-4.35 + 0.88) / 2, -0.1, -2.35);
    box(0.06, 0.22, 5.08, -4.85, -0.1, (-2.85 + 2.23) / 2); box(0.06, 0.22, 4.6, -4.35, -0.1, (-2.35 + 2.23) / 2); box(0.5, 0.22, 0.06, -4.6, -0.1, 2.23);
    // the arcosolium: a low concrete arch, blue-and-gold mosaic underneath
    const archShape = (Ro, Ri) => { const s = new THREE.Shape(); const a0 = Math.asin(0.9 / Ro), a1 = Math.asin(0.9 / Ri); s.absarc(0, -0.9, Ro, a0, Math.PI - a0, false); s.absarc(0, -0.9, Ri, Math.PI - a1, a1, true); return s; };
    const ag = new THREE.ExtrudeGeometry(archShape(2.5, 2.2), { depth: 1.8, bevelEnabled: false, curveSegments: 40 }); ag.translate(0, 0, -0.9);
    const am = new THREE.Mesh(ag, this.concMat); am.position.set(ARCH.x, 0, ARCH.z); am.castShadow = am.receiveShadow = true; this.arch.add(am);
    const mg = new THREE.ExtrudeGeometry(archShape(2.195, 2.17), { depth: 1.76, bevelEnabled: false, curveSegments: 40 }); mg.translate(0, 0, -0.88);
    const mm = new THREE.Mesh(mg, new THREE.MeshStandardMaterial({ map: mosaicTex(), roughness: 0.35, metalness: 0.25, emissive: 0x1a2a50, emissiveIntensity: 0.25 })); mm.position.copy(am.position); this.arch.add(mm);
    // stepping slabs across the lawn
    for (const [x, z, w, d] of [[-1.7, 2.3, 0.9, 0.5], [-0.3, 1.9, 0.5, 0.9], [1.6, 2.6, 0.9, 0.5], [0.6, -1.3, 0.9, 0.5], [-3.6, -1.9, 0.5, 0.9], [3.6, 3.2, 0.5, 0.9]]) box(w, 0.06, d, x, 0.03, z);
    // cypresses behind the garden
    const cyp = new THREE.MeshStandardMaterial({ color: 0x2f4027, roughness: 0.9 });
    for (const [x, z, h] of [[-8.6, -4, 6.5], [-8.9, 0.5, 5.6], [-8.4, 4.6, 6.1], [-4, -8.7, 6.2], [0.6, -8.9, 5.4], [5, -8.5, 6.6]]) { const m = new THREE.Mesh(new THREE.ConeGeometry(0.75, h, 12), cyp); m.position.set(x, BASE + h / 2, z); m.castShadow = true; this.arch.add(m); }
    this.buildGrass();
    // the meadow around (not part of the point cloud)
    const meadow = this.meadow = new THREE.Mesh(new THREE.CircleGeometry(70, 48), new THREE.MeshStandardMaterial({ color: 0x6e7a52, roughness: 1 })); meadow.rotation.x = -Math.PI / 2; meadow.position.y = BASE; meadow.receiveShadow = true; scene.add(meadow);
    this.buildWater(); this.buildRain(); this.buildCloud();
    // the pieces
    this.pieces = []; this.pickables = [];
    for (const [id, x, z, rot] of PIECES) { const it = this.items.find((i) => i.id === id); if (it) this.addPiece(it, x, z, rot); }
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 0.95, 64), new THREE.MeshBasicMaterial({ color: 0xb8664f, transparent: true, opacity: 0.85, depthWrite: false })); this.ring.rotation.x = -Math.PI / 2; this.ring.visible = false; scene.add(this.ring);
    // events
    const el = r.domElement; el.addEventListener('pointerdown', (e) => this.onDown(e)); addEventListener('pointermove', (e) => this.onMove(e)); addEventListener('pointerup', (e) => this.onUp(e));
    el.addEventListener('dblclick', (e) => { const p = this.pickPiece(e.clientX, e.clientY); if (p && this.view === 'garden') this.openStates(p); });
    new ResizeObserver(() => this.resize()).observe(host);
  }
  buildGrass() {
    const blade = new THREE.PlaneGeometry(0.04, 0.3, 1, 3); blade.translate(0, 0.15, 0);
    const pos = blade.attributes.position; for (let i = 0; i < pos.count; i++) { const y = pos.getY(i); pos.setX(i, pos.getX(i) * (1 - y / 0.34)); pos.setZ(i, y * y * 0.6); }
    blade.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: 0x4f7a26, roughness: 0.9, side: THREE.DoubleSide });
    const U = this.grassU = { uT: { value: 0 }, uH: { value: 1 }, uDry: { value: 0 }, uWind: { value: 1 } };
    m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U);
      sh.vertexShader = 'uniform float uT, uH, uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        transformed.y *= uH; transformed.z *= uH; float gk = position.y / 0.3;
        vec4 gw = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        transformed.x += sin(uT * 1.6 + gw.x * 1.1 + gw.z * 0.7) * 0.07 * uWind * gk * gk;`);
      sh.fragmentShader = 'uniform float uDry;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= mix(vec3(1.0), vec3(1.75, 1.45, 0.62), uDry);'); };
    m.customProgramCacheKey = () => 'brion-grass';
    const N = 7000; const g = this.grassMesh = new THREE.InstancedMesh(blade, m, N); const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), col = new THREE.Color();
    let n = 0;
    while (n < N) {
      const x = (Math.random() * 2 - 1) * (INNER - 0.05), z = (Math.random() * 2 - 1) * (INNER - 0.05);
      if (x > POOL.x0 - 0.15 && x < POOL.x1 + 0.15 && z > POOL.z0 - 0.15 && z < POOL.z1 + 0.15) continue;
      if (Math.abs(z + 2.6) < 0.3 && x < 1.0 && x > -4.9) continue; if (Math.abs(x + 4.6) < 0.3 && z > -2.9 && z < 2.3) continue;
      if (underArch(x, z) && Math.abs(x - ARCH.x) > 1.7) continue;
      p.set(x, 0, z); q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.random() * 6.28); const k = 0.55 + Math.random() * 0.6; s.set(k, k * (0.6 + Math.random() * 0.6), k);
      g.setMatrixAt(n, M.compose(p, q, s)); col.setHSL(0.2 + Math.random() * 0.08, 0.35 + Math.random() * 0.25, 0.42 + Math.random() * 0.3); g.setColorAt(n, col); n++;
    }
    g.receiveShadow = true; this.arch.add(g);
  }
  buildWater() {
    const U = this.waterU = { uTime: this.SU.uTime, uRain: { value: 0 }, uCloud: { value: 0 } };
    const mat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false,
      vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform float uTime, uRain, uCloud; varying vec3 vW;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        void main(){ vec2 p = vW.xz * 2.6; vec2 c = floor(p); float r = 0.0;
          for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec2 g = c + vec2(float(i), float(j)); float t = fract(uTime * 0.7 + h(g));
            vec2 o = g + vec2(h(g + 1.3), h(g + 7.1)); float d = length(p - o); r += (1.0 - smoothstep(0.0, 0.05, abs(d - t * 0.7))) * (1.0 - t) * step(h(g + 3.7 + floor(uTime * 0.7 + h(g))), uRain); }
          vec3 col = mix(vec3(0.10, 0.20, 0.19), vec3(0.24, 0.36, 0.33), 0.5 + 0.5 * sin(vW.x * 1.3 + vW.z * 0.7 + uTime * 0.35)) + r * 0.45; float a = 0.86;
          if (uCloud > 0.5) { vec2 q = fract(vW.xz * 10.0) - 0.5; float d = length(q); a = (1.0 - smoothstep(0.1, 0.2, d)) * 0.8; col = vec3(0.25, 0.75, 1.0) * (0.7 + r * 3.0); }
          gl_FragColor = vec4(col, a);
          #include <colorspace_fragment>
        }` });
    const pw = POOL.x1 - POOL.x0, pd = POOL.z1 - POOL.z0;
    const pool = this.poolW = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd), mat); pool.rotation.x = -Math.PI / 2; pool.position.set((POOL.x0 + POOL.x1) / 2, -0.4, (POOL.z0 + POOL.z1) / 2); pool.renderOrder = 3;
    const c1 = new THREE.Mesh(new THREE.PlaneGeometry(5.7, 0.44), mat); c1.rotation.x = -Math.PI / 2; c1.position.set((-4.82 + 0.88) / 2, -0.15, -2.6);
    const c2 = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 4.58), mat); c2.rotation.x = -Math.PI / 2; c2.position.set(-4.6, -0.15, (-2.38 + 2.2) / 2 - 0.22);
    this.chanW = [c1, c2]; this.scene.add(pool, c1, c2);
  }
  buildRain() {
    const N = 6000; const seed = new Float32Array(N * 2 * 3), end = new Float32Array(N * 2), pos = new Float32Array(N * 2 * 3);
    for (let i = 0; i < N; i++) { const x = (Math.random() * 2 - 1) * 9.5, z = (Math.random() * 2 - 1) * 9.5, ph = Math.random(); for (let k = 0; k < 2; k++) { seed.set([x, z, ph], (i * 2 + k) * 3); end[i * 2 + k] = k; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    const U = this.rainU = { uTime: this.SU.uTime, uGlobal: { value: 0 }, uCloudK: { value: 0 }, uCloudPos: { value: this.cloudPos }, uWind: this.SU.uWind, uCloud: { value: 0 } };
    const mat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false,
      vertexShader: `attribute vec3 aSeed; attribute float aEnd; uniform float uTime, uGlobal, uCloudK; uniform vec3 uCloudPos, uWind; varying float vA;
        void main(){ float k = fract(uTime * 0.85 + aSeed.z); vec3 p = vec3(aSeed.x, 8.0 - k * 9.8, aSeed.y);
          p.xz += uWind.xz * (k - 0.5) * 1.4;
          float d = length(p.xz - uCloudPos.xz); float amt = clamp(uGlobal + uCloudK * exp(-d * d / 4.5), 0.0, 1.0);
          float gy = (abs(p.x) < 6.0 && abs(p.z) < 6.0) ? 0.0 : -1.6;
          vA = step(fract(aSeed.z * 91.7), amt) * step(gy, p.y) * 0.5;
          p += vec3(-uWind.x * 0.12, 0.34, -uWind.z * 0.12) * aEnd;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform float uCloud; varying float vA; void main(){ if (vA < 0.01) discard; gl_FragColor = vec4(mix(vec3(0.78, 0.84, 0.9), vec3(0.45, 0.9, 1.0), uCloud), vA * (0.75 - 0.3 * uCloud)); }` });
    const rain = this.rain = new THREE.LineSegments(g, mat); rain.frustumCulled = false; rain.renderOrder = 4; this.scene.add(rain);
  }
  buildCloud() { // the rain cloud your open hand carries
    const g = this.cloudG = new THREE.Group(); this.cloudMat = new THREE.MeshStandardMaterial({ color: 0x6f7680, roughness: 1, transparent: true, opacity: 0, depthWrite: false });
    for (const [x, y, z, r] of [[0, 0, 0, 1.2], [1.1, -0.1, 0.3, 0.9], [-1.0, -0.15, -0.2, 0.95], [0.3, 0.35, -0.7, 0.85], [-0.4, 0.1, 0.9, 0.8], [0.9, 0.2, -0.8, 0.7]]) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), this.cloudMat); m.position.set(x, y, z); m.scale.y = 0.62; g.add(m); }
    g.position.y = 6.6; g.visible = false; this.scene.add(g);
  }
  addPiece(it, x, z, rot) {
    const g = new THREE.Group(); g.userData = { item: it }; g.position.set(x, 0, z); g.rotation.y = rot; this.scene.add(g);
    const model = buildFurniture(it); g.add(model); const mats = prep(model); setToEx(g, mats);
    const pts = buildExhibitParticles(model, g); this.own(pts); pts.material.uniforms.uBoost.value = 0.7; pts.material.uniforms.uScale.value = 1.3; g.add(pts);
    const p = { id: it.id, item: it, g, model, mats, pts, st: emptyState(), wet: 0, acc: { rain: 0, sun: 0 }, home: { x, z, rot }, goal: new THREE.Vector3(x, 0, z), r: 0, u: 0, radius: Math.max(0.6, Math.hypot(model.userData.size?.x || 0.7, model.userData.size?.z || 0.7) / 2 + 0.15) };
    model.traverse((o) => { if (o.isMesh) { o.userData.piece = p; this.pickables.push(o); } });
    this.pieces.push(p); return p;
  }
  own(pts) { const u = pts.material.uniforms; for (const k of Object.keys(this.SU)) u[k] = this.SU[k]; }

  // ---------------- open / close ----------------
  openFor(M, item, st, e) { // Part 2 straight from the site: no garden, just the fan of states for this piece
    this.statesOnly = true; this.open(M, true);
    const p = { id: item.id, item, st: { ...st }, wet: 0, acc: { rain: 10 * (e?.wet ?? 0.6), sun: 10 * (e?.sun ?? 0.5) }, g: { position: new THREE.Vector3(99, 0, 99) }, r: 0, u: 0 };
    this.openStates(p); this.$('#brBack').textContent = '← Back to the site (Esc)';
  }
  open(M, quiet) {
    this.M = M; this.active = true; this.dom.hidden = false; document.body.classList.add('stageOn'); M.keys = {};
    M.renderer.setAnimationLoop(null);
    const a = M.atmo || {}; this.setWeather(a);
    this.resize(); this.clock = new THREE.Clock(); this.renderer.setAnimationLoop(() => this.frame()); this.syncButtons();
    if (!quiet) this.toast('The Brion garden · open your hand to bring rain, make a fist for sun, pinch to move a piece');
  }
  close() {
    if (this.view === 'states') { this.statesOnly = false; this.closeStates(true); }
    this.active = false; this.dom.hidden = true; document.body.classList.remove('stageOn'); this.renderer.setAnimationLoop(null); this.hand.cloud = this.hand.sun = null;
    if (this.M) { this.M.clock.getDelta(); this.M.renderer.setAnimationLoop(() => this.M.frame()); }
    this.onExit();
  }
  setWeather(a) { if (!a) return; this.liveRain = a.kind === 'rain' || a.kind === 'thunder' ? 1 : a.kind === 'snow' ? 0.3 : a.kind === 'fog' ? 0.1 : 0; this.day = a.day ?? 1; }
  setRain(m) { this.rainMode = m; this.syncButtons(); }
  setCloud(on) { this.cloud = on; this.syncButtons(); if (on && !this.archPts) this.buildArchCloud(); }
  buildArchCloud() {
    const holder = new THREE.Group(); holder.userData = { item: { id: 'brion-garden' } };
    this.grassMesh.visible = true; const pts = buildExhibitParticles(this.arch, holder, true); this.own(pts);
    const pts2 = buildExhibitParticles(this.arch, holder, true); const g = pts.geometry, g2 = pts2.geometry; // two passes: a denser garden
    for (const k of Object.keys(g.attributes)) { const a = g.attributes[k], b = g2.attributes[k]; const arr = new Float32Array(a.array.length + b.array.length); arr.set(a.array); arr.set(b.array, a.array.length); g.setAttribute(k, new THREE.BufferAttribute(arr, a.itemSize)); } g2.dispose(); pts2.material.dispose();
    const u = pts.material.uniforms; u.uScale.value = 1.7; u.uBoost.value = 1.0; u.uFlow.value.set(5, 0.45, 0.006, 1.3); pts.material.blending = THREE.AdditiveBlending;
    this.archPts = pts; pts.visible = false; this.scene.add(pts);
  }
  restore() {
    for (const p of this.pieces) { p.st = emptyState(); p.wet = 0; p.acc = { rain: 0, sun: 0 }; p.goal.set(p.home.x, 0, p.home.z); p.g.rotation.y = p.home.rot; }
    this.conc = emptyState(); this.water = 0.35; this.grass = 0.45; this.moist = 0.5; this.gardenDays = 0; this.toast('The garden is restored — new again');
  }
  resize() { const host = this.$('#brCanvas'); const w = host.clientWidth || innerWidth, h = host.clientHeight || innerHeight; this.renderer.setSize(w, h); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }

  // ---------------- input ----------------
  ndc(x, y) { const r = this.renderer.domElement.getBoundingClientRect(); return new THREE.Vector2((x - r.left) / r.width * 2 - 1, -(y - r.top) / r.height * 2 + 1); }
  ray(x, y) { const rc = new THREE.Raycaster(); rc.setFromCamera(this.ndc(x, y), this.camera); return rc; }
  groundAt(x, y) { const p = new THREE.Vector3(); return this.ray(x, y).ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p) ? p : null; }
  pickPiece(x, y) { const h = this.ray(x, y).intersectObjects(this.pickables, false)[0]; return h ? h.object.userData.piece : null; }
  pickCopy(x, y) { if (!this.fan) return null; const h = this.ray(x, y).intersectObjects(this.fan.pickables, false)[0]; return h ? h.object.userData.copy : null; }
  onKey(e, down) {
    if (!this.active || e.target.tagName === 'INPUT') return;
    const k = e.key.toLowerCase(); e.stopImmediatePropagation();
    if (!down) { this.keys[k] = false; return; }
    if (e.repeat && !'wasdrf'.includes(k)) return; this.keys[k] = true;
    if (k === 'escape') { if (this.view === 'states') this.closeStates(); else if (this.held) this.place(); else this.select(null); }
    else if (k === 'p') this.setCloud(!this.cloud);
    else if (k === 's' && this.view === 'garden' && this.sel && !e.repeat) { this.keys.s = false; this.openStates(this.sel); }
    else if (k === 'b') this.close();
    else if (k === ' ' && this.held) { e.preventDefault(); this.place(); }
  }
  onDown(e) {
    this.mouse.set(e.clientX, e.clientY); if (e.button !== 0) return;
    if (this.view === 'states') { const c = this.pickCopy(e.clientX, e.clientY); if (c) this.selectCopy(c); return; }
    if (this.held) { this.place(); return; }
    const p = this.pickPiece(e.clientX, e.clientY); if (!p) return;
    this.drag = { p, x: e.clientX, y: e.clientY, moved: false }; this.controls.enabled = false;
  }
  onMove(e) {
    this.mouse.set(e.clientX, e.clientY);
    if (this.held && this.heldBy === 'mouse') { const gp = this.groundAt(e.clientX, e.clientY); if (gp) this.moveHeld(gp); }
    const d = this.drag; if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 5) { d.moved = true; this.grab(d.p, 'drag'); }
    if (d.moved) { const gp = this.groundAt(e.clientX, e.clientY); if (gp) this.moveHeld(gp); }
  }
  onUp() { const d = this.drag; if (!d) return; this.drag = null; this.controls.enabled = true; if (d.moved) this.place(); else this.select(d.p); }
  grab(p, by) { this.held = p; this.heldBy = by; this.select(p); }
  moveHeld(gp) { if (!this.held) return; this.held.goal.set(Math.max(-INNER + 0.4, Math.min(INNER - 0.4, gp.x)), 0, Math.max(-INNER + 0.4, Math.min(INNER - 0.4, gp.z))); }
  place() { const p = this.held; if (!p) return; this.held = null; this.heldBy = null; const x = p.goal.x, z = p.goal.z; this.toast(inPool(x, z) ? `${p.item.name} — into the pool: it will soak and turn green` : underArch(x, z) ? `${p.item.name} — under the arch: sheltered from the rain` : `${p.item.name} placed`); }
  select(p) { this.sel = p; this.$('#brCard').hidden = !p; if (p) this.updateCard(true); }
  // hands (from main.js): g = pinch | palm | fist | point | open; returns the text for the hand cursor
  handInput(g, sx, sy, now) {
    const H = this.hand; if (!g) { H.cloud = H.sun = null; H.pinchN = 0; return ''; }
    H.pinchN = g === 'pinch' ? H.pinchN + 1 : 0;
    if (this.view === 'states') {
      H.cloud = H.sun = null; const c = this.pickCopy(sx, sy);
      if (g === 'point' && c) { if (H.pointOn !== c) { H.pointOn = c; H.pointT0 = now; } if (now - H.pointT0 > 700 && this.fan.sel !== c) this.selectCopy(c); } else H.pointOn = null;
      if (g === 'palm') { H.palmT0 = H.palmT0 || now; const k = (now - H.palmT0) / 1500; if (k >= 1) { H.palmT0 = 0; this.closeStates(); return ''; } return `✋ hold to return to the garden… ${Math.round(k * 100)}%`; } H.palmT0 = 0;
      return c ? `${c.label} · ${g === 'point' ? 'hold…' : 'point & hold to read it'}` : '☝ point at a state · ✋ hold open palm = back';
    }
    const gp = this.groundAt(sx, sy); const hit = this.pickPiece(sx, sy);
    if (this.held && this.heldBy === 'hand') {
      H.cloud = H.sun = null; if (gp) this.moveHeld(gp);
      if (H.pinchN === 9) { this.place(); H.pause = now + 1200; H.needOpen = true; } return 'carrying · pinch again to place';
    }
    if (now < H.pause || H.needOpen) { if (g !== 'pinch') H.needOpen = false; H.pinchN = 0; return 'placed ✓ · relax your hand'; }
    H.cloud = g === 'palm' ? gp : null; H.sun = g === 'fist' ? gp : null;
    if (H.pinchN === 9 && hit) { this.grab(hit, 'hand'); return `🤏 ${hit.item.name} · move your hand, pinch again to place`; }
    if (g === 'point' && hit) { if (H.pointOn !== hit) { H.pointOn = hit; H.pointT0 = now; this.select(hit); } const k = (now - H.pointT0) / 900; if (k >= 1) { H.pointOn = null; this.openStates(hit); return ''; } return `☝ ${hit.item.name} · hold for all its states… ${Math.round(k * 100)}%`; }
    H.pointOn = null;
    return g === 'palm' ? '✋ rain follows your hand' : g === 'fist' ? '✊ sun' : hit ? `${hit.item.name} · pinch to pick up · point & hold = all states` : '';
  }

  // ---------------- the garden over time ----------------
  rainAt(x, z) { let r = this.globalRain + this.cloudK * Math.exp(-((x - this.cloudPos.x) ** 2 + (z - this.cloudPos.z) ** 2) / 4.5); if (underArch(x, z)) r *= 0.12; return clamp01(r); }
  sunAt(x, z, r) { let u = (1 - Math.min(1, r * 1.5)) * Math.max(0, this.day) * 0.5 + this.sunK * Math.exp(-((x - this.sunPos.x) ** 2 + (z - this.sunPos.z) ** 2) / 3.5); if (underArch(x, z)) u *= 0.3; return clamp01(u); }
  stepGarden(dt) {
    const s = dt * this.speed; this.gardenDays += s;
    // where is it raining, where is the sun
    this.globalRain = this.rainMode === 'live' ? this.liveRain : this.rainMode === 'on' ? 1 : 0;
    const H = this.hand; const mouseG = (this.keys.r || this.keys.f) ? this.groundAt(this.mouse.x, this.mouse.y) : null;
    const cl = H.cloud || (this.keys.r && mouseG), sn = H.sun || (this.keys.f && mouseG);
    if (cl) this.cloudPos.lerp(new THREE.Vector3(cl.x, 0, cl.z), this.cloudK < 0.05 ? 1 : Math.min(1, dt * 6));
    this.cloudK += ((cl ? 1 : 0) - this.cloudK) * Math.min(1, dt * 3);
    if (sn) this.sunPos.lerp(new THREE.Vector3(sn.x, 0, sn.z), this.sunK < 0.05 ? 1 : Math.min(1, dt * 6));
    this.sunK += ((sn ? 1 : 0) - this.sunK) * Math.min(1, dt * 3);
    const warm = 0.4 + 0.6 * clamp01(this.day);
    for (const p of this.pieces) {
      const { x, z } = p.g.position; let r = this.rainAt(x, z); const pool = inPool(x, z) && p !== this.held; if (pool) r = Math.max(r, 0.9); const u = this.sunAt(x, z, r); p.r = r; p.u = u;
      p.wet += ((pool ? 1 : r > 0.05 ? 0.25 + r * 0.75 : 0) - p.wet) * Math.min(1, dt * (r > p.wet ? 1.5 : 0.25 + u * 0.8));
      const st = p.st; const add = (k, v) => { st[k] = clamp01(st[k] + v * s); };
      add('moss', 0.010 * r * warm); add('mould', 0.008 * r); add('rust', 0.012 * r); add('fade', 0.009 * u); add('yellow', 0.006 * u + 0.002 * r); add('crack', 0.003 * (u + 0.5 * r));
      if (st.moss > 0.3) add('fungus', 0.006 * r); st.fungus = Math.min(st.fungus, st.moss * 1.2 + st.mould * 0.4);
      p.acc.rain += r * s; p.acc.sun += u * s;
    }
    // the garden itself: water, grass, concrete
    const rAvg = clamp01(this.globalRain + this.cloudK * 0.25), uAvg = (1 - rAvg) * this.day * 0.5 + this.sunK * 0.15;
    const poolRain = this.rainAt((POOL.x0 + POOL.x1) / 2, (POOL.z0 + POOL.z1) / 2);
    this.water = clamp01(this.water + (0.05 * Math.max(rAvg, poolRain) - 0.006 * (0.3 + uAvg)) * s);
    this.moist = clamp01(this.moist + (0.06 * rAvg - 0.012 * (0.2 + uAvg)) * s);
    this.grass = clamp01(this.grass + (0.012 * this.moist - 0.004 * uAvg * (1 - this.moist)) * s);
    this.concWet += ((rAvg > 0.05 ? 0.3 + rAvg * 0.6 : 0) - this.concWet) * Math.min(1, dt * (rAvg > this.concWet ? 1.2 : 0.2));
    const c = this.conc; c.moss = clamp01(c.moss + 0.004 * rAvg * warm * s); c.mould = clamp01(c.mould + 0.003 * rAvg * s);
  }
  applyLooks(dt, t) {
    for (const p of this.pieces) {
      const tr = { wet: p.wet, frost: 0 }; for (const m of p.mats) setUniforms(m.u, m.kind, p.st, tr); tintPts(p.pts, p.st); p.pts.material.uniforms.uRot.value = p.g.rotation.y;
      const gy = inPool(p.goal.x, p.goal.z) && p !== this.held ? -0.69 : 0; const g = p.g.position;
      g.x += (p.goal.x - g.x) * Math.min(1, dt * 8); g.z += (p.goal.z - g.z) * Math.min(1, dt * 8); g.y += ((p === this.held ? 0.35 + Math.sin(t * 3) * 0.05 : gy) - g.y) * Math.min(1, dt * 6);
      if (p === this.held && this.heldBy === 'hand') p.g.rotation.y += dt * 0.6;
    }
    setUniforms(this.concU, 'stone', this.conc, { wet: this.concWet, frost: 0 }); this.concU.uErode.value = 0;
    this.grassU.uT.value = t; this.grassU.uH.value = 0.3 + this.grass * 0.9; this.grassU.uDry.value = clamp01((0.5 - this.moist) * 2.2); this.grassU.uWind.value = 0.6 + this.globalRain * 1.2 + this.cloudK * 0.8;
    this.lawnMat.color.setHSL(0.23 - (1 - this.moist) * 0.07, 0.42 - (1 - this.moist) * 0.12, 0.15 + (1 - this.moist) * 0.13);
    this.poolW.position.y = POOL.bottom + 0.12 + this.water * 0.5; for (const w of this.chanW) { w.position.y = -0.2 + 0.02 + Math.min(1, this.water * 1.4) * 0.12; w.visible = this.water > 0.08; }
    this.waterU.uRain.value = Math.min(1, this.globalRain + this.cloudK * 0.6);
    this.rainU.uGlobal.value = this.globalRain; this.rainU.uCloudK.value = this.cloudK;
    this.SU.uRain.value = this.globalRain;
    // the cloud and the sun of your hand
    this.cloudG.visible = this.cloudK > 0.02 && !this.cloud; this.cloudMat.opacity = this.cloudK * 0.62; this.cloudG.position.x = this.cloudPos.x; this.cloudG.position.z = this.cloudPos.z; this.cloudG.rotation.y = t * 0.1;
    this.spot.intensity = this.sunK * 90; this.spot.position.set(this.sunPos.x + 1.5, 9, this.sunPos.z + 1.5); this.spot.target.position.copy(this.sunPos);
    // sky and light follow the rain
    const wet = Math.max(this.globalRain, this.cloudK * 0.4), day = Math.max(0.15, this.day);
    const sky = new THREE.Color(0xe7ddc8).lerp(new THREE.Color(0x9aa3a8), wet).multiplyScalar(0.35 + 0.65 * day);
    if (this.SU.uScan.value < 0.5) { this.scene.background.copy(sky); this.scene.fog.color.copy(sky); }
    this.sunL.intensity = (2.6 - wet * 1.9) * day; this.hemi.intensity = 0.7 + 0.5 * day - wet * 0.15; this.renderer.toneMappingExposure = 0.95 + wet * 0.08;
  }
  updateMeters() {
    const pc = (v) => `${Math.round(v * 100)}%`; const bar = (lab, v, c) => `<div class="m"><span>${lab}</span><i><b style="width:${pc(v)};background:${c}"></b></i><em>${pc(v)}</em></div>`;
    const rain = this.rainMode === 'live' ? (this.liveRain ? 'raining in London now' : 'dry in London now') : this.rainMode === 'on' ? 'raining' : 'dry';
    this.$('#brMeters').innerHTML = `<div class="day">Garden day ${Math.floor(this.gardenDays)} · ${rain}${this.cloudK > 0.3 ? ' · + your cloud' : ''}${this.sunK > 0.3 ? ' · + your sun' : ''}</div>`
      + bar('Pool', this.water, '#3f7d86') + bar('Grass', this.grass, '#6a8b33') + bar('Soil damp', this.moist, '#6b5a43') + bar('Moss on concrete', Math.min(1, this.conc.moss * 1.2), '#4f6a25');
  }
  updateCard(force) {
    const p = this.sel; if (!p) return; const $ = this.$;
    if (force) { $('#brCid').textContent = `${p.id} · ON THE STAGE`; $('#brName').textContent = p.item.name; $('#brBy').textContent = `${p.item.designer || ''} · ${p.item.year || ''}`; }
    const { x, z } = p.g.position; const where = inPool(x, z) ? 'In the pool — soaking' : underArch(x, z) ? 'Under the arch — sheltered' : p.r > 0.3 ? 'Out in the rain' : p.u > 0.3 ? 'In the sun' : 'On the lawn';
    $('#brWhere').innerHTML = `<b>${where}</b> · rain ${Math.round(p.r * 100)}% · sun ${Math.round(p.u * 100)}% · wet ${Math.round(p.wet * 100)}%`;
    $('#brBars').innerHTML = ['moss', 'mould', 'rust', 'fade', 'yellow', 'crack', 'fungus'].map((k) => `<div class="m"><span>${AGING_LABEL[k]}</span><i><b style="width:${Math.round(p.st[k] * 100)}%"></b></i><em>${Math.round(p.st[k] * 100)}%</em></div>`).join('');
  }

  // ---------------- Part 2: all states of one element ----------------
  openStates(p) {
    if (this.view === 'states') return; if (this.held) this.place();
    this.view = 'states'; this.statesOf = p; this.hand.cloud = this.hand.sun = null;
    const acc = p.acc, tot = acc.rain + acc.sun; const wet = tot > 2 ? clamp01(0.15 + acc.rain / tot) : (inPool(p.g.position.x, p.g.position.z) ? 0.9 : 0.6), sun = tot > 2 ? clamp01(0.15 + acc.sun / tot) : 0.5;
    const list = AGES.map(([y, lab]) => ({ years: y, label: lab, st: project(y, wet, sun) }));
    // NOW: the piece as the garden has left it, placed where it belongs in the sequence
    const sv = severity(p.st); let lo = 0, hi = 200; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (severity(project(m, wet, sun)) < sv) lo = m; else hi = m; }
    const eq = (lo + hi) / 2; const nowE = { years: eq, label: 'NOW', now: true, st: { ...p.st }, wet: p.wet };
    let at = list.findIndex((e) => e.years > eq); if (at < 0) at = list.length; if (sv < 0.02) at = 1; list.splice(at, 0, nowE);
    const F = this.fan = { group: new THREE.Group(), copies: [], pickables: [], sel: null, rayMat: null }; F.group.position.copy(FAN); this.scene.add(F.group);
    // the floor: a half disc of concrete with stepped rims, and the rays the sketch draws from one point
    const floor = new THREE.Mesh(new THREE.CircleGeometry(8.2, 72, 0, Math.PI), this.concMat); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; F.group.add(floor);
    for (let k = 0; k < 3; k++) { const ring = new THREE.Mesh(new THREE.CylinderGeometry(8.2 + k * 0.35, 8.2 + k * 0.35, 0.18, 72, 1, false, Math.PI / 2, Math.PI), this.concMat); ring.position.y = -0.09 - k * 0.18; ring.receiveShadow = true; F.group.add(ring); }
    const R = 5.6, n = list.length, span = THREE.MathUtils.degToRad(140);
    const rayMat = F.rayMat = new THREE.MeshBasicMaterial({ color: 0x2b2722 }), rayNow = new THREE.MeshBasicMaterial({ color: 0xb8664f });
    const pivot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 24), rayNow); pivot.position.y = 0.02; F.group.add(pivot);
    list.forEach((e, i) => {
      const a = -span / 2 + span * (n === 1 ? 0.5 : i / (n - 1)); const x = Math.sin(a) * R, z = -Math.cos(a) * R;
      const ray = new THREE.Mesh(new THREE.PlaneGeometry(0.035, R + 1.6), e.now ? rayNow : rayMat); ray.rotation.x = -Math.PI / 2; ray.rotation.z = -a; ray.position.set(Math.sin(a) * (R + 1.6) / 2, 0.012, -Math.cos(a) * (R + 1.6) / 2); F.group.add(ray);
      const g = new THREE.Group(); g.position.set(x, 0, z); g.userData = { item: p.item }; F.group.add(g);
      for (let k = 0; k < 3; k++) { const s = 1.5 - k * 0.22; const b = new THREE.Mesh(new THREE.BoxGeometry(s, 0.08, s), this.concMat); b.position.y = 0.04 + k * 0.08; b.castShadow = b.receiveShadow = true; g.add(b); }
      const spin = new THREE.Group(); spin.position.y = 0.24; g.add(spin);
      const model = buildFurniture(p.item); spin.add(model); const mats = prep(model); spin.rotation.y = Math.PI / 4; setToEx(spin, mats);
      for (const m of mats) setUniforms(m.u, m.kind, e.st, { wet: e.wet || 0, frost: 0 });
      const pts = buildExhibitParticles(model, spin); this.own(pts); tintPts(pts, e.st); spin.add(pts);
      const yrs = e.now ? (eq < 0.08 ? 'as new' : eq < 1 ? `≈ ${Math.max(1, Math.round(eq * 12))} months of weather` : `≈ ${eq < 10 ? eq.toFixed(1) : Math.round(eq)} years of weather`) : '';
      const lb = label(e.now ? 'NOW · IN THE GARDEN' : e.label, yrs); lb.position.set(0, (model.userData.size?.y || 1) + 0.75, 0); g.add(lb);
      const copy = { ...e, g, spin, mats, pts, model, lb, eqYears: eq };
      model.traverse((o) => { if (o.isMesh) { o.userData.copy = copy; F.pickables.push(o); } }); F.copies.push(copy);
    });
    F.wet = wet; F.sun = sun;
    this.$('#brStName').textContent = p.item.name; this.$('#brStSub').textContent = ` · its climate here: ${Math.round(wet * 100)}% rain, ${Math.round(sun * 100)}% sun · click a state to read it`;
    this.$('#brStatesBar').hidden = false; this.$('#brCard').hidden = true; this.dom.classList.add('states');
    this.saved = { cam: this.camera.position.clone(), tgt: this.controls.target.clone() };
    this.tween(FAN.clone().add(new THREE.Vector3(0.9, 5.6, 10.6)), FAN.clone().add(new THREE.Vector3(0.9, 0.5, -2.9)));
    this.controls.maxDistance = 22; this.selectCopy(F.copies.find((c) => c.now));
  }
  selectCopy(c) {
    if (!this.fan) return; this.fan.sel = c; this.select(null); const $ = this.$;
    $('#brCard').hidden = false; $('#brCid').textContent = c.now ? 'NOW · AS THE GARDEN HAS LEFT IT' : `STATE · AFTER ${c.label}`; $('#brName').textContent = this.statesOf.item.name; $('#brBy').textContent = c.now ? `≈ ${c.eqYears < 1 ? Math.round(c.eqYears * 12) + ' months' : c.eqYears.toFixed(1) + ' years'} of weather` : 'projected from its own climate on the stage';
    const yy = c.now ? c.eqYears : c.years; $('#brWhere').innerHTML = yy >= 30 ? '<b>Parts have weathered away into dust</b>' : yy >= 8 ? '<b>Deeply weathered</b>' : yy >= 0.6 ? '<b>Visibly aged</b>' : '<b>Close to new</b>';
    $('#brBars').innerHTML = ['moss', 'mould', 'rust', 'fade', 'yellow', 'crack', 'fungus'].map((k) => `<div class="m"><span>${AGING_LABEL[k]}</span><i><b style="width:${Math.round(c.st[k] * 100)}%"></b></i><em>${Math.round(c.st[k] * 100)}%</em></div>`).join('');
    $('#brStates').hidden = true;
  }
  closeStates(instant) {
    const F = this.fan; if (!F) return; this.view = 'garden';
    this.scene.remove(F.group); F.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material !== this.concMat) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
    this.fan = null; this.meadow.visible = true; this.$('#brStatesBar').hidden = true; this.$('#brStates').hidden = false; this.dom.classList.remove('states'); this.controls.maxDistance = 34;
    const p = this.statesOf; this.statesOf = null;
    if (this.statesOnly) { this.statesOnly = false; this.close(); return; }
    if (instant) { this.camera.position.copy(this.saved.cam); this.controls.target.copy(this.saved.tgt); } else this.tween(this.saved.cam, this.saved.tgt);
    this.select(p);
  }
  tween(cam, tgt, dur = 1500) { this.tw = { t0: performance.now(), dur, fc: this.camera.position.clone(), ft: this.controls.target.clone(), tc: cam.clone(), tt: tgt.clone() }; }

  // ---------------- frame ----------------
  frame() {
    const dt = Math.min(0.05, this.clock.getDelta()), t = this.clock.elapsedTime; this.SU.uTime.value = t;
    // WASD walks the view
    const k = this.keys; if (!this.tw && (k.w || k.a || k.s || k.d)) {
      const f = new THREE.Vector3(); this.camera.getWorldDirection(f); f.y = 0; f.normalize(); const rt = new THREE.Vector3(-f.z, 0, f.x); const mv = new THREE.Vector3();
      if (k.w) mv.add(f); if (k.s) mv.sub(f); if (k.d) mv.add(rt); if (k.a) mv.sub(rt); mv.multiplyScalar(dt * 6); this.camera.position.add(mv); this.controls.target.add(mv);
    }
    if (this.tw) { const w = this.tw; const u = Math.min(1, (performance.now() - w.t0) / w.dur); const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      this.camera.position.lerpVectors(w.fc, w.tc, e); this.controls.target.lerpVectors(w.ft, w.tt, e); if (u >= 1) this.tw = null; }
    this.controls.update();
    this.stepGarden(dt); this.applyLooks(dt, t);
    // solid ↔ point cloud
    const goal = this.cloud ? 1 : 0, S = this.SU.uScan; if (S.value !== goal) { S.value += (goal - S.value) * Math.min(1, dt * 2.5); if (Math.abs(S.value - goal) < 0.01) S.value = goal; }
    const pc = S.value > 0.5;
    if (pc !== this._pc) { this._pc = pc; const bg = pc ? new THREE.Color(0x05070b) : null; if (bg) { this.scene.background.copy(bg); this.scene.fog.color.copy(bg); } this.scene.fog.near = pc ? 30 : 26; this.scene.fog.far = pc ? 90 : 62; }
    for (const o of this.arch.children) o.visible = !pc; this.meadow.visible = !pc && !this.fan; if (this.archPts) this.archPts.visible = S.value > 0.01;
    for (const p of this.pieces) p.model.visible = !pc;
    this.waterU.uCloud.value = pc ? 1 : 0; this.rainU.uCloud.value = pc ? 1 : 0;
    if (this.fan) { for (const c of this.fan.copies) { c.spin.rotation.y = Math.PI / 4 + t * 0.25; c.model.visible = !pc; c.pts.material.uniforms.uRot.value = c.spin.rotation.y; c.lb.material.color.set(c.now ? (pc ? 0xffb49a : 0xb8664f) : (pc ? 0xcdefff : c === this.fan.sel ? 0x231f1b : 0x5a5249)); } for (const o of this.fan.group.children) if (!o.isGroup) o.visible = !pc || o.geometry?.type === 'PlaneGeometry'; for (const c of this.fan.copies) for (const o of c.g.children) if (o.isMesh) o.visible = !pc; this.fan.rayMat.color.set(pc ? 0x3b8fa3 : 0x2b2722); }
    // selection ring
    const sel = this.held || (this.view === 'garden' ? this.sel : null); this.ring.visible = !!sel;
    if (sel) { this.ring.position.set(sel.g.position.x, (inPool(sel.g.position.x, sel.g.position.z) ? -0.68 : 0) + 0.02, sel.g.position.z); this.ring.scale.setScalar(sel.radius * (1 + Math.sin(t * 3) * 0.04)); this.ring.material.color.set(this.held ? 0xe07a4a : 0xb8664f); }
    if ((this._q = (this._q || 0) + 1) % 12 === 0) { this.updateMeters(); if (this.view === 'garden') this.updateCard(false); }
    this.renderer.render(this.scene, this.camera);
  }
}
