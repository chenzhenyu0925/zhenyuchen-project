// 维多利亚式玻璃温室：五个相连的展区（A→E），沿 -z 方向一字排开
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildFurniture } from './furniture3d.js?v=3';
import { PSH, buildExhibitParticles, buildScanCloud, toPLY, toPLYBinary } from './particles.js';
import { formMaterial, makeFormUniforms } from './aging.js';
import { erodeOf, kindOf, applyAgingShader, setUniforms, emptyState, organic, growthSpots, buildMushrooms, vineLevel, buildVines, planterLevel, buildPlanter, buildMossCushions, mossLevel, shapeOf, deformJS } from './aging.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { FontLoader } from 'three/addons/loaders/FontLoader.js';
import { TextGeometry } from 'three/addons/geometries/TextGeometry.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';
import { HALL_W, BOUNDS, buildBrion, displayBounds, validExhibitSite, planOverlap, exhibitFloor, brionExposure, brionAtmosphere, animateBrion, brionLayout, npcPath as brionNpcPath } from './brion.js';

export const HALLS = {
  A: { title: 'Prelude', sub: '1850–1918', wall: 0xd9b8a8, accent: '#8a4b3a' },
  B: { title: 'Bauhaus Weimar', sub: '1919–1925', wall: 0xe4d2a6, accent: '#9a6a1c' },
  C: { title: 'Dessau & Berlin', sub: '1925–1933', wall: 0xbfc8b4, accent: '#4f6146' },
  D: { title: 'Contemporaries', sub: '1920s–1930s', wall: 0xbcc6cf, accent: '#3f5568' },
  E: { title: 'Legacy', sub: '1933–1970', wall: 0xd6aa90, accent: '#8a4a2c' },
};

// ---- Scarpa plinth: warm board-marked concrete (cast in timber formwork), shared textures ----
let _plinthMats = null;
function plinthMats() {
  if (_plinthMats) return _plinthMats;
  const mk = (base, boards, seed) => { const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
    g.fillStyle = base; g.fillRect(0, 0, 512, 512); let r = seed; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 90; k++) { const x = rnd() * 512, y = rnd() * 512, rr = 20 + rnd() * 70, gr = g.createRadialGradient(x, y, 0, x, y, rr); const d = rnd() < 0.5; gr.addColorStop(0, d ? 'rgba(52,46,40,0.10)' : 'rgba(235,228,216,0.08)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - rr, y - rr, rr * 2, rr * 2); } // cloudy cement
    const bh = 512 / boards; for (let i = 0; i < boards; i++) { const y = i * bh, t = (rnd() - 0.5) * 0.06; g.fillStyle = t > 0 ? `rgba(240,234,224,${t})` : `rgba(40,35,30,${-t})`; g.fillRect(0, y, 512, bh); // each pour of board a slightly different tone
      g.fillStyle = 'rgba(38,33,28,0.22)'; g.fillRect(0, y, 512, 1.2); g.fillStyle = 'rgba(240,234,224,0.08)'; g.fillRect(0, y + 1.2, 512, 0.8); } // the joint between two boards
    for (let k = 0; k < 4200; k++) { const v = rnd(); g.fillStyle = v < 0.55 ? `rgba(38,33,28,${0.06 + rnd() * 0.12})` : `rgba(245,240,230,${0.04 + rnd() * 0.07})`; const sz = rnd() < 0.08 ? 2 + rnd() * 2.5 : 0.8 + rnd(); g.beginPath(); g.arc(rnd() * 512, rnd() * 512, sz / 2, 0, 6.3); g.fill(); } // pores and aggregate
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; return t; };
  const body = mk('#9c958b', 7, 7), step = mk('#857e74', 5, 11), slab = mk('#a8a298', 6, 23);
  _plinthMats = { body: new THREE.MeshStandardMaterial({ map: body, color: 0xffffff, roughness: 0.9, metalness: 0 }),
    step: new THREE.MeshStandardMaterial({ map: step, color: 0xffffff, roughness: 0.93, metalness: 0 }),
    slab: new THREE.MeshStandardMaterial({ map: slab, color: 0xffffff, roughness: 0.9, metalness: 0 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xa97c44, metalness: 0.85, roughness: 0.4 }) };
  return _plinthMats;
}
const WALL_H = 6.5, ROW = 3.6;
const COLS = [-10.2, -6.6, -3.2, 3.2, 6.6, 10.2];
const CAT_ORDER = ['椅', '桌', '床', '柜架', '门屏', '灯', '其他'];
export const CAT_EN = { 椅: 'Chair', 桌: 'Table', 床: 'Bed', 柜架: 'Storage', 门屏: 'Doors & Screens', 灯: 'Lighting', 其他: 'Objects' };

function canvasTexture(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }

function terrazzo() {
  const t = canvasTexture(1024, 1024, (g, w, h) => {
    g.fillStyle = '#e9e1d4'; g.fillRect(0, 0, w, h);
    const chips = ['#c9b9a2', '#b48f74', '#9aa196', '#f6f1e7', '#a86f58', '#d7c6ae', '#7f7a72'];
    for (let i = 0; i < 9000; i++) { g.fillStyle = chips[i % chips.length]; g.globalAlpha = 0.35 + Math.random() * 0.6; const s = 1 + Math.random() * Math.random() * 9; g.beginPath(); g.ellipse(Math.random() * w, Math.random() * h, s, s * (0.5 + Math.random() * 0.5), Math.random() * 3, 0, 7); g.fill(); }
    g.globalAlpha = 1; g.strokeStyle = 'rgba(150,130,105,0.45)'; g.lineWidth = 3; g.strokeRect(0, 0, w, h);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(HALL_W / 4, 40); return t;
}
function plaster(hex) {
  const base = new THREE.Color(hex);
  const t = canvasTexture(512, 512, (g, w, h) => {
    g.fillStyle = '#' + base.getHexString(); g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { const r = 30 + Math.random() * 120; const gr = g.createRadialGradient(0, 0, 0, 0, 0, r); const l = Math.random() < 0.5 ? 255 : 0; gr.addColorStop(0, `rgba(${l},${l},${l},0.06)`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.save(); g.translate(Math.random() * w, Math.random() * h); g.fillStyle = gr; g.fillRect(-r, -r, 2 * r, 2 * r); g.restore(); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function shaftTexture() {
  return canvasTexture(64, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,236,200,0.9)'); gr.addColorStop(1, 'rgba(255,236,200,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); const gx = g.createLinearGradient(0, 0, w, 0); gx.addColorStop(0, 'rgba(0,0,0,1)'); gx.addColorStop(0.5, 'rgba(0,0,0,0)'); gx.addColorStop(1, 'rgba(0,0,0,1)'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = gx; g.fillRect(0, 0, w, h); });
}
function archShape(w, h) { // 带半圆拱的门洞/窗洞
  const s = new THREE.Shape(); const r = w / 2;
  s.moveTo(-r, 0); s.lineTo(r, 0); s.lineTo(r, h - r); s.absarc(0, h - r, r, 0, Math.PI, false); s.lineTo(-r, 0); return s;
}

function plaqueTexture(it) {
  return canvasTexture(512, 300, (g, w, h) => {
    g.fillStyle = '#f7f2e8'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1d1d1b'; g.font = 'italic 46px "Instrument Serif", Georgia, serif'; g.textBaseline = 'top';
    let name = it.name; while (g.measureText(name).width > w - 50) name = name.slice(0, -2) + '…';
    g.fillText(name, 26, 26);
    g.font = '24px "IBM Plex Mono", monospace'; g.fillStyle = '#5a554c';
    g.fillText(`${it.designer}`.slice(0, 34), 26, 96); g.fillText(`${it.year} · ${it.origin}`, 26, 130);
    g.font = '22px "IBM Plex Mono", monospace'; g.fillStyle = HALLS[it.hall].accent; g.fillText(`${it.id} · ${CAT_EN[it.category]} · ${it.pd ? 'faithful (public domain)' : 'interpretation'}`, 26, 176);
    g.fillStyle = '#3a3731'; g.font = '22px Inter, sans-serif';
    const words = (it.highlight_en || '').split(' '); let line = '', y = 216;
    for (const wd of words) { const t = line ? line + ' ' + wd : wd; if (g.measureText(t).width > w - 52) { g.fillText(line, 26, y); line = wd; y += 30; if (y > 250) break; } else line = t; }
    if (y <= 250) g.fillText(line, 26, y);
  });
}

export class Museum {
  constructor(container, collection, layout = {}) {
    this.growthOff = true; this.pristine = !/[?&]aged=1/.test(location.search); this.surfaceAge = this.pristine; /* PRISTINE: every piece starts from its base form; London's ageing is hidden and only what the hands do shows (W.handOnly); add ?aged=1 to the URL to see the weather's marks again — the data keeps accruing either way */ /* SURFACE_AGE: rust, moss, mould, cracks drawn in the material; the particle shell stays off */ /* set false to bring the vines, moss and mushrooms back */
    this.container = container; this.items = collection; this.layout = Object.fromEntries(Object.entries(layout || {}).filter(([, v]) => v && v.site === 'brion')); // positions moved by hand on the Brion site only
    this.exhibits = new Map(); this.pickables = []; this.clock = new THREE.Clock();
    this.held = null; this.selected = null; this.overrides = new Set(); this.quality = 'high'; this.jars = new Set();
    this.onSelect = () => {}; this.onPlace = () => {}; this.onProgress = () => {};

    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.setSize(container.clientWidth, container.clientHeight);
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(r.domElement);

    const scene = this.scene = new THREE.Scene();
    scene.background = new THREE.Color(0xeadac4); scene.fog = new THREE.Fog(0xe8e2d4, 26, 95);
    const pm = new THREE.PMREMGenerator(r); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.55;

    this.camera = new THREE.PerspectiveCamera(52, container.clientWidth / container.clientHeight, 0.05, 1000);
    this.camera.position.set(0, 2.1, -1.2);
    const c = this.controls = new OrbitControls(this.camera, r.domElement);
    c.target.set(0, 1.0, -9); c.enableDamping = true; c.dampingFactor = 0.08; c.maxPolarAngle = Math.PI; c.minDistance = 0.8; c.enableRotate = false; c.maxDistance = 24; c.screenSpacePanning = false; c.enableZoom = false; // 左键拖动 = 原地转头（look），见 look() c.maxDistance = 24; c.screenSpacePanning = false; c.enableZoom = false;

    this.hemi = new THREE.HemisphereLight(0xfff0dc, 0x9a7f6a, 1.1); scene.add(this.hemi);
    this.aging = { state: {} }; this.preview = null; this.transient = { wet: 0, frost: 0 }; this.atmo = { day: 1, golden: 0, cloud: 0.3, kind: 'clear' }; this.flash = 0; this.showHeat = false;
    const sun = this.sun = new THREE.DirectionalLight(0xffe2b8, 2.3);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
    const sc = sun.shadow.camera; sc.left = -18; sc.right = 18; sc.top = 18; sc.bottom = -18; sc.near = 1; sc.far = 60;
    scene.add(sun, sun.target);

    this.computeSlots();
    const before = new Set(scene.children);
    this.buildArchitecture();
    this.archObjs = scene.children.filter((o) => !before.has(o) && o !== this.sky && !o.isPoints);
    if (this.startView) { this.camera.position.set(...this.startView.cam); this.controls.target.set(...this.startView.tgt); }
    this.scanT = 0; this.overview = false; this.lastHeldPos = new THREE.Vector3();
    this.buildDust();
    this.buildHeatmap();
    this.queue = this.items.map((it) => it.id);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.0, 64), new THREE.MeshBasicMaterial({ color: 0xd9a441, transparent: true, opacity: 0.8, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.visible = false; scene.add(this.ring);
    this.keys = {};
    addEventListener('keydown', (e) => { if (e.target.tagName !== 'INPUT') this.keys[e.key.toLowerCase()] = true; });
    addEventListener('keyup', (e) => { this.keys[e.key.toLowerCase()] = false; });
    new ResizeObserver(() => this.resize()).observe(container);
    this.loader = new GLTFLoader();
    r.setAnimationLoop(() => this.frame());
  }

  // ---------- 布局 ----------
  computeSlots() { // the 300 pieces along the route through the Brion site (see brion.js)
    const L = brionLayout(this.items); this.slot = L.slot; this.hallRange = L.hallRange; this.hallViews = L.views; this.bounds = BOUNDS; this.length = BOUNDS.z1 - BOUNDS.z0;
    this._hallPts = this.items.map((it) => [this.slot[it.id].x, this.slot[it.id].z, it.hall]);
  }
  npcPath(sp) { return brionNpcPath(sp, this.layout && Object.keys(this.layout).length ? { ...this.slot, ...this.layout } : this.slot, this.items); }
  // point-cloud view: every piece carries its catalogue number in 3D, floating above it and turning to face you
  updateNumbers() {
    const on = PSH.uScan.value > 0.5;
    if (!this.numGroup) { this.numGroup = new THREE.Group(); this.scene.add(this.numGroup); this.numMeshes = new Map(); this.numMats = [new THREE.MeshBasicMaterial({ color: 0x9ff2ff }), new THREE.MeshBasicMaterial({ color: 0x1f7a92 })]; }
    this.numGroup.visible = on; if (!on) return;
    if (!this.numFont) { if (!this._numLoading) { this._numLoading = true; new FontLoader().load('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/fonts/helvetiker_bold.typeface.json', (f) => { this.numFont = f; }, undefined, () => { this._numLoading = false; }); } return; }
    const cam = this.camera.position; let made = 0;
    for (const it of this.items) { // every piece gets a number, even before its model has loaded
      const id = it.id, ex = this.exhibits.get(id), p = ex ? ex.position : this.placement(id); if (!p) continue;
      let n = this.numMeshes.get(id);
      if (!n) { if (made++ > 60) continue; // build a few per frame
        const g = new TextGeometry(id, { font: this.numFont, size: 0.085, height: 0.02, curveSegments: 3, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 1 });
        g.computeBoundingBox(); const bb = g.boundingBox; g.translate(-(bb.max.x + bb.min.x) / 2, 0, -0.01);
        n = new THREE.Mesh(g, this.numMats); n.userData.h = 1.1; this.numGroup.add(n); this.numMeshes.set(id, n); }
      if (!n.userData.hOK && ex?.userData.model) { const b = new THREE.Box3().setFromObject(ex.userData.model); if (Number.isFinite(b.max.y)) { n.userData.h = Math.max(0.4, b.max.y - ex.position.y); n.userData.hOK = true; } }
      n.visible = !ex || ex.visible;
      n.position.set(p.x, (p.y || 0) + n.userData.h + 0.18 + Math.sin(performance.now() * 0.0015 + p.z) * 0.02, p.z);
      n.rotation.y = Math.atan2(cam.x - p.x, cam.z - p.z);
    }
  }
  hallAt(z, x = this.camera ? this.camera.position.x : 0) { let best = 'A', bd = 1e9; for (const [px, pz, h] of this._hallPts || []) { const d = (px - x) ** 2 + (pz - z) ** 2; if (d < bd) { bd = d; best = h; } } return best; } // the period of the nearest piece

  buildArchitecture() { buildBrion(this, HALLS); }
  exposureXZ(x, z) { return brionExposure(x, z); }
  buildHeatmap() {
    const B = this.bounds, res = 2, W = B.x1 - B.x0, L = B.z1 - B.z0; const cw = Math.round(W * res), ch = Math.round(L * res);
    const tex = canvasTexture(cw, ch, (g) => {
      const img = g.createImageData(cw, ch);
      for (let j = 0; j < ch; j++) for (let i = 0; i < cw; i++) {
        const x = B.x0 + (i + 0.5) / res, z = B.z0 + (j + 0.5) / res; const e = this.exposureXZ(x, z);
        const k = (j * cw + i) * 4; const wet = e.wet, sun = Math.max(0, e.sun - e.wet * 0.6);
        img.data[k] = 70 + sun * 185; img.data[k + 1] = 110 + wet * 60 + sun * 90; img.data[k + 2] = 140 + wet * 110 - sun * 100; img.data[k + 3] = Math.pow(Math.max(wet, e.sun), 1.4) * 210;
      }
      g.putImageData(img, 0, 0);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(W, L), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0, fog: false }));
    m.rotation.x = -Math.PI / 2; m.position.set((B.x0 + B.x1) / 2, 0.04, (B.z0 + B.z1) / 2); m.renderOrder = 1; this.scene.add(m); this.heat = m;
  }
  bench(x, z) {
    const g = new THREE.Group(); const marble = new THREE.MeshStandardMaterial({ color: 0xe8e2d8, roughness: 0.25 }); const velvet = new THREE.MeshStandardMaterial({ color: 0x7a3b33, roughness: 0.9 });
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.12, 3.2), velvet); top.position.y = 0.45; g.add(top);
    for (const zz of [-1.3, 1.3]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.4, 0.3), marble); l.position.set(0, 0.2, zz); g.add(l); }
    g.traverse((o) => { o.castShadow = o.receiveShadow = true; }); g.position.set(x, 0, z); this.scene.add(g);
  }
  buildDust() {
    const N = 1800, pos = new Float32Array(N * 3); for (let i = 0; i < N; i++) { pos[i * 3] = this.bounds.x0 + Math.random() * HALL_W; pos[i * 3 + 1] = Math.random() * 9; pos[i * 3 + 2] = this.bounds.z0 + Math.random() * this.length; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.dust = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xf4f0c8, size: 0.03, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.scene.add(this.dust);
  }

  // ---------- 展品 ----------
  placement(id) { return this.layout[id] || this.slot[id]; }
  buildExhibit(id) {
    const it = this.items.find((i) => i.id === id); const ex = new THREE.Group(); ex.userData = { item: it, exhibit: true };
    const model = buildFurniture(it); const size = model.userData.size;
    const hanging = model.userData.hanging;
    const inside = !!this.slot[id]?.inside; const small = !inside && !hanging && (Math.max(size.x, size.y, size.z) < 0.8 || it.category === '其他' && size.y < 0.6);
    const ph = small ? 0.85 : inside ? 0.012 : 0.1; // inside the pavilion and the chapel the pieces stand straight on the floor
    const pw = Math.max(0.7, size.x + 0.4), pd = Math.max(0.7, size.z + 0.4);
    const style = this.slot[id]?.style || 'brion'; // grave slab in the old cemetery, cast concrete in the garden, a flat stone in the fields
    const stepped = style === 'brion' && !inside;
    const bottom = stepped ? 0.07 : 0;
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(style === 'grave' ? Math.max(pw, 1.0) : pw, ph - bottom, style === 'grave' ? Math.max(pd, 1.9) : pd), style === 'brion' ? plinthMats().body : style === 'grave' ? plinthMats().slab : new THREE.MeshStandardMaterial({ color: 0x8f897b, roughness: 0.85 }));
    plinth.position.y = (ph + bottom) / 2; plinth.castShadow = plinth.receiveShadow = true; ex.add(plinth);
    if (stepped) { const cm = plinthMats().step; for (let k = 1; k <= 2; k++) { const st = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.16 * k, 0.035, pd + 0.16 * k), cm); st.position.y = (2 - k) * 0.035 + 0.0175; st.receiveShadow = true; ex.add(st); } } // Scarpa's stepped base: two thin concrete steps under the plinth
    const lip = new THREE.Mesh(new THREE.BoxGeometry(pw + 0.04, 0.02, pd + 0.04), plinthMats().brass); lip.scale.y = 0.4; lip.position.y = ph - 0.012; lip.visible = style === 'brion'; /* a thin brass line under the top edge, as Scarpa inlays brass in concrete */ ex.add(lip);
    model.position.y = hanging ? 0 : ph; ex.add(model); this.prepAging(model);
    if (hanging) { // 黄铜吊架
      const brass = new THREE.MeshStandardMaterial({ color: 0xc89b55, metalness: 0.85, roughness: 0.3 }); const top = model.userData.top + 0.04; const px = -(pw / 2 - 0.06);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, top, 12), brass); post.position.set(px, top / 2, -pd / 2 + 0.06); post.castShadow = true; ex.add(post);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, Math.hypot(px, pd / 2 - 0.06), 10), brass); arm.position.set(px / 2, top, (-pd / 2 + 0.06) / 2); arm.rotation.set(Math.PI / 2, 0, 0); arm.lookAt(new THREE.Vector3(0, top, 0).add(ex.position)); ex.add(arm);
      const armDir = new THREE.Vector3(-px, 0, pd / 2 - 0.06); arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), armDir.clone().normalize());
    }
    const plaque = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.36), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 }));
    plaque.position.set(0, Math.min(ph, 0.5) + 0.3, pd / 2 + 0.22); plaque.rotation.x = -0.5; plaque.visible = false; ex.add(plaque);
    const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, Math.min(ph, 0.5) + 0.25, 8), new THREE.MeshStandardMaterial({ color: 0x2a2a2a, metalness: 0.6 })); stand.position.set(0, (Math.min(ph, 0.5) + 0.25) / 2, pd / 2 + 0.25); ex.add(stand);
    ex.userData = { item: it, exhibit: true, model, plinth, plaque, ph, displaySize: size, displayHeight: hanging ? model.userData.top + 0.055 : ph + size.y, radius: Math.hypot(pw, pd) / 2, mush: null, mushN: 0 };
    const p = this.placement(id); ex.position.set(p.x, exhibitFloor(p.x, p.z), p.z); ex.rotation.y = p.rot || 0;
    this.scene.add(ex); this.exhibits.set(id, ex); this.setToEx(ex);
    ex.traverse((o) => { if (o.isMesh) { o.userData.exhibitId = id; this.pickables.push(o); } });
    if (this.overrides.has(id)) this.loadOverride(id, `models/${id}.glb`);
    if (this.jars.has(id)) this.setJar(id, true); else this.refreshAging(id);
    return ex;
  }
  setModel(id, obj) {
    const ex = this.exhibits.get(id); if (!ex) return;
    const old = ex.userData.model; const size = old.userData.size || new THREE.Box3().setFromObject(old).getSize(new THREE.Vector3());
    const box = new THREE.Box3().setFromObject(obj); const s = box.getSize(new THREE.Vector3());
    const k = Math.max(size.x, size.y, size.z) / Math.max(s.x, s.y, s.z, 1e-6);
    obj.scale.setScalar(k); const c = box.getCenter(new THREE.Vector3()).multiplyScalar(k);
    obj.position.set(-c.x, -box.min.y * k, -c.z);
    const wrap = new THREE.Group(); wrap.add(obj); wrap.position.copy(old.position); wrap.userData = { size, glb: true };
    obj.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.userData.exhibitId = id; this.pickables.push(o); } });
    this.prepAging(wrap, 'wood');
    ex.remove(old); ex.add(wrap); ex.userData.model = wrap; ex.userData.original = ex.userData.original || old; this.clearMush(ex); this.dropParticles(ex); this.setToEx(ex); this.refreshAging(id);
  }
  loadOverride(id, url) { return new Promise((res, rej) => this.loader.load(url, (g) => { this.setModel(id, g.scene); res(); }, undefined, rej)); }
  restoreModel(id) { const ex = this.exhibits.get(id); if (!ex || !ex.userData.original) return; ex.remove(ex.userData.model); ex.add(ex.userData.original); ex.userData.model = ex.userData.original; ex.userData.original = null; this.clearMush(ex); this.dropParticles(ex); this.setToEx(ex); this.refreshAging(id); }

  // ---------- 天气老化 ----------
  prepAging(model, fallbackKind) {
    const mats = [];
    model.traverse((o) => {
      if (!o.isMesh || !o.material || !o.material.isMeshStandardMaterial) return;
      const kind = o.material.userData.kind ? kindOf(o.material.userData.kind) : fallbackKind || kindOf('');
      o.material = o.material.clone(); const u = applyAgingShader(o.material, kind); mats.push({ u, kind, mesh: o });
    });
    model.userData.agingMats = mats; model.userData.organic = mats.some((m) => organic(m.kind));
  }
  exposureOf(id) { const ex = this.exhibits.get(id); const p = ex ? ex.position : this.placement(id); return this.exposureXZ(p.x, p.z); }
  stateOf(id) { if (this.pristine) { const h = this.aging?.handOnly?.[id]; return h ? { ...emptyState(), ...h } : emptyState(); } /* clean view: only what visitors' hands have done shows */ return (this.preview && this.preview[id]) || this.aging.state[id] || emptyState(); }
  clearMush(ex) { if (ex.userData.mush) { ex.remove(ex.userData.mush); ex.userData.mush = null; } ex.userData.mushN = 0; ex.userData.spots = null; ex.userData.growthKey = null; }
  // 藤蔓和"花盆化"：只在镜头附近才真的去长（要做射线检测，比较费时）
  setMoodLive(id, v) { if (this._moodLiveId && this._moodLiveId !== id) { const o = this._moodLiveId; this._moodLiveId = null; this.refreshAging(o); } this._moodLiveId = id; this._moodLive = v; }
  applyMoodLive() { // the solid piece answers the face at once: a frown soaks it and greens it, a smile bleaches it, surprise makes it shudder
    const id = this._moodLiveId, v = this._moodLive; if (!id || !v) return; const ex = this.exhibits.get(id); if (!ex?.userData.model) return;
    const [f, sm, su] = v; const on = f + sm + su > 0.01; if (!on && !this._moodWasOn) return;
    this.refreshAging(id); this._moodWasOn = on; if (!on) return; const t = performance.now() / 1000;
    for (const m of ex.userData.model.userData.agingMats || []) { const u = m.u;
      if (u.uMoss) u.uMoss.value = Math.min(1, u.uMoss.value + f * 0.7); if (u.uMould) u.uMould.value = Math.min(1, u.uMould.value + f * 0.35);
      if (u.uWet) u.uWet.value = Math.min(1, u.uWet.value + f * 0.8); if (u.uFade) u.uFade.value = Math.min(1, u.uFade.value + sm * 0.7);
      if (u.uWarp) u.uWarp.value = Math.min(1, u.uWarp.value + su * (0.6 + 0.4 * Math.sin(t * 18))); } this.noSpeck(ex.userData.model);
  }
  // the left hand's weather shows on the solid piece at once: rain soaks it dark and glossy, a storm also shudders it,
  // sun bleaches and yellows it, snow lays frost on every upward face, fog dulls it with damp and mould.
  setHandLive(id, kind, k) { if (this._handLiveId && (this._handLiveId !== id || !kind || k < 0.01)) { const o = this._handLiveId; this._handLiveId = null; this.refreshAging(o); } if (kind && k >= 0.01 && id) { this._handLiveId = id; this._handLive = [kind, k]; } }
  applyHandLive() {
    const id = this._handLiveId; if (!id) return; const ex = this.exhibits.get(id); if (!ex?.userData.model) return; const [kind, k] = this._handLive;
    this.refreshAging(id); if (id === this._moodLiveId) this.applyMoodLive(); const t = performance.now() / 1000, add = (u, key, v) => { if (u[key]) u[key].value = Math.min(1, u[key].value + v); };
    for (const m of ex.userData.model.userData.agingMats || []) { const u = m.u;
      if (kind === 'rain' || kind === 'storm') { const s = kind === 'storm' ? 1.3 : 1; add(u, 'uWet', 1.0 * k); add(u, 'uMoss', 0.62 * k * s); add(u, 'uMould', 0.3 * k * s); add(u, 'uRust', 0.45 * k * s); if (kind === 'storm') add(u, 'uWarp', k * (0.25 + 0.2 * Math.sin(t * 22))); }
      else if (kind === 'sun') { add(u, 'uFade', 0.95 * k); add(u, 'uYellow', 1.0 * k); add(u, 'uCrack', 0.25 * k); if (u.uWet) u.uWet.value *= 1 - k; }
      else if (kind === 'snow') { add(u, 'uFrost', 1.0 * k); add(u, 'uCrack', 0.3 * k); }
      else if (kind === 'fog') { add(u, 'uWet', 0.6 * k); add(u, 'uMould', 0.7 * k); add(u, 'uFade', 0.45 * k); } } this.noSpeck(ex.userData.model);
  }
  rebuildGrowth(ex) {
    ex.userData.growthDirty = false; const id = ex.userData.item.id; const st = this.stateOf(id); const model = ex.userData.model;
    if (ex.userData.growth) { ex.remove(ex.userData.growth); ex.userData.growth.traverse((o) => o.geometry && o.geometry.dispose()); }
    ex.userData.growth = null; if (this.growthOff) return; /* GROWTH_OFF: no vines, moss cushions or plants on the pieces for now (the data keeps accruing) */
    const g = new THREE.Group(); const keep = ex.position.y; ex.position.y = 0; ex.updateMatrixWorld(true);
    const G = this.growOf(id), dr = 1.5; const need = 64; /* dr 2: the exaggerated growth the face asks for */ const spots = () => { if (!ex.userData.spots || (ex.userData.spotsN || 0) < need) { ex.userData.spots = growthSpots(model, id, need); ex.userData.spotsN = need; } return ex.userData.spots; };
    const vt = Math.max(0, Math.min(1, G / 0.85)), vl = vt * vt * (3 - 2 * vt); if (vl > 0.02) g.add(buildVines(model, ex, id, vl, dr)); void st;
    // no whole plants sitting on the furniture any more: growth stays ON the piece (vines, moss, mushrooms)
    { const ml = Math.max(0, Math.min(1, (G - 0.08) / 0.5)); if (ml > 0.02) g.add(buildMossCushions(spots(), ml, ex, 1.25)); }
    { const pl = Math.max(0, Math.min(0.7, (G - 0.6) / 0.4)); if (pl > 0.02) g.add(buildPlanter(spots(), pl, ex, 0)); } // soaked through: ferns take root on it
    this.formify(g, ex);
    ex.position.y = keep; ex.add(g); ex.userData.growth = g;
    // 夸张模式：每长一级，从地面往上“涌”出来，并冒出一阵孢子
    if (ex.userData.grewOnce && G > (ex.userData.lastG || 0) + 0.06) { if (this.scanOn) this.spores(ex); ex.userData.lastG = G; } // solid mode: no particle puffs else if (G < (ex.userData.lastG || 0)) ex.userData.lastG = G; // growth now follows the face continuously: only a puff of spores as it grows
    ex.userData.grewOnce = true;
  }
  // ---------- 玻璃罩：罩住的展品不再老化 ----------
  setJar(id, on) {
    const ex = this.exhibits.get(id); if (on) this.jars.add(id); else this.jars.delete(id);
    if (!ex) return;
    if (ex.userData.jar) { ex.remove(ex.userData.jar); this.pickables = this.pickables.filter((m) => !ex.userData.jar.children.includes(m)); ex.userData.jar = null; }
    if (on) {
      const glass = new THREE.MeshPhysicalMaterial({ color: 0xeef6f4, transparent: true, opacity: 0.2, roughness: 0.03, metalness: 0, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 2 });
      const brass = new THREE.MeshStandardMaterial({ color: 0xc89b55, metalness: 0.85, roughness: 0.3 });
      const size = ex.userData.model.userData.size; const ph = ex.userData.ph; const hanging = ex.userData.model.userData.hanging;
      const g = new THREE.Group(); const top = (hanging ? ex.userData.model.userData.top : ph + size.y) + 0.12;
      if (Math.max(size.x, size.z) < 0.7 && !hanging) { // 小件：钟形玻璃罩
        const r = Math.max(size.x, size.z) / 2 + 0.12, h = top - ph;
        const prof = []; for (let i = 0; i <= 16; i++) { const t = i / 16; prof.push(new THREE.Vector2(r * Math.cos(Math.max(0, t - 0.6) / 0.4 * Math.PI / 2), ph + Math.min(t, 0.6) / 0.6 * (h - r * 0.6) + Math.sin(Math.max(0, t - 0.6) / 0.4 * Math.PI / 2) * r * 0.6)); }
        g.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 40), glass));
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), glass); knob.position.y = ph + h + 0.02; g.add(knob);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.01, 6, 40), brass); ring.rotation.x = Math.PI / 2; ring.position.y = ph + 0.01; g.add(ring);
      } else { // 大件：玻璃展柜，黄铜包边
        const w = Math.max(0.8, size.x + 0.3), d = Math.max(0.8, size.z + 0.3), y0 = hanging ? 0.1 : ph, h = top - y0;
        const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), glass); box.position.y = y0 + h / 2; g.add(box);
        const e = new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d)); const pos = e.attributes.position; const bars = [];
        for (let i = 0; i < pos.count; i += 2) { const a = new THREE.Vector3().fromBufferAttribute(pos, i), b = new THREE.Vector3().fromBufferAttribute(pos, i + 1); const len = a.distanceTo(b); const c = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, len, 6), brass); c.position.copy(a).add(b).multiplyScalar(0.5); c.position.y += y0 + h / 2; c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); bars.push(c); }
        bars.forEach((b) => g.add(b));
      }
      g.traverse((o) => { if (o.isMesh) { o.userData.exhibitId = id; this.pickables.push(o); } });
      ex.add(g); ex.userData.jar = g;
    }
    this.refreshAging(id);
  }
  // ---------- 导出：把此刻老化后的样子导出成 3D 文件 ----------
  exportGroup(id) {
    const ex = this.exhibits.get(id); const st = this.stateOf(id); const src = ex.userData.model;
    const out = new THREE.Group(); const model = src.clone(true);
    const srcMeshes = []; src.traverse((o) => { if (o.isMesh) srcMeshes.push(o); }); let k = 0;
    model.traverse((o) => {
      if (!o.isMesh) return; const orig = srcMeshes[k++]; const kind = orig.material.userData.agingKind || 'fabric';
      o.geometry = o.geometry.clone(); const sh = shapeOf(kind, st); if (sh.warp || sh.sag) { deformJS(o.geometry.attributes.position, sh.warp, sh.sag); o.geometry.computeVertexNormals(); }
      const om = orig.material; const c = (om.color || new THREE.Color(1, 1, 1)).clone(); const gry = c.r * 0.3 + c.g * 0.3 + c.b * 0.3;
      c.lerp(new THREE.Color(gry * 0.8 + 0.3, gry * 0.8 + 0.29, gry * 0.8 + 0.27), st.fade * 0.6);
      if (['wood', 'fibre', 'fabric', 'stone'].includes(kind)) c.lerp(new THREE.Color(0x56682e), st.moss * 0.4);
      if (['steel'].includes(kind)) c.lerp(new THREE.Color(0x7a3414), st.rust * 0.6); if (kind === 'brass') c.lerp(new THREE.Color(0x4f8a6e), st.rust * 0.5);
      if (kind === 'paper') c.lerp(new THREE.Color(0xe0c27a), st.yellow * 0.6);
      c.multiplyScalar(1 - st.mould * 0.25);
      o.material = new THREE.MeshStandardMaterial({ color: c, map: om.map || null, roughness: Math.min(1, (om.roughness ?? 0.6) + st.moss * 0.3), metalness: (om.metalness ?? 0) * (1 - st.rust), transparent: !!om.transparent, opacity: om.opacity ?? 1, side: THREE.DoubleSide, name: kind });
    });
    out.add(model);
    for (const g of [ex.userData.mush, ex.userData.growth]) if (g) out.add(g.clone(true));
    const hanging = src.userData.hanging; out.position.y = hanging ? 0 : -ex.userData.ph; // 家具落在 y = 0
    const root = new THREE.Group(); root.name = `${id} ${ex.userData.item.name}`; root.add(out); root.updateMatrixWorld(true);
    return root;
  }
  exportExhibit(id, fmt) {
    const root = this.exportGroup(id);
    if (fmt === 'stl') return Promise.resolve(new STLExporter().parse(root, { binary: true }).buffer);
    return new Promise((res, rej) => new GLTFExporter().parse(root, res, rej, { binary: true }));
  }
  /* SPECKLE_OFF: the dotted surface ageing (rust, moss, mould, cracks, dust) is switched off for now; the data keeps accruing.
     wet, frost, fading and yellowing (smooth tints) and all 3D growth stay. Set M.speckle = true to bring it back. */
  noSpeck(model) { if (this.speckle || this.surfaceAge) return; for (const m of model?.userData?.agingMats || []) { const u = m.u; for (const k of ['uRust', 'uMoss', 'uMould', 'uCrack', 'uErode']) if (u[k]) u[k].value = 0; } }
  refreshAging(id) {
    const ex = this.exhibits.get(id); if (!ex) return;
    const st = this.stateOf(id); const e = this.exposureOf(id); const model = ex.userData.model;
    if (model && !model.userData.glassFix) { model.userData.glassFix = true; model.traverse((o) => { const m = o.material; if (o.isMesh && m && m.transparent && (m.opacity ?? 1) < 0.95) { m.depthWrite = false; o.renderOrder = 2; } }); } /* see-through parts (glass) no longer write depth, so their faces stop flickering */
    const jar = this.jars.has(id);
    const tr = (jar || this.pristine) ? { wet: 0, frost: 0 } : { wet: Math.min(1, this.transient.wet * e.wet), frost: Math.min(1, this.transient.frost * e.cold) };
    const dr = this.dramaOf(id); const steps = dr ? 24 : 10;
    const G = this.growOf(id); const gk = `${Math.round(G * 30)}|${Math.round(this.witherOf(id) * 10)}`;
    if (gk !== ex.userData.growthKey) { ex.userData.growthKey = gk; ex.userData.growthDirty = true; ex.userData.ptsStale = true; ex.userData.scanStale = true; }
    const F = this.formOf(id), FU = ex.userData.formU || (ex.userData.formU = makeFormUniforms()); FU.uFSag.value = F.sag; FU.uFSwell.value = F.swell; FU.uFTwist.value = F.twist; FU.uFSplit.value = F.split; FU.uFTilt.value = F.tilt; ex.updateMatrixWorld(); FU.uExInv.value.copy(ex.matrixWorld).invert();
    for (const m of model.userData.agingMats || []) { setUniforms(m.u, m.kind, st, tr); m.u.uFSag.value = F.sag; m.u.uFSwell.value = F.swell; m.u.uFTwist.value = F.twist; m.u.uFSplit.value = F.split; m.u.uFTilt.value = F.tilt; m.u.uNightRead.value = 1 - (this.atmo.day ?? 1); if (dr) { m.u.uWarp.value = Math.min(1, m.u.uWarp.value * 2.2); m.u.uSag.value = Math.min(1, m.u.uSag.value * 2.2); m.u.uMoss.value = Math.min(1, m.u.uMoss.value * 1.6); m.u.uMould.value = Math.min(1, m.u.uMould.value * 1.5); } } this.noSpeck(model);
    const agePts = (p, erode) => { if (!p) return; const u = p.material.uniforms; if (erode) u.uErode.value = erodeOf(st); u.uMoss.value = st.moss; u.uRust.value = st.rust; if (u.uMould) { u.uMould.value = st.mould; u.uFade.value = Math.max(st.fade, st.yellow); } };
    { const p = ex.userData.pts, b = ex.userData.ptsBase; if (p && b) { const u = p.material.uniforms, d = (k) => Math.max(0, (st[k] || 0) - (b[k] || 0)) * 1.6; u.uErode.value = erodeOf(st); u.uMoss.value = d('moss'); u.uRust.value = d('rust'); if (u.uMould) { u.uMould.value = d('mould'); u.uFade.value = Math.max(d('fade'), d('yellow')); } } else agePts(p, true); } // colours are already baked in; only tint what has changed since
    { const sp = this.scans?.get(id)?.pts, b = ex.userData.scanBase; if (sp && b) { const u = sp.material.uniforms, d = (k) => Math.max(0, (st[k] || 0) - (b[k] || 0)) * 1.6; u.uMoss.value = d('moss'); u.uRust.value = d('rust'); u.uMould.value = d('mould'); u.uFade.value = Math.max(d('fade'), d('yellow')); } } // 实体旁的粒子 + 这件的扫描点云都跟着老化
    const n = this.growthOff ? 0 : Math.floor(Math.max(0, Math.min(1, (G - 0.2) / 0.6)) * 22); /* GROWTH_OFF: no mushrooms either */
    if (n !== ex.userData.mushN) {
      if (ex.userData.mush) ex.remove(ex.userData.mush);
      const prevN = ex.userData.mushN || 0; ex.userData.mush = null; ex.userData.mushN = n;
      if (n > 0) {
        const keep = ex.position.y; ex.position.y = 0; ex.updateMatrixWorld(true);
        const need = 64; if (!ex.userData.spots || (ex.userData.spotsN || 0) < need) { ex.userData.spots = growthSpots(model, id, need); ex.userData.spotsN = need; }
        ex.userData.mush = buildMushrooms(ex.userData.spots, n, ex, 1, prevN); this.formify(ex.userData.mush, ex); ex.add(ex.userData.mush); ex.position.y = keep;
      }
    }
  }
  // 被观众的表情“照顾”过的家具：生长用夸张模式
  // what the face has done to the form, kept per piece (W.form), and how withered its growth is (W.wither)
  formOf(id) { if (this.pristine) return { sag: 0, swell: 0, twist: 0, split: 0, tilt: 0 }; const f = this.aging?.form?.[id] || {}; return { sag: f.sag || 0, swell: f.swell || 0, twist: f.twist || 0, split: f.split || 0, tilt: f.tilt || 0 }; }
  witherOf(id) { return Math.max(0, Math.min(1, this.aging?.wither?.[id] || 0)); }
  // growth bends with its piece, and browns as it withers
  formify(g, ex) {
    const FU = ex.userData.formU || (ex.userData.formU = makeFormUniforms()); const cache = ex.userData.formMats || (ex.userData.formMats = new Map());
    const wi = this.witherOf(ex.userData.item.id), wk = Math.round(wi * 10), BROWN = new THREE.Color(0x7a5a2e);
    g.traverse((o) => { if (!o.isMesh) return; const key = o.material.uuid + '|' + wk; let m = cache.get(key);
      if (!m) { m = formMaterial(o.material, FU); if (wi > 0.05 && m.color) { m.color.lerp(BROWN, Math.min(1, wi * 1.1)); if (m.emissive) m.emissiveIntensity *= 1 - wi; } cache.set(key, m); }
      o.material = m; });
  }
  growOf(id) { return Math.max(0, Math.min(1, this.aging?.grow?.[id] || 0)); } // 3D growth (vines, moss cushions, mushrooms) is driven ONLY by the visitor's face
  dramaOf(id) { return this.aging?.moodBy?.[id] ? 1 : 0; }
  // 一阵绿色/金色的孢子从家具上升起
  spores(ex) {
    const n = 160, pos = new Float32Array(n * 3), vel = []; const box = new THREE.Box3().setFromObject(ex.userData.model); const sz = box.getSize(new THREE.Vector3()); const c = box.getCenter(new THREE.Vector3());
    for (let i = 0; i < n; i++) { pos.set([c.x + (Math.random() - 0.5) * sz.x, box.min.y + Math.random() * sz.y, c.z + (Math.random() - 0.5) * sz.z], i * 3); vel.push(new THREE.Vector3((Math.random() - 0.5) * 0.25, 0.25 + Math.random() * 0.5, (Math.random() - 0.5) * 0.25)); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ size: 0.035, color: 0xc8f07a, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending });
    const pts = new THREE.Points(geo, mat); this.scene.add(pts); const t0 = performance.now(); let last = t0;
    const step = () => { const now = performance.now(), k = (now - t0) / 1600, dt = (now - last) / 1000; last = now; if (k >= 1) { this.scene.remove(pts); geo.dispose(); mat.dispose(); return; }
      for (let i = 0; i < n; i++) { const v = vel[i]; pos[i * 3] += v.x * dt + Math.sin(now / 300 + i) * 0.002; pos[i * 3 + 1] += v.y * dt; pos[i * 3 + 2] += v.z * dt; } geo.attributes.position.needsUpdate = true; mat.opacity = 1 - k; mat.color.setHSL(0.22 - k * 0.1, 0.8, 0.6); requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  refreshAllAging() { for (const id of this.exhibits.keys()) this.refreshAging(id); }
  // 此刻的天气 → 光、窗、雾、雨雪
  setAtmosphere(a) { this.atmo = a; if (this.scanOn && PSH.uScan.value > 0.5) return; brionAtmosphere(this, a); }
  setHeat(on) { this.showHeat = on; }

  // ---------- particles ----------
  setToEx(ex) {
    ex.updateMatrixWorld(true); const inv = ex.matrixWorld.clone().invert();
    for (const m of ex.userData.model.userData.agingMats || []) m.u.uToEx.value.multiplyMatrices(inv, m.mesh.matrixWorld);
  }
  buildParticles(ex) {
    if (ex.userData.pts && !ex.userData.ptsStale) return ex.userData.pts;
    const id = ex.userData.item.id; const vis = ex.userData.pts ? ex.userData.pts.visible : true; this.dropParticles(ex); ex.userData.ptsStale = false;
    // sample the piece as it is NOW — weathered, warped and overgrown (vines, mushrooms, moss) — not the clean original
    let pts;
    try { if (ex.userData.growthDirty) this.rebuildGrowth(ex); const aged = this.exportGroup(id).children[0]; aged.position.set(0, 0, 0); ex.add(aged); ex.updateMatrixWorld(true); pts = buildExhibitParticles(aged, ex); ex.remove(aged); ex.userData.ptsBase = { ...this.stateOf(id) }; }
    catch (err) { console.warn('aged sampling failed, using the base model', err); pts = buildExhibitParticles(ex.userData.model, ex); ex.userData.ptsBase = null; }
    pts.visible = vis; if (!this.speckle) pts.layers.set(31); /* SPECKLE_OFF: the particle shell is built but never drawn */ ex.add(pts); ex.userData.pts = pts; ex.userData.carry = ex.userData.carry || 0;
    this.refreshAging(id); return pts;
  }
  dropParticles(ex) { if (ex.userData.pts) { ex.remove(ex.userData.pts); ex.userData.pts.geometry.dispose(); ex.userData.pts = null; } }
  setWind(vec, rain) { PSH.uWind.value.copy(vec); PSH.uRain.value = rain; if (this.streakU) this.streakU.uWind.value.copy(vec); }
  setHand(p) { if (p) PSH.uHand.value.copy(p); else PSH.uHand.value.set(0, -99, 0); }
  pickPoint(x, y) {
    const rc = new THREE.Raycaster(); rc.setFromCamera(this.ndc(x, y), this.camera);
    const hits = rc.intersectObjects(this.pickables.filter((m) => { const ex = this.exhibits.get(m.userData.exhibitId); return ex && ex.visible; }), false);
    return hits.length ? hits[0].point : null;
  }
  setScan(on) {
    this.scanOn = on;
    this.clearScans(); // 切换模式时清掉单件扫描
    if (on && !this.scanCloud) { this.scanCloud = buildScanCloud(this.archObjs.filter((o) => o !== this.lawn && o !== this.heat && !(this.treeMeshes || []).includes(o)), this.scene, 75); this.scene.add(this.scanCloud); }
  }
  // ---------- 单件扫描（Scan view 里点击一件家具）----------
  // a finished scan whose piece has since grown: re-sample it in place (no new sweep), so mood growth shows in the point cloud too
  resampleScan(id) {
    const s = this.scans?.get(id), ex = this.exhibits.get(id); if (!s || !s.done || !s.pts || !ex || ex === this.held) return false;
    if (ex.userData.growthDirty) this.rebuildGrowth(ex);
    const aged = this.exportGroup(id).children[0]; aged.position.set(0, 0, 0); ex.add(aged); ex.updateMatrixWorld(true);
    const np = buildExhibitParticles(aged, ex, true); ex.remove(aged);
    const old = s.pts.geometry; s.pts.geometry = np.geometry; old.dispose(); np.material.dispose();
    s.y1 = 99; const u = s.pts.material.uniforms; u.uSweep.value = 99; u.uCenter.value.copy(np.material.uniforms.uCenter.value);
    u.uMoss.value = 0; u.uRust.value = 0; u.uMould.value = 0; u.uFade.value = 0; ex.userData.scanBase = { ...this.stateOf(id) };
    return true;
  }
  scanPiece(id) {
    const ex = this.exhibits.get(id); if (!ex || ex === this.held) return;
    this.scans = this.scans || new Map(); const solidMode = !this.scanOn; // 实体模式：点出现在实体表面
    if (this.scans.has(id)) this.dropScan(id);
    this.buildParticles(ex); ex.updateMatrixWorld(true);
    const g = new THREE.Group(); g.matrixAutoUpdate = false; g.matrix.copy(ex.matrixWorld); g.matrixWorldNeedsUpdate = true;
    // scan what the piece has BECOME: warped / sagging form, aged colours, and everything that has grown on it (vines, moss, mushrooms, ferns)
    if (ex.userData.growthDirty) this.rebuildGrowth(ex);
    const aged = this.exportGroup(id).children[0]; aged.position.set(0, 0, 0); ex.add(aged); ex.updateMatrixWorld(true);
    const pts = buildExhibitParticles(aged, ex, true); ex.remove(aged); const u = pts.material.uniforms;
    u.uMoss.value = 0; u.uRust.value = 0; // the sampled colours already carry the ageing
    u.uScale.value = solidMode ? 0.95 : 1.15; u.uBoost.value = 0.5; u.uSweepOn.value = solidMode ? 2 : 1; if (!solidMode) pts.material.blending = THREE.AdditiveBlending;
    pts.geometry.computeBoundingBox(); const bb = pts.geometry.boundingBox; const sz = bb.getSize(new THREE.Vector3()); const c = bb.getCenter(new THREE.Vector3());
    u.uSweep.value = bb.min.y - 0.03; g.add(pts);
    let clip = null;
    if (solidMode) { // the solid is clipped away below the laser line, so the piece turns into the point cloud as it is scanned
      this.renderer.localClippingEnabled = true; clip = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
      ex.userData.model.traverse((o) => { if (o.isMesh && o.material) { o.material.clippingPlanes = [clip]; o.material.clipShadows = true; o.material.needsUpdate = true; } });
      ex.userData.scanning = true;
    }
    const cyan = (o) => new THREE.LineBasicMaterial({ color: 0x7fe9ff, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false });
    const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(sz.x + 0.12, sz.y + 0.08, sz.z + 0.12)), cyan(0.22)); box.position.copy(c); g.add(box);
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(sz.x + 0.3, sz.z + 0.3), new THREE.MeshBasicMaterial({ color: 0x7fe9ff, transparent: true, opacity: 0.13, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
    plane.rotation.x = -Math.PI / 2; plane.position.set(c.x, u.uSweep.value, c.z);
    const rim = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(sz.x + 0.3, sz.z + 0.3)), cyan(0.9)); plane.add(rim); g.add(plane);
    this.scene.add(g);
    if (ex.userData.pts) ex.userData.pts.visible = false;
    const dur = 1800 + sz.y * 900;
    ex.userData.scanBase = { ...this.stateOf(id) }; u.uMould.value = 0; u.uFade.value = 0; // later ageing (e.g. from your mood) tints the cloud on top of what was scanned
    this.scans.set(id, { g, pts, plane, box, ex, clip, solidMode, y0: bb.min.y - 0.03, y1: bb.max.y + 0.05, t0: performance.now(), dur, done: false, count: pts.geometry.attributes.position.count });
    while (this.scans.size > 8) this.dropScan(this.scans.keys().next().value); // 只保留最近 8 次扫描
  }
  dropScan(id) {
    const s = this.scans?.get(id); if (!s) return; this.scene.remove(s.g);
    s.g.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    if (s.clip) s.ex.userData.model.traverse((o) => { if (o.isMesh && o.material && o.material.clippingPlanes) { o.material.clippingPlanes = null; o.material.needsUpdate = true; } });
    s.ex.userData.scanning = false;
    if (s.ex.userData.pts) s.ex.userData.pts.visible = true; s.ex.userData.scanOnly = false; this.scans.delete(id); this.onScanDropped?.(id);
  }
  clearScans() { if (this.scans) for (const id of [...this.scans.keys()]) this.dropScan(id); }
  updateScans() {
    if (!this.scans) return;
    for (const [id, s] of this.scans) {
      const k = Math.min(1, (performance.now() - s.t0) / s.dur); const e = 1 - Math.pow(1 - k, 2);
      const y = s.y0 + (s.y1 - s.y0) * e; s.pts.material.uniforms.uSweep.value = k < 1 ? y : 99; s.pts.visible = !(s.ex.userData.hideScanPts); s.plane.position.y = y;
      s.plane.visible = k < 1; s.box.material.opacity = k < 1 ? 0.35 : 0.14;
      if (s.clip) { s.ex.updateMatrixWorld(true); s.clip.constant = -(s.ex.matrixWorld.elements[13] + (k < 1 ? y : s.y1 + 5)); }
      if (k >= 1 && !s.done) { s.done = true; if (s.clip) { s.ex.userData.scanOnly = true; s.ex.userData.model.traverse((o) => { if (o.isMesh && o.material) { o.material.clippingPlanes = null; o.material.needsUpdate = true; } }); } this.onScanDone?.(id, s.count); }
      if (!s.done) this.onScanProgress?.(id, k, Math.round(s.count * k));
    }
  }
  exportScanPLY(id) { const s = this.scans?.get(id); if (!s) return this.exportPLYBinary(id); const ex = s.ex; ex.updateMatrixWorld(true); const m = new THREE.Matrix4().makeTranslation(-ex.position.x, -ex.position.y, -ex.position.z).multiply(ex.matrixWorld); return toPLYBinary([[s.pts, m]]); }
  // binary PLY for Blender: one piece (centred on its own spot) …
  exportPLYBinary(id) { const ex = this.exhibits.get(id); const pts = this.buildParticles(ex); ex.updateMatrixWorld(true); const m = new THREE.Matrix4().makeTranslation(-ex.position.x, -ex.position.y, -ex.position.z).multiply(ex.matrixWorld); return toPLYBinary([[pts, m]]); }
  // … or the whole glasshouse: structure + every piece, in place
  exportScenePLY() {
    if (!this.scanCloud) this.setScan(this.scanOn || false), this.scanCloud = this.scanCloud || buildScanCloud(this.archObjs.filter((o) => o !== this.lawn && o !== this.heat && !(this.treeMeshes || []).includes(o)), this.scene, 75), this.scene.add(this.scanCloud), this.scanCloud.visible = PSH.uScan.value > 0.01;
    const parts = [[this.scanCloud, null]];
    for (const id of this.exhibits.keys()) { const ex = this.exhibits.get(id); const pts = this.buildParticles(ex); ex.updateMatrixWorld(true); parts.push([pts, ex.matrixWorld.clone()]); }
    return toPLYBinary(parts);
  }
  exportPLY(id) { const ex = this.exhibits.get(id); const pts = this.buildParticles(ex); ex.updateMatrixWorld(true); const m = new THREE.Matrix4().makeTranslation(-ex.position.x, -ex.position.y, -ex.position.z).multiply(ex.matrixWorld); return toPLY(pts, m); }
  // ---------- mouse navigation ----------
  walk(d) { const f = new THREE.Vector3(); this.camera.getWorldDirection(f); f.y = 0; if (f.lengthSq() < 1e-6) f.set(0, 0, -1); f.normalize().multiplyScalar(d); this.controls.target.add(f); this.camera.position.add(f); this.tween = null; }
  dolly(k) { this.tween = null; const off = this.camera.position.clone().sub(this.controls.target); const len = THREE.MathUtils.clamp(off.length() * k, this.controls.minDistance, this.controls.maxDistance); this.camera.position.copy(this.controls.target).add(off.setLength(len)); }
  // 原地转头：镜头位置不动，只转动视线方向（靠近玻璃墙也不会被墙“卡住”）
  look(dx, dy) {
    const c = this.controls, cam = this.camera; const off = c.target.clone().sub(cam.position);
    const sph = new THREE.Spherical().setFromVector3(off); sph.radius = Math.max(1.5, Math.min(sph.radius, 12));
    sph.theta -= dx * 0.0042; sph.phi = THREE.MathUtils.clamp(sph.phi + dy * 0.0036, 0.25, Math.PI - 0.2);
    off.setFromSpherical(sph); c.target.copy(cam.position).add(off); this.tween = null;
  }
  flyToPoint(p) {
    if (this.overview) this.onLand?.();
    this.bayDestination = null;
    const f = new THREE.Vector3(0, 0, -1); const tgt = new THREE.Vector3(p.x, 1.1, p.z); const cam = tgt.clone().add(new THREE.Vector3(0, 0.9, 4.2));
    if (this.overview) this.setOverview(false, true);
    this.tween = { t0: performance.now(), dur: 1300, fromT: this.controls.target.clone(), fromC: this.camera.position.clone(), toT: tgt, toC: cam }; void f;
  }
  setOverview(on, keepTween) {
    if (on) this.bayDestination = null;
    this.overview = on; this.controls.maxDistance = on ? 420 : 24; this.controls.maxPolarAngle = on ? Math.PI * 0.49 : Math.PI;
    this.controls.enableRotate = on;
    this.onOverview?.(on);
    if (!this.scanOn) this.setAtmosphere(this.atmo);
    if (keepTween) return;
    const B = this.bounds, cx = -11, cz = 2; const tgt = on ? new THREE.Vector3(cx, 0, cz) : new THREE.Vector3(...this.hallViews[this.hallAt(this.controls.target.z, this.controls.target.x)].tgt);
    const cam = on ? new THREE.Vector3(cx + 55, 85, cz + 70) : new THREE.Vector3(...this.hallViews[this.hallAt(this.controls.target.z, this.controls.target.x)].cam); void B;
    this.tween = { t0: performance.now(), dur: 1800, fromT: this.controls.target.clone(), fromC: this.camera.position.clone(), toT: tgt, toC: cam };
    this.updatePlaques();
  }
  updatePlaques() {
    const cam = this.camera.position;
    for (const ex of this.exhibits.values()) {
      const d = ex.position.distanceTo(cam); const pq = ex.userData.plaque;
      if (d < 9 && !pq.material.map) { pq.material.map = plaqueTexture(ex.userData.item); pq.material.needsUpdate = true; pq.visible = true; }
      else if (d > 16 && pq.material.map) { pq.material.map.dispose(); pq.material.map = null; pq.material.needsUpdate = true; pq.visible = false; }
      ex.visible = d < (this.overview || this.scanOn ? 9999 : 110) || ex === this.held;
    }
    let pb = this.scanOn ? 14 : 4; const want = this.scanOn ? 9999 : 34;
    for (const ex of [...this.exhibits.values()].filter((x) => !x.userData.pts).sort((a, b) => a.position.distanceTo(cam) - b.position.distanceTo(cam))) {
      if (ex.position.distanceTo(cam) > want || pb-- <= 0) break; this.buildParticles(ex);
    }
    { let rb = this.scanOn ? 3 : 0; // re-sample point clouds whose piece has changed shape (new growth) since they were made
      for (const ex of [...this.exhibits.values()].filter((x) => x.userData.pts && x.userData.ptsStale && x !== this.held).sort((a, b) => a.position.distanceTo(cam) - b.position.distanceTo(cam))) { if (rb-- <= 0) break; this.buildParticles(ex); } }
    if (this.scans) { const now = performance.now(); for (const [id] of this.scans) { const ex = this.exhibits.get(id); if (ex?.userData.scanStale && now - (ex.userData.scanResT || 0) > (this.scanOn ? 250 : 700)) { ex.userData.scanResT = now; if (this.resampleScan(id)) ex.userData.scanStale = false; break; } } }
    let budget = 3;
    for (const ex of [...this.exhibits.values()].filter((x) => x.userData.growthDirty && x !== this.held).sort((a, b) => a.position.distanceTo(cam) - b.position.distanceTo(cam))) {
      if (ex.position.distanceTo(cam) > 26 || budget-- <= 0) break; this.rebuildGrowth(ex);
    }
  }

  // ---------- 交互 ----------
  ndc(x, y) { const r = this.renderer.domElement.getBoundingClientRect(); return new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1); }
  pick(x, y, skip = null) { // skip：忽略这件展品（手势刚放下的那件）
    const rc = new THREE.Raycaster(); rc.setFromCamera(this.ndc(x, y), this.camera);
    const hits = rc.intersectObjects(this.pickables.filter((m) => { const ex = this.exhibits.get(m.userData.exhibitId); return ex && ex.visible && ex !== this.held && m.userData.exhibitId !== skip; }), false);
    return hits.length ? hits[0].object.userData.exhibitId : null;
  }
  floorAt(x, y) {
    const rc = new THREE.Raycaster(); rc.setFromCamera(this.ndc(x, y), this.camera);
    const p = new THREE.Vector3(); return rc.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), p) ? p : null;
  }
  select(id) {
    this.selected = id ? this.exhibits.get(id) || null : null;
    this.onSelect(id ? this.items.find((i) => i.id === id) : null);
  }
  grab(id) { const ex = this.exhibits.get(id); if (!ex) return false; this.dropScan(id); this.select(id); this.held = ex; this.buildParticles(ex); this.lastHeldPos.copy(ex.position); ex.userData.grabRot = ex.rotation.y; ex.userData.target = ex.position.clone(); return true; }
  moveHeldTo(p) { if (!this.held || !p) return; const B = this.bounds; this.held.userData.target = new THREE.Vector3(Math.max(B.x0 + 1, Math.min(B.x1 - 1, p.x)), 0, Math.max(B.z0 + 1, Math.min(B.z1 - 1, p.z))); }
  rotateHeld(a) { if (this.held) this.held.rotation.y = a; }
  displayPosition(ex, requested, rotation) {
    const id = ex.userData.item.id, slot = this.slot[id];
    const obstacles = this.displayObstacles.slice();
    for (const item of this.items) {
      if (item.id === id) continue;
      const other = this.exhibits.get(item.id), p = this.placement(item.id);
      const size = other?.userData.displaySize || {x: 2.5, z: 2.5};
      obstacles.push(displayBounds(p.x, p.z, p.rot || 0, size, this.slot[item.id]));
    }
    // Keep the requested point where possible; snap a short distance when the base hits something.
    for (let ring = 0; ring <= 16; ring++) {
      const radius = ring * 0.25, count = Math.max(1, Math.ceil(radius * 2 * Math.PI / 0.35));
      for (let i = 0; i < count; i++) {
        const angle = i * 2 * Math.PI / count;
        const x = +(requested.x + radius*Math.cos(angle)).toFixed(3);
        const z = +(requested.z + radius*Math.sin(angle)).toFixed(3);
        const box = displayBounds(x, z, rotation, ex.userData.displaySize, slot);
        if (validExhibitSite(box, ex.userData.displayHeight) && !obstacles.some(o => planOverlap(box, o, 0.30))) return {x, z};
      }
    }
    return null;
  }
  place() {
    if (!this.held) return null;
    const ex = this.held;
    const t = this.displayPosition(ex, ex.userData.target || ex.position, ex.rotation.y);
    if (!t) { this.cancelHold(); return null; }
    ex.position.set(t.x, exhibitFloor(t.x, t.z), t.z); this.held = null; if (ex.userData.pts) ex.userData.pts.material.uniforms.uRot.value = ex.rotation.y;
    const id = ex.userData.item.id; this.layout[id] = { x: +ex.position.x.toFixed(3), z: +ex.position.z.toFixed(3), rot: +ex.rotation.y.toFixed(3), site: 'brion' };
    this.burst(ex.position); this.onPlace(id, this.layout[id]); return id;
  }
  cancelHold() { if (!this.held) return; const p = this.placement(this.held.userData.item.id); this.held.position.set(p.x, exhibitFloor(p.x, p.z), p.z); this.held.rotation.y = p.rot || 0; this.held = null; }
  resetPosition(id) {
    const ex = this.exhibits.get(id), home = this.slot[id];
    if (!ex) return false;
    const p = this.displayPosition(ex, home, home.rot);
    if (!p) return false;
    if (Math.hypot(p.x - home.x, p.z - home.z) < 0.001) delete this.layout[id];
    else this.layout[id] = {...p, rot: home.rot, site: 'brion'};
    ex.position.set(p.x, exhibitFloor(p.x, p.z), p.z);
    ex.rotation.y = home.rot;
    return true;
  }
  burst(pos) { // 放下时地面一圈金色涟漪
    const m = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.26, 64), new THREE.MeshBasicMaterial({ color: 0xe0b060, transparent: true, opacity: 0.9, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(pos.x, 0.02, pos.z); this.scene.add(m); const t0 = performance.now();
    const step = () => { const k = (performance.now() - t0) / 900; if (k >= 1) { this.scene.remove(m); m.geometry.dispose(); return; } m.scale.setScalar(1 + k * 8); m.material.opacity = 0.9 * (1 - k); requestAnimationFrame(step); }; step();
  }
  // shift the picture so the point the camera looks at sits in the middle of the free area between the panels (null = no shift)
  /* see-through foliage: while a piece is in focus, leaves between the camera and the piece open a soft hole */
  seeThrough() {
    if (!this._seeU) {
      this._seeU = { uSeeOn: { value: 0 }, uSeeA: { value: new THREE.Vector3() }, uSeeB: { value: new THREE.Vector3() }, uSeeR: { value: 1.2 } };
      const U = this._seeU, done = new Set();
      for (const m of this.treeMeshes || []) {
        const mat = m.material; if (!mat || done.has(mat) || mat.isShaderMaterial || mat.isRawShaderMaterial) continue; done.add(mat);
        const prev = mat.onBeforeCompile, prevKey = mat.customProgramCacheKey;
        mat.onBeforeCompile = (sh, r) => {
          prev && prev.call(mat, sh, r); Object.assign(sh.uniforms, U);
          if (!sh.vertexShader.includes('#include project_vertex')) return;
          sh.vertexShader = 'varying vec3 vSeeW;\n' + sh.vertexShader.replace('#include project_vertex', `vec4 seeW = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  seeW = instanceMatrix * seeW;
#endif
  vSeeW = (modelMatrix * seeW).xyz;
#include project_vertex`);
          sh.fragmentShader = 'varying vec3 vSeeW; uniform float uSeeOn, uSeeR; uniform vec3 uSeeA, uSeeB;\n' + sh.fragmentShader.replace('void main() {', `void main() {
  if (uSeeOn > 0.5) { vec3 ab = uSeeB - uSeeA; float u = clamp(dot(vSeeW - uSeeA, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
    if (u < 0.985) { float d = length(vSeeW - (uSeeA + ab * u)), R = uSeeR * mix(0.8, 1.0, u);
      float n = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453);
      if (d < R * (0.7 + 0.3 * n)) discard; } }`);
        };
        mat.customProgramCacheKey = () => (prevKey ? prevKey.call(mat) : '') + '|see1';
        mat.needsUpdate = true;
      }
      const tick = () => {
        const force = this._seeForce, on = !!force || !!(this.selected && document.body.classList.contains('cardOpen'));
        U.uSeeOn.value = on ? 1 : 0;
        if (on) { U.uSeeA.value.copy(this.camera.position); U.uSeeB.value.copy(force || this.controls.target); U.uSeeR.value = force ? 1.3 : (this._seeR || 1.2); } /* _seeForce: a walk-through can keep leaves out of its line of sight */
        requestAnimationFrame(tick);
      };
      tick();
    }
  }
  setSafe(S) { const key = S ? `${S.l|0},${S.r|0},${S.t|0},${S.b|0}` : ''; if (key === this._safeKey) return; this._safeKey = key;
    const W = this.renderer.domElement.clientWidth, H = this.renderer.domElement.clientHeight;
    if (S && W && H) this.camera.setViewOffset(W, H, W / 2 - (S.l + S.r) / 2, H / 2 - (S.t + S.b) / 2, W, H); else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix(); }
  flyTo(id) {
    if (this.overview) this.setOverview(false, true);
    this.bayDestination = null;
    const it = this.items.find((i) => i.id === id); if (!this.exhibits.get(id)) this.buildExhibit(id);
    const ex = this.exhibits.get(id);
    // frame the whole piece inside the part of the screen the panels leave free (this.safeGuess, kept by mainline.js), so it stays whole as you turn round it
    const box = new THREE.Box3().setFromObject(ex.userData.model || ex), sph = box.getBoundingSphere(new THREE.Sphere()), tgt = sph.center.clone();
    const W = this.renderer.domElement.clientWidth || innerWidth, H = this.renderer.domElement.clientHeight || innerHeight, S = this.safeGuess || { l: 0, r: W, t: 0, b: H };
    const tv = Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2), half = Math.min(Math.atan(tv * (S.b - S.t) / H), Math.atan(tv * this.camera.aspect * (S.r - S.l) / W));
    const dist = Math.max(1.6, (sph.radius * 1.12) / Math.sin(half)), el = 0.32; // from in front, a little to one side and above
    const at = (a) => tgt.clone().add(new THREE.Vector3(Math.sin(a) * Math.cos(el) * dist, Math.sin(el) * dist, Math.cos(a) * Math.cos(el) * dist));
    // turn round the piece until nothing (a tree, a wall, another piece) stands between the camera and it
    const rc = new THREE.Raycaster(), mine = (o) => { for (let q = o; q; q = q.parent) if (q === ex) return true; return false; };
    this.seeThrough(); this._seeR = Math.max(1.4, sph.radius * 2.4); rc.camera = this.camera; const trees = [...(this.brionTrees || []), ...(this.extraTrees || [])];
    const treeIn = (c) => trees.some((T) => { const ax = c.x, az = c.z, bx = tgt.x, bz = tgt.z, dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz || 1; const u = Math.max(0, Math.min(1, ((T.x - ax) * dx + (T.z - az) * dz) / L)); if (u > 0.97) return false; const px = ax + dx * u - T.x, pz = az + dz * u - T.z; return Math.hypot(px, pz) < (T.r || 1.5) * 0.85 + 0.25; });
    const blocked = (c) => { if (treeIn(c)) return true; rc.set(c, tgt.clone().sub(c).normalize()); rc.far = c.distanceTo(tgt) - sph.radius * 0.6; let hits = []; try { hits = rc.intersectObjects(this.scene.children, true); } catch (e) { return false; } return hits.some((h) => h.object.visible && h.object.isMesh && !h.object.isSprite && !mine(h.object) && !(h.object.material?.transparent && (h.object.material.opacity ?? 1) < 0.5)); };
    let cam = at(ex.rotation.y + 0.5); for (const k of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) { const c = at(ex.rotation.y + 0.5 + k * 0.45); if (!blocked(c)) { cam = c; break; } }
    this.tween = { t0: performance.now(), dur: 1400, fromT: this.controls.target.clone(), fromC: this.camera.position.clone(), toT: tgt, toC: cam };
    this.select(it.id);
  }
  goHall(h) { const v = this.hallViews[h]; this.bayDestination = h; if (this.overview) this.setOverview(false, true); this.tween = { t0: performance.now(), dur: 2200, fromT: this.controls.target.clone(), fromC: this.camera.position.clone(), toT: new THREE.Vector3(...v.tgt), toC: new THREE.Vector3(...v.cam) }; }
  setQuality(q) { this.quality = q; this.sun.castShadow = q === 'high'; this.renderer.setPixelRatio(q === 'high' ? Math.min(devicePixelRatio, 2) : 1); if (this.composer) { this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.composer.setSize(this.container.clientWidth, this.container.clientHeight); } }

  resize() { const w = this.container.clientWidth, h = this.container.clientHeight; if (!w || !h) return; this._safeKey = null; if (this.camera.view?.enabled) this.camera.clearViewOffset(); this.renderer.setSize(w, h); if (this.composer) { this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.composer.setSize(w, h); } this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); this.updatePointSize(); }
  updatePointSize() { const h = this.renderer.domElement.height; PSH.uSize.value = 0.011 * h / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2))); }

  frame() {
    const dt = Math.min(0.05, this.clock.getDelta()); const t = this.clock.elapsedTime;
    // 逐步建造展品：先造离镜头近的
    if (this.queue.length) {
      const cam = this.camera.position; const start = performance.now();
      this.queue.sort((a, b) => { const pa = this.placement(a), pb = this.placement(b); return Math.hypot(pa.x - cam.x, pa.z - cam.z) - Math.hypot(pb.x - cam.x, pb.z - cam.z); });
      while (this.queue.length && performance.now() - start < 45) { const id = this.queue.shift(); if (!this.exhibits.has(id)) this.buildExhibit(id); }
      this.onProgress(this.exhibits.size, this.items.length);
    }
    // 键盘行走
    const k = this.keys, c = this.controls; const fly = PSH.uScan.value > 0.5 && !this.held; // 点云模式：自由飞行
    const sp = (fly ? (k.shift ? 18 : 7) : (k.shift ? 9 : 4)) * dt;
    const f = new THREE.Vector3(); this.camera.getWorldDirection(f); if (!fly) f.y = 0; f.normalize(); if (fly && Math.abs(f.y) > 0.98) f.set(0, Math.sign(f.y), 0); const rgt = new THREE.Vector3(-f.z, 0, f.x); if (rgt.lengthSq() < 1e-6) rgt.set(1, 0, 0); rgt.normalize();
    const mv = new THREE.Vector3(); if (k.w || k.arrowup) mv.add(f); if (k.s || k.arrowdown) mv.sub(f); if (k.d || k.arrowright) mv.add(rgt); if (k.a || k.arrowleft) mv.sub(rgt);
    if (mv.lengthSq()) { mv.normalize().multiplyScalar(sp); c.target.add(mv); this.camera.position.add(mv); this.tween = null; }
    if (this.held) { if (k.q) this.held.rotation.y += dt * 2; if (k.e) this.held.rotation.y -= dt * 2; }
    else if (k.q !== k.e && (k.q || k.e)) { // Q 上升 / E 下降：镜头和注视点一起平移，视线方向不变
      const cy = this.camera.position.y;
      const speed = this.overview ? 18 : fly ? 5 : Math.max(2, Math.min(18, cy * 0.7));
      const want = (k.q ? 1 : -1) * speed * (k.shift ? 3 : 1) * dt;
      const dy = Math.max(fly ? 0.2 : 0.4, Math.min(fly ? 60 : 180, cy + want)) - cy;
      if (dy) {
        const eye = this.camera.position;
        const aboveTarget = cy - c.target.y;
        if (this.overview && aboveTarget > 1 && aboveTarget + dy > 1) {
          // Keep the garden under the same point on screen as the visitor rises.
          const amount = dy / aboveTarget;
          eye.x += (eye.x - c.target.x) * amount;
          eye.z += (eye.z - c.target.z) * amount;
        } else c.target.y += dy;
        eye.y += dy;
        this.tween = null;
      }
    }
    if (this.tween) {
      const tw = this.tween; let u = Math.min(1, (performance.now() - tw.t0) / tw.dur); const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      c.target.lerpVectors(tw.fromT, tw.toT, e); this.camera.position.lerpVectors(tw.fromC, tw.toC, e); if (u >= 1) this.tween = null;
    }
    // 限制在博物馆内
    const B = this.bounds, mg = fly ? 40 : 0; const cp = this.camera.position; if (!this.overview && !this.tween) { cp.x = Math.max(B.x0 - mg, Math.min(B.x1 + mg, cp.x)); cp.y = Math.max(fly ? 0.2 : 0.4, Math.min(fly ? 60 : 180, cp.y)); cp.z = Math.max(B.z0 - mg, Math.min(B.z1 + mg, cp.z)); /* 注视点不再夹在墙内：转头看向玻璃墙时视线方向保持不变 */ }
    c.update();
    if (!this.scanOn && this.groundFog) {
      const lift = Math.max(0, this.camera.position.y - 5);
      this.scene.fog.near = this.groundFog.near + lift * 0.82;
      this.scene.fog.far = this.groundFog.far + lift * 1.65;
    }
    this.sky.position.copy(this.camera.position);
    // 手里拿着的展品：平滑跟随 + 轻轻浮起
    if (this.held) { const tg = this.held.userData.target; if (tg) { this.held.position.x += (tg.x - this.held.position.x) * Math.min(1, dt * 10); this.held.position.z += (tg.z - this.held.position.z) * Math.min(1, dt * 10); } this.held.position.y = 0.18 + Math.sin(t * 3) * 0.04; }
    // particles: time, carrying, scan view
    PSH.uTime.value = t;
    if (this.held) { const ex = this.held; const v = ex.position.clone().sub(this.lastHeldPos).divideScalar(Math.max(dt, 1e-3)); v.y = 0; v.applyAxisAngle(new THREE.Vector3(0, 1, 0), -ex.rotation.y); this.lastHeldPos.copy(ex.position); if (ex.userData.pts) { const u = ex.userData.pts.material.uniforms; u.uVel.value.lerp(v.clampLength(0, 3), Math.min(1, dt * 6)); u.uRot.value = ex.rotation.y; u.uFloor.value = 0.012 - ex.position.y; } }
    for (const ex of this.exhibits.values()) {
      const pts = ex.userData.pts; if (!pts) continue; const u = pts.material.uniforms;
      const goal = ex === this.held ? 1 : 0; if (u.uCarry.value !== goal) { u.uCarry.value += (goal - u.uCarry.value) * Math.min(1, dt * (goal ? 5 : 3)); if (Math.abs(u.uCarry.value - goal) < 0.01) u.uCarry.value = goal; if (!goal) u.uFloor.value = 0.012; }
      const solid = u.uCarry.value < 0.35 && PSH.uScan.value < 0.5;
      ex.userData.model.visible = solid && !ex.userData.scanOnly; if (ex.userData.growth) ex.userData.growth.visible = solid && !ex.userData.scanning; if (ex.userData.mush) ex.userData.mush.visible = solid && !ex.userData.scanning;
      const furn = PSH.uScan.value < 0.5; for (const o of ex.children) if (o !== ex.userData.model && o !== pts && o !== ex.userData.growth && o !== ex.userData.mush && o !== ex.userData.jar) o.visible = furn && (o !== ex.userData.plaque || !!o.material.map);
    }
    const sGoal = this.scanOn ? 1 : 0; if (PSH.uScan.value !== sGoal) {
      PSH.uScan.value += (sGoal - PSH.uScan.value) * Math.min(1, dt * 2.5); if (Math.abs(PSH.uScan.value - sGoal) < 0.01) PSH.uScan.value = sGoal; this.scanT = PSH.uScan.value;
      const sc = PSH.uScan.value > 0.5; if (sc !== this._scanHidden) { this._scanHidden = sc; for (const o of this.archObjs) { if (sc) { o.userData.wasVisible = o.visible; o.visible = false; } else if (o.userData.wasVisible !== undefined) o.visible = o.userData.wasVisible; } }
      if (this.scanCloud) this.scanCloud.visible = PSH.uScan.value > 0.01;
      if (sc) { this.scene.fog.color.set(0x05070b); this.scene.fog.near = 45; this.scene.fog.far = 230; this.sky.visible = false; this.scene.background = new THREE.Color(0x05070b); this.dust.visible = false; this.ring.material.opacity = 0.35; } else if (sGoal === 0 && PSH.uScan.value === 0) { this.scene.background = null; this.sky.visible = true; this.dust.visible = true; this.ring.material.opacity = 0.8; this.setAtmosphere(this.atmo); }
    }
    this.updateScans(); this.updateNumbers(); this.applyMoodLive(); this.applyHandLive(); this.onTick?.(dt);
    // 选中光环
    const sel = this.held || this.selected; this.ring.visible = !!sel;
    if (sel) { this.ring.position.set(sel.position.x, 0.015, sel.position.z); const s = sel.userData.radius * (1.05 + Math.sin(t * 3) * 0.04); this.ring.scale.setScalar(s); this.ring.material.color.set(this.held ? 0xe07a4a : 0xd9a441); }
    // 阳光跟着镜头走，阴影只算近处
    const tp = c.target; const az = this.atmo.az ?? 0.4; this.sun.position.set(tp.x + Math.sin(az) * 12, 7 + 13 * Math.max(0.2, this.atmo.day ?? 1), tp.z - Math.cos(az) * 7 + 3); this.sun.target.position.set(tp.x, 0, tp.z - 4); this.sun.target.updateMatrixWorld();
    // 尘埃
    const p = this.dust.geometry.attributes.position; for (let i = 0; i < p.count; i++) { let y = p.getY(i) + dt * 0.05 * (0.5 + (i % 7) / 7); if (y > 7) y = 0; p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(t * 0.3 + i) * dt * 0.03); } p.needsUpdate = true;
    if ((this._pq = (this._pq || 0) + 1) % 15 === 0) this.updatePlaques();
    const destination = this.bayDestination && this.hallViews[this.bayDestination].cam;
    if (destination && !this.tween && Math.hypot(cp.x - destination[0], cp.z - destination[2]) > 2) this.bayDestination = null;
    this.hall = this.bayDestination || this.hallAt(cp.z);
    // 雨雪在窗上流动、雷雨的闪电
    animateBrion(this, dt, t);
    if (this.atmo.kind === 'thunder' && Math.random() < dt * 0.12) this.flash = 1;
    if (this.flash > 0.01) { this.flash *= 0.86; this.hemi.intensity = this.hemiBase + this.flash * 3; this.skyU.top.value.offsetHSL(0, 0, this.flash * 0.04); } else if (this.flash) { this.flash = 0; this.setAtmosphere(this.atmo); }
    // 拿着展品时显示暴露热力图
    const ho = this.held || this.showHeat ? 0.85 : 0; this.heat.material.opacity += (ho - this.heat.material.opacity) * Math.min(1, dt * 5); this.heat.visible = this.heat.material.opacity > 0.01;
    if (!this.composer) { // soft glow on lamps, string lights and the point cloud
      this.composer = new EffectComposer(this.renderer); this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(this.renderer.domElement.width, this.renderer.domElement.height), 0.12, 0.5, 3.2); this.composer.addPass(this.bloom); this.composer.addPass(new OutputPass());
      if (this.atmo) brionAtmosphere(this, this.atmo);
    }
    if (this.quality === 'high') { if (this.scanOn) { this.bloom.strength = 0.16; this.bloom.threshold = 1.1; this.bloom.radius = 0.3; } this.composer.render(); } else this.renderer.render(this.scene, this.camera);
  }
}
