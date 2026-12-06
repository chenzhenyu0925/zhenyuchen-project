// 伦敦维多利亚式玻璃温室（参考 Kew 棕榈温室）：白色铸铁肋拱 + 玻璃筒拱 + 屋脊天窗 + 中央高起的穹顶与回廊、螺旋楼梯，
// Minton 地砖、伦敦黄砖墙基 + 波特兰石压顶，山墙上的钟，门外的红色电话亭、邮筒、黑色路灯，远处的伦敦天际线
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Planter, flowerShrub, grassTuft, trailingStrand, ivy, lily, outsideTree, silverBirch, weepingWillow, britishFern, hydrangea, foxglove, lavender, boxBall, MATS, FLORA } from './flora.js';

export const HALL_W = 28;
const HW = HALL_W / 2, WALL_TOP = 4.2, ARC_H = 7.2, BASE_H = 0.9;
const BED_IN = 11.3; // 种植床内沿（展品最外一列在 ±10.2）

function canvasTexture(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const rnd = (() => { let s = 20260601; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
export const roofY = (x) => { const ax = Math.abs(x); return ax >= HW ? WALL_TOP : WALL_TOP + ARC_H * Math.sin(Math.acos(ax / HW)); };

// 截面轮廓：右墙脚 → 右墙 → 拱 → 左墙 → 左墙脚
function profile(seg = 40, withWalls = true) {
  const p = [];
  if (withWalls) p.push(new THREE.Vector2(HW, BASE_H));
  for (let i = 0; i <= seg; i++) { const a = (i / seg) * Math.PI; p.push(new THREE.Vector2(HW * Math.cos(a), WALL_TOP + ARC_H * Math.sin(a))); }
  if (withWalls) p.push(new THREE.Vector2(-HW, BASE_H));
  return p;
}
// 把轮廓沿 z 拉伸成一张曲面（uv：u 沿 z、v 沿轮廓，方便雨痕顺着坡往下流）
function sweep(points, z0, z1, uScale = 3, vScale = 3) {
  const pos = [], uv = [], idx = []; let s = 0; const L = [0];
  for (let i = 1; i < points.length; i++) { s += points[i].distanceTo(points[i - 1]); L.push(s); }
  points.forEach((p, i) => { for (const z of [z0, z1]) { pos.push(p.x, p.y, z); uv.push(z / uScale, L[i] / vScale); } });
  for (let i = 0; i < points.length - 1; i++) { const a = i * 2, b = a + 1, c = a + 2, d = a + 3; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
function clean(g) { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'uv'].includes(k)) n.deleteAttribute(k); if (!n.attributes.uv) n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); return n; }
function place(g, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) { const o = new THREE.Object3D(); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.scale.setScalar(s); o.updateMatrix(); const c = clean(g.clone()); c.applyMatrix4(o.matrix); return c; }
function merged(list, mat, shadow = true) { const m = new THREE.Mesh(mergeGeometries(list, false), mat); m.castShadow = shadow; m.receiveShadow = true; return m; }

function tiles() { // 维多利亚彩釉地砖
  const t = canvasTexture(512, 512, (g, w) => {
    const n = 8, s = w / n; const C = { t: '#4e2620', c: '#2a2624', o: '#c4b08a', g: '#8a5a2c' }; // 维多利亚 Minton 彩釉地砖：牛血红、炭黑，奶油色和赭石色的菱形花心（够深，展台和家具依然跳得出来）
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const x = i * s, y = j * s;
      g.fillStyle = (i + j) % 2 ? C.t : C.c; g.fillRect(x, y, s, s);
      if ((i + j) % 2 === 0 && (i % 2 === 0)) { g.fillStyle = (i * j) % 3 ? C.o : C.g; g.beginPath(); g.moveTo(x + s / 2, y + s * 0.25); g.lineTo(x + s * 0.75, y + s / 2); g.lineTo(x + s / 2, y + s * 0.75); g.lineTo(x + s * 0.25, y + s / 2); g.fill(); }
      g.strokeStyle = 'rgba(15,20,18,0.35)'; g.lineWidth = 1.2; g.strokeRect(x, y, s, s);
    }
    for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.06})`; g.fillRect(Math.random() * w, Math.random() * w, 2, 2); }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function brick() {
  const t = canvasTexture(256, 128, (g, w, h) => { g.fillStyle = '#8c7d64'; g.fillRect(0, 0, w, h); for (let r = 0; r < 8; r++) for (let c = -1; c < 5; c++) { g.fillStyle = ['#c2a468', '#b2945a', '#cdb077', '#a5874f', '#8f6c45'][(r * 3 + c + 5) % 5]; /* London yellow stock brick */ g.fillRect(c * 64 + (r % 2) * 32 + 2, r * 16 + 2, 60, 12); } });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function leafShape(len, wid) { const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(wid, len * 0.45, 0, len); s.quadraticCurveTo(-wid, len * 0.45, 0, 0); return s; }

// ---------- 植物 ----------
function palmGeos(x, z, H, seed, trunks, fronds) {
  const segs = 6; for (let i = 0; i < segs; i++) trunks.push(place(new THREE.CylinderGeometry(0.13 - i * 0.008, 0.16 - i * 0.008, H / segs, 9), x + Math.sin(seed + i * 0.4) * 0.05 * i, 0.3 + H / segs * (i + 0.5), z));
  const frond = new THREE.ShapeGeometry(leafShape(2.8, 0.45), 6); frond.rotateX(-Math.PI / 2); // 平放，沿 -z 方向伸出
  const fl = []; for (let k = 0; k < 9; k++) { const p = new THREE.ShapeGeometry(leafShape(0.9, 0.08), 2); p.rotateX(-Math.PI / 2); p.rotateY(Math.PI / 2); p.translate(0, 0, -0.4 - k * 0.25); fl.push(clean(p)); p.rotateY(0); const q = new THREE.ShapeGeometry(leafShape(0.9, 0.08), 2); q.rotateX(-Math.PI / 2); q.rotateY(-Math.PI / 2); q.translate(0, 0, -0.4 - k * 0.25); fl.push(clean(q)); }
  const pinnate = mergeGeometries(fl, false);
  for (let i = 0; i < 14; i++) {
    const g = pinnate.clone(); g.rotateX(-0.3 - (i % 3) * 0.25); // 下垂
    const a = i * 0.45 + seed; const o = new THREE.Object3D(); o.position.set(x, 0.3 + H, z); o.rotation.set(0, a, 0); o.updateMatrix(); g.applyMatrix4(o.matrix); fronds.push(g);
  }
}
function fernGeo() {
  const parts = []; const f = new THREE.ShapeGeometry(leafShape(0.9, 0.16), 5);
  for (let i = 0; i < 9; i++) { const g = clean(f.clone()); g.rotateX(-0.6 - (i % 2) * 0.35); g.rotateY((i / 9) * Math.PI * 2); parts.push(g); }
  return mergeGeometries(parts, false);
}
function bigLeafGeo() {
  const parts = []; for (let i = 0; i < 6; i++) { const stalk = clean(new THREE.CylinderGeometry(0.012, 0.016, 1.1, 5)); stalk.translate(0, 0.55, 0); stalk.rotateZ(0.35); stalk.rotateY(i * 1.05); parts.push(stalk); const l = clean(new THREE.ShapeGeometry(leafShape(0.8, 0.42), 6)); l.rotateX(-1.1); l.translate(0.38, 1.0, 0); l.rotateY(i * 1.05); parts.push(l); }
  return mergeGeometries(parts, false);
}

export function buildGlasshouse(m, HALLS) {
  const S = m.scene, L = m.length; const zEnd = -L;
  const iron = new THREE.MeshStandardMaterial({ color: 0xefebe2, roughness: 0.45, metalness: 0.25 });
  const glass = m.glassMat = new THREE.MeshStandardMaterial({ color: 0xdcefe9, transparent: true, opacity: 0.14, roughness: 0.06, metalness: 0.1, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.6 });
  const leafM = new THREE.MeshStandardMaterial({ color: 0x4f7a3a, roughness: 0.65, side: THREE.DoubleSide });
  const leafM2 = new THREE.MeshStandardMaterial({ color: 0x3f6a34, roughness: 0.55, side: THREE.DoubleSide });
  const trunkM = new THREE.MeshStandardMaterial({ color: 0x7a6650, roughness: 1 });
  const stone = new THREE.MeshStandardMaterial({ color: 0xd9d1c2, roughness: 0.8 });
  iron.userData.scanRole = 'structure'; glass.userData.scanRole = 'glass'; stone.userData.scanRole = 'stone'; // point-cloud colours
  m.features = [{ type: 'door', z: 0 }, { type: 'door', z: zEnd }];

  // 天空穹顶（颜色跟着天气走）
  const skyU = m.skyU = { top: { value: new THREE.Color(0x8fb4d9) }, bottom: { value: new THREE.Color(0xf3e3c8) } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(420, 32, 16), new THREE.ShaderMaterial({ uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(vP.y*1.6+0.1, 0.0, 1.0); gl_FragColor = vec4(mix(bottom, top, h), 1.0); }' }));
  sky.position.z = -L / 2; S.add(sky); m.sky = sky;
  // 外面的草地与树影
  const lawn = new THREE.Mesh(new THREE.PlaneGeometry(500, L + 500), new THREE.MeshStandardMaterial({ color: 0x7c8a58, roughness: 1 })); lawn.rotation.x = -Math.PI / 2; lawn.position.set(0, -0.02, -L / 2); lawn.receiveShadow = true; S.add(lawn); m.lawn = lawn;
  const flora = new Planter(); const trees = new Planter(); const treeKinds = [outsideTree(8), outsideTree(11), outsideTree(14)]; // 外面的树单独成组：实体模式保留，Scan view 不生成点云
  for (let z = 30; z > zEnd - 30; z -= 11) for (const s of [-1, 1]) { const x = s * (24 + rnd() * 26); trees.add(treeKinds[Math.floor(rnd() * 3)], x, 0, z + rnd() * 6, rnd() * 6, 0.8 + rnd() * 0.5); }
  m.treeMeshes = trees.build(S);

  // 地砖
  const ft = tiles(); ft.repeat.set(HALL_W / 2, (L + 2) / 2);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(HALL_W, L + 2), new THREE.MeshStandardMaterial({ map: ft, roughness: 0.55, metalness: 0.02 })); floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, -L / 2); floor.receiveShadow = true; S.add(floor); m.floor = floor;

  // 砖砌墙基
  const bt = brick(); bt.repeat.set((L + 2) / 2, 1);
  for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.45, BASE_H, L + 2), new THREE.MeshStandardMaterial({ map: bt, roughness: 0.9 })); b.position.set(s * (HW + 0.2), BASE_H / 2, -L / 2); b.receiveShadow = b.castShadow = true; S.add(b); }

  // 玻璃筒拱 + 屋脊天窗
  const prof = profile(48);
  S.add(new THREE.Mesh(sweep(prof, 1, zEnd - 1), glass));
  const lantern = [new THREE.Vector2(1.9, roofY(1.9) - 0.1), new THREE.Vector2(1.9, roofY(1.9) + 0.9)]; for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI; lantern.push(new THREE.Vector2(1.9 * Math.cos(a), roofY(1.9) + 0.9 + 0.8 * Math.sin(a))); } lantern.push(new THREE.Vector2(-1.9, roofY(1.9) + 0.9), new THREE.Vector2(-1.9, roofY(1.9) - 0.1));
  S.add(new THREE.Mesh(sweep(lantern, 1, zEnd - 1), glass));
  // 屋面上的雨痕 / 积雪层
  m.roofFx = new THREE.Mesh(sweep(profile(48, false), 1, zEnd - 1, 4, 4), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, fog: false }));
  m.roofFx.scale.set(0.995, 0.995, 1); m.roofFx.position.y = 0.02; m.roofFx.visible = false; m.roofFx.renderOrder = 3; S.add(m.roofFx);

  // 铸铁肋拱（每 2.4 m 一道）、檩条
  const ribs = [], thick = [];
  const ribPts = profile(40).map((p) => p);
  const lanPts = lantern;
  for (let z = 0; z >= zEnd; z -= 2.4) {
    const path = new THREE.CatmullRomCurve3(ribPts.map((p) => new THREE.Vector3(p.x, p.y, z)), false, 'catmullrom', 0.05);
    ribs.push(clean(new THREE.TubeGeometry(path, 70, 0.05, 5)));
    const lp = new THREE.CatmullRomCurve3(lanPts.map((p) => new THREE.Vector3(p.x, p.y, z)), false, 'catmullrom', 0.05); ribs.push(clean(new THREE.TubeGeometry(lp, 24, 0.035, 5)));
  }
  for (let i = 0; i <= 16; i++) { const a = (i / 16) * Math.PI; const x = HW * Math.cos(a), y = WALL_TOP + ARC_H * Math.sin(a); ribs.push(place(new THREE.CylinderGeometry(0.035, 0.035, L + 2, 5), x * 0.998, y, -L / 2, Math.PI / 2)); }
  for (const s of [-1, 1]) for (const y of [BASE_H + 0.05, 2.0, 3.1, WALL_TOP]) ribs.push(place(new THREE.CylinderGeometry(0.04, 0.04, L + 2, 5), s * HW, y, -L / 2, Math.PI / 2));
  // 展区分界处：加粗的双肋 + 圆环装饰 + 吊牌
  for (const [h, r] of Object.entries(m.hallRange)) {
    for (const dz of [-0.25, 0.25]) { const path = new THREE.CatmullRomCurve3(ribPts.map((p) => new THREE.Vector3(p.x * 0.995, p.y - 0.02, r.z0 + dz)), false, 'catmullrom', 0.05); thick.push(clean(new THREE.TubeGeometry(path, 80, 0.1, 6))); }
    for (const s of [-1, 1]) for (const [x, y, R] of [[s * (HW - 0.9), WALL_TOP + 0.6, 0.55], [s * (HW - 2.4), WALL_TOP + 2.6, 0.38]]) thick.push(place(new THREE.TorusGeometry(R, 0.04, 6, 28), x, y, r.z0));
    const H2 = HALLS[h];
    const tex = canvasTexture(1024, 300, (c, w2, h2) => { c.fillStyle = '#f2ece0'; c.fillRect(0, 0, w2, h2); c.strokeStyle = '#2f3b2c'; c.lineWidth = 10; c.strokeRect(14, 14, w2 - 28, h2 - 28); c.fillStyle = H2.accent; c.textAlign = 'center'; c.font = '600 30px "IBM Plex Mono", monospace'; c.fillText(`BAY ${h}`, w2 / 2, 70); c.font = 'italic 100px "Instrument Serif", Georgia, serif'; c.fillStyle = '#2a2420'; c.fillText(H2.title, w2 / 2, 178); c.font = '30px "IBM Plex Mono", monospace'; c.fillStyle = '#5a5047'; c.fillText(H2.sub, w2 / 2, 240); });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.52), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7, side: THREE.DoubleSide })); sign.position.set(0, 7.2, r.z0 - 0.02); S.add(sign);
    for (const sx of [-2.2, 2.2]) thick.push(place(new THREE.CylinderGeometry(0.012, 0.012, roofY(sx) - 7.95, 4), sx, (roofY(sx) + 7.95) / 2, r.z0));
  }
  S.add(merged(ribs, iron)); S.add(merged(thick, iron));

  // 两端山墙：玻璃 + 铁格
  for (const z of [0.6, zEnd - 0.6]) {
    const sh = new THREE.Shape(profile(48).map((p) => p)); sh.lineTo(HW, BASE_H);
    const gg = new THREE.ShapeGeometry(sh, 24); const gm = new THREE.Mesh(gg, glass); gm.position.z = z; S.add(gm);
    const bars = []; for (let x = -HW + 1.4; x < HW; x += 1.4) { const top = roofY(x); bars.push(place(new THREE.BoxGeometry(0.06, top - BASE_H, 0.06), x, (top + BASE_H) / 2, z)); }
    for (let y = 2; y < 11; y += 1.4) { const ax = y <= WALL_TOP ? HW : HW * Math.cos(Math.asin(Math.min(1, (y - WALL_TOP) / ARC_H))); bars.push(place(new THREE.BoxGeometry(ax * 2, 0.05, 0.05), 0, y, z)); }
    bars.push(place(new THREE.BoxGeometry(3.2, 3.4, 0.12), 0, 1.7 + 0.01, z)); // 门框
    S.add(merged(bars, iron));
    const door = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 3.2), new THREE.MeshStandardMaterial({ color: 0x2f3b2c, roughness: 0.6, transparent: true, opacity: 0.85 })); door.position.set(0, 1.6, z + (z > 0 ? -0.07 : 0.07)); if (z > 0) door.rotation.y = Math.PI; S.add(door);
  }

  // 种植床 + 植物
  const curb = [], soil = []; const fernM = [], bigM = [];
  for (const s of [-1, 1]) {
    curb.push(place(new THREE.BoxGeometry(0.18, 0.38, L - 1), s * BED_IN, 0.19, -L / 2));
    soil.push(place(new THREE.BoxGeometry(HW - BED_IN, 0.3, L - 1), s * (BED_IN + (HW - BED_IN) / 2), 0.15, -L / 2));
    for (let z = -1.2; z > zEnd + 1; z -= 0.85 + rnd() * 0.5) { const m4 = new THREE.Matrix4().compose(new THREE.Vector3(s * (BED_IN + 0.5 + rnd() * 1.9), 0.3, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rnd() * 6, 0)), new THREE.Vector3().setScalar(0.7 + rnd() * 0.7)); fernM.push(m4); }
    for (let z = -3; z > zEnd + 2; z -= 2.6 + rnd() * 2) { const m4 = new THREE.Matrix4().compose(new THREE.Vector3(s * (BED_IN + 0.9 + rnd() * 1.4), 0.3, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rnd() * 6, 0)), new THREE.Vector3().setScalar(0.9 + rnd() * 0.8)); bigM.push(m4); }
  }
  S.add(merged(curb, stone)); S.add(merged(soil, new THREE.MeshStandardMaterial({ color: 0x3d2f24, roughness: 1 }), false));
  // layered English-garden planting: grasses at the curb, British ferns and English roses in front,
  // hydrangeas / foxgloves / lavender / clipped box behind
  const fernG = britishFern(1), grassG = grassTuft(1);
  const shrubs = [flowerShrub(0xc22a3a), flowerShrub(0xf0b4c4), flowerShrub(0xf4efe2), flowerShrub(0xe39ab4)]; // English roses
  const backs = [hydrangea(0x7f9be0), hydrangea(0xd98bb8), hydrangea(0xa99be0), foxglove(0xb5508e), foxglove(0xe6d2e6), lavender(1), lavender(1.2), boxBall(1), boxBall(0.75)];
  for (const sd of [-1, 1]) {
    for (let z = -1.0; z > zEnd + 1; z -= 0.7 + rnd() * 0.5) flora.instance('grass', grassG, MATS.stiffMat, sd * (BED_IN + 0.2 + rnd() * 0.15), 0.3, z, rnd() * 6, 0.7 + rnd() * 0.6);
    for (let z = -1.4; z > zEnd + 1; z -= 1.5 + rnd() * 0.9) flora.instance('fern', fernG, MATS.leafMat, sd * (BED_IN + 0.6 + rnd() * 0.6), 0.3, z, rnd() * 6, 0.8 + rnd() * 0.5);
    for (let z = -2.2; z > zEnd + 1; z -= 4.5 + rnd() * 3) { const k = Math.floor(rnd() * shrubs.length); flora.add(shrubs[k], sd * (BED_IN + 0.9 + rnd() * 0.5), 0.3, z, rnd() * 6, 0.9 + rnd() * 0.5); }
    for (let z = -3; z > zEnd + 2; z -= 2.0 + rnd() * 1.6) { const x = sd * (BED_IN + 1.3 + rnd() * 1.1); flora.add(backs[Math.floor(rnd() * backs.length)], x, 0.3, z, rnd() * 6, 0.9 + rnd() * 0.5); }
  }
  void fernM; void bigM; void leafM2;
  // 白桦（种在床里，遮阴）—— 原来是棕榈
  const trunks = [], fronds = [];
  const palmKinds = [silverBirch(4.8), silverBirch(5.8), silverBirch(6.8)];
  let side = 1; for (let z = -5; z > zEnd + 3; z -= 7 + rnd() * 4) { const x = side * (BED_IN + 1.4); const k = Math.floor(rnd() * 3); flora.add(palmKinds[k], x, 0.3, z, rnd() * 6, 0.9 + rnd() * 0.2); m.features.push({ type: 'canopy', x, z, r: 3.6, k: 0.9 }); side = -side; if (rnd() < 0.4) side = -side; }

  // 每个展区中轴一座水池（带喷泉、睡莲），旁边两棵垂柳
  const rim = [], pads = [], ped = []; m.sprays = [];
  for (const [h, r] of Object.entries(m.hallRange)) {
    const z = (r.z0 + r.z1) / 2; m.features.push({ type: 'pond', x: 0, z, r: 1.5 });
    rim.push(place(new THREE.TorusGeometry(1.55, 0.13, 8, 48), 0, 0.3, z, Math.PI / 2)); rim.push(place(new THREE.CylinderGeometry(1.6, 1.65, 0.3, 48, 1, true), 0, 0.15, z));
    ped.push(place(new THREE.LatheGeometry([[0, 0], [0.2, 0], [0.12, 0.5], [0.1, 0.9], [0.45, 1.0], [0.48, 1.06], [0.0, 1.02]].map(([a, b]) => new THREE.Vector2(a, b)), 24), 0, 0.1, z));
    for (let i = 0; i < 11; i++) { const a = rnd() * 6.28, rr = 0.55 + rnd() * 0.8; flora.add(lily(i % 3 === 0), Math.cos(a) * rr, 0.258, z + Math.sin(a) * rr, rnd() * 6); }
    const water = new THREE.Mesh(new THREE.CircleGeometry(1.5, 48), new THREE.MeshStandardMaterial({ color: 0x2c4744, roughness: 0.04, metalness: 0.35, envMapIntensity: 2 })); water.rotation.x = -Math.PI / 2; water.position.set(0, 0.25, z); S.add(water);
    // 喷泉水花
    const N = 120, pos = new Float32Array(N * 3), ph = new Float32Array(N); for (let i = 0; i < N; i++) ph[i] = rnd();
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const spray = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xe8f4f6, size: 0.03, transparent: true, opacity: 0.8, depthWrite: false })); spray.position.set(0, 1.12, z); spray.userData.ph = ph; S.add(spray); m.sprays.push(spray);
    for (const sx of [-1.95, 1.95]) { const zz = z + (sx > 0 ? 1.4 : -1.4); const H = 3.6 + rnd(); flora.add(weepingWillow(H), sx, 0, zz, rnd() * 6); // 水池边的垂柳（原来是树蕨）
      m.features.push({ type: 'canopy', x: sx, z: zz, r: 2.4, k: 0.6 }); }
  }
  S.add(merged(rim, stone)); S.add(merged(ped, stone)); void pads;
  void trunks; void fronds; void trunkM; void leafM; void palmGeos; void fernGeo; void bigLeafGeo;

  // 长椅
  for (const [, r] of Object.entries(m.hallRange)) { const zc = (r.z0 + r.z1) / 2; for (const z of [r.z0 - 4.2, r.z1 + 3]) if (Math.abs(z - zc) > 4) m.bench(0, z); }

  // 吊篮（挂在肋拱上，垂下藤蔓）
  const baskets = [], vines = [], chains = [];
  for (let z = -3.6; z > zEnd + 2; z -= 7.2) for (const x of [-7.6, 7.6]) {
    const top = roofY(x); const y = 5.6 + rnd() * 0.6;
    chains.push(place(new THREE.CylinderGeometry(0.006, 0.006, top - y, 4), x, (top + y) / 2, z));
    baskets.push(place(new THREE.SphereGeometry(0.32, 12, 8, 0, 6.29, Math.PI / 2, Math.PI / 2), x, y, z));
    for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.28; flora.add({ leaf: [trailingStrand(0.6 + rnd() * 1.4)] }, x + Math.cos(a) * 0.3, y - 0.02, z + Math.sin(a) * 0.3, a); }
    flora.add(flowerShrub(rnd() < 0.5 ? 0xd8323c : 0x5a6fe0, 0.6), x, y - 0.12, z, rnd() * 6); // 英式吊篮：天竺葵 / 半边莲 + 垂下的常春藤
  }
  S.add(merged(baskets, new THREE.MeshStandardMaterial({ color: 0x6b5a3e, roughness: 1 }))); S.add(merged(chains, iron, false)); void vines;
  // ivy climbing every third wall column
  const ivyG = [ivy(3.4), ivy(2.6), ivy(3.9)]; let iv = 0; for (let z = -2.4; z > zEnd + 1; z -= 7.2) for (const sd of [-1, 1]) flora.add({ leaf: [ivyG[iv++ % 3]] }, sd * (HW - 0.06), 0.3, z, rnd() * 6);
  m.floraMeshes = flora.build(S); m.flora = FLORA;

  // 破了的玻璃：雨会从这里漏进来，地上有积水和青苔
  const leakDecal = canvasTexture(128, 128, (g) => { g.fillStyle = 'rgba(30,40,35,0.75)'; g.beginPath(); g.moveTo(20, 30); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.28; const rr = 30 + Math.random() * 30; g.lineTo(64 + Math.cos(a) * rr, 64 + Math.sin(a) * rr); } g.fill(); });
  const puddleM = new THREE.MeshStandardMaterial({ color: 0x4a4c44, roughness: 0.04, metalness: 0.3, transparent: true, opacity: 0.55, depthWrite: false });
  const mossM = new THREE.MeshStandardMaterial({ color: 0x4d6a2f, roughness: 1, transparent: true, opacity: 0.7, depthWrite: false });
  m.leaks = [];
  for (const [, r] of Object.entries(m.hallRange)) for (let k = 0; k < 2; k++) {
    const sx = (rnd() < 0.5 ? -1 : 1) * (4.6 + rnd() * 4.2); const z = r.z1 + 4 + rnd() * (r.z0 - r.z1 - 8);
    m.features.push({ type: 'leak', x: sx, z });
    const y = roofY(sx) - 0.05; const nrm = new THREE.Vector3(sx / HW / HW, (roofY(sx) - WALL_TOP) / ARC_H / ARC_H, 0).normalize();
    const hole = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.4), new THREE.MeshBasicMaterial({ map: leakDecal, transparent: true, depthWrite: false, side: THREE.DoubleSide })); hole.position.set(sx, y, z); hole.lookAt(hole.position.clone().add(nrm)); S.add(hole);
    const pud = new THREE.Mesh(new THREE.CircleGeometry(0.9, 32), puddleM); pud.rotation.x = -Math.PI / 2; pud.position.set(sx, 0.006, z); pud.scale.set(1, 0.7 + rnd() * 0.5, 1); S.add(pud);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.35, 32), mossM); ring.rotation.x = -Math.PI / 2; ring.position.set(sx, 0.005, z); S.add(ring);
    const N = 40, pos = new Float32Array(N * 3), ph = new Float32Array(N); for (let i = 0; i < N; i++) { ph[i] = rnd(); pos[i * 3] = (rnd() - 0.5) * 0.8; pos[i * 3 + 2] = (rnd() - 0.5) * 0.8; }
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const drip = new THREE.Points(dg, new THREE.PointsMaterial({ color: 0xd8e6ee, size: 0.04, transparent: true, opacity: 0.85, depthWrite: false })); drip.position.set(sx, 0, z); drip.userData = { ph, top: y }; drip.visible = false; S.add(drip); m.leaks.push(drip);
  }

  // 节日灯串：沿中殿两侧垂下的弧线，夜里亮起
  const bulbs = []; for (let z = 0; z > zEnd + 2.4; z -= 2.4) for (const x0 of [-4.8, 4.8]) for (let k = 1; k < 8; k++) { const t = k / 8; const y = roofY(x0) - 0.5 - Math.sin(t * Math.PI) * 0.9; bulbs.push(new THREE.Vector3(x0, y, z - t * 2.4)); }
  m.bulbMat = new THREE.MeshStandardMaterial({ color: 0xfff1d0, emissive: 0xffc46b, emissiveIntensity: 0.4 });
  const bulbsMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 8, 6), m.bulbMat, bulbs.length); bulbs.forEach((p, i) => bulbsMesh.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z))); S.add(bulbsMesh);

  // Victorian glass lanterns over the nave, plus one warm light per bay that comes up at dusk
  m.lampMat = new THREE.MeshStandardMaterial({ color: 0xfff4dc, emissive: 0xffc77a, emissiveIntensity: 0.6, roughness: 0.2, transparent: true, opacity: 0.92 });
  const brass = new THREE.MeshStandardMaterial({ color: 0xb08a4a, metalness: 0.85, roughness: 0.35 });
  const lampG = [], capG = [], chainG = [];
  for (let z = -3.6; z > zEnd + 2; z -= 7.2) for (const x of [-2.4, 2.4]) {
    const top = roofY(x); const y = 5.0;
    chainG.push(place(new THREE.CylinderGeometry(0.008, 0.008, top - y - 0.3, 4), x, (top + y + 0.3) / 2, z));
    const globe = new THREE.SphereGeometry(0.2, 20, 14); globe.scale(1, 1.15, 1); lampG.push(place(globe, x, y, z));
    capG.push(place(new THREE.CylinderGeometry(0.05, 0.13, 0.12, 14), x, y + 0.26, z)); capG.push(place(new THREE.TorusGeometry(0.11, 0.015, 6, 20), x, y - 0.21, z, Math.PI / 2));
    capG.push(place(new THREE.SphereGeometry(0.03, 8, 6), x, y + 0.34, z));
  }
  S.add(merged(lampG, m.lampMat, false)); S.add(merged(capG, brass, false)); S.add(merged(chainG, iron, false));
  m.bayLights = [];
  for (const [, r] of Object.entries(m.hallRange)) { const zc = (r.z0 + r.z1) / 2; for (const dz of [0.28, 0.72]) { const pl = new THREE.PointLight(0xffc98a, 0, 18, 1.6); pl.position.set(0, 4.6, r.z0 + (r.z1 - r.z0) * dz); S.add(pl); m.bayLights.push(pl); void zc; } }
  // uplights at the foot of the palms: little warm pools on the leaves at night
  m.uplightMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
  for (const f of m.features.filter((x) => x.type === 'canopy' && Math.abs(x.x) > 5)) { const g = new THREE.Mesh(new THREE.CircleGeometry(1.3, 24), m.uplightMat); g.rotation.x = -Math.PI / 2; g.position.set(f.x, 0.32, f.z); S.add(g); }

  // 从玻璃顶斜照下来的光柱
  const shaftTex = canvasTexture(64, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,240,210,0.9)'); gr.addColorStop(1, 'rgba(255,240,210,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); const gx = g.createLinearGradient(0, 0, w, 0); gx.addColorStop(0, 'rgba(0,0,0,1)'); gx.addColorStop(0.5, 'rgba(0,0,0,0)'); gx.addColorStop(1, 'rgba(0,0,0,1)'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = gx; g.fillRect(0, 0, w, h); });
  m.shaftMat = new THREE.MeshBasicMaterial({ map: shaftTex, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  for (let z = -4; z > zEnd + 3; z -= 6 + rnd() * 5) { const x = (rnd() - 0.5) * 16; const sh = new THREE.Mesh(new THREE.PlaneGeometry(1.6 + rnd() * 1.4, 11), m.shaftMat); sh.position.set(x, 5.2, z); sh.rotation.set(0, rnd() * 3, 0.32 * (x > 0 ? 1 : -1)); S.add(sh); }

  londonDetails(m, S, L, zEnd, iron, glass, stone);
  buildRain(m, S, L, zEnd);
  // 雨痕、雪的贴图
  m.rainTex = canvasTexture(128, 256, (g, w, h) => { for (let i = 0; i < 170; i++) { const x = Math.random() * w, y = Math.random() * h, l = 6 + Math.random() * 26; const gr = g.createLinearGradient(x, y, x, y + l); gr.addColorStop(0, 'rgba(200,215,230,0)'); gr.addColorStop(1, 'rgba(230,238,246,0.8)'); g.strokeStyle = gr; g.lineWidth = 1 + Math.random(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 1, y + l); g.stroke(); g.fillStyle = 'rgba(235,242,250,0.6)'; g.beginPath(); g.arc(x + 1, y + l, 1.8, 0, 7); g.fill(); } });
  m.snowTex = canvasTexture(256, 256, (g, w, h) => { g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,255,${0.5 + Math.random() * 0.5})`; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 1 + Math.random() * 4, 0, 7); g.fill(); } });
  for (const t of [m.rainTex, m.snowTex]) t.wrapS = t.wrapT = THREE.RepeatWrapping;
}

// ---------- rain on the glass: beads that form and evaporate, drops that run DOWN both slopes leaving trails, splashes near the ridge ----------
const RAIN_VERT = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const RAIN_FRAG = `
uniform float uTime, uRain, uVMid, uNight; varying vec2 vUv;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 h22(vec2 p){ float n = h21(p); return vec2(n, h21(p + n)); }
void main(){
  float u = vUv.x, s = vUv.y;                 // metres along the hall / along the curved profile
  float d = abs(s - uVMid);                    // metres down-slope from the ridge (both sides run downward)
  float slope = smoothstep(0.6, uVMid * 0.75, d);
  float a = 0.0, hl = 0.0, dk = 0.0;
  // 1) beads: drops land, sit, then evaporate; two sizes
  for (int L = 0; L < 2; L++) {
    float sc = L == 0 ? 6.0 : 2.8; vec2 p = vec2(u, d) * sc; vec2 id = floor(p); vec2 f = fract(p) - 0.5;
    vec2 r = h22(id + float(L) * 7.13);
    if (r.x > 1.0 - uRain * (L == 0 ? 0.85 : 0.55)) {
      float life = fract(uTime * (0.08 + r.y * 0.12) + r.x * 3.7);
      vec2 o = (h22(id + 3.3) - 0.5) * 0.55;
      float rad = (0.12 + 0.16 * r.y) * smoothstep(0.0, 0.04, life) * (1.0 - smoothstep(0.75, 1.0, life));
      vec2 q = (f - o) * vec2(1.0, 1.0 + slope * 0.6); float dist = length(q);
      float body = smoothstep(rad, rad * 0.55, dist);
      float rim = body * smoothstep(rad * 0.35, rad * 0.95, dist);
      float spec = smoothstep(rad * 0.38, 0.0, length(q - vec2(-0.32, -0.36) * rad));
      a += body * 0.3 + rim * 0.6; hl += spec * 1.1; dk += rim * 0.8;
    }
  }
  // 2) running drops: they gather, then slide down the slope (faster where the glass is steeper) and leave a wet trail of tiny beads
  { float cw = 0.26; float cid = floor(u / cw); vec2 r = h22(vec2(cid, 3.1));
    if (r.x < 0.45 * uRain + 0.04) {
      float wob = sin(d * 5.0 + cid * 1.7) * 0.18; float fx = fract(u / cw) - 0.5 + wob;
      float period = 5.0 + r.y * 9.0; float spd = (0.5 + r.y * 1.2) * (0.12 + slope * 1.7);
      float head = mod(uTime * spd + r.x * 40.0, period + uVMid);
      float dd = d - head;                                   // 0 at the head, negative above it
      float hd = smoothstep(0.26, 0.08, length(vec2(fx * 1.05, dd * 11.0)));
      float trail = smoothstep(0.12, 0.0, abs(fx)) * step(dd, 0.0) * exp(dd * 0.9);
      float tb = smoothstep(0.22, 0.04, length(vec2(fx, (fract(d * 6.0 + cid) - 0.5) * 0.9))) * step(dd, 0.0) * exp(dd * 0.5);
      a += hd * 0.9 + trail * 0.25 + tb * 0.4; hl += hd * 0.8 + tb * 0.4; dk += trail * 0.4 + hd * 0.3;
    } }
  // 3) splashes where the roof is flat
  { vec2 p = vec2(u, d) * 1.6; vec2 id = floor(p); vec2 f = fract(p) - 0.5; vec2 r = h22(id + 11.0);
    float tt = fract(uTime * (1.2 + r.y) + r.x * 5.0); float R = tt * 0.38;
    float ring = smoothstep(0.035, 0.0, abs(length(f - (r - 0.5) * 0.6) - R)) * (1.0 - tt) * step(r.y, uRain * 0.7) * (1.0 - slope);
    a += ring * 0.55; hl += ring * 0.5; }
  a = (a + 0.05) * uRain;                         // + a thin wet film over everything
  if (a < 0.01) discard;
  vec3 base = mix(vec3(0.74, 0.79, 0.84), vec3(0.22, 0.26, 0.34), uNight);
  vec3 lit = mix(vec3(1.0), vec3(1.0, 0.86, 0.62), uNight * 0.8);   // at night the highlights catch the warm lamps
  vec3 edge = mix(vec3(0.36, 0.41, 0.47), vec3(0.08, 0.1, 0.14), uNight);  // the dark refracting edge of a water drop
  vec3 c = mix(base, edge, clamp(dk, 0.0, 1.0)); c = mix(c, lit, clamp(hl, 0.0, 1.0));
  gl_FragColor = vec4(c, clamp(a, 0.0, 0.85));
}`;
// falling rain outside the glass (streaks are hidden while inside the hall, so it never rains indoors)
const STREAK_VERT = `uniform float uTime, uRain, uHW, uWT, uAH, uLen; uniform vec3 uWind; attribute float aEnd; attribute float aSeed; varying float vA;
void main(){ vec3 p = position; p.y = mod(position.y - uTime * (13.0 + aSeed * 7.0), 38.0) - 1.5;
  p.xz += uWind.xz * p.y * 0.07; p.y += aEnd * (0.45 + aSeed * 0.35); p.xz -= uWind.xz * aEnd * 0.05;
  float ax = abs(p.x); float inside = 0.0;
  if (ax < uHW + 0.15 && p.z < 1.2 && p.z > -uLen - 1.2) { float ry = uWT + uAH * sqrt(max(0.0, 1.0 - min(1.0, ax * ax / (uHW * uHW)))); if (p.y < ry + 0.05) inside = 1.0; }
  vA = (1.0 - inside) * uRain * (0.18 + aSeed * 0.22) * step(0.0, p.y);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`;
const STREAK_FRAG = `varying float vA; void main(){ if (vA < 0.01) discard; gl_FragColor = vec4(0.8, 0.84, 0.9, vA); }`;
function buildRain(m, S, L, zEnd) {
  const pts = profile(48, true); let len = 0; for (let i = 1; i < pts.length; i++) len += pts[i].distanceTo(pts[i - 1]);
  m.rainU = { uTime: { value: 0 }, uRain: { value: 0 }, uVMid: { value: len / 2 }, uNight: { value: 0 } };
  const g = sweep(pts, 1, zEnd - 1, 1, 1);
  m.rainGlass = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: m.rainU, vertexShader: RAIN_VERT, fragmentShader: RAIN_FRAG, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  m.rainGlass.scale.set(1.004, 1.003, 1); m.rainGlass.renderOrder = 4; m.rainGlass.visible = false; S.add(m.rainGlass);
  const N = 15000, pos = new Float32Array(N * 6), end = new Float32Array(N * 2), seed = new Float32Array(N * 2);
  for (let i = 0; i < N; i++) { const x = (Math.random() - 0.5) * 96, y = Math.random() * 38, z = 28 - Math.random() * (L + 56); const sd = Math.random(); for (let k = 0; k < 2; k++) { pos.set([x, y, z], (i * 2 + k) * 3); end[i * 2 + k] = k; seed[i * 2 + k] = sd; } }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('aEnd', new THREE.BufferAttribute(end, 1)); sg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  m.streakU = { uTime: m.rainU.uTime, uRain: m.rainU.uRain, uHW: { value: HW }, uWT: { value: WALL_TOP }, uAH: { value: ARC_H }, uLen: { value: L }, uWind: { value: new THREE.Vector3(0.6, 0, -0.2) } };
  m.rainStreaks = new THREE.LineSegments(sg, new THREE.ShaderMaterial({ uniforms: m.streakU, vertexShader: STREAK_VERT, fragmentShader: STREAK_FRAG, transparent: true, depthWrite: false }));
  m.rainStreaks.frustumCulled = false; m.rainStreaks.visible = false; S.add(m.rainStreaks);
  m.rainTarget = 0;
  m.treeMeshes = (m.treeMeshes || []).concat([m.rainGlass]); // never sampled into the scan-view point cloud
}

// ---------- London identity: Kew Palm House dome & gallery, Victorian cast iron, clock, street furniture, skyline ----------
function londonDetails(m, S, L, zEnd, iron, glass, stone) {
  const Col = (h) => new THREE.Color(h);
  const rc = m.hallRange.C || Object.values(m.hallRange)[Math.floor(Object.keys(m.hallRange).length / 2)]; const zc = (rc.z0 + rc.z1) / 2;
  const deco = [];
  // 1) a raised glass dome over the central bay, like the crossing of the Palm House at Kew (Decimus Burton & Richard Turner, 1848)
  const DR = 7.2, D0 = roofY(DR) - 0.4, DH = 2.6, DOME = 4.8, TOP = D0 + DH + DOME;
  const prof = [new THREE.Vector2(DR, D0), new THREE.Vector2(DR, D0 + DH)];
  for (let i = 1; i <= 24; i++) { const a = (i / 24) * Math.PI / 2; prof.push(new THREE.Vector2(Math.max(0.001, DR * Math.cos(a)), D0 + DH + DOME * Math.sin(a))); }
  const dome = new THREE.Mesh(new THREE.LatheGeometry(prof, 56), glass); dome.position.set(0, 0, zc); S.add(dome);
  for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; const pts = prof.map((p) => new THREE.Vector3(Math.cos(a) * p.x * 1.004, p.y, zc + Math.sin(a) * p.x * 1.004)); deco.push(clean(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.05), 40, 0.05, 5))); }
  for (const y of [D0, D0 + DH * 0.5, D0 + DH]) deco.push(place(new THREE.TorusGeometry(DR, 0.06, 6, 72), 0, y, zc, Math.PI / 2));
  for (const t of [0.33, 0.62, 0.85]) { const a = t * Math.PI / 2; deco.push(place(new THREE.TorusGeometry(DR * Math.cos(a) + 0.02, 0.045, 6, 56), 0, D0 + DH + DOME * Math.sin(a), zc, Math.PI / 2)); }
  for (let k = 0; k < 24; k++) { const a = (k / 24) * Math.PI * 2; deco.push(place(new THREE.TorusGeometry(0.42, 0.025, 4, 14, Math.PI), Math.cos(a) * DR * 1.01, D0 + DH - 0.62, zc + Math.sin(a) * DR * 1.01, 0, Math.PI / 2 - a, 0)); } // round-arched arcade on the drum
  // lantern, ball finial and weathervane on top
  deco.push(place(new THREE.CylinderGeometry(0.55, 0.65, 0.7, 16), 0, TOP + 0.2, zc), place(new THREE.ConeGeometry(0.6, 0.9, 16), 0, TOP + 1.0, zc), place(new THREE.SphereGeometry(0.17, 12, 8), 0, TOP + 1.55, zc), place(new THREE.CylinderGeometry(0.02, 0.05, 1.5, 6), 0, TOP + 2.25, zc));
  deco.push(place(new THREE.BoxGeometry(1.2, 0.05, 0.05), 0, TOP + 2.6, zc), place(new THREE.ConeGeometry(0.1, 0.28, 4), 0.65, TOP + 2.6, zc, 0, 0, -Math.PI / 2), place(new THREE.BoxGeometry(0.05, 0.24, 0.24), -0.55, TOP + 2.6, zc, Math.PI / 4));
  // 2) the Palm House gallery: an iron walkway along both walls under the dome, reached by two spiral staircases
  const GY = 4.9, GZ0 = zc + 11, GZ1 = zc - 11, GX = 12.55;
  for (const s of [-1, 1]) {
    deco.push(place(new THREE.BoxGeometry(1.5, 0.08, GZ0 - GZ1), s * GX, GY, (GZ0 + GZ1) / 2));
    deco.push(place(new THREE.CylinderGeometry(0.03, 0.03, GZ0 - GZ1, 5), s * (GX - 0.72), GY + 1.0, (GZ0 + GZ1) / 2, Math.PI / 2), place(new THREE.CylinderGeometry(0.02, 0.02, GZ0 - GZ1, 5), s * (GX - 0.72), GY + 0.25, (GZ0 + GZ1) / 2, Math.PI / 2));
    for (let z = GZ1; z <= GZ0; z += 0.3) deco.push(place(new THREE.CylinderGeometry(0.012, 0.012, 0.75, 4), s * (GX - 0.72), GY + 0.62, z));
    for (let z = GZ1 + 0.6; z < GZ0; z += 1.2) deco.push(place(new THREE.TorusGeometry(0.22, 0.015, 4, 16), s * (GX - 0.72), GY + 0.62, z, 0, Math.PI / 2, 0));
    for (let z = GZ1; z <= GZ0 + 0.01; z += 2.4) { deco.push(place(new THREE.CylinderGeometry(0.06, 0.08, GY - 0.3, 8), s * (GX - 0.6), (GY + 0.3) / 2, z)); deco.push(place(new THREE.TorusGeometry(0.5, 0.03, 4, 12, Math.PI / 2), s * (GX - 0.6 + 0.5), GY - 0.5, z, 0, 0, s > 0 ? Math.PI / 2 : 0)); }
    // spiral staircase
    const sx = s * 12.3, sz = GZ0 + 0.9, R = 0.85, N = 20; deco.push(place(new THREE.CylinderGeometry(0.07, 0.07, GY + 1.1, 8), sx, (GY + 1.1) / 2, sz));
    const rail = [];
    for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2.2 * s; const y = 0.25 + (i / (N - 1)) * (GY - 0.25); deco.push(place(new THREE.BoxGeometry(R, 0.05, 0.3), sx + Math.cos(a) * R / 2, y, sz + Math.sin(a) * R / 2, 0, -a, 0)); rail.push(new THREE.Vector3(sx + Math.cos(a) * R, y + 0.9, sz + Math.sin(a) * R)); }
    deco.push(clean(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rail), 80, 0.022, 5)));
    for (let i = 0; i < N; i += 2) deco.push(place(new THREE.CylinderGeometry(0.01, 0.01, 0.9, 4), rail[i].x, rail[i].y - 0.45, rail[i].z));
  }
  // 3) cast-iron cresting and finials along the ridge, and a round-arched arcade along the side walls
  const LT = roofY(1.9) + 1.7;
  for (let z = 0.4; z > zEnd - 0.4; z -= 0.6) { if (Math.abs(z - zc) < DR + 0.3) continue; deco.push(place(new THREE.CylinderGeometry(0.01, 0.014, 0.36, 4), 0, LT + 0.18, z)); if (Math.round(z / 0.6) % 2 === 0) deco.push(place(new THREE.TorusGeometry(0.1, 0.012, 4, 10), 0, LT + 0.14, z, 0, Math.PI / 2, 0)); }
  for (let z = 0; z >= zEnd; z -= 2.4) { if (Math.abs(z - zc) < DR + 0.3) continue; deco.push(place(new THREE.CylinderGeometry(0.02, 0.05, 0.7, 6), 0, LT + 0.35, z), place(new THREE.SphereGeometry(0.07, 8, 6), 0, LT + 0.75, z)); }
  deco.push(place(new THREE.CylinderGeometry(0.02, 0.02, L + 1.6, 4), 0, LT + 0.3, -L / 2, Math.PI / 2));
  for (const s of [-1, 1]) for (let z = 0; z - 2.4 >= zEnd - 0.01; z -= 2.4) deco.push(place(new THREE.TorusGeometry(1.2, 0.028, 4, 16, Math.PI), s * (HW - 0.04), 3.0, z - 1.2, 0, Math.PI / 2, 0));
  S.add(merged(deco, iron));
  // Portland stone coping on the brick plinth
  for (const s of [-1, 1]) { const cap = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, L + 2.2), stone); cap.position.set(s * (HW + 0.2), BASE_H + 0.06, -L / 2); cap.receiveShadow = cap.castShadow = true; S.add(cap); }

  // 4) a station-style clock on the front gable (shows the real London time) and a cast plaque
  const clockTex = canvasTexture(512, 512, (g, w) => { const c = w / 2; g.fillStyle = '#f4efe2'; g.beginPath(); g.arc(c, c, c - 4, 0, 7); g.fill(); g.lineWidth = 18; g.strokeStyle = '#1e2a22'; g.stroke();
    g.fillStyle = '#1e2a22'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 52px "Instrument Serif", Georgia, serif'; ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach((r, i) => { const a = (i / 12) * Math.PI * 2 - Math.PI / 2; g.fillText(r, c + Math.cos(a) * 190, c + Math.sin(a) * 190); });
    for (let i = 0; i < 60; i++) { const a = (i / 60) * Math.PI * 2; g.lineWidth = i % 5 ? 3 : 7; g.beginPath(); g.moveTo(c + Math.cos(a) * 236, c + Math.sin(a) * 236); g.lineTo(c + Math.cos(a) * (i % 5 ? 226 : 218), c + Math.sin(a) * (i % 5 ? 226 : 218)); g.stroke(); }
    g.font = '500 20px "IBM Plex Mono", monospace'; g.fillText('LONDON', c, c + 92); });
  const CY = 9.2; m.clockHands = [];
  for (const [z, face] of [[0.62, 1], [0.58, -1]]) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1.05, 48), new THREE.MeshStandardMaterial({ map: clockTex, roughness: 0.5, emissive: 0xfff1d0, emissiveMap: clockTex, emissiveIntensity: 0.15 })); disc.position.set(0, CY, z); if (face < 0) disc.rotation.y = Math.PI; S.add(disc); m.clockFaces = (m.clockFaces || []).concat(disc);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.07, 8, 48), iron); ring.position.copy(disc.position); S.add(ring);
    const handM = new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.5 });
    const hh = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.55, 0.02).translate(0, 0.24, 0), handM), mh = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.85, 0.02).translate(0, 0.38, 0), handM);
    for (const h of [hh, mh]) { h.position.set(0, CY, z + face * 0.03); S.add(h); } m.clockHands.push({ hh, mh, face });
  }
  const plaque = canvasTexture(1024, 160, (g, w, h) => { g.fillStyle = '#1f2e25'; g.fillRect(0, 0, w, h); g.strokeStyle = '#c9a35a'; g.lineWidth = 6; g.strokeRect(10, 10, w - 20, h - 20); g.fillStyle = '#e8d6a8'; g.textAlign = 'center'; g.font = '600 54px "Instrument Serif", Georgia, serif'; g.fillText('THE BAUHAUS GLASSHOUSE', w / 2, 78); g.font = '500 24px "IBM Plex Mono", monospace'; g.fillText('LONDON · ERECTED MMXXVI · WEATHER-AGED SINCE JUNE', w / 2, 124); });
  for (const [z, ry] of [[0.64, 0], [0.56, Math.PI]]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.72), new THREE.MeshStandardMaterial({ map: plaque, roughness: 0.6, metalness: 0.2 })); p.position.set(0, CY - 1.55, z); p.rotation.y = ry; S.add(p); }
  // glazed entrance porch with a Victorian canopy
  const porch = [];
  for (const sx of [-2.1, 2.1]) for (const z of [1.0, 3.8]) { porch.push(place(new THREE.CylinderGeometry(0.07, 0.09, 3.3, 10), sx, 1.65, z)); porch.push(place(new THREE.SphereGeometry(0.12, 10, 8), sx, 3.36, z)); }
  for (const z of [1.0, 3.8]) porch.push(place(new THREE.TorusGeometry(2.1, 0.06, 6, 40, Math.PI), 0, 3.3, z));
  for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI; porch.push(place(new THREE.CylinderGeometry(0.025, 0.025, 2.8, 4), Math.cos(a) * 2.1, 3.3 + Math.sin(a) * 2.1, 2.4, Math.PI / 2)); }
  void porch; // the iron porch is replaced by the stone portico (royalArchitecture)
  const can = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.1, 2.8, 32, 1, true, -Math.PI / 2, Math.PI), glass); can.rotation.x = Math.PI / 2; can.rotation.z = Math.PI / 2; can.position.set(0, 3.3, 2.4); void can;

  // 5) London street furniture outside: red K6-style telephone box, pillar box, black lamp posts, gravel path
  const red = new THREE.MeshStandardMaterial({ color: 0xb0161c, roughness: 0.45, metalness: 0.1 }); const black = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.5, metalness: 0.4 });
  const paneTex = canvasTexture(128, 256, (g, w, h) => { g.fillStyle = '#b0161c'; g.fillRect(0, 0, w, h); for (let r = 0; r < 8; r++) for (let c = 0; c < 3; c++) { g.fillStyle = '#2a3236'; g.fillRect(14 + c * 35, 46 + r * 23, 30, 19); } g.fillStyle = '#f4efe2'; g.fillRect(10, 8, w - 20, 26); g.fillStyle = '#1a1a1a'; g.font = '600 17px "IBM Plex Mono", monospace'; g.textAlign = 'center'; g.fillText('TELEPHONE', w / 2, 27); });
  const kiosk = new THREE.Group(); const body = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.3, 0.95), [1, 2, 3, 4, 5, 6].map((i) => (i === 3 || i === 4 ? red : new THREE.MeshStandardMaterial({ map: paneTex, roughness: 0.4 })))); body.position.y = 1.25; kiosk.add(body);
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 1.0, 20, 1, false, 0, Math.PI), red); roof.rotation.z = Math.PI / 2; roof.scale.set(0.35, 1, 1); roof.position.y = 2.4; kiosk.add(roof);
  const roof2 = roof.clone(); roof2.rotation.set(0, Math.PI / 2, Math.PI / 2); kiosk.add(roof2);
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 1.1), red); plinth.position.y = 0.05; kiosk.add(plinth);
  kiosk.position.set(-6.5, 0, 6.5); kiosk.rotation.y = 0.5; kiosk.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); S.add(kiosk);
  const pillar = [place(new THREE.CylinderGeometry(0.28, 0.3, 1.25, 20), 0, 0.72, 0), place(new THREE.SphereGeometry(0.31, 20, 10, 0, 6.29, 0, Math.PI / 2), 0, 1.33, 0), place(new THREE.CylinderGeometry(0.33, 0.33, 0.06, 20), 0, 1.36, 0)];
  const pb = merged(pillar, red); pb.position.set(6.2, 0, 5.6); S.add(pb); const pbb = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.12, 20), black); pbb.position.set(6.2, 0.06, 5.6); S.add(pbb);
  const posts = [], lanterns = [];
  const lamp = (x, z) => { posts.push(place(new THREE.CylinderGeometry(0.14, 0.2, 0.6, 10), x, 0.3, z), place(new THREE.CylinderGeometry(0.05, 0.08, 3.4, 8), x, 2.3, z), place(new THREE.BoxGeometry(0.5, 0.04, 0.04), x, 3.7, z), place(new THREE.ConeGeometry(0.3, 0.3, 4), x, 4.45, z, 0, Math.PI / 4, 0), place(new THREE.SphereGeometry(0.05, 6, 4), x, 4.65, z)); lanterns.push(place(new THREE.CylinderGeometry(0.24, 0.16, 0.55, 4), x, 4.05, z, 0, Math.PI / 4, 0)); };
  for (const x of [-3.6, 3.6]) for (const z of [6, 12]) lamp(x, z);
  for (const s of [-1, 1]) for (let z = -6; z > zEnd; z -= 14) lamp(s * (HW + 2.6), z);
  S.add(merged(posts, black)); S.add(merged(lanterns, m.lampMat || new THREE.MeshStandardMaterial({ color: 0xfff4dc, emissive: 0xffc77a, emissiveIntensity: 0.6 }), false));
  const path = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 16), new THREE.MeshStandardMaterial({ color: 0xc8b99a, roughness: 1 })); path.rotation.x = -Math.PI / 2; path.position.set(0, -0.005, 8.6); path.receiveShadow = true; S.add(path);

  // 6) the London skyline on the horizon beyond the far gable: it greys out in rain and disappears in fog
  const sky = []; const glow = []; const B = (w, h, d, x, y, z, ry = 0) => sky.push(place(new THREE.BoxGeometry(w, h, d), x, y, z, 0, ry, 0));
  const P = (r, h, x, y, z, seg = 4) => sky.push(place(new THREE.ConeGeometry(r, h, seg), x, y, z, 0, Math.PI / 4, 0));
  // Palace of Westminster with Victoria Tower and the Elizabeth Tower (Big Ben)
  B(120, 22, 22, -150, 11, 0); for (let x = -205; x <= -95; x += 10) P(1.6, 9, x, 26, 0); B(22, 95, 22, -215, 47.5, 0); P(14, 20, -215, 105, 0); for (const [dx, dz] of [[-10, -10], [10, -10], [-10, 10], [10, 10]]) P(1.4, 12, -215 + dx, 101, dz);
  B(12, 66, 12, -80, 33, 0); B(15, 14, 15, -80, 73, 0); B(11, 8, 11, -80, 84, 0); P(9, 26, -80, 101, 0); for (const [dx, dz] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) P(1, 8, -80 + dx, 92, dz);
  for (const [nx, nz, ry] of [[0, 7.6, 0], [0, -7.6, Math.PI], [7.6, 0, Math.PI / 2], [-7.6, 0, -Math.PI / 2]]) glow.push(place(new THREE.CircleGeometry(5.2, 24), -80 + nx, 73, nz, 0, ry, 0));
  // London Eye
  sky.push(place(new THREE.TorusGeometry(55, 1.2, 6, 72), -20, 63, 10)); for (let i = 0; i < 16; i++) sky.push(place(new THREE.BoxGeometry(0.5, 110, 0.5), -20, 63, 10, 0, 0, (i / 16) * Math.PI));
  for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2; glow.push(place(new THREE.SphereGeometry(1.7, 8, 6), -20 + Math.cos(a) * 56.5, 63 + Math.sin(a) * 56.5, 10)); }
  sky.push(place(new THREE.BoxGeometry(2, 70, 2), -12, 32, 18, 0.25, 0, 0.1), place(new THREE.BoxGeometry(2, 70, 2), -28, 32, 18, 0.25, 0, -0.1));
  // St Paul's Cathedral
  B(64, 30, 34, 85, 15, 0); B(9, 44, 9, 60, 22, 16); B(9, 44, 9, 110, 22, 16); P(4.5, 10, 60, 49, 16, 8); P(4.5, 10, 110, 49, 16, 8);
  sky.push(place(new THREE.CylinderGeometry(15, 15, 18, 32), 85, 39, 0), place(new THREE.SphereGeometry(15.5, 32, 16, 0, 6.29, 0, Math.PI / 2), 85, 48, 0), place(new THREE.CylinderGeometry(3, 3.4, 10, 12), 85, 68, 0), place(new THREE.SphereGeometry(1.6, 10, 8), 85, 75, 0), place(new THREE.BoxGeometry(0.6, 6, 0.6), 85, 79, 0));
  glow.push(place(new THREE.CylinderGeometry(3.05, 3.45, 3, 12, 1, true), 85, 68, 0));
  // 30 St Mary Axe ("the Gherkin")
  const gk = []; for (const [r, y] of [[0, 0], [12, 0], [15.5, 36], [15, 80], [10.5, 135], [5, 160], [0, 172]]) gk.push(new THREE.Vector2(r, y));
  const gh = new THREE.LatheGeometry(new THREE.SplineCurve(gk).getPoints(30), 24); gh.scale(0.8, 0.8, 0.8); gh.translate(150, 0, -10); sky.push(clean(gh));
  // The Shard
  sky.push(place(new THREE.ConeGeometry(22, 250, 8), 205, 125, -30, 0, Math.PI / 8, 0)); glow.push(place(new THREE.ConeGeometry(3.2, 20, 8, 1, true), 205, 232, -30, 0, Math.PI / 8, 0));
  // Tower Bridge
  for (const x of [255, 300]) { B(14, 62, 14, x, 31, 30); P(9, 16, x, 70, 30); for (const [dx, dz] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) P(1.2, 10, x + dx, 67, 30 + dz); }
  B(32, 4, 6, 277.5, 54, 30); B(100, 3, 10, 277.5, 13, 30);
  // a band of ordinary city blocks in between
  const R2 = (() => { let s = 1848; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
  for (let i = 0; i < 70; i++) { const x = -330 + R2() * 680, h = 10 + R2() * 34 + (Math.abs(x - 170) < 60 ? R2() * 50 : 0); const w = 10 + R2() * 18; B(w, h, 10 + R2() * 14, x, h / 2, -25 - R2() * 50); if (R2() < 0.6) for (let k = 0; k < 4; k++) glow.push(place(new THREE.PlaneGeometry(1.6, 1.8), x - w / 2 + 2 + R2() * (w - 4), 4 + R2() * (h - 8), -25 + 6, 0, 0, 0)); }
  m.skylineMat = new THREE.MeshBasicMaterial({ color: 0x7a8290, fog: false, transparent: true, opacity: 0.92, depthWrite: true });
  m.skylineGlow = new THREE.MeshBasicMaterial({ color: 0xffd99a, fog: false, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide });
  const city = new THREE.Group(); const cm = new THREE.Mesh(mergeGeometries(sky, false), m.skylineMat); const gm = new THREE.Mesh(mergeGeometries(glow, false), m.skylineGlow); city.add(cm, gm);
  city.scale.setScalar(0.42); city.position.set(0, -0.5, zEnd - 220); S.add(city);
  m.treeMeshes = (m.treeMeshes || []).concat([city]); // not sampled into the scan-view point cloud (same list as the outside trees)
  royalArchitecture(m, S, zc, DR, iron, glass, stone, zEnd); // (the decorative royalDetails layer is no longer used)
}

// ---------- a royal touch: VR cypher and crown, the Royal Standard and Union Flags, Foot Guards at the door,
// a gilded crown on the dome, heraldic banners down the nave, a chandelier under the dome and a red carpet outside ----------
// ---------- royal architecture: the structure itself, not ornaments ----------
// a Portland-stone Corinthian portico with a carved pediment (like a palace front), rusticated stone piers between the bays,
// Crystal-Palace style glazed transept arms crossing at the dome, and Temperate-House octagonal pavilions on the four corners
function royalArchitecture(m, S, zc, DR, iron, glass, stone, zEnd) {
  const st = [], ir = [], gl = [];
  // 1) portico: six columns on steps, entablature with an inscribed frieze, triangular pediment with the carved royal arms
  const PZ = 4.2, PW = 8.4, CH = 4.4, colX = [-3.5, -2.1, -0.7, 0.7, 2.1, 3.5].filter((x) => Math.abs(x) > 0.8 || true);
  for (let i = 0; i < 3; i++) st.push(place(new THREE.BoxGeometry(PW + 1.2 - i * 0.4, 0.16, 4.6 + 1.2 - i * 0.4), 0, 0.08 + i * 0.16, 2.9 - i * 0.2));
  const top0 = 0.48;
  for (const x of [-3.5, -2.1, 2.1, 3.5]) for (const z of [PZ, 1.2]) {
    st.push(place(new THREE.BoxGeometry(0.9, 0.2, 0.9), x, top0 + 0.1, z), place(new THREE.CylinderGeometry(0.4, 0.44, 0.18, 24), x, top0 + 0.29, z));
    st.push(place(new THREE.CylinderGeometry(0.29, 0.34, CH - 0.9, 20), x, top0 + 0.38 + (CH - 0.9) / 2, z));
    for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; st.push(place(new THREE.BoxGeometry(0.04, CH - 1.0, 0.04), x + Math.cos(a) * 0.315, top0 + 0.38 + (CH - 0.9) / 2, z + Math.sin(a) * 0.315)); } // fluting
    const cy = top0 + CH - 0.52; st.push(place(new THREE.CylinderGeometry(0.42, 0.3, 0.42, 20), x, cy + 0.21, z), place(new THREE.BoxGeometry(0.92, 0.14, 0.92), x, cy + 0.49, z)); // capital + abacus
    for (const s2 of [-1, 1]) st.push(place(new THREE.TorusGeometry(0.1, 0.035, 6, 14), x + s2 * 0.36, cy + 0.34, z + 0.33, 0, 0, 0), place(new THREE.TorusGeometry(0.1, 0.035, 6, 14), x + s2 * 0.36, cy + 0.34, z - 0.33)); // volutes
  }
  const EY = top0 + CH; // entablature base
  st.push(place(new THREE.BoxGeometry(PW, 0.36, 4.0), 0, EY + 0.18, 2.7), place(new THREE.BoxGeometry(PW - 0.1, 0.5, 3.9), 0, EY + 0.61, 2.7), place(new THREE.BoxGeometry(PW + 0.6, 0.24, 4.5), 0, EY + 0.98, 2.75));
  for (let x = -PW / 2 + 0.2; x <= PW / 2 - 0.1; x += 0.3) st.push(place(new THREE.BoxGeometry(0.12, 0.1, 0.14), x, EY + 0.92, 4.97)); // dentils
  const ped = new THREE.Shape(); ped.moveTo(-(PW + 0.6) / 2, 0); ped.lineTo((PW + 0.6) / 2, 0); ped.lineTo(0, 1.75); ped.closePath();
  const pg = new THREE.ExtrudeGeometry(ped, { depth: 4.5, bevelEnabled: false }); st.push(place(pg, 0, EY + 1.1, 0.5));
  for (const sgn of [-1, 1]) { const a = Math.atan2(1.75, (PW + 0.6) / 2); const len = Math.hypot(1.75, (PW + 0.6) / 2) + 0.2; st.push(place(new THREE.BoxGeometry(len, 0.18, 0.3), sgn * (PW + 0.6) / 4, EY + 1.1 + 0.9, 5.05, 0, 0, -sgn * a)); } // raking cornice
  for (const [x, y] of [[0, EY + 2.95], [-(PW + 0.4) / 2, EY + 1.3], [(PW + 0.4) / 2, EY + 1.3]]) st.push(place(new THREE.BoxGeometry(0.4, 0.3, 0.4), x, y, 4.75), place(new THREE.SphereGeometry(0.2, 14, 10), x, y + 0.3, 4.75)); // acroteria
  // frieze inscription and carved arms in the tympanum (stone on stone, like a real carving)
  const frieze = canvasTexture(1024, 64, (g, w, h) => { g.fillStyle = '#d9d1c2'; g.fillRect(0, 0, w, h); g.fillStyle = '#8f846f'; g.font = '600 40px "Instrument Serif", Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('VICTORIA · REGINA · THE BAUHAUS GLASSHOUSE · MDCCCXLVIII', w / 2, h / 2 + 2); });
  const fr = new THREE.Mesh(new THREE.PlaneGeometry(PW - 0.3, 0.46), new THREE.MeshStandardMaterial({ map: frieze, roughness: 0.85 })); fr.position.set(0, EY + 0.61, 4.66); S.add(fr);
  const arms = canvasTexture(512, 256, (g, w, h) => { g.fillStyle = '#d9d1c2'; g.fillRect(0, 0, w, h); const c = '#a89c84', d = '#8a7e67'; g.fillStyle = c;
    g.beginPath(); g.moveTo(w / 2 - 60, 80); g.lineTo(w / 2 + 60, 80); g.lineTo(w / 2 + 60, 160); g.quadraticCurveTo(w / 2 + 60, 215, w / 2, 235); g.quadraticCurveTo(w / 2 - 60, 215, w / 2 - 60, 160); g.closePath(); g.fill(); // shield
    g.strokeStyle = d; g.lineWidth = 4; g.stroke(); g.beginPath(); g.moveTo(w / 2, 80); g.lineTo(w / 2, 232); g.moveTo(w / 2 - 60, 150); g.lineTo(w / 2 + 60, 150); g.stroke();
    g.fillStyle = d; g.fillRect(w / 2 - 44, 52, 88, 14); g.beginPath(); for (const k of [-44, -22, 0, 22, 44]) { g.moveTo(w / 2 + k - 7, 52); g.lineTo(w / 2 + k, 30); g.lineTo(w / 2 + k + 7, 52); } g.fill(); // crown
    for (const s2 of [-1, 1]) { g.save(); g.translate(w / 2 + s2 * 120, 160); g.scale(s2, 1); g.fillStyle = c; g.beginPath(); g.ellipse(0, 0, 32, 46, -0.35, 0, 7); g.fill(); g.beginPath(); g.arc(-14, -52, 18, 0, 7); g.fill(); g.strokeStyle = d; g.lineWidth = 3; g.stroke(); g.restore(); } // lion and unicorn supporters (simplified)
    g.fillStyle = d; g.font = 'italic 600 28px "Instrument Serif", Georgia, serif'; g.textAlign = 'center'; g.fillText('DIEU ET MON DROIT', w / 2, 252 - 4); });
  const tym = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 1.2), new THREE.MeshStandardMaterial({ map: arms, roughness: 0.9 })); tym.position.set(0, EY + 1.75, 5.01); S.add(tym);
  // 2) rusticated Portland-stone piers between the bays, with a cornice and an urn on each
  const urnP = [[0, 0], [0.16, 0], [0.12, 0.08], [0.26, 0.3], [0.22, 0.48], [0.1, 0.56], [0.13, 0.62], [0.001, 0.72]].map(([r, y]) => new THREE.Vector2(r, y));
  for (const s of [-1, 1]) for (let z = 0; z >= zEnd - 0.01; z -= 4.8) {
    if (Math.abs(z - zc) < DR - 1.5) continue; const x = s * (HW + 0.32);
    st.push(place(new THREE.BoxGeometry(0.72, WALL_TOP + 0.3, 0.72), x, (WALL_TOP + 0.3) / 2, z));
    for (let y = 0.35; y < WALL_TOP; y += 0.45) st.push(place(new THREE.BoxGeometry(0.8, 0.07, 0.8), x, y, z));
    st.push(place(new THREE.BoxGeometry(0.95, 0.2, 0.95), x, WALL_TOP + 0.4, z), place(new THREE.LatheGeometry(urnP, 16), x, WALL_TOP + 0.5, z));
  }
  // 3) Crystal-Palace style transept: a glazed barrel vault crossing the nave at the dome, with a fan-light gable at each end
  const RT = 5.4, ST = WALL_TOP + 0.4, ARM = 6.5;
  for (const s of [-1, 1]) {
    const x0 = s * (HW - 0.3), x1 = s * (HW + ARM), xm = (x0 + x1) / 2, len = Math.abs(x1 - x0);
    const vault = new THREE.CylinderGeometry(RT, RT, len, 40, 1, true, 0, Math.PI); vault.rotateZ(Math.PI / 2); gl.push(place(vault, xm, ST, zc));
    for (const sz of [-1, 1]) { gl.push(place(new THREE.PlaneGeometry(len, ST - BASE_H), xm, (ST + BASE_H) / 2, zc + sz * RT)); st.push(place(new THREE.BoxGeometry(len, BASE_H, 0.5), xm, BASE_H / 2, zc + sz * RT)); }
    gl.push(place(new THREE.CircleGeometry(RT, 40, 0, Math.PI), x1, ST, zc, 0, s * Math.PI / 2, 0), place(new THREE.PlaneGeometry(2 * RT, ST - BASE_H), x1, (ST + BASE_H) / 2, zc, 0, s * Math.PI / 2, 0));
    st.push(place(new THREE.BoxGeometry(0.5, BASE_H, 2 * RT + 0.5), x1, BASE_H / 2, zc));
    for (let k = 0; k <= Math.round(len / 1.2); k++) { const x = x0 + Math.sign(s) * Math.min(len, k * 1.2); ir.push(place(new THREE.TorusGeometry(RT + 0.02, k === 0 || k === Math.round(len / 1.2) ? 0.09 : 0.05, 6, 40, Math.PI), x, ST, zc, 0, Math.PI / 2, 0)); for (const sz of [-1, 1]) ir.push(place(new THREE.BoxGeometry(0.07, ST - BASE_H, 0.07), x, (ST + BASE_H) / 2, zc + sz * RT)); }
    for (let k = 0; k <= 9; k++) { const a = (k / 9) * Math.PI; const r = RT; ir.push(place(new THREE.CylinderGeometry(0.035, 0.035, r, 5), x1, ST + Math.sin(a) * r / 2, zc + Math.cos(a) * r / 2, -(Math.PI / 2 - a), 0, 0)); } // fan ribs
    ir.push(place(new THREE.TorusGeometry(RT * 0.35, 0.05, 6, 24, Math.PI), x1, ST, zc, 0, Math.PI / 2, 0));
    for (let z = zc - RT; z <= zc + RT + 0.01; z += 1.35) ir.push(place(new THREE.BoxGeometry(0.06, ST - BASE_H, 0.06), x1, (ST + BASE_H) / 2, z));
    ir.push(place(new THREE.BoxGeometry(len, 0.1, 0.1), xm, ST, zc + RT), place(new THREE.BoxGeometry(len, 0.1, 0.1), xm, ST, zc - RT), place(new THREE.CylinderGeometry(0.04, 0.04, len, 5), xm, ST + RT + 0.05, zc, 0, 0, Math.PI / 2));
    for (let x = x0; Math.abs(x - x0) <= len; x += s * 0.6) ir.push(place(new THREE.CylinderGeometry(0.01, 0.014, 0.4, 4), x, ST + RT + 0.25, zc)); // ridge cresting
  }
  // 4) octagonal corner pavilions with ogee glass domes (after the Temperate House at Kew)
  const ogee = []; for (let i = 0; i <= 16; i++) { const t = i / 16; ogee.push(new THREE.Vector2(Math.max(0.001, 2.3 * (1 - t) * (0.55 + 0.45 * Math.cos(t * Math.PI * 0.9)) + 0.02), 2.6 * t)); }
  for (const s of [-1, 1]) for (const [cz, cx] of [[1.4, HW + 2.2], [zEnd - 1.4, HW + 2.2]]) {
    const x = s * cx, z = cz, R = 2.4, H = 4.8;
    st.push(place(new THREE.CylinderGeometry(R + 0.15, R + 0.25, 1.0, 8), x, 0.5, z, 0, Math.PI / 8, 0), place(new THREE.CylinderGeometry(R + 0.3, R + 0.3, 0.3, 8), x, H + 0.15, z, 0, Math.PI / 8, 0));
    gl.push(place(new THREE.CylinderGeometry(R, R, H - 1.0, 8, 1, true), x, 1.0 + (H - 1.0) / 2, z, 0, Math.PI / 8, 0), place(new THREE.LatheGeometry(ogee, 8), x, H + 0.3, z, 0, Math.PI / 8, 0));
    for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; ir.push(place(new THREE.BoxGeometry(0.09, H - 1.0, 0.09), x + Math.cos(a) * R, 1.0 + (H - 1.0) / 2, z + Math.sin(a) * R));
      const rib = ogee.map((p) => new THREE.Vector3(x + Math.cos(a) * p.x * 1.01, H + 0.3 + p.y, z + Math.sin(a) * p.x * 1.01)); ir.push(clean(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rib), 20, 0.045, 5))); }
    ir.push(place(new THREE.CylinderGeometry(0.03, 0.06, 1.0, 6), x, H + 3.3, z), place(new THREE.SphereGeometry(0.12, 10, 8), x, H + 3.0, z));
  }
  const add = (list, mat, shadow = true) => { const mm = merged(list, mat, shadow); S.add(mm); return mm; };
  add(st, stone); add(ir, iron); const gm = add(gl, glass, false); gm.renderOrder = 1;
}

function royalDetails(m, S, zc, TOP, drumTop, DR, iron, zEnd) {
  const gold = new THREE.MeshStandardMaterial({ color: 0xd8aa48, metalness: 0.95, roughness: 0.28, emissive: 0x3a2508, emissiveIntensity: 0.25 });
  const crimson = new THREE.MeshStandardMaterial({ color: 0x8e0f1e, roughness: 0.85 });
  const royalBlue = new THREE.MeshStandardMaterial({ color: 0x1b2f6b, roughness: 0.6 });
  // a stylised crown drawn on a canvas (used on banners and the cypher)
  const drawCrown = (g, cx, cy, w, col = '#e0b24c') => {
    const h = w * 0.62; g.fillStyle = col; g.strokeStyle = col;
    g.fillRect(cx - w / 2, cy + h * 0.32, w, h * 0.18); // band
    g.beginPath(); g.moveTo(cx - w / 2, cy + h * 0.34);
    g.quadraticCurveTo(cx - w * 0.5, cy - h * 0.15, cx - w * 0.18, cy - h * 0.18); g.quadraticCurveTo(cx - w * 0.05, cy - h * 0.2, cx, cy - h * 0.32);
    g.quadraticCurveTo(cx + w * 0.05, cy - h * 0.2, cx + w * 0.18, cy - h * 0.18); g.quadraticCurveTo(cx + w * 0.5, cy - h * 0.15, cx + w / 2, cy + h * 0.34); g.closePath(); g.fill();
    g.fillStyle = 'rgba(120,10,25,0.85)'; g.beginPath(); g.ellipse(cx, cy + h * 0.12, w * 0.36, h * 0.2, 0, 0, Math.PI * 2); g.fill(); // velvet cap
    g.fillStyle = col; g.beginPath(); g.arc(cx, cy - h * 0.38, w * 0.06, 0, 7); g.fill(); g.fillRect(cx - w * 0.018, cy - h * 0.62, w * 0.036, h * 0.22); g.fillRect(cx - w * 0.07, cy - h * 0.55, w * 0.14, h * 0.05); // orb + cross
    for (const k of [-0.36, -0.12, 0.12, 0.36]) { g.beginPath(); g.arc(cx + k * w, cy + h * 0.41, w * 0.025, 0, 7); g.fillStyle = k % 0.24 ? '#c8283a' : '#2a6bd0'; g.fill(); } // jewels
    g.fillStyle = col;
  };
  const tex = (w, h, f) => canvasTexture(w, h, f);
  // 1) VR royal cypher (Victoria Regina) in a gilded roundel over the porch arch, both faces
  const cypher = tex(512, 512, (g, w) => { const c = w / 2; g.fillStyle = '#16255a'; g.beginPath(); g.arc(c, c, c - 6, 0, 7); g.fill(); g.lineWidth = 16; g.strokeStyle = '#d8aa48'; g.stroke(); g.lineWidth = 3; g.beginPath(); g.arc(c, c, c - 30, 0, 7); g.stroke();
    // laurel
    for (const s of [-1, 1]) for (let i = 0; i < 11; i++) { const a = Math.PI / 2 + s * (0.5 + i * 0.2); g.save(); g.translate(c + Math.cos(a) * 190, c + Math.sin(a) * 190); g.rotate(a + s * 0.9); g.fillStyle = '#c99a3c'; g.beginPath(); g.ellipse(0, 0, 18, 7, 0, 0, 7); g.fill(); g.restore(); }
    drawCrown(g, c, c - 92, 170); g.fillStyle = '#e8c068'; g.font = 'italic 700 170px "Instrument Serif", Georgia, serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('VR', c, c + 60);
    g.font = '600 22px "IBM Plex Mono", monospace'; g.fillText('DIEU ET MON DROIT', c, c + 172); });
  const cyMat = new THREE.MeshStandardMaterial({ map: cypher, roughness: 0.45, metalness: 0.3, transparent: true });
  for (const [z, ry] of [[3.88, 0], [3.86, Math.PI], [0.66, 0]]) { const d = new THREE.Mesh(new THREE.CircleGeometry(z < 1 ? 0.75 : 0.95, 48), cyMat); d.position.set(0, z < 1 ? 7.35 : 4.35, z); d.rotation.y = ry; S.add(d); }
  const rims = [place(new THREE.TorusGeometry(0.97, 0.05, 8, 48), 0, 4.35, 3.87), place(new THREE.TorusGeometry(0.77, 0.04, 8, 48), 0, 7.35, 0.65)];
  // 2) a gilded imperial crown on the dome lantern
  const cy0 = TOP + 1.35, crown = [];
  crown.push(place(new THREE.CylinderGeometry(0.5, 0.46, 0.22, 32, 1, true), 0, cy0, zc), place(new THREE.TorusGeometry(0.5, 0.04, 8, 32), 0, cy0 + 0.11, zc, Math.PI / 2), place(new THREE.TorusGeometry(0.46, 0.04, 8, 32), 0, cy0 - 0.11, zc, Math.PI / 2));
  for (let k = 0; k < 4; k++) crown.push(place(new THREE.TorusGeometry(0.47, 0.035, 6, 24, Math.PI), 0, cy0 + 0.1, zc, 0, k * Math.PI / 4, 0));
  for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4; crown.push(place(k % 2 ? new THREE.SphereGeometry(0.06, 8, 6) : new THREE.ConeGeometry(0.07, 0.18, 4), Math.cos(a) * 0.5, cy0 + 0.2, zc + Math.sin(a) * 0.5)); }
  crown.push(place(new THREE.SphereGeometry(0.11, 12, 8), 0, cy0 + 0.62, zc), place(new THREE.BoxGeometry(0.05, 0.32, 0.05), 0, cy0 + 0.86, zc), place(new THREE.BoxGeometry(0.2, 0.05, 0.05), 0, cy0 + 0.9, zc));
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.44, 20, 10, 0, 6.29, 0, Math.PI / 2), crimson); cap.position.set(0, cy0 + 0.05, zc); cap.scale.y = 0.75; S.add(cap);
  // 3) flags: the Royal Standard over the front gable, Union Flags either side of the porch — they wave
  const union = tex(512, 256, (g, w, h) => { g.fillStyle = '#012169'; g.fillRect(0, 0, w, h);
    const diag = (lw, col) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, h); g.moveTo(w, 0); g.lineTo(0, h); g.stroke(); };
    diag(52, '#ffffff'); g.save(); g.beginPath(); g.rect(0, 0, w, h); g.clip(); g.strokeStyle = '#c8102e'; g.lineWidth = 17; // counterchanged red saltire
    g.beginPath(); g.moveTo(0, -8); g.lineTo(w / 2, h / 2 - 8); g.moveTo(w, h + 8); g.lineTo(w / 2, h / 2 + 8); g.moveTo(w + 8, 0); g.lineTo(w / 2 + 8, h / 2); g.moveTo(-8, h); g.lineTo(w / 2 - 8, h / 2); g.stroke(); g.restore();
    g.fillStyle = '#ffffff'; g.fillRect(w / 2 - 43, 0, 86, h); g.fillRect(0, h / 2 - 43, w, 86); g.fillStyle = '#c8102e'; g.fillRect(w / 2 - 26, 0, 52, h); g.fillRect(0, h / 2 - 26, w, 52); });
  const lion = (g, x, y, s, col) => { g.save(); g.translate(x, y); g.scale(s, s); g.fillStyle = col; g.beginPath(); // a heraldic lion, much simplified
    g.ellipse(0, 0, 34, 12, 0, 0, 7); g.fill(); g.beginPath(); g.arc(34, -10, 13, 0, 7); g.fill(); for (const lx of [-26, -14, 14, 26]) g.fillRect(lx - 3, 6, 6, 20); g.beginPath(); g.moveTo(-32, -4); g.quadraticCurveTo(-56, -30, -44, -40); g.lineWidth = 5; g.strokeStyle = col; g.stroke(); g.beginPath(); g.moveTo(26, -20); g.lineTo(34, -30); g.lineTo(42, -22); g.fill(); g.restore(); };
  const standard = tex(512, 256, (g, w, h) => { const q = [[0, 0, '#c8102e'], [w / 2, 0, '#f2c230'], [0, h / 2, '#1d4bb0'], [w / 2, h / 2, '#c8102e']]; for (const [x, y, c] of q) { g.fillStyle = c; g.fillRect(x, y, w / 2, h / 2); }
    for (const [ox, oy] of [[0, 0], [w / 2, h / 2]]) for (let i = 0; i < 3; i++) lion(g, ox + w / 4 - 6, oy + 26 + i * 38, 0.95, '#f2c230');
    g.save(); g.translate(w * 0.75, h * 0.25); g.scale(1.6, 1.6); g.rotate(-0.5); g.fillStyle = '#c8102e'; g.beginPath(); g.ellipse(0, 6, 18, 26, 0, 0, 7); g.fill(); g.beginPath(); g.arc(4, -24, 10, 0, 7); g.fill(); g.restore(); // rampant lion (Scotland), very simplified
    g.strokeStyle = '#f2c230'; g.lineWidth = 6; g.beginPath(); g.moveTo(w * 0.2, h * 0.58); g.quadraticCurveTo(w * 0.33, h * 0.52, w * 0.3, h * 0.92); g.lineTo(w * 0.2, h * 0.92); g.closePath(); g.stroke(); for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(w * 0.2 + i * 3, h * 0.6 + i * 2); g.lineTo(w * 0.2 + i * 3, h * 0.9); g.lineWidth = 2; g.stroke(); } }); // harp (Ireland)
  m.flags = [];
  const flag = (t, x, y, z, fw, fh, poleH, ry = 0) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.045, poleH, 8), iron); pole.position.set(x, y - poleH / 2 + fh * 0.5, z); S.add(pole);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), gold); tip.position.set(x, y + fh * 0.5 + 0.06, z); S.add(tip);
    const geo = new THREE.PlaneGeometry(fw, fh, 18, 6); geo.translate(fw / 2, 0, 0);
    const f = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.8 })); f.position.set(x + 0.04, y, z); f.rotation.y = ry; f.castShadow = true; S.add(f);
    m.flags.push({ geo, base: Float32Array.from(geo.attributes.position.array), fw, ph: x * 0.7 + z });
  };
  flag(standard, 0, 13.0, 0.4, 2.4, 1.2, 3.6);
  for (const sx of [-4.4, 4.4]) flag(union, sx, 6.3, 4.4, 1.7, 0.85, 6.4, sx < 0 ? Math.PI : 0);
  // 4) two Foot Guards in red tunics and bearskins, each beside a sentry box, flanking the porch
  const tunic = new THREE.MeshStandardMaterial({ color: 0xb3121d, roughness: 0.6 }), navy = new THREE.MeshStandardMaterial({ color: 0x14182a, roughness: 0.7 }), bear = new THREE.MeshStandardMaterial({ color: 0x0b0b0c, roughness: 1 }), skin = new THREE.MeshStandardMaterial({ color: 0xe0b48f, roughness: 0.7 }), white = new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.6 }), boxPaint = new THREE.MeshStandardMaterial({ color: 0x23324d, roughness: 0.55 });
  m.guards = [];
  for (const sx of [-1, 1]) {
    const G = new THREE.Group(); const add = (geo, mat, x, y, z) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); o.castShadow = true; G.add(o); return o; };
    const legs = [add(new THREE.CylinderGeometry(0.075, 0.07, 0.86, 10), navy, -0.1, 0.43, 0), add(new THREE.CylinderGeometry(0.075, 0.07, 0.86, 10), navy, 0.1, 0.43, 0)];
    for (const o of legs) { o.geometry.translate(0, -0.43, 0); o.position.y = 0.86; }
    add(new THREE.CylinderGeometry(0.2, 0.18, 0.62, 14), tunic, 0, 1.17, 0); add(new THREE.TorusGeometry(0.19, 0.03, 6, 20), white, 0, 0.98, 0).rotation.x = Math.PI / 2;
    for (let i = 0; i < 4; i++) add(new THREE.SphereGeometry(0.018, 6, 4), gold, 0, 1.06 + i * 0.12, 0.2);
    const arms = [add(new THREE.CylinderGeometry(0.055, 0.05, 0.6, 8), tunic, -0.26, 1.15, 0), add(new THREE.CylinderGeometry(0.055, 0.05, 0.6, 8), tunic, 0.26, 1.15, 0)];
    for (const o of arms) { o.geometry.translate(0, -0.27, 0); o.position.y = 1.43; }
    add(new THREE.CylinderGeometry(0.07, 0.07, 0.08, 10), tunic, 0, 1.51, 0); add(new THREE.SphereGeometry(0.11, 14, 10), skin, 0, 1.63, 0);
    const hat = add(new THREE.SphereGeometry(0.16, 16, 12), bear, 0, 1.88, -0.01); hat.scale.set(1, 1.95, 1.05);
    add(new THREE.BoxGeometry(0.03, 0.03, 0.03), gold, 0, 1.68, 0.11); // chin-strap glint
    G.position.set(sx * 3.15, 0, 4.25); S.add(G); m.guards.push({ G, legs, arms, x0: sx * 3.15, ph: sx > 0 ? 0 : Math.PI });
    // sentry box: gabled, painted, a crown on the pediment
    const sb = []; const bx = sx * 4.05, bz = 4.0;
    sb.push(place(new THREE.BoxGeometry(0.06, 2.3, 0.9), bx - 0.5, 1.15, bz), place(new THREE.BoxGeometry(0.06, 2.3, 0.9), bx + 0.5, 1.15, bz), place(new THREE.BoxGeometry(1.06, 2.3, 0.06), bx, 1.15, bz - 0.45), place(new THREE.BoxGeometry(1.2, 0.12, 1.05), bx, 2.36, bz), place(new THREE.BoxGeometry(1.1, 0.08, 1.0), bx, 0.04, bz));
    const roof = new THREE.CylinderGeometry(0.62, 0.62, 1.05, 3, 1); roof.rotateZ(Math.PI / 2); roof.rotateX(Math.PI / 2); roof.scale(1, 0.45, 1); sb.push(place(roof, bx, 2.62, bz));
    S.add(merged(sb, boxPaint));
    const trim = [place(new THREE.BoxGeometry(1.1, 0.05, 0.08), bx, 2.28, bz + 0.47), place(new THREE.BoxGeometry(0.08, 2.2, 0.08), bx - 0.52, 1.12, bz + 0.47), place(new THREE.BoxGeometry(0.08, 2.2, 0.08), bx + 0.52, 1.12, bz + 0.47)];
    S.add(merged(trim, white));
    const cr = new THREE.Mesh(new THREE.CircleGeometry(0.2, 24), cyMat); cr.position.set(bx, 2.62, bz + 0.5); S.add(cr);
  }
  // 5) heraldic banners hung down the nave walls: crimson with three gold lions, royal blue with the crown and cypher
  const bannerTex = (bg, kind) => tex(160, 384, (g, w, h) => { g.fillStyle = bg; g.beginPath(); g.moveTo(0, 0); g.lineTo(w, 0); g.lineTo(w, h); g.lineTo(w / 2, h - 46); g.lineTo(0, h); g.closePath(); g.fill(); g.strokeStyle = '#d8aa48'; g.lineWidth = 8; g.stroke();
    g.fillStyle = '#d8aa48'; g.fillRect(0, 0, w, 18);
    if (kind === 'lions') for (let i = 0; i < 3; i++) lion(g, w / 2 - 4, 90 + i * 82, 1.15, '#e8bb3c');
    else { drawCrown(g, w / 2, 120, 104); g.fillStyle = '#e8c068'; g.font = 'italic 700 74px "Instrument Serif", Georgia, serif'; g.textAlign = 'center'; g.fillText('VR', w / 2, 260); } });
  const bLions = new THREE.MeshStandardMaterial({ map: bannerTex('#9b1020', 'lions'), side: THREE.DoubleSide, transparent: true, alphaTest: 0.5, roughness: 0.85 });
  const bCrown = new THREE.MeshStandardMaterial({ map: bannerTex('#1b2f6b', 'crown'), side: THREE.DoubleSide, transparent: true, alphaTest: 0.5, roughness: 0.85 });
  const rods = []; let k = 0;
  for (let z = -2.4; z > zEnd + 2; z -= 4.8) { if (Math.abs(z - zc) < DR + 0.6) continue;
    k++; for (const s of [-1, 1]) { const x = s * (HW - 0.55); const geo = new THREE.PlaneGeometry(1.0, 2.4, 1, 8); const b = new THREE.Mesh(geo, ((k + (s > 0 ? 1 : 0)) % 2) ? bCrown : bLions); b.position.set(x, 3.05, z); b.rotation.y = -s * Math.PI / 2; S.add(b); rods.push(place(new THREE.CylinderGeometry(0.02, 0.02, 1.25, 6), x, 4.27, z, Math.PI / 2), place(new THREE.SphereGeometry(0.045, 8, 6), x, 4.27, z + 0.64), place(new THREE.SphereGeometry(0.045, 8, 6), x, 4.27, z - 0.64)); } }
  // 6) a gilded chandelier under the dome
  const ch = [], candles = [], drops = []; const CY = drumTop - 2.2;
  ch.push(place(new THREE.CylinderGeometry(0.012, 0.012, TOP - CY - 0.4, 4), 0, (TOP + CY) / 2, zc), place(new THREE.SphereGeometry(0.16, 14, 10), 0, CY - 0.25, zc), place(new THREE.ConeGeometry(0.12, 0.4, 12), 0, CY - 0.55, zc, Math.PI));
  for (const [r, y, n] of [[1.25, CY, 16], [0.8, CY + 0.55, 10], [0.4, CY + 1.0, 6]]) {
    ch.push(place(new THREE.TorusGeometry(r, 0.035, 8, 48), 0, y, zc, Math.PI / 2));
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; const x = Math.cos(a) * r, z = zc + Math.sin(a) * r; ch.push(place(new THREE.CylinderGeometry(0.035, 0.025, 0.06, 8), x, y + 0.04, z)); candles.push(place(new THREE.CylinderGeometry(0.018, 0.018, 0.14, 6), x, y + 0.13, z), place(new THREE.SphereGeometry(0.03, 6, 4), x, y + 0.23, z)); drops.push(place(new THREE.OctahedronGeometry(0.035), x, y - 0.12, z)); ch.push(place(new THREE.CylinderGeometry(0.005, 0.005, Math.max(0.1, (CY + 1.6 - y)), 3), x * 0.9, y + (CY + 1.6 - y) / 2, zc + (z - zc) * 0.9, 0, 0, -0.06 * Math.sign(x || 1))); }
  }
  S.add(merged([...ch, ...rims, ...rods, ...crown], gold, false)); S.add(merged(candles, m.lampMat, false));
  m.crystalMat = new THREE.MeshStandardMaterial({ color: 0xe8f4ff, metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.85, emissive: 0x9fc7ff, emissiveIntensity: 0.15 }); S.add(merged(drops, m.crystalMat, false));
  const cl = new THREE.PointLight(0xffd29a, 0, 16, 1.6); cl.position.set(0, CY + 0.3, zc); S.add(cl); m.chandelierLight = cl; m.bayLights = (m.bayLights || []).concat(cl);
  // 7) a red carpet with gold edges from the street up to the door
  const cp = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 15.6), crimson); cp.rotation.x = -Math.PI / 2; cp.position.set(0, 0.006, 8.6); cp.receiveShadow = true; S.add(cp);
  for (const sx of [-1.03, 1.03]) { const e = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 15.6), gold); e.rotation.x = -Math.PI / 2; e.position.set(sx, 0.008, 8.6); S.add(e); }
  const posts = []; for (const sx of [-1.35, 1.35]) for (let z = 5.2; z <= 14.5; z += 2.3) posts.push(place(new THREE.CylinderGeometry(0.035, 0.05, 0.9, 10), sx, 0.45, z), place(new THREE.SphereGeometry(0.06, 10, 8), sx, 0.93, z), place(new THREE.CylinderGeometry(0.12, 0.14, 0.04, 14), sx, 0.02, z));
  S.add(merged(posts, gold));
  const ropes = []; for (const sx of [-1.35, 1.35]) for (let z = 5.2; z + 2.3 <= 14.6; z += 2.3) { const c = new THREE.CatmullRomCurve3([new THREE.Vector3(sx, 0.86, z), new THREE.Vector3(sx, 0.62, z + 1.15), new THREE.Vector3(sx, 0.86, z + 2.3)]); ropes.push(clean(new THREE.TubeGeometry(c, 16, 0.025, 6))); }
  S.add(merged(ropes, crimson));
}


// 温室里一个点的“小气候”
export function glassExposure(x, z, F) {
  const ax = Math.abs(x);
  const bed = THREE.MathUtils.smoothstep(ax, 7.5, BED_IN + 0.3);
  let pond = 0, leak = 0, shade = 0, door = 0;
  for (const f of F) {
    if (f.type === 'door') { door = Math.max(door, Math.exp(-((z - f.z) ** 2) / 40)); continue; }
    const d2 = (x - f.x) ** 2 + (z - f.z) ** 2;
    if (f.type === 'pond') pond = Math.max(pond, Math.exp(-d2 / ((f.r + 2.2) ** 2)));
    else if (f.type === 'leak') leak = Math.max(leak, Math.exp(-d2 / 3.5));
    else if (f.type === 'canopy') shade = Math.max(shade, f.k * Math.exp(-d2 / (f.r * f.r)));
  }
  const cold = Math.min(1, 0.06 + 0.5 * THREE.MathUtils.smoothstep(ax, 8.5, HW - 0.5) + 0.55 * door + 0.45 * leak);
  return {
    wet: Math.min(1, 0.12 + 0.38 * bed + 0.6 * pond + 0.9 * leak),
    sun: Math.max(0.08, Math.min(1, 0.82 - 0.62 * shade)),
    cold, leak, warm: 6 - 5 * cold, // 温室比外面暖
  };
}

// 此刻的天气 → 温室的光、天空、玻璃、雨雪
const C = (h) => new THREE.Color(h);
export function glassAtmosphere(m, a) {
  const { day, golden, cloud, kind } = a; const night = 1 - day;
  const top = C(0x86acd6).lerp(C(0x9aa3c6), golden * 0.7).lerp(C(0xb4babf), cloud * 0.8);
  const bot = C(0xf3e6cf).lerp(C(0xf6b98c), golden * 0.8).lerp(C(0xd6d8d6), cloud * 0.7);
  if (kind === 'rain' || kind === 'thunder') { top.lerp(C(0x6f777f), 0.6); bot.lerp(C(0xa8adb0), 0.6); }
  if (kind === 'fog') { top.lerp(C(0xdfe2e2), 0.8); bot.lerp(C(0xe6e7e5), 0.9); }
  if (kind === 'snow') { top.lerp(C(0xcdd3da), 0.6); bot.lerp(C(0xeef0f2), 0.7); }
  top.lerp(C(0x0c1530), Math.min(1, night * 1.05)); bot.lerp(C(0x2a3350), Math.min(1, night * 1.05));
  m.skyU.top.value.copy(top); m.skyU.bottom.value.copy(bot);
  m.scene.background = null;
  const fogCol = bot.clone().lerp(C(0xe8e2d4), 0.3 * day); m.scene.fog.color.copy(fogCol);
  m.scene.fog.near = kind === 'fog' ? 5 : 26; m.scene.fog.far = kind === 'fog' ? 32 : 95;
  // 玻璃：雾天/潮湿起雾，夜里变成镜子一样
  const g = m.glassMat; g.opacity = kind === 'fog' ? 0.38 : kind === 'rain' || kind === 'thunder' ? 0.22 : 0.14 + night * 0.08;
  g.color.copy(C(0xdcefe9).lerp(C(0xffffff), kind === 'fog' ? 0.6 : 0)).lerp(C(0x9fb2c4), night * 0.6);
  // 光
  m.sun.color.copy(night > 0.7 ? C(0xffd6a0) : C(0xfff1dc).lerp(C(0xffb27a), golden * 0.85).lerp(C(0xc9d2dc), cloud * 0.6));
  m.sun.castShadow = m.quality === 'high' && night < 0.7 && cloud < 0.8; // 阴天和夜里是散射光，没有硬影子
  m.sun.intensity = night > 0.7 ? 0.55 : 0.45 + day * 2.6 * (1 - cloud * 0.78);
  m.hemi.intensity = 0.3 + day * 0.95; m.hemi.color.copy(night > 0.7 ? C(0xffd9a8) : C(0xfff4e2).lerp(C(0xdde3ea), cloud * 0.5));
  m.scene.environmentIntensity = 0.22 + day * 0.4; m.hemiBase = m.hemi.intensity;
  m.shaftMat.opacity = 0.24 * day * Math.max(0, 1 - cloud * 1.15) * (kind === 'fog' ? 0.3 : 1);
  m.bulbMat.emissiveIntensity = 0.25 + night * 1.6;
  m.lampMat.emissiveIntensity = 0.35 + night * 1.8 + cloud * day * 0.4;
  const lampOn = Math.max(night, (kind === 'fog' || kind === 'rain' || kind === 'thunder') ? 0.35 : cloud * 0.25);
  for (const pl of m.bayLights) pl.intensity = lampOn * 9;
  m.uplightMat.opacity = night * 0.12;
  if (m.bloom) { m.bloom.strength = 0.05 + night * 0.28; m.bloom.threshold = night > 0.5 ? 1.6 : 4.0; m.bloom.radius = 0.4; } // day: only very bright highlights glow; night: lamps and string lights
  if (m.flora) m.flora.uWind.value = kind === 'thunder' ? 3 : kind === 'rain' ? 1.8 : 1;
  m.hemi.groundColor.copy(C(0x5a5a40).lerp(C(0x1a1a24), night));
  m.dust.material.opacity = 0.15 + 0.55 * day * (1 - cloud * 0.6);
  // 屋顶上的雨痕 / 积雪
  m.rainTarget = kind === 'thunder' ? 1 : kind === 'rain' ? 0.75 : 0; if (m.rainU) m.rainU.uNight.value = night;
  if (m.streakU && m.sunWind) m.streakU.uWind.value.copy(m.sunWind);
  const fx = kind === 'snow' ? m.snowTex : null;
  m.roofFx.visible = !!fx; if (fx) { m.roofFx.material.map = fx; m.roofFx.material.opacity = kind === 'snow' ? 0.95 : 0.75; m.roofFx.material.needsUpdate = true; }
  m.leaks.forEach((d) => { d.visible = kind === 'rain' || kind === 'thunder'; });
  if (m.skylineMat) { const fogK = kind === 'fog' ? 0.92 : kind === 'rain' || kind === 'thunder' ? 0.55 : kind === 'snow' ? 0.6 : 0.25 + cloud * 0.25; m.skylineMat.color.copy(C(0x4a5262).lerp(C(0x1a1e2a), night)).lerp(bot, fogK); m.skylineGlow.opacity = (0.08 + night * 0.85) * (kind === 'fog' ? 0.25 : 1); }
  if (m.clockFaces) for (const f of m.clockFaces) f.material.emissiveIntensity = 0.12 + night * 0.9;
  m.renderer.toneMappingExposure = 0.95 + night * 0.08;
}

export function animateGlass(m, dt, t) {
  if (m.rainU) { const r = m.rainU.uRain; r.value += (m.rainTarget - r.value) * Math.min(1, dt * 0.8); if (Math.abs(r.value - m.rainTarget) < 0.005) r.value = m.rainTarget; m.rainU.uTime.value = t; const on = r.value > 0.01; m.rainGlass.visible = on; m.rainStreaks.visible = on; }
  if (m.clockHands) { const d = new Date(); const mi = d.getMinutes() + d.getSeconds() / 60, hr = (d.getHours() % 12) + mi / 60; for (const c of m.clockHands) { c.mh.rotation.z = -c.face * (mi / 60) * Math.PI * 2; c.hh.rotation.z = -c.face * (hr / 12) * Math.PI * 2; } }
  if (m.flora) m.flora.uTime.value = t;
  if (m.flags) for (const f of m.flags) { const p = f.geo.attributes.position, b = f.base; for (let i = 0; i < p.count; i++) { const x = b[i * 3], y = b[i * 3 + 1], k = x / f.fw; p.setZ(i, Math.sin(x * 3.2 - t * 4.2 + f.ph) * 0.13 * k + Math.sin(y * 4 + x * 2 - t * 2.7) * 0.04 * k); } p.needsUpdate = true; f.geo.computeVertexNormals(); }
  if (m.guards) for (const g of m.guards) { // at attention, then every 16 s a few paces outward and back
    const cyc = (t + g.ph * 3) % 16, sg = Math.sign(g.x0), step = cyc < 4 ? Math.sin(cyc * Math.PI * 2) : 0;
    g.G.position.z = 4.25 + (cyc < 2 ? cyc / 2 : cyc < 4 ? (4 - cyc) / 2 : 0) * 1.1; g.G.rotation.y = cyc >= 2 && cyc < 4 ? Math.PI : 0; void sg;
    g.legs[0].rotation.x = step * 0.45; g.legs[1].rotation.x = -step * 0.45; g.arms[0].rotation.x = -step * 0.55; g.arms[1].rotation.x = step * 0.55; }
  if (m.roofFx.visible && m.roofFx.material.map) m.roofFx.material.map.offset.y -= dt * (m.roofFx.material.map === m.snowTex ? 0.01 : 0.4);
  for (const s of m.sprays) { const p = s.geometry.attributes.position, ph = s.userData.ph; for (let i = 0; i < p.count; i++) { const k = (t * 0.6 + ph[i]) % 1; const a = ph[i] * 40; const r = k * 0.55; p.setXYZ(i, Math.cos(a) * r, 0.5 * k * 2 - 1.2 * k * k * 2 + 0.05, Math.sin(a) * r); } p.needsUpdate = true; }
  for (const d of m.leaks) { if (!d.visible) continue; const p = d.geometry.attributes.position, ph = d.userData.ph; for (let i = 0; i < p.count; i++) { const k = (t * 0.9 + ph[i]) % 1; p.setY(i, d.userData.top * (1 - k * k)); } p.needsUpdate = true; }
}
