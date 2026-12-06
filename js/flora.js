// Glasshouse planting. Now London / English-garden plants: silver birch, weeping willow by the ponds, British ferns, hydrangea,
// foxglove, lavender, box balls, English roses, ivy, hanging baskets, water lilies and London planes outside.
// (The older tropical plants — palm, tree fern, monstera, banana, elephant ear — are kept below but no longer planted.)
// Leaves are curved, folded strips with colour gradients (dark at the base, light at the tip) and sway gently in the air.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const C = (h) => new THREE.Color(h);
let seed = 7331; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// ---------- shared materials (vertex coloured, swaying) ----------
export const FLORA = { uTime: { value: 0 }, uWind: { value: 1 } };
function swayMat(opts, k = 1) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.62, ...opts });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = FLORA.uTime; sh.uniforms.uWind = FLORA.uWind;
    sh.vertexShader = 'uniform float uTime; uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec4 wp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        float h = max(0.0, wp.y - 0.4);
        float s = sin(uTime * 1.3 + wp.x * 0.6 + wp.z * 0.45) + 0.5 * sin(uTime * 2.7 + wp.z * 1.3);
        transformed.x += s * 0.012 * h * ${k.toFixed(2)} * uWind; transformed.z += cos(uTime * 1.1 + wp.x * 0.5) * 0.008 * h * ${k.toFixed(2)} * uWind; }`);
  };
  m.customProgramCacheKey = () => 'flora-' + k;
  return m;
}
export const leafMat = swayMat({ roughness: 0.55 }, 1);
const stiffMat = swayMat({ roughness: 0.7 }, 0.35);
const flowerMat = swayMat({ roughness: 0.45 }, 0.8);
const barkMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });

// ---------- geometry helpers ----------
function colorize(g, fn) { const p = g.attributes.position; const c = new Float32Array(p.count * 3); const col = new THREE.Color(); for (let i = 0; i < p.count; i++) { fn(col, i, p); c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
function strip(g) { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'color'].includes(k)) n.deleteAttribute(k); if (!n.attributes.color) colorize(n, (c) => c.setRGB(1, 1, 1)); if (!n.attributes.normal) n.computeVertexNormals(); return n; }
const xf = (g, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) => { const o = new THREE.Object3D(); o.position.set(x, y, z); o.rotation.set(rx, ry, rz, 'YXZ'); o.scale.setScalar(s); o.updateMatrix(); g.applyMatrix4(o.matrix); return g; };

// A leaf blade along +z: width profile w(t), arching up then drooping, folded along the midrib (V cross-section).
function blade(len, wFn, { droop = 0.5, lift = 0.3, fold = 0.25, segs = 8, c0 = 0x2f5a26, c1 = 0x7fae4e, vein = 0.12, twist = 0 } = {}) {
  const pos = [], col = []; const a = C(c0), b = C(c1), tmp = new THREE.Color();
  const pt = (t, side) => { const w = wFn(t) * side; const y = len * (lift * t - droop * t * t); const tw = twist * t; const xx = w * Math.cos(tw), yy = -Math.abs(w) * fold + w * Math.sin(tw); return [xx, y + yy, len * t]; };
  const cc = (t, side) => { tmp.copy(a).lerp(b, Math.pow(t, 0.8)); if (side === 0) tmp.offsetHSL(0, -0.05, vein); return [tmp.r, tmp.g, tmp.b]; };
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs;
    for (const s of [-1, 1]) {
      const A = pt(t0, 0), B = pt(t1, 0), Cc = pt(t1, s), D = pt(t0, s);
      const ca = cc(t0, 0), cb = cc(t1, 0), ccc = cc(t1, s), cd = cc(t0, s);
      pos.push(...A, ...B, ...Cc, ...A, ...Cc, ...D); col.push(...ca, ...cb, ...ccc, ...ca, ...ccc, ...cd);
    }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
const lance = (w) => (t) => w * Math.sin(Math.PI * Math.pow(t, 0.75)) * (1 - 0.15 * t);
const heart = (w) => (t) => w * Math.pow(Math.sin(Math.PI * Math.min(1, t * 1.05)), 0.6) * (t < 0.25 ? 0.6 + t * 1.6 : 1) * (1 - t * 0.35);
// curved stem / trunk: a tube along points with a radius function and bark colours
function stem(points, rFn, { radial = 7, tubular = 16, c0 = 0x5a4632, c1 = 0x8a7458, rings = 0 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points); const g = new THREE.TubeGeometry(curve, tubular, 1, radial, false);
  const p = g.attributes.position; const fr = curve.computeFrenetFrames(tubular, false); const v = new THREE.Vector3();
  for (let i = 0; i <= tubular; i++) { const t = i / tubular; const c = curve.getPointAt(t); const r = rFn(t) * (rings ? 1 + 0.08 * Math.sin(t * rings * Math.PI * 2) : 1); for (let j = 0; j <= radial; j++) { const k = i * (radial + 1) + j; v.fromBufferAttribute(p, k).sub(c).normalize().multiplyScalar(r).add(c); p.setXYZ(k, v.x, v.y, v.z); } }
  g.computeVertexNormals(); const a = C(c0), b = C(c1);
  colorize(g, (col, i) => { const t = Math.floor(i / (radial + 1)) / tubular; col.copy(a).lerp(b, rings ? 0.5 + 0.5 * Math.sin(t * rings * Math.PI * 2) : t); });
  void fr; return strip(g);
}

// ---------- plants (each returns { leaf:[geos], bark:[geos], flower:[geos], stiff:[geos] } in local space) ----------
function pinnateFrond(len, n, leafLen, { droop = 0.9, c0 = 0x2c5522, c1 = 0x6f9f45, pinnaW = 0.035, curl = 0 } = {}) {
  const parts = [];
  const rach = (t) => new THREE.Vector3(0, len * (0.45 * t - droop * 0.55 * t * t), len * t);
  parts.push(stem([0, 0.25, 0.5, 0.75, 1].map(rach), (t) => 0.018 * (1 - t * 0.8), { radial: 4, tubular: 8, c0: 0x4a5a2a, c1: 0x7a8a48 }));
  for (let i = 1; i < n; i++) {
    const t = i / n; const p = rach(t); const tan = rach(Math.min(1, t + 0.02)).sub(p).normalize();
    const pitch = Math.atan2(-tan.y, tan.z);
    const L = leafLen * Math.sin(Math.PI * (0.15 + 0.85 * t)) * (1 - 0.25 * t);
    for (const s of [-1, 1]) {
      const g = blade(L, lance(pinnaW * (1 + 0.6 * Math.sin(Math.PI * t))), { droop: 0.6 + curl, lift: 0.1, fold: 0.4, segs: 3, c0, c1, vein: 0.06 });
      g.rotateY(s * (1.25 - 0.35 * t)); g.rotateX(pitch); g.translate(p.x, p.y, p.z); parts.push(strip(g));
    }
  }
  return mergeGeometries(parts, false);
}
export function palm(H, s = rnd()) {
  const bend = (rnd() - 0.5) * 0.6; const pts = [0, 0.33, 0.66, 1].map((t) => new THREE.Vector3(Math.sin(t * 2 + s) * 0.15 * t + bend * t * t, H * t, Math.cos(t * 1.7 + s) * 0.1 * t));
  const bark = [stem(pts, (t) => 0.17 - 0.05 * t, { radial: 9, tubular: 26, rings: 22, c0: 0x6b5a45, c1: 0x9a8668 })];
  const top = pts[3]; const leaf = [];
  const frond = pinnateFrond(2.6, 26, 0.75, { droop: 1.0 });
  for (let i = 0; i < 18; i++) { const g = frond.clone(); const young = i > 13; g.scale(young ? 0.7 : 1, 1, young ? 0.7 : 1); g.rotateX(young ? -0.7 : -0.15 + (i % 3) * 0.12); g.rotateY(i * 2.39996 + s); g.translate(top.x, top.y, top.z); leaf.push(g); }
  // coconut-like cluster + leaf boots at the crown
  const boot = new THREE.SphereGeometry(0.24, 10, 8); boot.scale(1, 1.4, 1); bark.push(strip(colorize(xf(boot, top.x, top.y - 0.15, top.z), (c) => c.set(0x5d4a33))));
  return { leaf, bark };
}
export function treeFern(H) {
  const pts = [0, 0.5, 1].map((t) => new THREE.Vector3(Math.sin(t * 2) * 0.05, H * t, 0));
  const bark = [stem(pts, (t) => 0.16 - 0.03 * t, { radial: 9, tubular: 14, rings: 30, c0: 0x3a2a1e, c1: 0x5e4630 })];
  const frond = pinnateFrond(2.0, 30, 0.42, { droop: 0.75, c0: 0x2a4e1c, c1: 0x7cab3e, pinnaW: 0.05, curl: 0.3 });
  const leaf = []; for (let i = 0; i < 14; i++) { const g = frond.clone(); g.rotateX(i > 10 ? -0.9 : -0.25); g.rotateY(i * 2.39996); g.translate(pts[2].x, H, 0); leaf.push(g); }
  return { leaf, bark };
}
export function bostonFern(s = 1) {
  const fr = pinnateFrond(0.9, 22, 0.13, { droop: 1.3, c0: 0x335f22, c1: 0x8fbd52, pinnaW: 0.022 });
  const leaf = []; for (let i = 0; i < 16; i++) { const g = fr.clone(); g.scale(0.8 + rnd() * 0.4, 1, 0.8 + rnd() * 0.4); g.rotateX(-0.5 - rnd() * 0.5); g.rotateY(i * 2.39996); leaf.push(g); }
  const m = mergeGeometries(leaf, false); m.scale(s, s, s); return m;
}
export function elephantEar(s = 1) {
  const parts = [];
  for (let i = 0; i < 6; i++) {
    const a = i * 2.39996 + rnd(); const h = 0.8 + rnd() * 0.6; const tilt = 0.5 + rnd() * 0.3;
    const top = new THREE.Vector3(Math.sin(a) * 0.35, h, Math.cos(a) * 0.35);
    parts.push(stem([new THREE.Vector3(0, 0, 0), new THREE.Vector3(top.x * 0.4, h * 0.6, top.z * 0.4), top], () => 0.018, { radial: 5, tubular: 6, c0: 0x3e5a2a, c1: 0x6b8a40 }));
    const L = 0.75 + rnd() * 0.3; const g = blade(L, heart(0.33), { droop: 0.55, lift: 0.15, fold: 0.15, segs: 10, c0: 0x1f4a1c, c1: 0x4f8a36, vein: 0.18 });
    g.translate(0, 0, -L * 0.18); g.rotateX(tilt); g.rotateY(a); g.translate(top.x, top.y, top.z); parts.push(strip(g));
  }
  const m = mergeGeometries(parts, false); m.scale(s, s, s); return m;
}
function monsteraLeafGeo(L) {
  const sh = new THREE.Shape(); const W = L * 0.48; const N = 9;
  sh.moveTo(0, 0);
  for (let i = 0; i <= N; i++) { const t = i / N; const ang = -Math.PI / 2 + t * Math.PI; const r = Math.sin(t * Math.PI) * 0.2 + 0.8; const x = Math.cos(ang) * W * r, y = L * 0.5 + Math.sin(ang) * L * 0.5; if (i > 0 && i < N && i % 2 === 0) { sh.lineTo(x * 0.45, y * 0.9 + L * 0.03); } sh.lineTo(x, y); }
  for (let i = N; i >= 0; i--) { const t = i / N; const ang = -Math.PI / 2 + t * Math.PI; const r = Math.sin(t * Math.PI) * 0.2 + 0.8; const x = -Math.cos(ang) * W * r, y = L * 0.5 + Math.sin(ang) * L * 0.5; if (i > 0 && i < N && i % 2 === 0) sh.lineTo(x * 0.45, y * 0.9 + L * 0.03); sh.lineTo(x, y); }
  for (let k = 0; k < 4; k++) { const h = new THREE.Path(); const y = L * (0.3 + k * 0.14); for (const s of [-1, 1]) { const hh = new THREE.Path(); hh.absellipse(s * W * 0.35, y, W * 0.06, L * 0.04, 0, Math.PI * 2, false); sh.holes.push(hh); } void h; }
  const g = new THREE.ShapeGeometry(sh, 6); g.rotateX(-Math.PI / 2); // lies flat, pointing -z → flip to +z
  g.rotateY(Math.PI); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), x = p.getX(i); p.setY(i, 0.3 * z - 0.55 * z * z / L - Math.abs(x) * 0.18); } g.computeVertexNormals();
  return strip(colorize(g, (c, i, pp) => { const t = pp.getZ(i) / L; c.set(0x1d4a20).lerp(C(0x3f7a34), t).offsetHSL(0, 0, Math.abs(pp.getX(i)) < 0.02 ? 0.1 : 0); }));
}
export function monstera(s = 1) {
  const parts = [];
  for (let i = 0; i < 7; i++) {
    const a = i * 2.39996 + rnd(); const h = 0.5 + rnd() * 0.7; const top = new THREE.Vector3(Math.sin(a) * 0.45, h, Math.cos(a) * 0.45);
    parts.push(stem([new THREE.Vector3(0, 0, 0), new THREE.Vector3(top.x * 0.5, h * 0.8, top.z * 0.5), top], () => 0.015, { radial: 5, tubular: 6, c0: 0x3a5a28, c1: 0x5a7a38 }));
    const g = monsteraLeafGeo(0.55 + rnd() * 0.25); g.rotateX(0.35 + rnd() * 0.3); g.rotateY(a); g.translate(top.x, top.y, top.z); parts.push(g);
  }
  const m = mergeGeometries(parts, false); m.scale(s, s, s); return m;
}
export function banana(H = 2.4) {
  const bark = [stem([0, 0.5, 1].map((t) => new THREE.Vector3(0, H * 0.55 * t, 0)), (t) => 0.13 - 0.04 * t, { radial: 9, tubular: 6, c0: 0x5d6a3a, c1: 0x8a9a5a })];
  const leaf = [];
  for (let i = 0; i < 8; i++) {
    const L = 1.5 + rnd() * 0.5; const torn = (t) => 0.2 * Math.sin(Math.PI * Math.pow(t, 0.7)) * (Math.sin(t * 40 + i) > 0.85 ? 0.55 : 1);
    const g = blade(L, torn, { droop: 0.7, lift: 0.9, fold: 0.08, segs: 22, c0: 0x2f6a2a, c1: 0x7cb04c, vein: 0.2 });
    g.rotateX(i > 5 ? -0.5 : -0.1); g.rotateY(i * 2.39996); g.translate(0, H * 0.55, 0); leaf.push(g);
  }
  return { leaf, bark };
}
// rounded flowering shrub: small leaves + clustered blossoms
export function flowerShrub(color = 0xd77a9c, s = 1) {
  const leaf = [], flower = []; const lf = blade(0.14, lance(0.04), { droop: 0.3, segs: 2, c0: 0x24461c, c1: 0x4a7a32 });
  for (let i = 0; i < 70; i++) { const u = rnd() * Math.PI * 2, v = Math.acos(rnd() * 1.6 - 0.6); const r = 0.45; const p = new THREE.Vector3(Math.sin(v) * Math.cos(u) * r, 0.35 + Math.cos(v) * r * 0.85, Math.sin(v) * Math.sin(u) * r); const g = lf.clone(); g.rotateX(-0.6 + rnd()); g.rotateY(u + Math.PI / 2); g.translate(p.x, p.y, p.z); leaf.push(strip(g)); }
  const petal = new THREE.SphereGeometry(0.03, 5, 4); const base = C(color);
  for (let k = 0; k < 9; k++) { const u = rnd() * Math.PI * 2, v = Math.acos(rnd() * 1.2 - 0.2); const r = 0.47; const cx = Math.sin(v) * Math.cos(u) * r, cy = 0.38 + Math.cos(v) * r * 0.85, cz = Math.sin(v) * Math.sin(u) * r; for (let j = 0; j < 14; j++) { const g = petal.clone(); const t = new THREE.Color().copy(base).offsetHSL((rnd() - 0.5) * 0.05, 0, (rnd() - 0.5) * 0.12); flower.push(strip(colorize(xf(g, cx + (rnd() - 0.5) * 0.12, cy + (rnd() - 0.5) * 0.1, cz + (rnd() - 0.5) * 0.12), (c) => c.copy(t)))); } }
  const L = mergeGeometries(leaf, false), F = mergeGeometries(flower, false); L.scale(s, s, s); F.scale(s, s, s); return { leaf: L, flower: F };
}
export function grassTuft(s = 1) { const parts = []; for (let i = 0; i < 14; i++) { const g = blade(0.35 + rnd() * 0.25, (t) => 0.012 * (1 - t), { droop: 0.5, lift: 1.6, fold: 0.3, segs: 4, c0: 0x3f5a26, c1: 0xa9b060 }); g.rotateY(rnd() * Math.PI * 2); g.translate((rnd() - 0.5) * 0.1, 0, (rnd() - 0.5) * 0.1); parts.push(g); } const m = mergeGeometries(parts, false); m.scale(s, s, s); return m; }
// trailing pothos strand from a basket: a hanging curve with heart leaves
export function trailingStrand(len) {
  const parts = []; const pts = [0, 0.33, 0.66, 1].map((t) => new THREE.Vector3(Math.sin(t * 3) * 0.08 * t + t * 0.12, -len * t, Math.cos(t * 2.4) * 0.05 * t));
  parts.push(stem(pts, () => 0.005, { radial: 3, tubular: 10, c0: 0x4f6a2c, c1: 0x6f8a3c }));
  const curve = new THREE.CatmullRomCurve3(pts);
  for (let i = 1; i < 12; i++) { const p = curve.getPointAt(i / 12); const g = blade(0.09 + rnd() * 0.04, heart(0.045), { droop: 0.4, segs: 4, c0: 0x1c3a18, c1: 0x4a7034, vein: 0.2 }); g.rotateX(0.6 + rnd()); g.rotateY(rnd() * Math.PI * 2); g.translate(p.x, p.y, p.z); parts.push(g); }
  return mergeGeometries(parts, false);
}
// ivy climbing a column from the ground up to height H
export function ivy(H, r = 0.1) {
  const parts = []; const lf = blade(0.07, heart(0.04), { droop: 0.2, segs: 3, c0: 0x1e3d1a, c1: 0x3f6a2c, vein: 0.2 });
  for (let i = 0; i < Math.round(H * 40); i++) { const t = i / (H * 40); const a = t * 9 + rnd() * 2; const y = t * H; const g = lf.clone(); g.rotateX(-0.5 + rnd() * 0.6); g.rotateY(a + Math.PI / 2); g.translate(Math.cos(a) * (r + 0.02), y, Math.sin(a) * (r + 0.02)); parts.push(g); }
  return mergeGeometries(parts, false);
}
// water lily: pad with a slit + a pink flower
export function lily(withFlower) {
  const leaf = [], flower = [];
  const pad = new THREE.CircleGeometry(0.16 + rnd() * 0.08, 18, 0.25, Math.PI * 2 - 0.5); pad.rotateX(-Math.PI / 2); leaf.push(strip(colorize(pad, (c, i, p) => c.set(0x3d6a2a).lerp(C(0x6c9a40), Math.hypot(p.getX(i), p.getZ(i)) * 4))));
  if (withFlower) for (let ring = 0; ring < 2; ring++) for (let k = 0; k < 8; k++) { const g = blade(0.09 - ring * 0.02, lance(0.03), { droop: -0.6, lift: 0.9 + ring * 0.6, fold: 0.3, segs: 3, c0: 0xf6d6e2, c1: 0xe0789a }); g.rotateY(k * Math.PI / 4 + ring * 0.4); g.translate(0.04, 0.01, 0.02); flower.push(g); }
  return { leaf, flower };
}
// a tree outside: branching trunk + lumpy clusters of leaves
export function outsideTree(h) {
  const trunk = stem([0, 0.5, 1].map((t) => new THREE.Vector3(Math.sin(t * 2) * 0.3, h * 0.55 * t, 0)), (t) => 0.32 - 0.15 * t, { radial: 7, tubular: 8, c0: 0x7d7660, c1: 0xb4ad8c });
  { const p = trunk.attributes.position, col = trunk.attributes.color; for (let i = 0; i < p.count; i++) { const n = Math.sin(p.getX(i) * 13 + p.getY(i) * 4) * Math.sin(p.getZ(i) * 11 - p.getY(i) * 3); const c = n > 0.25 ? [0.78, 0.76, 0.62] : n < -0.3 ? [0.42, 0.4, 0.32] : [0.62, 0.6, 0.48]; col.setXYZ(i, ...c); } } // London plane: camouflage bark
  const bark = [trunk];
  const leaf = []; const base = C(0x4a6e34);
  for (let i = 0; i < 22; i++) { const r = h * (0.12 + rnd() * 0.09); let g = new THREE.IcosahedronGeometry(r, 2); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g); const p = g.attributes.position; const ph = rnd() * 9; for (let k = 0; k < p.count; k++) { const X = p.getX(k) / r, Y = p.getY(k) / r, Z = p.getZ(k) / r; const d = 1 + 0.16 * Math.sin(X * 5 + ph) * Math.sin(Y * 4 + Z * 3 + ph) + 0.08 * Math.sin(Z * 9 + X * 7); p.setXYZ(k, p.getX(k) * d, p.getY(k) * d * 0.85, p.getZ(k) * d); } g.computeVertexNormals(); const a = rnd() * Math.PI * 2, rr = rnd() * h * 0.28; const tint = base.clone().offsetHSL((rnd() - 0.5) * 0.04, 0, (rnd() - 0.4) * 0.12); leaf.push(strip(colorize(xf(g, Math.cos(a) * rr, h * (0.55 + rnd() * 0.35), Math.sin(a) * rr), (c, k, pp) => c.copy(tint).offsetHSL(0, 0, pp.getY(k) / r * 0.06)))); }
  return { leaf, bark };
}

// ---------- London planting: native & classic English-garden plants ----------
// silver birch: slender white trunk with black marks, fine drooping twigs with small pale leaves
export function silverBirch(H) {
  const lean = (rnd() - 0.5) * 0.4;
  const pts = [0, 0.33, 0.66, 1].map((t) => new THREE.Vector3(lean * t * t + Math.sin(t * 3 + H) * 0.05, H * t, Math.cos(t * 2 + H) * 0.04));
  const trunk = stem(pts, (t) => 0.12 - 0.08 * t, { radial: 8, tubular: 22, c0: 0xe9e5da, c1: 0xf4f1e8 });
  const p = trunk.attributes.position, col = trunk.attributes.color;
  for (let i = 0; i < p.count; i++) { const y = p.getY(i), x = p.getX(i), z = p.getZ(i); if (Math.sin(y * 21 + Math.sin(x * 50 + z * 40) * 2.2) > 0.8 || (y < 0.5 && Math.sin(x * 90 + z * 70 + y * 30) > 0.2)) col.setXYZ(i, 0.13, 0.12, 0.11); }
  const bark = [trunk], leaf = []; const curve = new THREE.CatmullRomCurve3(pts);
  for (let b = 0; b < 9; b++) {
    const t0 = 0.4 + (b / 9) * 0.55; const o = curve.getPointAt(t0); const a = b * 2.39996 + rnd(); const L = H * (0.28 - 0.12 * (t0 - 0.4));
    const bp = [0, 0.35, 0.7, 1].map((t) => new THREE.Vector3(o.x + Math.cos(a) * L * t, o.y + L * (0.5 * t - 0.65 * t * t), o.z + Math.sin(a) * L * t));
    bark.push(stem(bp, (t) => 0.035 * (1 - t * 0.85), { radial: 4, tubular: 6, c0: 0x4d3f36, c1: 0x6b5a4c }));
    const bc = new THREE.CatmullRomCurve3(bp);
    for (let k = 0; k < 34; k++) { const q = bc.getPointAt(0.25 + rnd() * 0.75); const g = blade(0.07 + rnd() * 0.03, lance(0.026), { droop: 0.4, lift: 0.1, fold: 0.15, segs: 2, c0: 0x5c7a2c, c1: 0xa7c25e, vein: 0.05 });
      g.rotateX(0.6 + rnd() * 1.4); g.rotateY(rnd() * 6.28); g.translate(q.x + (rnd() - 0.5) * 0.25, q.y - rnd() * 0.35, q.z + (rnd() - 0.5) * 0.25); leaf.push(strip(g)); }
  }
  return { leaf, bark };
}
// weeping willow: short rough trunk, arching limbs and long hanging curtains of narrow leaves
export function weepingWillow(H) {
  const pts = [0, 0.5, 1].map((t) => new THREE.Vector3(Math.sin(t * 2) * 0.12, H * 0.5 * t, 0));
  const bark = [stem(pts, (t) => 0.24 - 0.09 * t, { radial: 9, tubular: 10, rings: 6, c0: 0x3e3226, c1: 0x5f4f3c })]; const leaf = [];
  const top = pts[2];
  for (let b = 0; b < 12; b++) {
    const a = b * 0.5236 + rnd() * 0.3; const L = H * (0.34 + rnd() * 0.12); const up = 0.5 + rnd() * 0.3; // arch up, then droop at the tips
    const bp = [0, 0.3, 0.65, 1].map((t) => new THREE.Vector3(top.x + Math.cos(a) * L * t * 0.9, top.y + L * (up * t - (up + 0.25) * t * t), top.z + Math.sin(a) * L * t * 0.9));
    bark.push(stem(bp, (t) => 0.07 * (1 - t * 0.8), { radial: 5, tubular: 8, c0: 0x4a3c2e, c1: 0x6a5a44 }));
    const bc = new THREE.CatmullRomCurve3(bp);
    for (let k = 0; k < 30; k++) { const r = bc.getPointAt(rnd()); const g = blade(0.14, lance(0.013), { droop: 1.4, lift: 0.1, fold: 0.2, segs: 2, c0: 0x6a8a38, c1: 0xc2cf78, vein: 0.05 }); g.rotateX(0.6 + rnd() * 1.6); g.rotateY(rnd() * 6.28); g.translate(r.x + (rnd() - 0.5) * 0.3, r.y + (rnd() - 0.3) * 0.3, r.z + (rnd() - 0.5) * 0.3); leaf.push(strip(g)); }
    for (let s = 0; s < 12; s++) {
      // long curtains of whippy shoots falling almost to the ground
      const q = bc.getPointAt(0.05 + (s / 12) * 0.95); const drop = q.y * (0.78 + rnd() * 0.18); const out = 0.15 + rnd() * 0.25;
      const sp = [0, 0.35, 0.7, 1].map((t) => new THREE.Vector3(q.x + Math.cos(a) * out * t * (1 - t * 0.5), q.y + 0.08 * Math.sin(t * Math.PI) - drop * t * t * 0.4 - drop * t * 0.6, q.z + Math.sin(a) * out * t * (1 - t * 0.5)));
      leaf.push(stem(sp, () => 0.006, { radial: 3, tubular: 6, c0: 0x8a9a48, c1: 0xb4c070 }));
      const sc = new THREE.CatmullRomCurve3(sp);
      for (let k = 0; k < 14; k++) { const r = sc.getPointAt(Math.min(1, (k + rnd()) / 14)); const g = blade(0.13 + rnd() * 0.06, lance(0.012), { droop: 1.6, lift: 0.1, fold: 0.2, segs: 2, c0: 0x6a8a38, c1: 0xc2cf78, vein: 0.05 });
        g.rotateX(1.3 + rnd() * 0.5); g.rotateY(rnd() * 6.28); g.translate(r.x, r.y, r.z); leaf.push(strip(g)); }
    }
  }
  return { leaf, bark };
}
// British fern (male fern / shuttlecock): upright crown of darker fronds
export function britishFern(s = 1) {
  const fr = pinnateFrond(0.85, 20, 0.12, { droop: 0.55, c0: 0x24451b, c1: 0x5f8a3a, pinnaW: 0.024 });
  const leaf = []; for (let i = 0; i < 12; i++) { const g = fr.clone(); g.scale(0.8 + rnd() * 0.4, 1, 0.8 + rnd() * 0.4); g.rotateX(-0.95 - rnd() * 0.35); g.rotateY(i * 2.39996); leaf.push(g); }
  const m = mergeGeometries(leaf, false); m.scale(s, s, s); return m;
}
// mophead hydrangea: a mound of broad leaves with big blue / pink / lilac flower balls
export function hydrangea(color = 0x7f9be0, s = 1) {
  const leaf = [], flower = []; const base = C(color);
  for (let i = 0; i < 46; i++) { const u = rnd() * 6.28, v = Math.acos(rnd() * 1.4 - 0.4); const r = 0.42; const g = blade(0.16 + rnd() * 0.05, heart(0.06), { droop: 0.4, lift: 0.2, fold: 0.2, segs: 3, c0: 0x1f3f1a, c1: 0x46703a, vein: 0.12 });
    g.rotateX(-0.4 + rnd() * 0.8); g.rotateY(u); g.translate(Math.sin(v) * Math.cos(u) * r, 0.3 + Math.cos(v) * r * 0.8, Math.sin(v) * Math.sin(u) * r); leaf.push(strip(g)); }
  for (let k = 0; k < 7; k++) { const u = rnd() * 6.28, v = Math.acos(rnd() * 1.1 - 0.1); const r = 0.44; const cx = Math.sin(v) * Math.cos(u) * r, cy = 0.36 + Math.cos(v) * r * 0.8, cz = Math.sin(v) * Math.sin(u) * r;
    let g = new THREE.IcosahedronGeometry(0.11 + rnd() * 0.04, 2); g.deleteAttribute('uv'); g = mergeVertices(g); const pp = g.attributes.position; for (let i = 0; i < pp.count; i++) { const d = 1 + 0.12 * Math.sin(pp.getX(i) * 120) * Math.sin(pp.getZ(i) * 110 + pp.getY(i) * 90); pp.setXYZ(i, pp.getX(i) * d, pp.getY(i) * d, pp.getZ(i) * d); } g.computeVertexNormals();
    const t = base.clone().offsetHSL((rnd() - 0.5) * 0.06, 0, (rnd() - 0.5) * 0.1); flower.push(strip(colorize(xf(g, cx, cy, cz), (c, i, p2) => c.copy(t).offsetHSL(0, 0, Math.sin(p2.getX(i) * 200 + p2.getY(i) * 170) * 0.06)))); }
  const L = mergeGeometries(leaf, false), F = mergeGeometries(flower, false); L.scale(s, s, s); F.scale(s, s, s); return { leaf: L, flower: F };
}
// foxglove: a rosette of soft leaves and tall spikes of hanging bells
export function foxglove(color = 0xb5508e, s = 1) {
  const leaf = [], flower = [], stiff = []; const base = C(color);
  for (let i = 0; i < 12; i++) { const g = blade(0.26 + rnd() * 0.08, lance(0.05), { droop: 0.7, lift: 0.4, fold: 0.25, segs: 4, c0: 0x2f4a24, c1: 0x6a8a48, vein: 0.1 }); g.rotateY(i * 2.39996); leaf.push(strip(g)); }
  const bell = new THREE.CylinderGeometry(0.028, 0.012, 0.055, 7, 1, true); bell.translate(0, -0.0275, 0); bell.rotateX(0.5);
  for (let sp = 0; sp < 3; sp++) {
    const H = 0.9 + rnd() * 0.5; const ox = (rnd() - 0.5) * 0.2, oz = (rnd() - 0.5) * 0.2;
    const pts = [0, 0.5, 1].map((t) => new THREE.Vector3(ox + Math.sin(t * 2 + sp) * 0.03, H * t, oz));
    stiff.push(stem(pts, (t) => 0.012 * (1 - t * 0.6), { radial: 4, tubular: 6, c0: 0x3e5a2a, c1: 0x6a7a44 }));
    for (let k = 0; k < 20; k++) { const t = 0.45 + (k / 20) * 0.52; const g = bell.clone(); g.scale(1 - t * 0.4, 1 - t * 0.4, 1 - t * 0.4); g.rotateY(k * 2.1 + sp); const tint = base.clone().offsetHSL(0, 0, (rnd() - 0.5) * 0.1);
      flower.push(strip(colorize(xf(g, pts[0].x + Math.sin(t * 2 + sp) * 0.03, H * t, oz), (c, i, p2) => c.copy(tint).offsetHSL(0, -0.1, p2.getY(i) > -0.02 ? 0.12 : -0.05)))); }
  }
  return { leaf: leaf.map((g) => xf(g, 0, 0, 0, 0, 0, 0, s)), flower: flower.map((g) => xf(g, 0, 0, 0, 0, 0, 0, s)), stiff: stiff.map((g) => xf(g, 0, 0, 0, 0, 0, 0, s)) };
}
// English lavender: a dome of grey-green needles and purple spikes
export function lavender(s = 1) {
  const stiff = [], flower = [];
  for (let i = 0; i < 60; i++) { const a = rnd() * 6.28, r = rnd() * 0.3; const g = blade(0.22 + rnd() * 0.1, (t) => 0.006 * (1 - t), { droop: 0.15, lift: 2.2, fold: 0, segs: 2, c0: 0x56664c, c1: 0x9aa88c, vein: 0 }); g.rotateX(-1.2 + r); g.rotateY(a); g.translate(Math.cos(a) * r, 0, Math.sin(a) * r); stiff.push(strip(g)); }
  for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, r = rnd() * 0.32; const h = 0.45 + rnd() * 0.15; const x = Math.cos(a) * r, z = Math.sin(a) * r;
    stiff.push(stem([new THREE.Vector3(x * 0.5, 0, z * 0.5), new THREE.Vector3(x, h * 0.7, z), new THREE.Vector3(x * 1.1, h, z * 1.1)], () => 0.004, { radial: 3, tubular: 4, c0: 0x6a7a56, c1: 0x8a9a74 }));
    const sp = new THREE.CylinderGeometry(0.012, 0.018, 0.1, 5); const t = C(0x7a5fb0).offsetHSL((rnd() - 0.5) * 0.04, 0, (rnd() - 0.5) * 0.1); flower.push(strip(colorize(xf(sp, x * 1.1, h + 0.05, z * 1.1), (c) => c.copy(t)))); }
  return { stiff: stiff.map((g) => xf(g, 0, 0, 0, 0, 0, 0, s)), flower: flower.map((g) => xf(g, 0, 0, 0, 0, 0, 0, s)) };
}
// clipped box ball: the classic London front-garden topiary
export function boxBall(s = 1) {
  let g = new THREE.IcosahedronGeometry(0.42, 4); g.deleteAttribute('uv'); g = mergeVertices(g); const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const d = 1 + 0.035 * Math.sin(x * 60 + y * 40) * Math.sin(z * 55) + 0.02 * Math.sin(x * 140 + z * 120); p.setXYZ(i, x * d, y * d * 0.92 + 0.4, z * d); }
  g.computeVertexNormals(); g = colorize(g.toNonIndexed(), (c, i, pp) => c.set(0x24421c).lerp(C(0x4f7a32), Math.max(0, Math.sin(pp.getX(i) * 90 + pp.getZ(i) * 70 + pp.getY(i) * 50)) * 0.7));
  g.scale(s, s, s); return { stiff: [strip(g)] };
}

// ---------- assembling into a few big meshes ----------
export class Planter {
  constructor() { this.leaf = []; this.bark = []; this.flower = []; this.stiff = []; this.inst = new Map(); }
  add(parts, x, y, z, ry = 0, s = 1) { for (const k of ['leaf', 'bark', 'flower', 'stiff']) for (const g of [].concat(parts[k] || [])) this[k].push(xf(strip(g.clone()), x, y, z, 0, ry, 0, s)); }
  instance(key, geo, mat, x, y, z, ry = 0, s = 1) { if (!this.inst.has(key)) this.inst.set(key, { geo, mat, m: [] }); this.inst.get(key).m.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, s, s))); }
  build(scene) {
    const out = [];
    const put = (list, mat, shadow = true) => { if (!list.length) return; for (let i = 0; i < list.length; i += 400) { const mesh = new THREE.Mesh(mergeGeometries(list.slice(i, i + 400), false), mat); mesh.castShadow = shadow; mesh.receiveShadow = true; scene.add(mesh); out.push(mesh); } };
    put(this.leaf, leafMat); put(this.bark, barkMat); put(this.flower, flowerMat, false); put(this.stiff, stiffMat);
    for (const { geo, mat, m } of this.inst.values()) { const im = new THREE.InstancedMesh(strip(geo), mat, m.length); m.forEach((x, i) => im.setMatrixAt(i, x)); im.castShadow = true; im.receiveShadow = true; scene.add(im); out.push(im); }
    return out;
  }
}
export const MATS = { leafMat, stiffMat, flowerMat, barkMat };
