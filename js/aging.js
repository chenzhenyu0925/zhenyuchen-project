// 天气老化：每件展品有一份永久的老化状态（0..1），按材料画到模型表面上
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const AGING_KEYS = ['moss', 'fungus', 'rust', 'mould', 'fade', 'crack', 'yellow'];
export const AGING_LABEL = { moss: 'Moss', fungus: 'Fungi', rust: 'Rust / patina', mould: 'Mould', fade: 'Fading', crack: 'Cracks', yellow: 'Yellowing' };
export const emptyState = () => Object.fromEntries(AGING_KEYS.map((k) => [k, 0]));

// 材质 → 材料类
export function kindOf(key = '') {
  if (/^(beech|oak|walnut|birch|cherry|teak|ebony|ply|bamboo)$/.test(key)) return 'wood';
  if (/^(chrome|steel|blacksteel|whitesteel)$/.test(key)) return 'steel';
  if (/^(brass|copper)$/.test(key)) return 'brass';
  if (/^leather/.test(key)) return 'leather';
  if (/^(cane|rush)$/.test(key)) return 'fibre';
  if (/^(paper|opal|alabaster)$/.test(key)) return 'paper';
  if (key === 'glass') return 'glass';
  if (/^(lac|plastic)/.test(key)) return 'paint';
  if (/^(marble|ceramic)$/.test(key)) return 'stone';
  return 'fabric';
}
// 每类材料对每种老化的敏感度
const SENS = {
  wood: { moss: 1, fungus: 1, mould: 0.5, fade: 0.8, crack: 0.8 },
  fibre: { moss: 0.6, fungus: 0.8, mould: 0.9, fade: 1, crack: 0.9 },
  fabric: { moss: 0.3, fungus: 0.5, mould: 1, fade: 1, crack: 0 },
  leather: { mould: 0.9, fade: 0.7, crack: 1 },
  steel: { rust: 1 }, brass: { rust: 0.8 },
  paint: { fade: 0.7, crack: 0.6, mould: 0.3 },
  paper: { yellow: 1, mould: 0.6, fade: 0.3 },
  stone: { moss: 0.4, mould: 0.3 }, glass: {},
};
export const organic = (k) => ['wood', 'fibre', 'fabric', 'leather'].includes(k);

// 位置的暴露程度由 glasshouse.js 的 glassExposure 计算：{ wet, sun, cold, leak, warm }

// ---------- 一天的天气 → 老化增量 ----------
export const RATE = 1; // 老化速度：从 6 月算起，种植床边、水池边、漏雨处已经很明显，中间过道只是轻微
export function dayDelta(day, ex) {
  // 温室里：空气本来就潮（喷雾、水池、植物蒸腾），外面下雨只会从破玻璃漏进来；玻璃挡掉一部分紫外线
  const damp = Math.min(1, 0.2 + (day.humid / 100) * 0.45 + Math.min(day.rainMM, 12) / 12 * 0.7 * (ex.leak || 0));
  const warm = Math.max(0, Math.min(1, ((day.tmax ?? 12) + (ex.warm || 0) - 3) / 15));
  const sun = Math.min(1, day.sunH / 10) * (0.5 + Math.min(day.uvMax, 8) / 16) * 0.85;
  const cold = Math.min(1, day.frostH / 12);
  const w = damp * ex.wet;
  const r = RATE;
  return {
    moss: r * 0.012 * w * warm,
    fungus: r * 0.009 * w * warm * (damp > 0.6 ? 1 : 0.25),
    rust: r * (0.014 * w + 0.006 * cold * ex.cold),
    mould: r * 0.009 * w * (0.4 + warm * 0.6),
    fade: r * 0.007 * sun * ex.sun,
    crack: r * 0.004 * (cold * ex.cold + sun * ex.sun * 0.4 + w * 0.2),
    yellow: r * (0.005 * sun * ex.sun + 0.003 * w),
  };
}
export function addDelta(state, d, k = 1) {
  for (const key of AGING_KEYS) state[key] = Math.min(1, Math.max(0, (state[key] || 0) + (d[key] || 0) * k));
  // 菌菇只在苔藓起来以后才会长
  state.fungus = Math.min(state.fungus, state.moss * 1.2 + state.mould * 0.4);
  return state;
}

// ---------- 着色器：把老化画在表面 ----------
// 形态变化：受潮的木头翘曲，藤编/织物/皮革中间塌陷（着色器和导出共用同一个公式）
const DEFORM_GLSL = `
  transformed.x += uWarp * 0.025 * sin(transformed.y * 5.0 + transformed.z * 2.0);
  transformed.z += uWarp * 0.015 * cos(transformed.y * 4.0 + transformed.x * 1.5);
  float agRR = length(transformed.xz);
  transformed.y -= uSag * 0.07 * (1.0 - smoothstep(0.0, 0.35, agRR)) * step(0.25, transformed.y);
`;
// ---------- the face changes the FORM of a piece (exaggerated, kept): in the piece's own space, y up, metres ----------
//   frown: it soaks up water — swells, the top sinks (the seat droops most) and the legs bow outwards
//   smile: it dries out — twists more the higher it goes, ripples, and a split opens into a gap
//   surprise: a leg gives — the whole piece leans over one foot
// P is the vertex in the piece's space, N its normal there; the same code runs on the piece and on its vines, moss and mushrooms.
export const FORM_GLSL = `
if (uFSag + uFSwell + uFTwist + uFSplit + uFTilt > 0.001) {
  vec3 pE = (agToEx * vec4(transformed, 1.0)).xyz; vec3 nE = normalize(mat3(agToEx) * objectNormal);
  float hgt = max(pE.y, 0.0); float rr = length(pE.xz);
  pE += nE * uFSwell * 0.018;
  pE.y -= uFSag * (0.20 * hgt + 0.10 * (1.0 - smoothstep(0.0, 0.45, rr)) * smoothstep(0.2, 0.5, hgt));
  pE.xz *= 1.0 + uFSag * 0.22 * sin(clamp(hgt / 0.55, 0.0, 1.0) * 3.14159);
  float fa = uFTwist * 0.55 * hgt; float fc = cos(fa), fs = sin(fa); pE.xz = vec2(fc * pE.x - fs * pE.z, fs * pE.x + fc * pE.z);
  pE.x += uFTwist * 0.05 * sin(hgt * 7.0 + pE.z * 3.0);
  pE.x += uFSplit * 0.07 * sign(pE.x + 0.0001) * smoothstep(0.1, 0.4, hgt);
  float ft = -uFTilt * 0.32; vec2 fq = pE.xy - vec2(0.32, 0.0); pE.xy = vec2(cos(ft) * fq.x - sin(ft) * fq.y, sin(ft) * fq.x + cos(ft) * fq.y) + vec2(0.32, 0.0);
  transformed = (inverse(agToEx) * vec4(pE, 1.0)).xyz;
}`;
export const FORM_KEYS = ['uFSag', 'uFSwell', 'uFTwist', 'uFSplit', 'uFTilt'];
export function makeFormUniforms() { const u = { uExInv: { value: new THREE.Matrix4() } }; for (const k of FORM_KEYS) u[k] = { value: 0 }; return u; }
// a growth material (vine, leaf, moss, mushroom) that bends with its piece: FU is the piece's shared form uniforms
export function formMaterial(src, FU) {
  const m = src.clone();
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, FU);
    sh.vertexShader = sh.vertexShader.replace('void main() {', `uniform float ${FORM_KEYS.join(', ')}; uniform mat4 uExInv;\nvoid main() {`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n mat4 agToEx = uExInv * modelMatrix;\n${FORM_GLSL}`); };
  m.customProgramCacheKey = () => 'form-v1-' + src.type; return m;
}
export function deformJS(pos, warp, sag) {
  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const x0 = x, z0 = z;
    x += warp * 0.025 * Math.sin(y * 5 + z0 * 2); z += warp * 0.015 * Math.cos(y * 4 + x0 * 1.5);
    const rr = Math.hypot(x, z); const t = Math.min(1, Math.max(0, rr / 0.35)); const ss = t * t * (3 - 2 * t);
    if (y >= 0.25) y -= sag * 0.07 * (1 - ss);
    pos.setXYZ(i, x, y, z);
  }
}
const NOISE = `
float agH(vec3 p){ p = fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float agN(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(agH(i),agH(i+vec3(1,0,0)),f.x),mix(agH(i+vec3(0,1,0)),agH(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(agH(i+vec3(0,0,1)),agH(i+vec3(1,0,1)),f.x),mix(agH(i+vec3(0,1,1)),agH(i+vec3(1,1,1)),f.x),f.y),f.z); }
float agF(vec3 p){ return agN(p)*0.55 + agN(p*2.1+7.0)*0.3 + agN(p*4.3+3.0)*0.15; }
`;
export function makeAgingUniforms() {
  return { uErode: { value: 0 }, uToEx: { value: new THREE.Matrix4() }, uFSag: { value: 0 }, uFSwell: { value: 0 }, uFTwist: { value: 0 }, uFSplit: { value: 0 }, uFTilt: { value: 0 }, uWarp: { value: 0 }, uSag: { value: 0 }, uMoss: { value: 0 }, uRust: { value: 0 }, uMould: { value: 0 }, uFade: { value: 0 }, uCrack: { value: 0 }, uYellow: { value: 0 }, uWet: { value: 0 }, uFrost: { value: 0 }, uRustCol: { value: new THREE.Color(0x7a3414) } };
}
export function applyAgingShader(material, kind) {
  if (material.userData.aging) return material.userData.aging;
  const u = makeAgingUniforms(); u.uNightRead = { value: 0 }; if (kind === 'brass') u.uRustCol.value.set(0x4f8a6e);
  material.userData.aging = u; material.userData.agingKind = kind;
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec3 vAgP; varying vec3 vAgN; varying vec3 vAgL; uniform float uWarp, uSag; uniform mat4 uToEx; uniform float ' + FORM_KEYS.join(', ') + ';\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + DEFORM_GLSL + '\n mat4 agToEx = uToEx;\n' + FORM_GLSL)
      .replace('#include <project_vertex>', '#include <project_vertex>\n vAgP = (modelMatrix * vec4(transformed,1.0)).xyz; vAgN = normalize(mat3(modelMatrix) * objectNormal); vAgL = (uToEx * vec4(transformed,1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `varying vec3 vAgP; varying vec3 vAgN; varying vec3 vAgL;
uniform float uMoss, uRust, uMould, uFade, uCrack, uYellow, uWet, uFrost, uErode, uNightRead; uniform vec3 uRustCol;
${NOISE}
void main() { float agR = 0.0; float agM = 0.0;
  float wearPatch = agF(vAgL * 8.0);
  float fissure = abs(agF(vAgL * 23.0 + vec3(2.1, 0.0, 4.7)) - 0.5);
  if (uErode > 0.001 && wearPatch < uErode * 0.84 && fissure < uErode * 0.13) discard; // weathered away: these bits are now particles`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 c = diffuseColor.rgb; vec3 P = vAgP; float up = clamp(vAgN.y, 0.0, 1.0);
  float n1 = agF(P*5.0), n2 = agF(P*17.0+11.0), n3 = agF(P*41.0+3.0);
  float g = dot(c, vec3(0.333));
  c = mix(c, vec3(g)*vec3(1.02,0.99,0.94) + 0.035, uFade*0.7); // sun takes the colour out but keeps its depth: red goes to dusty brick, blue to slate — not to pink
  c = mix(c, c*vec3(1.0,0.9,0.72), uYellow*0.7);
  c *= 1.0 - 0.16 * uErode * (1.0 - smoothstep(uErode - 0.09, uErode + 0.09, wearPatch));
  float cr = 1.0 - smoothstep(0.0, 0.018, abs(n2-0.5)); c *= 1.0 - cr*uCrack*0.75;
  float ms = smoothstep(0.0, 0.06, n3*0.6+n1*0.4 - (1.0-uMould*0.85)); c = mix(c, vec3(0.22,0.24,0.18)*(0.7+n2*0.5), ms*0.85);
  agR = smoothstep(0.0, 0.14, n2*0.55+n1*0.45 + up*0.15 - (1.12-uRust*0.88)); c = mix(c, uRustCol*(0.7+n3*0.6), agR);
  agM = smoothstep(0.0, 0.22, n1*0.5 + up*0.38 + n3*0.25 - (1.22-uMoss*0.92)); c = mix(c, mix(vec3(0.20,0.30,0.08), vec3(0.47,0.53,0.18), n2), agM*0.9);
  c *= 1.0 - uWet*0.32;
  float fr = uFrost*smoothstep(0.35, 0.9, up*0.7+n2*0.5); c = mix(c, vec3(0.9,0.94,1.0), fr);
  diffuseColor.rgb = c; agR = max(agR, ms*0.6);
}`)
      .replace('#include <opaque_fragment>', `float edgeLight = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 2.5);
  outgoingLight += uNightRead * (0.012 + edgeLight * 0.052) * mix(vec3(0.42,0.48,0.56), diffuseColor.rgb, 0.55);
  #include <opaque_fragment>`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
 roughnessFactor = mix(roughnessFactor, 0.95, max(agR, agM)); roughnessFactor = mix(roughnessFactor, 0.12, uWet*0.7);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
 metalnessFactor *= 1.0 - max(agR, agM);`);
  };
  material.customProgramCacheKey = () => 'aging-v4';
  material.needsUpdate = true;
  return u;
}
// 状态 → 这一块材质的 uniform
// how much of the surface has turned to dust (0 … 0.55)
export function erodeOf(st) {
  const d = Math.min(1, 0.5 * st.moss + 0.55 * st.rust + 0.45 * st.mould + 0.6 * st.crack + 0.15 * st.fade);
  const t = Math.max(0, Math.min(1, (d - 0.15) / 0.85)); return t * t * (3 - 2 * t) * 0.55;
}
export function shapeOf(kind, st) {
  const c = (v) => Math.max(0, Math.min(1, v));
  return {
    warp: ['wood', 'paint'].includes(kind) ? c(st.crack * 0.7 + st.moss * 0.6 - 0.25) : 0,
    sag: ['fibre', 'fabric', 'leather'].includes(kind) ? c(st.mould * 0.8 + st.moss * 0.5 - 0.15) : 0,
  };
}
export function setUniforms(u, kind, st, transient) {
  const s = SENS[kind] || SENS.fabric;
  const sh = shapeOf(kind, st); u.uWarp.value = sh.warp; u.uSag.value = sh.sag;
  u.uErode.value = erodeOf(st) * ({ glass: 0.25, stone: 0.5, paper: 0.8 }[kind] ?? 1);
  u.uMoss.value = (s.moss || 0) * st.moss; u.uRust.value = (s.rust || 0) * st.rust * (kind === 'steel' ? 1 : 0.9);
  u.uMould.value = (s.mould || 0) * st.mould; u.uFade.value = (s.fade || 0) * st.fade; u.uCrack.value = (s.crack || 0) * st.crack; u.uYellow.value = (s.yellow || 0) * st.yellow;
  u.uWet.value = transient.wet * (kind === 'glass' ? 0.3 : 1); u.uFrost.value = transient.frost;
}

// ---------- 菌菇：真的长出来的小几何体 ----------
let MUSH = null;
function mushParts() {
  if (MUSH) return MUSH;
  const stalk = new THREE.CylinderGeometry(0.006, 0.009, 0.035, 8); stalk.translate(0, 0.0175, 0);
  const cap = new THREE.SphereGeometry(0.02, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2); cap.scale(1, 0.6, 1); cap.translate(0, 0.033, 0);
  MUSH = { stalk, cap, stalkM: new THREE.MeshStandardMaterial({ color: 0xeee3cc, roughness: 0.8 }), caps: [0xb8673f, 0xd6a35a, 0x8a5a3c, 0xe9dcc0].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 })) };
  return MUSH;
}
// 在模型朝上的表面上找生长点（确定性：同一件展品每次一样）
export function growthSpots(model, seedStr, n = 30) {
  let h = 7; for (const ch of seedStr) h = (h * 31 + ch.charCodeAt(0)) >>> 0; const R = () => ((h = (h * 1103515245 + 12345) >>> 0) / 4294967296);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model); const meshes = []; model.traverse((o) => { if (o.isMesh && o.material.userData.agingKind && organic(o.material.userData.agingKind)) meshes.push(o); });
  const rc = new THREE.Raycaster(); const spots = [];
  for (let i = 0; i < n * 4 && spots.length < n; i++) {
    const x = box.min.x + R() * (box.max.x - box.min.x), z = box.min.z + R() * (box.max.z - box.min.z);
    rc.set(new THREE.Vector3(x, box.max.y + 0.5, z), new THREE.Vector3(0, -1, 0));
    const hit = rc.intersectObjects(meshes, false)[0];
    if (hit && hit.face) { const nrm = hit.face.normal.clone().transformDirection(hit.object.matrixWorld); if (nrm.y > 0.5) spots.push({ p: hit.point, s: 0.6 + R() * 0.9, c: Math.floor(R() * 4), r: R() * 6 }); }
  }
  return spots;
}
export function buildMushrooms(spots, count, parent, drama = 0, prev = 0) {
  const P = mushParts(); const g = new THREE.Group(); const pops = [];
  for (let i = 0; i < Math.min(count, spots.length); i++) {
    const sp = spots[i]; const m = new THREE.Group();
    m.add(new THREE.Mesh(P.stalk, P.stalkM), new THREE.Mesh(P.cap, drama && i % 4 === 1 ? glowCap() : P.caps[sp.c]));
    // 一处长 1–3 个（夸张模式 2–5 个），大小不一
    const k = drama ? 2 + (i % 4) : 1 + (i % 3);
    for (let j = 1; j < k; j++) { const m2 = m.clone(); m2.position.set(Math.cos(sp.r + j) * 0.025, 0, Math.sin(sp.r + j) * 0.025); m2.scale.setScalar(0.6); m.add(m2); }
    const local = parent.worldToLocal(sp.p.clone()); m.position.copy(local); const sc = sp.s * (drama ? 1.5 + (i % 5) * 0.25 : 1); m.scale.setScalar(sc); m.rotation.y = sp.r; g.add(m);
    if (drama && i >= prev) { m.scale.setScalar(0.001); pops.push([m, sc, (i - prev) * 70]); }
  }
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  if (pops.length) popIn(pops);
  return g;
}
// 新长出来的：从 0 弹出来（略微过冲再回落）
function popIn(list, dur = 650) {
  const t0 = performance.now();
  const step = () => { let live = false; const t = performance.now() - t0;
    for (const [o, s, d] of list) { const k = Math.max(0, Math.min(1, (t - d) / dur)); if (k < 1) live = true; const e = k < 1 ? 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2) : 1; o.scale.setScalar(Math.max(0.001, s * e)); }
    if (live) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
let GLOW = null; function glowCap() { return GLOW || (GLOW = new THREE.MeshStandardMaterial({ color: 0xffe2b0, emissive: 0xff9a40, emissiveIntensity: 0.9, roughness: 0.5 })); }

// ---------- 苔藓垫：一团团凹凸的绿色，铺在朝上的表面（只在夸张模式） ----------
const mossM = new THREE.MeshStandardMaterial({ color: 0x5f7f2c, roughness: 1, vertexColors: true });
export function buildMossCushions(spots, level, parent, big = 1) {
  const g = new THREE.Group(); if (!spots || level <= 0.02) return g;
  const n = Math.min(spots.length, Math.ceil(level * spots.length * 0.3 * big)); const list = [];
  for (let i = 0; i < n; i++) {
    const sp = spots[(i * 7) % spots.length]; const r = (0.03 + sp.s * 0.035) * (0.5 + level * 1.1) * (1 + (big - 1) * 0.6);
    let geo = new THREE.IcosahedronGeometry(r, 2); geo.deleteAttribute('uv'); geo.deleteAttribute('normal'); geo = mergeVerts(geo);
    const p = geo.attributes.position; const col = new Float32Array(p.count * 3); const c = new THREE.Color();
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k); const d = 1 + 0.25 * Math.sin(x * 90 + sp.r) * Math.sin(z * 80 + y * 60); p.setXYZ(k, x * d, Math.max(-r * 0.15, y * 0.45 * d), z * d);
      c.setHSL(0.24 + Math.sin(x * 60 + z * 40) * 0.03, 0.55, 0.22 + (y / r) * 0.12 + Math.random() * 0.05); col.set([c.r, c.g, c.b], k * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.computeVertexNormals();
    geo.translate(...parent.worldToLocal(sp.p.clone()).toArray()); list.push(geo.toNonIndexed());
  }
  if (list.length) { const m = new THREE.Mesh(mergeGeometries(list, false), mossM); m.castShadow = true; m.receiveShadow = true; g.add(m); }
  return g;
}
function mergeVerts(geo) { // 简单的顶点合并（避免引入额外依赖）
  const p = geo.attributes.position; const map = new Map(); const pos = []; const idx = [];
  for (let i = 0; i < p.count; i++) { const key = `${p.getX(i).toFixed(5)},${p.getY(i).toFixed(5)},${p.getZ(i).toFixed(5)}`; let j = map.get(key); if (j === undefined) { j = pos.length / 3; map.set(key, j); pos.push(p.getX(i), p.getY(i), p.getZ(i)); } idx.push(j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}


// ---------- 藤蔓：从展台爬上家具 ----------
const vineM = new THREE.MeshStandardMaterial({ color: 0x5b4a2e, roughness: 0.9 });
const ivyM = new THREE.MeshStandardMaterial({ color: 0x3f6b2e, roughness: 0.7, side: THREE.DoubleSide });
const ivyM2 = new THREE.MeshStandardMaterial({ color: 0x6a8a3a, roughness: 0.7, side: THREE.DoubleSide });
const flowerM = new THREE.MeshStandardMaterial({ color: 0xf2d7e6, emissive: 0x8a3a5a, emissiveIntensity: 0.35, roughness: 0.6 });
function ivyLeaf() { const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(0.02, 0.01, 0.025, 0.03, 0, 0.045); s.bezierCurveTo(-0.025, 0.03, -0.02, 0.01, 0, 0); return new THREE.ShapeGeometry(s, 4); }
const IVY = ivyLeaf();
function seeded(str) { let h = 9; for (const ch of str) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return () => ((h = (h * 1103515245 + 12345) >>> 0) / 4294967296); }
export function vineLevel(st, drama = 0) { const t = Math.max(0, Math.min(1, (st.moss - (drama ? 0.05 : 0.12)) / (drama ? 0.45 : 0.7))); return t * t * (3 - 2 * t); }
export function buildVines(model, ex, id, level, drama = 0) {
  const R = seeded(id + 'vine'); const g = new THREE.Group(); if (level <= 0.02) return g;
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model); const c = box.getCenter(new THREE.Vector3()); const size = box.getSize(new THREE.Vector3());
  const meshes = []; model.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const rad = Math.max(size.x, size.z) / 2 + 0.25; const rc = new THREE.Raycaster();
  const X = drama > 1 ? drama : 1; const n = Math.max(1, Math.round(level * (drama ? 7 : 5) * X)); const tubes = [], leaves = [], leaves2 = [], flowers = [];
  for (let v = 0; v < n; v++) {
    let th = R() * Math.PI * 2; const top = box.min.y + size.y * Math.min(1, 0.15 + level * (drama ? 1.2 : 0.6 + R() * 0.5)); const pts = [];
    const steps = 16;
    for (let k = 0; k <= steps; k++) {
      const h = box.min.y + 0.01 + (top - box.min.y) * (k / steps); th += 0.22 + (R() - 0.5) * 0.3;
      const o = new THREE.Vector3(c.x + Math.cos(th) * rad, h, c.z + Math.sin(th) * rad);
      rc.set(o, new THREE.Vector3(c.x - o.x, 0, c.z - o.z).normalize()); rc.far = rad * 1.6;
      const hit = rc.intersectObjects(meshes, false)[0];
      if (hit) { const nrm = hit.face ? hit.face.normal.clone().transformDirection(hit.object.matrixWorld) : new THREE.Vector3(); pts.push(hit.point.clone().addScaledVector(nrm, 0.008)); }
    }
    if (pts.length < 3) continue;
    const local = pts.map((p) => ex.worldToLocal(p.clone()));
    // 从展台台面起步
    const base = local[0].clone(); base.y = Math.max(0, base.y - 0.05); local.unshift(base);
    // 夸张模式：藤蔓长出家具顶部，在空中打卷，然后垂下来
    if (drama && level > 0.35) { const last = local[local.length - 1].clone(); const a = R() * 6.28; const L = 0.12 + level * 0.35;
      for (let k = 1; k <= 5; k++) { const t = k / 5; local.push(last.clone().add(new THREE.Vector3(Math.cos(a + t * 3) * L * 0.4 * t, Math.sin(t * Math.PI) * L * 0.6 - (t > 0.6 ? (t - 0.6) * L * 1.6 : 0), Math.sin(a + t * 3) * L * 0.4 * t))); } }
    const curve = new THREE.CatmullRomCurve3(local);
    tubes.push(new THREE.TubeGeometry(curve, local.length * 4, (drama ? 0.006 + level * 0.009 : 0.004 + level * 0.003) * (1 + (X - 1) * 0.7), drama ? 6 : 4));
    if (drama && level > 0.5) for (let f = 0; f < 1 + level * 3; f++) { const p = curve.getPointAt(0.3 + R() * 0.7); const b = new THREE.IcosahedronGeometry(0.012 + R() * 0.012, 1); b.translate(p.x, p.y, p.z); flowers.push(b.toNonIndexed()); }
    const nl = Math.floor(local.length * (drama ? 1.6 + level * 2.6 : 1.4 + level * 2));
    for (let i = 0; i < nl; i++) {
      const t = (i + R()) / nl; const p = curve.getPointAt(Math.min(1, t)); const lf = IVY.clone();
      const o = new THREE.Object3D(); o.position.copy(p); o.rotation.set(R() * 3, R() * 6.28, R() * 3); o.scale.setScalar((drama ? 1.1 + R() * 1.6 : 0.7 + R() * 0.8) * (1 + (X - 1) * 0.35)); o.updateMatrix(); lf.applyMatrix4(o.matrix);
      (R() < 0.6 ? leaves : leaves2).push(lf);
    }
  }
  const add = (list, m) => { if (list.length) { const mesh = new THREE.Mesh(mergeGeometries(list.map((x) => x.index ? x.toNonIndexed() : x), false), m); mesh.castShadow = true; g.add(mesh); } };
  add(tubes, vineM); add(leaves, ivyM); add(leaves2, ivyM2); add(flowers, flowerM);
  return g;
}

// ---------- 苔藓很重时，家具变成花盆：表面长出蕨类 ----------
let FERN = null;
function fernSmall() { if (FERN) return FERN; const parts = []; const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.03, 0.08, 0, 0.18); s.quadraticCurveTo(-0.03, 0.08, 0, 0); for (let i = 0; i < 8; i++) { const g = new THREE.ShapeGeometry(s, 3); g.rotateX(-0.5 - (i % 2) * 0.4); g.rotateY((i / 8) * Math.PI * 2); parts.push(g.toNonIndexed()); } FERN = mergeGeometries(parts, false); return FERN; }
export function planterLevel(st, drama = 0) { return drama ? Math.max(0, Math.min(1, (st.moss - 0.25) / 0.45)) : Math.max(0, Math.min(1, (st.moss - 0.55) / 0.4)); }
export function mossLevel(st) { return Math.max(0, Math.min(1, (st.moss - 0.08) / 0.5)); }
export function buildPlanter(spots, level, parent, drama = 0) {
  const g = new THREE.Group(); if (level <= 0 || !spots) return g;
  const n = Math.min(spots.length, Math.ceil(level * (drama ? 28 : 10))); const list = [];
  for (let i = 0; i < n; i++) { const sp = spots[spots.length - 1 - i]; const f = fernSmall().clone(); const o = new THREE.Object3D(); o.position.copy(parent.worldToLocal(sp.p.clone())); o.rotation.y = sp.r; o.scale.setScalar((0.6 + sp.s * 0.6) * (0.4 + level * 0.9) * (drama ? 1.8 : 1)); o.updateMatrix(); f.applyMatrix4(o.matrix); list.push(f); }
  if (list.length) { const m = new THREE.Mesh(mergeGeometries(list, false), ivyM2); m.castShadow = true; g.add(m); }
  return g;
}
