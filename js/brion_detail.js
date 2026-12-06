// Detail for the Brion site: English-garden planting inside Scarpa's concrete, precast paving with real joints,
// surfaces that get wet, hold puddles, take snow, stain at the base and carry moving cloud shadows, and a little life:
// falling birch leaves, rooks over the fields, ground mist, the chapel lit at night.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { FLORA, MATS, Planter, silverBirch, weepingWillow, britishFern, hydrangea, foxglove, lavender, boxBall, grassTuft, ivy } from './flora.js';

let seed = 2611; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// ---------- surfaces that respond to the weather ----------
export const ENV = { uWet: { value: 0 }, uSnow: { value: 0 }, uCloudShadow: { value: 0 }, uTime: { value: 0 }, uWindDir: { value: new THREE.Vector2(0.8, -0.3) }, uMossK: { value: 0.6 } };
const NOISE2 = `
float eH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float eN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(eH(i), eH(i + vec2(1.0, 0.0)), f.x), mix(eH(i + vec2(0.0, 1.0)), eH(i + vec2(1.0, 1.0)), f.x), f.y); }
float eF(vec2 p){ return eN(p) * 0.55 + eN(p * 2.03 + 7.0) * 0.3 + eN(p * 4.1 + 3.0) * 0.15; }`;
export function envify(mat, { puddles = false, stain = false, moss = false, turf = false, snowK = 1 } = {}) {
  const key = `env-${+puddles}${+stain}${+moss}-${+turf}-${snowK}`;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, ENV);
    sh.vertexShader = 'varying vec3 vEnvW; varying vec3 vEnvN;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vEnvW = (modelMatrix * vec4(transformed, 1.0)).xyz; vEnvN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = `varying vec3 vEnvW; varying vec3 vEnvN; uniform float uWet, uSnow, uCloudShadow, uTime, uMossK; uniform vec2 uWindDir;\n${NOISE2}\n` + sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
  float envUp = clamp(vEnvN.y, 0.0, 1.0); float envPud = 0.0;
  float n1 = eF(vEnvW.xz * 0.33 + 3.1), n2 = eF(vEnvW.xz * 2.1 + vec2(vEnvW.y * 1.7, 0.0));
  ${turf ? `float turfTone = eF(vEnvW.xz * 0.068);
  float swath = sin(dot(vEnvW.xz, vec2(0.38, 0.91)) * 1.13 + turfTone * 0.55);
  diffuseColor.rgb *= mix(vec3(0.78,0.89,0.77),vec3(1.16,1.05,0.90),smoothstep(0.25,0.75,turfTone)) * (1.0 + 0.035 * swath);` : ''}
  ${stain ? `{ float side = 1.0 - envUp; float st = (1.0 - smoothstep(-0.2, 0.75, vEnvW.y)) * side; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.58, 0.63, 0.5), st * 0.75);
     float drip = smoothstep(0.62, 0.7, eN(vec2(vEnvW.x * 3.0 + vEnvW.z * 3.0, 0.5))) * side * smoothstep(1.6, 0.2, vEnvW.y); diffuseColor.rgb *= 1.0 - drip * 0.18; }` : ''}
  ${moss ? `{ float ms = smoothstep(0.58, 0.74, n2) * (0.35 + envUp * 0.65) * uMossK * (0.6 + 0.4 * (1.0 - smoothstep(0.0, 1.5, vEnvW.y))); diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.20, 0.27, 0.10), vec3(0.36, 0.42, 0.16), n1), ms * 0.55); }` : ''}
  float wetK = uWet * (0.55 + 0.45 * envUp); diffuseColor.rgb *= 1.0 - wetK * 0.38;
  ${puddles ? 'envPud = smoothstep(0.57 - uWet * 0.17, 0.6 - uWet * 0.17, n1) * smoothstep(0.85, 0.98, envUp) * smoothstep(0.25, 0.6, uWet); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.4 + vec3(0.02, 0.025, 0.03), envPud);' : ''}
  float sn = uSnow * ${snowK.toFixed(2)} * smoothstep(0.45, 0.85, envUp) * (0.8 + 0.2 * n2); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92, 0.94, 0.97), clamp(sn, 0.0, 1.0));
  { vec2 cp = vEnvW.xz * 0.016 - uWindDir * uTime * 0.01; float cs = smoothstep(0.42, 0.64, eF(cp)); diffuseColor.rgb *= 1.0 - uCloudShadow * cs * 0.5; }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.28, wetK * 0.85); roughnessFactor = mix(roughnessFactor, 0.04, envPud); roughnessFactor = mix(roughnessFactor, 0.9, clamp(sn, 0.0, 1.0));');
  };
  mat.customProgramCacheKey = () => key; mat.needsUpdate = true; return mat;
}

// ---------- instancing many copies of the same plant ----------
function norm(g) { const n = g.index ? g.toNonIndexed() : g.clone(); for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'color'].includes(k)) n.deleteAttribute(k); if (!n.attributes.normal) n.computeVertexNormals(); if (!n.attributes.color) { const c = new Float32Array(n.attributes.position.count * 3).fill(1); n.setAttribute('color', new THREE.BufferAttribute(c, 3)); } return n; }
class Herd {
  constructor() { this.types = new Map(); }
  type(name, parts) { const P = parts.isBufferGeometry ? { leaf: parts } : parts; const geos = {}; for (const k of ['leaf', 'bark', 'flower', 'stiff']) { const list = [].concat(P[k] || []).filter(Boolean).map(norm); if (list.length) geos[k] = mergeGeometries(list, false); } this.types.set(name, { geos, m: [] }); }
  add(name, x, y, z, ry = 0, s = 1, sy = s) { this.types.get(name).m.push(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), ry), new THREE.Vector3(s, sy, s))); }
  build(scene, out, shadow = true) {
    const MAT = { leaf: MATS.leafMat, bark: MATS.barkMat, flower: MATS.flowerMat, stiff: MATS.stiffMat };
    for (const [name, t] of this.types) { if (!t.m.length) continue; for (const [k, g] of Object.entries(t.geos)) { const im = new THREE.InstancedMesh(g, MAT[k], t.m.length); t.m.forEach((x, i) => im.setMatrixAt(i, x)); im.castShadow = shadow && k !== 'flower' && !/tuft|ivy/.test(name); im.receiveShadow = true; scene.add(im); out.push(im); } }
  }
}

// ---------- the planting ----------
// walls: [x0, z0, x1, z1, nx, nz, h]   free(x, z, r): true where nothing (furniture, path, water, building) is in the way
export function buildPlanting(S, { walls, free, lawnAt, fieldAt, inner, outer, wet }) {
  const H = new Herd();
  H.type('lav', lavender(1)); H.type('foxP', foxglove(0xa84d86)); H.type('foxW', foxglove(0xeee4ec)); H.type('hydB', hydrangea(0x7c95d8)); H.type('hydW', hydrangea(0xefeee4)); H.type('hydD', hydrangea(0xb99aa0)); // autumn-faded mopheads
  H.type('fern', britishFern(1)); H.type('box', boxBall(1)); H.type('tuft', grassTuft(1)); H.type('ivy', ivy(1.25, 0.07)); H.type('ivyT', ivy(2.7, 0.07));
  // herbaceous borders along the inside of the walls, planted in drifts
  const SUN = ['lav', 'lav', 'foxP', 'hydB', 'tuft', 'foxW', 'hydD', 'lav', 'box'], SHADE = ['fern', 'fern', 'hydW', 'fern', 'foxW', 'box'], WATER = ['fern', 'tuft', 'fern', 'hydW'];
  for (const [x0, z0, x1, z1, nx, nz, h] of walls) {
    const L = Math.hypot(x1 - x0, z1 - z0), dx = (x1 - x0) / L, dz = (z1 - z0) / L; const tall = h > 2;
    let drift = null, left = 0;
    for (let s = 0.6; s < L - 0.6; s += 0.75 + rnd() * 0.35) {
      const x = x0 + dx * s, z = z0 + dz * s; const shade = nz > 0.5 || tall; const pal = wet(x, z) > 0.55 ? WATER : shade ? SHADE : SUN;
      if (left <= 0) { drift = pal[(rnd() * pal.length) | 0]; left = 2 + ((rnd() * 4) | 0); } left--;
      const o = 0.45 + rnd() * 0.55; const px = x + nx * o, pz = z + nz * o;
      if (free(px, pz, 0.45)) H.add(drift, px, 0, pz, rnd() * 6.28, 0.8 + rnd() * 0.45);
      if (rnd() < 0.7) { const io = 0.36 + rnd() * 0.05; const ix = x + nx * io, iz = z + nz * io; if (free(ix, iz, 0.15)) for (let k = 0; k < 5; k++) H.add(tall ? 'ivyT' : 'ivy', ix + dx * (k - 2) * 0.15, 0, iz + dz * (k - 1) * 0.16, rnd() * 6.28, 0.9 + rnd() * 0.3, (tall ? 0.85 : 0.9) + rnd() * 0.2); } // ivy creeping up the concrete
    }
  }
  // grass tufts on the lawns, longer grass in the fields, reeds at the water
  for (let k = 0; k < 4200; k++) { const x = inner.x0 + rnd() * (inner.x1 - inner.x0), z = inner.z0 + rnd() * (inner.z1 - inner.z0); if (!lawnAt(x, z) || !free(x, z, 0.35)) continue; H.add('tuft', x, 0, z, rnd() * 6.28, 0.5 + rnd() * 0.5, 0.4 + rnd() * 0.5); }
  for (let k = 0; k < 2600; k++) { const x = outer.x0 + rnd() * (outer.x1 - outer.x0), z = outer.z0 + rnd() * (outer.z1 - outer.z0); if (!fieldAt(x, z) || !free(x, z, 0.4)) continue; H.add('tuft', x, 0, z, rnd() * 6.28, 0.8 + rnd() * 0.6, 0.9 + rnd() * 0.9); }
  return H;
}
// daisies and clover flowers sprinkled over the lawns
export function buildDaisies(S, out, { inner, lawnAt, free }) {
  const g = new THREE.CircleGeometry(0.022, 7); g.rotateX(-Math.PI / 2); const m = new THREE.MeshStandardMaterial({ color: 0xf6f3ea, roughness: 0.6, emissive: 0x222018 });
  const list = []; for (let k = 0; k < 9000 && list.length < 3600; k++) { const x = inner.x0 + rnd() * (inner.x1 - inner.x0), z = inner.z0 + rnd() * (inner.z1 - inner.z0); if (!lawnAt(x, z) || !free(x, z, 0.3)) continue; list.push([x, z]); }
  const im = new THREE.InstancedMesh(g, m, list.length); const M = new THREE.Matrix4(); const col = new THREE.Color();
  list.forEach(([x, z], i) => { const s = 0.6 + rnd() * 0.8; M.makeScale(s, 1, s).setPosition(x, 0.035, z); im.setMatrixAt(i, M); im.setColorAt(i, rnd() < 0.25 ? col.set(0xf3d34a) : rnd() < 0.2 ? col.set(0xd9b3d6) : col.set(0xffffff)); });
  S.add(im); out.push(im); return im;
}
// trees: silver birches (London's commonest street and park tree), weeping willows by the water
export function buildTrees(S, out, spots) {
  const T = new Planter(); const trees = [];
  for (const [kind, x, z, h] of spots) { T.add(kind === 'willow' ? weepingWillow(h) : silverBirch(h), x, 0, z, rnd() * 6.28, 1); trees.push({ x, z, h: h * (kind === 'willow' ? 0.8 : 1), r: kind === 'willow' ? 3.2 : 1.6 }); }
  out.push(...T.build(S)); return trees;
}

// ---------- life ----------
export function buildLife(m, S, out, trees) {
  const life = m.life = {};
  // falling leaves (late autumn): yellow birch leaves drifting on the wind, lying a while on the grass
  { const N = 340, g = new THREE.PlaneGeometry(0.07, 0.05); const mat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 });
    const im = new THREE.InstancedMesh(g, mat, N); im.castShadow = false; const col = new THREE.Color(); const L = [];
    for (let i = 0; i < N; i++) { im.setColorAt(i, col.set([0xd8b13a, 0xc9952f, 0xb7742a, 0xe2c25a, 0x9a6a2a][i % 5])); L.push({ p: new THREE.Vector3(0, -9, 0), v: new THREE.Vector3(), r: new THREE.Euler(), sp: new THREE.Vector3(rnd() * 6, rnd() * 6, rnd() * 6), ground: 0, wait: rnd() * 8 }); }
    S.add(im); out.push(im); life.leaves = { im, L, trees }; }
  // rooks wheeling over the fields
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, -0.55, 0, 0.12, -0.1, 0, -0.18, 0, 0, 0, 0.55, 0, 0.12, 0.1, 0, -0.18], 3)); g.computeVertexNormals();
    const mat = new THREE.MeshBasicMaterial({ color: 0x1a1a1c, side: THREE.DoubleSide }); const birds = [];
    for (let i = 0; i < 11; i++) { const b = new THREE.Mesh(g.clone(), mat); b.userData = { o: new THREE.Vector3((rnd() - 0.5) * 14, (rnd() - 0.5) * 4, (rnd() - 0.5) * 14), ph: rnd() * 6.28, f: 7 + rnd() * 4 }; S.add(b); out.push(b); birds.push(b); }
    life.birds = birds; }
  // ground mist over the fields and the water
  { const U = life.mistU = { uTime: ENV.uTime, uMist: { value: 0 }, ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog) };
    const mat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, fog: true,
      vertexShader: '#include <fog_pars_vertex>\nvarying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}',
      fragmentShader: `#include <fog_pars_fragment>\nuniform float uTime, uMist; varying vec3 vW;\n${NOISE2}\nvoid main(){ float n = eF(vW.xz * 0.05 + vec2(uTime * 0.012, uTime * 0.007)) * 0.7 + eF(vW.xz * 0.17 - uTime * 0.02) * 0.3; float a = smoothstep(0.35, 0.8, n) * uMist; if (a < 0.005) discard; gl_FragColor = vec4(vec3(0.9, 0.92, 0.93), a * 0.55);\n#include <fog_fragment>\n}` });
    for (const y of [0.15]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(320, 320), mat); p.rotation.x = -Math.PI / 2; p.position.set(-15, y, -10); p.renderOrder = 6; S.add(p); out.push(p); } life.mistMat = mat; }
  return life;
}
export function updateLife(m, dt, t) {
  const L = m.life; if (!L) return; const wind = m.rainU?.uWind?.value || new THREE.Vector3(0.3, 0, -0.1); const w = Math.min(2.2, FLORA.uWind.value);
  // leaves
  { const { im, L: list, trees } = L.leaves; const M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1); const snow = ENV.uSnow.value > 0.4;
    list.forEach((f, i) => {
      if (f.wait > 0) { f.wait -= dt * (0.4 + w); if (f.wait <= 0 && !snow) { const tr = trees[(Math.random() * trees.length) | 0]; f.p.set(tr.x + (Math.random() - 0.5) * tr.r * 2, tr.h * (0.5 + Math.random() * 0.45), tr.z + (Math.random() - 0.5) * tr.r * 2); f.v.set(0, -0.5, 0); f.ground = 0; } else { s.setScalar(0); M4.compose(f.p, q, s); im.setMatrixAt(i, M4); return; } }
      if (f.ground > 0) { f.ground -= dt; if (f.ground <= 0) { f.wait = 2 + Math.random() * 10; } }
      else { f.v.x += (wind.x * 0.9 * w + Math.sin(t * 1.7 + i) * 0.6 - f.v.x) * Math.min(1, dt * 1.5); f.v.z += (wind.z * 0.9 * w + Math.cos(t * 1.3 + i * 1.3) * 0.6 - f.v.z) * Math.min(1, dt * 1.5); f.v.y = -0.45 - 0.25 * Math.sin(t * 3 + i);
        f.p.addScaledVector(f.v, dt); f.r.x += f.sp.x * dt; f.r.y += f.sp.y * dt; f.r.z += f.sp.z * dt; if (f.p.y <= 0.02) { f.p.y = 0.02; f.r.x = -Math.PI / 2; f.r.z = 0; f.ground = 20 + Math.random() * 30; } }
      q.setFromEuler(f.r); s.setScalar(1); M4.compose(f.p, q, s); im.setMatrixAt(i, M4);
    });
    im.instanceMatrix.needsUpdate = true; }
  // birds: a loose flock circling over the fields, wings beating; they shelter in rain and at night
  { const show = m.rainU.uRain.value < 0.25 && (m.atmo?.day ?? 1) > 0.3; const cx = -10 + Math.sin(t * 0.05) * 45, cz = -30 + Math.cos(t * 0.037) * 35, cy = 22 + Math.sin(t * 0.11) * 5;
    for (const b of L.birds) { b.visible = show; if (!show) continue; const u = b.userData; const a = t * 0.35 + u.ph; b.position.set(cx + u.o.x + Math.cos(a) * 6, cy + u.o.y + Math.sin(t * 0.7 + u.ph) * 0.8, cz + u.o.z + Math.sin(a) * 6); b.rotation.y = -a; const f = Math.sin(t * u.f + u.ph) * 0.6; const p = b.geometry.attributes.position; p.setY(1, f * 0.5); p.setY(4, f * 0.5); p.needsUpdate = true; } }
  // mist
  if (L.mistU) { L.mistU.uMist.value += ((m.mistTarget || 0) - L.mistU.uMist.value) * Math.min(1, dt * 0.3); }
}

// ---------- Italian cypress (Cupressus sempervirens), the trees of the Brion avenue, in detail ----------
// a tall flame of foliage: a short visible trunk with a root flare and branch stubs, ~170 lumpy foliage clumps packed
// into a columnar crown (widest a third of the way up, tapering to a soft point), hundreds of upright scale-leaf sprays
// that break the silhouette, a few grey-brown cones; darker inside, lighter and yellower at the sunlit tips. It sways.
const CYP_BASE = new THREE.Color(0x3b5230);
const cypMat = (() => {
  const m = new THREE.MeshStandardMaterial({ color: CYP_BASE, vertexColors: true, roughness: 0.82, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => { sh.uniforms.uTime = FLORA.uTime; sh.uniforms.uWind = FLORA.uWind;
    sh.vertexShader = 'uniform float uTime; uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec4 wp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        float h = max(0.0, transformed.y - 0.5); float hh = h * h * 0.012;
        float s = sin(uTime * 0.9 + wp.x * 0.3 + wp.z * 0.2) + 0.35 * sin(uTime * 2.3 + wp.z * 0.7 + transformed.y);
        transformed.x += s * hh * uWind; transformed.z += cos(uTime * 0.8 + wp.x * 0.25) * hh * 0.6 * uWind;
        transformed += normal * sin(uTime * 3.1 + transformed.y * 6.0 + wp.x) * 0.004 * uWind; } // the sprays shiver
      vCypP = position;`).replace('void main() {', 'varying vec3 vCypP;\nvoid main() {');
    sh.fragmentShader = 'varying vec3 vCypP;\nfloat cH(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }\nfloat cN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(cH(i), cH(i + vec3(1,0,0)), f.x), mix(cH(i + vec3(0,1,0)), cH(i + vec3(1,1,0)), f.x), f.y), mix(mix(cH(i + vec3(0,0,1)), cH(i + vec3(1,0,1)), f.x), mix(cH(i + vec3(0,1,1)), cH(i + vec3(1,1,1)), f.x), f.y), f.z); }\n' + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { float g1 = cN(vCypP * 38.0), g2 = cN(vCypP * 11.0 + 4.0); diffuseColor.rgb *= 0.62 + 0.55 * g1 * (0.6 + 0.4 * g2); diffuseColor.rgb += vec3(0.02, 0.025, 0.0) * step(0.82, g1); }`); }; // fine scale-leaf texture
  m.customProgramCacheKey = () => 'brion-cypress'; return m;
})();
const barkM = new THREE.MeshStandardMaterial({ color: 0x6a5a48, vertexColors: true, roughness: 0.95 });
function tint(g, fn) { const p = g.attributes.position, n = g.attributes.normal; const c = new Float32Array(p.count * 3); const col = new THREE.Color(); for (let i = 0; i < p.count; i++) { fn(col, i, p, n); c[i * 3] = Math.min(3, col.r / CYP_BASE.r); c[i * 3 + 1] = Math.min(3, col.g / CYP_BASE.g); c[i * 3 + 2] = Math.min(3, col.b / CYP_BASE.b); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
const keepPNC = (g) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal', 'color'].includes(k)) n.deleteAttribute(k); return n; };
export function cypressParts(H = 6.8, R = 0.64, nClump = 170, nSpray = 340, sd = 1) {
  seed = 4000 + sd * 7919;
  const ph = rnd() * 6.28, lean = (rnd() - 0.5) * 0.06;
  const r = (t) => R * (t < 0.12 ? 0.55 + 3.75 * t : 1) * Math.pow(Math.max(0, 1 - Math.pow(t, 2.1)), 0.85) * (0.88 + 0.12 * Math.sin(t * 11 + ph));
  const cx = (t) => lean * t * t * H; // a very slight lean / sweep
  const dark = new THREE.Color(0x0d170a), mid = new THREE.Color(0x1d2c14), light = new THREE.Color(0x33441f), tip = new THREE.Color(0x56643a), cone = new THREE.Color(0x6d6250);
  const leaf = [], bark = [];
  // trunk with root flare, bark furrows in the colour
  { const g = new THREE.CylinderGeometry(0.05, 0.15, H * 0.6, 9, 8); g.translate(0, H * 0.3, 0); const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), f = 1 + Math.max(0, 0.35 - y) * 1.4; p.setX(i, p.getX(i) * f + cx(y / H)); p.setZ(i, p.getZ(i) * f); }
    g.computeVertexNormals(); const b = keepPNC(g); const pc = new Float32Array(b.attributes.position.count * 3); const bc = new THREE.Color();
    for (let i = 0; i < b.attributes.position.count; i++) { const x = b.attributes.position.getX(i), z = b.attributes.position.getZ(i), y = b.attributes.position.getY(i); const a = Math.atan2(z, x); const fur = 0.5 + 0.5 * Math.sin(a * 14 + y * 3); bc.setRGB(0.42 + 0.25 * fur, 0.36 + 0.2 * fur, 0.3 + 0.16 * fur); pc.set([bc.r / 0.41, bc.g / 0.35, bc.b / 0.28], i * 3); }
    b.setAttribute('color', new THREE.BufferAttribute(pc, 3)); bark.push(b); }
  for (let k = 0; k < 16; k++) { const t = 0.06 + rnd() * 0.6, a = rnd() * 6.28, L = r(t) * (0.5 + rnd() * 0.4); const g = new THREE.CylinderGeometry(0.008, 0.02, L, 5); g.translate(0, L / 2, 0); g.rotateZ(-0.75 - rnd() * 0.4); g.rotateY(a); g.translate(cx(t), t * H, 0); const b = keepPNC(g); b.setAttribute('color', new THREE.BufferAttribute(new Float32Array(b.attributes.position.count * 3).fill(0.85), 3)); bark.push(b); }
  // foliage clumps
  const surf = [];
  let made = 0, guard = 0;
  while (made < nClump && guard++ < nClump * 20) {
    const t = 0.065 + rnd() * 0.93; if (rnd() > r(t) / R + 0.08) continue;
    const a = rnd() * 6.28, d = r(t) * (0.45 + 0.55 * Math.sqrt(rnd())); const sz = (0.07 + r(t) * 0.24) * (0.65 + rnd() * 0.6);
    let g = (() => { const b = new THREE.IcosahedronGeometry(1, 0); b.deleteAttribute('normal'); b.deleteAttribute('uv'); return mergeVertices(b); })(); /* shared corners → smooth shading */ const p = g.attributes.position; const k1 = rnd() * 10;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const n = 1 + 0.22 * Math.sin(x * 4.1 + k1) * Math.sin(y * 3.3 + z * 2.7 + k1) + 0.12 * Math.sin(x * 9 + y * 7 + z * 8 + k1); p.setXYZ(i, x * n, y * n, z * n); }
    g.scale(sz, sz * (1.6 + rnd() * 0.6), sz); g.rotateY(rnd() * 6.28); const ox = Math.cos(a) * d + cx(t), oz = Math.sin(a) * d, oy = t * H; g.translate(ox, oy, oz); g.computeVertexNormals(); g = keepPNC(g);
    const jit = (rnd() - 0.5) * 0.08;
    tint(g, (col, i, pp, nn) => { const px = pp.getX(i) - cx(pp.getY(i) / H), pz = pp.getZ(i); const rl = Math.hypot(px, pz) || 1; const out = (nn.getX(i) * px + nn.getZ(i) * pz) / rl; const up = nn.getY(i);
      const k = Math.max(0, Math.min(1, 0.35 + 0.45 * out + 0.25 * up + (Math.hypot(px, pz) / (r(pp.getY(i) / H) + 0.05)) * 0.25)); col.copy(dark).lerp(mid, Math.min(1, k * 1.6)).lerp(light, Math.max(0, k - 0.6) * 2.2).offsetHSL(jit * 0.25, 0, jit); });
    leaf.push(g); surf.push([ox, oy, oz, sz, a]); made++;
  }
  // upright sprays of scale leaves on the outside of the clumps: they make the soft, fibrous edge against the sky
  const spray = (() => { const g = new THREE.BufferGeometry(); const w = 0.03, h = 0.17; g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, w, h * 0.45, 0, 0, h, 0, 0, 0, 0, 0, h, 0, -w, h * 0.5, 0, 0, h * 0.2, 0, w * 0.8, h * 0.62, w * 0.3, 0, h * 0.95, 0], 3)); g.computeVertexNormals(); return g; })();
  for (let k = 0; k < nSpray; k++) {
    const [ox, oy, oz, sz, a0] = surf[(rnd() * surf.length) | 0]; const a = a0 + (rnd() - 0.5) * 1.2; const g = spray.clone(); const s = 0.7 + rnd() * 0.9;
    g.scale(s, s * (0.9 + rnd() * 0.5), s); g.rotateX(-0.15 - rnd() * 0.45); g.rotateY(-a + Math.PI / 2 + (rnd() - 0.5) * 0.8);
    const rr = sz * (0.8 + rnd() * 0.3); g.translate(ox + Math.cos(a) * rr, oy + (rnd() - 0.3) * sz * 1.2, oz + Math.sin(a) * rr); const gg = keepPNC(g);
    tint(gg, (col, i, pp) => { const y = pp.getY(i); const f = Math.max(0, Math.min(1, (y - (oy - sz)) / (sz * 2.2))); col.copy(mid).lerp(tip, f * (0.6 + rnd() * 0.4)); });
    leaf.push(gg);
  }
  // a few cones (galbuli) clustered near the outside
  for (let k = 0; k < 22; k++) { const [ox, oy, oz, sz, a] = surf[(rnd() * surf.length) | 0]; let g = new THREE.IcosahedronGeometry(0.035, 0); g.translate(ox + Math.cos(a) * sz * 0.9, oy, oz + Math.sin(a) * sz * 0.9); g = keepPNC(g); tint(g, (col) => col.copy(cone).offsetHSL(0, 0, (rnd() - 0.5) * 0.1)); leaf.push(g); }
  return { leaf: mergeGeometries(leaf, false), bark: mergeGeometries(bark, false) };
}
// plant many cypresses from a few variants: list = [[x, z, s, sy], ...]
export function buildCypresses(S, out, list, variants) {
  const groups = variants.map(() => []); list.forEach((e, i) => groups[i % variants.length].push(e));
  const q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  variants.forEach((v, vi) => { const L = groups[vi]; if (!L.length) return;
    for (const [geo, mat] of [[v.leaf, cypMat], [v.bark, barkM]]) { const im = new THREE.InstancedMesh(geo, mat, L.length);
      L.forEach(([x, z, s, sy], k) => { q.setFromAxisAngle(Y, (x * 13.7 + z * 7.3) % 6.28); im.setMatrixAt(k, new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, sy ?? s, s))); });
      im.castShadow = true; im.receiveShadow = true; S.add(im); out.push(im); } });
}

// ---------- graceful trees: a full weeping willow and Japanese maples (Scarpa loved Japan) ----------
// both carry an aSway attribute: how far a vertex hangs below its branch, so curtains and leaf tips swing while trunks stay put
const swayTreeMat = (() => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => { sh.uniforms.uTime = FLORA.uTime; sh.uniforms.uWind = FLORA.uWind;
    sh.vertexShader = 'uniform float uTime; uniform float uWind; attribute float aSway;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec4 wp = vec4(transformed, 1.0);
        #ifdef USE_INSTANCING
          wp = instanceMatrix * wp;
        #endif
        float ph = wp.x * 0.45 + wp.z * 0.37; float a = aSway * aSway;
        transformed.x += (sin(uTime * 1.1 + ph) * 0.55 + sin(uTime * 2.7 + ph * 2.0) * 0.2) * a * 0.28 * uWind;
        transformed.z += (cos(uTime * 0.9 + ph * 1.3) * 0.5) * a * 0.22 * uWind;
        transformed.y += sin(uTime * 3.3 + ph * 3.0) * 0.012 * aSway * uWind; }`); };
  m.customProgramCacheKey = () => 'brion-swaytree'; return m;
})();
const barkTreeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
function colorSway(g, col, sway) { // set flat colour (or fn) and sway on a geometry
  const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!['position', 'normal'].includes(k)) n.deleteAttribute(k); if (!n.attributes.normal) n.computeVertexNormals();
  const cnt = n.attributes.position.count, c = new Float32Array(cnt * 3), s = new Float32Array(cnt); const tmp = new THREE.Color();
  for (let i = 0; i < cnt; i++) { if (typeof col === 'function') col(tmp, i, n.attributes.position); else tmp.copy(col); c.set([tmp.r, tmp.g, tmp.b], i * 3); s[i] = typeof sway === 'function' ? sway(i, n.attributes.position) : sway; }
  n.setAttribute('color', new THREE.BufferAttribute(c, 3)); n.setAttribute('aSway', new THREE.BufferAttribute(s, 1)); return n;
}
function tube(pts, r0, r1, radial = 7, segs = 10) { const curve = new THREE.CatmullRomCurve3(pts); const g = new THREE.TubeGeometry(curve, segs, 1, radial, false); const p = g.attributes.position; const n = g.attributes.normal;
  // taper: TubeGeometry uses a constant radius, so pull every ring towards its centre line
  for (let i = 0; i <= segs; i++) { const t = i / segs, c = curve.getPointAt(t), r = r0 + (r1 - r0) * t; for (let j = 0; j <= radial; j++) { const k = i * (radial + 1) + j; p.setXYZ(k, c.x + n.getX(k) * r, c.y + n.getY(k) * r, c.z + n.getZ(k) * r); } }
  g.computeVertexNormals(); return { g, curve }; }
const barkCol = (c0, c1) => (col, i, p) => col.copy(c0).lerp(c1, 0.5 + 0.5 * Math.sin(p.getY(i) * 7 + Math.atan2(p.getZ(i), p.getX(i)) * 9));
// writes many copies of one small leaf straight into typed arrays (fast: no geometry object per leaf)
class LeafBatch {
  constructor(tpl) { const g = tpl.index ? tpl.toNonIndexed() : tpl; this.t = g.attributes.position.array; this.n = this.t.length / 3; this.P = []; this.N = []; this.C = []; this.S = []; this.v = new THREE.Vector3(); this.a = new THREE.Vector3(); this.b = new THREE.Vector3(); this.c = new THREE.Vector3(); }
  add(M, col, sway) { const t = this.t, v = this.v; const base = this.P.length;
    for (let i = 0; i < this.n; i++) { v.set(t[i * 3], t[i * 3 + 1], t[i * 3 + 2]).applyMatrix4(M); this.P.push(v.x, v.y, v.z); this.C.push(col.r, col.g, col.b); this.S.push(sway); }
    for (let i = 0; i < this.n; i += 3) { const k = base + i * 3; this.a.set(this.P[k], this.P[k + 1], this.P[k + 2]); this.b.set(this.P[k + 3], this.P[k + 4], this.P[k + 5]).sub(this.a); this.c.set(this.P[k + 6], this.P[k + 7], this.P[k + 8]).sub(this.a); this.b.cross(this.c).normalize(); for (let j = 0; j < 3; j++) this.N.push(this.b.x || 0, this.b.y || 1, this.b.z || 0); } }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.setAttribute('aSway', new THREE.Float32BufferAttribute(this.S, 1)); return g; }
}
const _M = new THREE.Matrix4(), _Q = new THREE.Quaternion(), _E = new THREE.Euler(), _V = new THREE.Vector3(), _S = new THREE.Vector3();
const mat = (x, y, z, rx, ry, rz, s) => _M.compose(_V.set(x, y, z), _Q.setFromEuler(_E.set(rx, ry, rz, 'YZX')), _S.set(s, s, s));
export function willowParts(H = 8, sd = 1, clear = 0.45) { // clear: curtains stop this high above the ground (pruned along a path)
  seed = 9100 + sd * 6151; const bark = [];
  const B0 = new THREE.Color(0x6b665c), B1 = new THREE.Color(0x8c877a), L0 = new THREE.Color(0x6f7d4c), L1 = new THREE.Color(0xa3a978), L2 = new THREE.Color(0xc2c08e), AUT = new THREE.Color(0xc9b46a); // soft grey-greens and a grey bark, to sit with the concrete
  const lean = (rnd() - 0.5) * 0.35, top = new THREE.Vector3(lean, H * 0.5, (rnd() - 0.5) * 0.3);
  { const { g } = tube([new THREE.Vector3(0, -0.1, 0), new THREE.Vector3(lean * 0.3, H * 0.15, 0.05), new THREE.Vector3(lean * 0.8, H * 0.3, -0.05), top], 0.15, 0.08, 8, 12); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 0.3) { const f = 1 + (0.3 - y) * 0.5; p.setX(i, p.getX(i) * f); p.setZ(i, p.getZ(i) * f); } } bark.push(colorSway(g, barkCol(B0, B1), 0)); }
  const lance = new THREE.BufferGeometry(); lance.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.02, -0.08, 0, 0, -0.21, 0, 0, 0, 0, 0, -0.21, 0, -0.02, -0.08, 0], 3));
  const LB = new LeafBatch(lance); const tint = new THREE.Color();
  const nLimb = 4;
  for (let b = 0; b < nLimb; b++) {
    const a = (b / nLimb) * 6.28 + rnd() * 0.8, L = H * (0.2 + rnd() * 0.08), up = 0.6 + rnd() * 0.25;
    const lp = [0, 0.33, 0.66, 1].map((t) => new THREE.Vector3(top.x + Math.cos(a) * L * t, top.y + L * (up * t - (up + 0.12) * t * t * 0.6) + t * H * 0.12, top.z + Math.sin(a) * L * t));
    const { g, curve } = tube(lp, 0.05, 0.015, 6, 10); bark.push(colorSway(g, barkCol(B0, B1), 0));
    for (let s = 0; s < 6; s++) { // sub-branches arching out, then the curtains
      const o = curve.getPointAt(0.35 + (s / 6) * 0.65); const a2 = a + (rnd() - 0.5) * 1.6, Lb = H * (0.08 + rnd() * 0.07);
      const sp = [0, 0.5, 1].map((t) => new THREE.Vector3(o.x + Math.cos(a2) * Lb * t, o.y + Lb * (0.35 * t - 0.55 * t * t), o.z + Math.sin(a2) * Lb * t));
      const sb = tube(sp, 0.012, 0.005, 4, 5); bark.push(colorSway(sb.g, barkCol(B0, B1), (i, p) => Math.max(0, (o.y - p.getY(i)) * 0.15)));
      for (let k3 = 0; k3 < 10; k3++) { const q = sb.curve.getPointAt(rnd()); LB.add(mat(q.x + (rnd() - 0.5) * 0.3, q.y + (rnd() - 0.3) * 0.2, q.z + (rnd() - 0.5) * 0.3, 1.2 + rnd(), rnd() * 6.28, 0, 1), tint.copy(L0).lerp(L1, 0.4 + rnd() * 0.4), 0.3); } // leaves along the arching shoots fill the crown
      for (let c = 0; c < 3; c++) { // hanging curtains: light, see-through
        const q = sb.curve.getPointAt(0.2 + rnd() * 0.8); const drop = Math.max(0.8, Math.min(q.y * (0.72 + rnd() * 0.22), q.y - clear - rnd() * 0.3)); const out = (rnd() - 0.2) * 0.35; const n = Math.round(drop / 0.16);
        for (let k = 0; k < n; k++) { const t = k / n; const y = q.y - drop * t; const x = q.x + Math.cos(a2) * out * Math.sin(t * 1.6) + Math.sin(k * 1.7) * 0.02, z = q.z + Math.sin(a2) * out * Math.sin(t * 1.6) + Math.cos(k * 1.3) * 0.02;
          const s2 = 0.85 + rnd() * 0.5; const sw = Math.min(1.6, (q.y - y) * 0.42 + 0.15);
          tint.copy(L0).lerp(L1, 0.3 + t * 0.6 + (rnd() - 0.5) * 0.2).lerp(rnd() < 0.16 ? AUT : L2, rnd() * 0.35);
          LB.add(mat(x, y, z, (rnd() - 0.5) * 0.8, rnd() * 6.28, (k % 2 ? 1 : -1) * (0.25 + rnd() * 0.35), s2), tint, sw);
          if (rnd() < 0.15) LB.add(mat(x, y - 0.05, z, (rnd() - 0.5) * 0.8, rnd() * 6.28, (k % 2 ? -1 : 1) * (0.25 + rnd() * 0.35), s2), tint.offsetHSL(0, 0, -0.05), sw); }
      }
    }
  }
  return { leaf: LB.geo(), bark: mergeGeometries(bark, false) };
}
export function mapleParts(H = 4.6, sd = 1) {
  seed = 7300 + sd * 4421; const bark = [];
  const B0 = new THREE.Color(0x3d3029), B1 = new THREE.Color(0x5e4a3c);
  const reds = [0xa81f1a, 0xc0321f, 0xd4521f, 0xe0802a, 0x8c1a22, 0xb8401c].map((h) => new THREE.Color(h));
  const star = (() => { const s = new THREE.Shape(); for (let i = 0; i <= 14; i++) { const a = (i / 14) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.42 : 1; const x = Math.cos(a) * r, y = Math.sin(a) * r; if (i === 0) s.moveTo(x, y); else s.lineTo(x, y); } const g = new THREE.ShapeGeometry(s); g.scale(0.055, 0.055, 0.055); g.rotateX(-Math.PI / 2); return g; })();
  const LB = new LeafBatch(star); const tint = new THREE.Color();
  const stems = 3 + ((rnd() * 2) | 0); const tips = [];
  for (let k = 0; k < stems; k++) { // a low, multi-stemmed trunk opening into a layered dome
    const a = (k / stems) * 6.28 + rnd() * 0.5, sp = 0.6 + rnd() * 0.4;
    const pts = [new THREE.Vector3(0, 0, 0), new THREE.Vector3(Math.cos(a) * 0.25 * sp, H * 0.25, Math.sin(a) * 0.25 * sp), new THREE.Vector3(Math.cos(a) * 0.8 * sp, H * 0.55, Math.sin(a) * 0.8 * sp), new THREE.Vector3(Math.cos(a) * 1.1 * sp, H * 0.78, Math.sin(a) * 1.1 * sp)];
    const { g, curve } = tube(pts, 0.11, 0.04, 7, 10); bark.push(colorSway(g, barkCol(B0, B1), 0));
    for (let b = 0; b < 8; b++) { const o = curve.getPointAt(0.35 + rnd() * 0.65); const a2 = a + (rnd() - 0.5) * 2.4, L = 0.7 + rnd() * 1.1;
      const bp = [0, 0.5, 1].map((t) => new THREE.Vector3(o.x + Math.cos(a2) * L * t, o.y + L * (0.3 * t - 0.15 * t * t), o.z + Math.sin(a2) * L * t)); const bt = tube(bp, 0.035, 0.01, 5, 4); bark.push(colorSway(bt.g, barkCol(B0, B1), 0.1));
      for (let k2 = 0; k2 < 3; k2++) tips.push(bt.curve.getPointAt(0.3 + rnd() * 0.7)); }
  }
  for (const tp of tips) { // tiers of palmate leaves held almost flat, layered like a Japanese garden maple
    const base = reds[(rnd() * reds.length) | 0];
    for (let k = 0; k < 44; k++) LB.add(mat(tp.x + (rnd() - 0.5) * 0.7, tp.y + (rnd() - 0.4) * 0.34, tp.z + (rnd() - 0.5) * 0.7, (rnd() - 0.5) * 0.9, rnd() * 6.28, (rnd() - 0.5) * 0.9, 0.8 + rnd() * 0.6), tint.copy(base).offsetHSL((rnd() - 0.5) * 0.03, 0, (rnd() - 0.5) * 0.12), 0.35 + rnd() * 0.3);
  }
  return { leaf: LB.geo(), bark: mergeGeometries(bark, false), tips };
}
export function plantTrees(S, out, list, variants) { // list: [[x, z, s, ry?], ...] → instanced, variant per index
  const groups = variants.map(() => []); list.forEach((e, i) => groups[i % variants.length].push(e)); const q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  variants.forEach((v, vi) => { const L = groups[vi]; if (!L.length) return; for (const [geo, mat] of [[v.leaf, swayTreeMat], [v.bark, barkTreeMat]]) { const im = new THREE.InstancedMesh(geo, mat, L.length);
    L.forEach(([x, z, s, ry], k) => { q.setFromAxisAngle(Y, ry ?? (x * 13.7 + z * 7.3) % 6.28); im.setMatrixAt(k, new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s, s))); });
    im.castShadow = true; im.receiveShadow = true; S.add(im); out.push(im); } });
}
// leaves that have already fallen: drifts on the grass under the trees
export function leafLitter(S, out, spots) { // spots: [[x, z, radius, palette], ...]
  const g = new THREE.PlaneGeometry(0.07, 0.05); g.rotateX(-Math.PI / 2); const m = new THREE.MeshStandardMaterial({ roughness: 0.9, side: THREE.DoubleSide });
  const P = { willow: [0xc9b24a, 0xa89a3c, 0xd8c060, 0x8a8a3a], maple: [0xa81f1a, 0xc0321f, 0xd4521f, 0x7a2a1a], birch: [0xd8b13a, 0xc9952f, 0xb7742a] };
  const items = []; for (const [x, z, r, pal] of spots) for (let k = 0; k < 260; k++) { const a = rnd() * 6.28, d = r * Math.sqrt(rnd()) * (0.4 + 0.8 * rnd()); items.push([x + Math.cos(a) * d, z + Math.sin(a) * d, P[pal][(rnd() * P[pal].length) | 0]]); }
  const im = new THREE.InstancedMesh(g, m, items.length); const M = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  items.forEach(([x, z, col], i) => { q.setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.4, rnd() * 6.28, (rnd() - 0.5) * 0.4)); M.compose(new THREE.Vector3(x, 0.018 + rnd() * 0.01, z), q, new THREE.Vector3(1, 1, 1)); im.setMatrixAt(i, M); im.setColorAt(i, c.set(col).offsetHSL(0, 0, (rnd() - 0.5) * 0.12)); });
  im.receiveShadow = true; S.add(im); out.push(im);
}
export function roundTrees(S, out, list, kinds) { const H = new Herd(); kinds.forEach((k, i) => H.type('t' + i, k)); list.forEach(([x, z, s], i) => H.add('t' + (i % kinds.length), x, 0, z, (x * 3.1 + z) % 6.28, s)); H.build(S, out); }

// ---------- clipped box / yew hedges (same fine leaf texture as the cypress material, hardly any sway) ----------
export function hedgeGeo(L = 3, H = 0.65, W = 0.55, sd = 1) {
  seed = 300 + sd * 17; let g = new THREE.BoxGeometry(L, H, W, Math.max(2, Math.round(L * 7)), 5, 4); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g);
  const p = g.attributes.position; const ph = rnd() * 9;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const ex = Math.abs(x) / (L / 2), ey = (y + H / 2) / H, ez = Math.abs(z) / (W / 2);
    const round = Math.max(0, ey - 0.8) * Math.max(0, ez - 0.6) * 0.5 + Math.max(0, ex - 0.95) * 0.3; const n = 0.025 * Math.sin(x * 9 + ph) * Math.sin(y * 11 + z * 7) + 0.015 * Math.sin(x * 31 + y * 23 + z * 19);
    p.setXYZ(i, x * (1 - round * 0.15), y + H / 2 - round * 0.08 + (ey > 0.9 ? n : 0), z * (1 - round * 0.4) + Math.sign(z) * n); }
  g.computeVertexNormals(); g = keepPNC(g);
  const dark = new THREE.Color(0x14210f), mid = new THREE.Color(0x26391b), light = new THREE.Color(0x40552a);
  return tint(g, (col, i, pp, nn) => { const up = nn.getY(i); const yy = pp.getY(i) / H; col.copy(dark).lerp(mid, Math.min(1, 0.4 + yy * 0.6)).lerp(light, Math.max(0, up) * 0.7 + (rnd() - 0.5) * 0.15); });
}
export function plantHedges(S, out, list) { // list: [[x, z, ry, length], ...] built from 1.5 m modules
  const G = hedgeGeo(1.5, 0.62, 0.5, 1); const M = []; const q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0);
  for (const [x, z, ry, L] of list) { const n = Math.max(1, Math.round(L / 1.5)); for (let k = 0; k < n; k++) { const o = (k - (n - 1) / 2) * 1.5; q.setFromAxisAngle(Y, ry); M.push(new THREE.Matrix4().compose(new THREE.Vector3(x + Math.cos(ry) * o, 0, z - Math.sin(ry) * o), q, new THREE.Vector3(1.01, 1, 1))); } }
  const im = new THREE.InstancedMesh(G, cypMat, M.length); M.forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = true; im.receiveShadow = true; S.add(im); out.push(im); return im;
}
// ---------- reeds and rushes at the water's edge, browning at the tips in late autumn ----------
export function reedParts(sd = 1) {
  seed = 777 + sd * 31; const LB = new LeafBatch((() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.012, 0, 0, 0.012, 0, 0, 0, 1, 0], 3)); return g; })()); const c = new THREE.Color();
  const G0 = new THREE.Color(0x3b5226), G1 = new THREE.Color(0x7d8a45), BR = new THREE.Color(0xb59a5c);
  for (let k = 0; k < 60; k++) { const h = 0.45 + rnd() * 0.6; const r = Math.sqrt(rnd()) * 0.22, a = rnd() * 6.28; _M.compose(_V.set(Math.cos(a) * r, 0, Math.sin(a) * r), _Q.setFromEuler(_E.set((rnd() - 0.5) * 0.35, rnd() * 6.28, (rnd() - 0.5) * 0.35, 'YZX')), _S.set(1 + rnd(), h, 1));
    LB.add(_M, c.copy(G0).lerp(G1, rnd() * 0.6).lerp(BR, rnd() < 0.35 ? 0.6 : 0.1), 0.5 + h * 0.3); }
  for (let k = 0; k < 3; k++) { const h = 0.95 + rnd() * 0.3, a = rnd() * 6.28, r = rnd() * 0.12; _M.compose(_V.set(Math.cos(a) * r, h, Math.sin(a) * r), _Q.identity(), _S.set(1.6, 0.12, 1.6)); LB.add(_M, c.set(0x5a3a22), 0.9); } // a few seed heads
  return { leaf: LB.geo(), bark: (() => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); g.setAttribute('color', new THREE.Float32BufferAttribute([0, 0, 0, 0, 0, 0, 0, 0, 0], 3)); g.setAttribute('aSway', new THREE.Float32BufferAttribute([0, 0, 0], 1)); return g; })() };
}
export function plantAt(S, out, list, variants, y = 0) { // list [[x, z, s], ...] — like plantTrees but at a height (reeds stand in the water)
  plantTrees(S, out, list, variants); if (y) for (let k = out.length - variants.length * 2; k < out.length; k++) if (out[k]?.isInstancedMesh) out[k].position.y = y;
}

// ---------- European water lilies in flower (Nymphaea alba and a soft pink hybrid) ----------
export function lilyFlowers(S, out, spots) { // spots: [[x, y, z, pink?], ...]
  const petal = new THREE.BufferGeometry(); petal.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 0.022, 0.012, 0.05, 0, 0.02, 0.1, 0, 0, 0, 0, 0.02, 0.1, -0.022, 0.012, 0.05], 3));
  const LB = new LeafBatch(petal); const c = new THREE.Color();
  for (let ring = 0; ring < 3; ring++) for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.28 + ring * 0.3; const s = 1.1 - ring * 0.25; mat(0, 0.01 + ring * 0.012, 0, -0.25 - ring * 0.35, a, 0, s); LB.add(_M, c.setRGB(1, 1, 1).offsetHSL(0, 0, -ring * 0.04), 0); }
  for (let k = 0; k < 8; k++) { mat(0, 0.03, 0, -1.2, k * 0.8, 0, 0.25); LB.add(_M, c.set(0xf2c440), 0); } // golden stamens
  const g = LB.geo(); const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, side: THREE.DoubleSide, emissive: 0x221a14 });
  const im = new THREE.InstancedMesh(g, m, spots.length); const M = new THREE.Matrix4(), q = new THREE.Quaternion(), col = new THREE.Color();
  spots.forEach(([x, y, z, pink], i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rnd() * 6.28); const s = 0.8 + rnd() * 0.5; M.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s, s)); im.setMatrixAt(i, M); im.setColorAt(i, pink ? col.set(0xf4b8c8) : col.set(0xfffcf4)); });
  S.add(im); out.push(im); return im;
}
// ---------- fish: koi, goldfish and golden orfe, as in Western European garden ponds ----------
export function buildFish(m, S, out, ponds) { // ponds: [{ kind: 'rect', x0, x1, z0, z1, y } | { kind: 'ring', cx, cz, r0, r1, y }], n fish each
  const body = (() => { const pts = [[0, 0], [0.018, 0.02], [0.03, 0.07], [0.028, 0.13], [0.016, 0.19], [0.006, 0.23], [0, 0.24]].map(([r, y]) => new THREE.Vector2(r, y)); const g = new THREE.LatheGeometry(pts, 8); g.scale(1, 1, 0.75); g.rotateX(Math.PI / 2); const tail = new THREE.BufferGeometry(); tail.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.23, 0, 0.04, 0.31, 0, -0.04, 0.31], 3)); tail.computeVertexNormals(); const a = g.toNonIndexed(); a.deleteAttribute('uv'); return mergeGeometries([a, tail], false); })();
  const fish = []; for (const p of ponds) for (let k = 0; k < p.n; k++) fish.push({ p, a: rnd() * 6.28, sp: 0.2 + rnd() * 0.35, t: rnd() * 100, s: 0.8 + rnd() * 1.3, col: [0xe8632a, 0xf2f0e8, 0xf0a030, 0xd94a1e, 0xe9c46a][(rnd() * 5) | 0], x: 0, z: 0 });
  const mat2 = new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.15, side: THREE.DoubleSide }); const im = new THREE.InstancedMesh(body, mat2, fish.length); const c = new THREE.Color();
  fish.forEach((f, i) => { im.setColorAt(i, c.set(f.col)); const p = f.p; if (p.kind === 'rect') { f.x = p.x0 + rnd() * (p.x1 - p.x0); f.z = p.z0 + rnd() * (p.z1 - p.z0); } else { f.ang = rnd() * 6.28; f.rr = p.r0 + rnd() * (p.r1 - p.r0); } });
  S.add(im); out.push(im); m.fish = { im, fish };
}
export function updateFish(m, dt, t) {
  const F = m.fish; if (!F) return; const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), P = new THREE.Vector3();
  F.fish.forEach((f, i) => { const p = f.p; f.t += dt; let yaw;
    if (p.kind === 'rect') { f.a += Math.sin(f.t * 0.7 + i) * dt * 0.9; const nx = f.x + Math.sin(f.a) * f.sp * dt, nz = f.z + Math.cos(f.a) * f.sp * dt;
      if (nx < p.x0 || nx > p.x1 || nz < p.z0 || nz > p.z1 || (p.avoid && p.avoid(nx, nz))) f.a += Math.PI * (0.6 + Math.random() * 0.4); else { f.x = nx; f.z = nz; } yaw = f.a; P.set(f.x, p.y + Math.sin(f.t * 0.5 + i) * 0.05, f.z); }
    else { f.ang += f.sp * dt / f.rr; f.rr += Math.sin(f.t * 0.4 + i) * dt * 0.1; f.rr = Math.max(p.r0, Math.min(p.r1, f.rr)); P.set(p.cx + Math.cos(f.ang) * f.rr, p.y, p.cz + Math.sin(f.ang) * f.rr); yaw = -f.ang + Math.PI; }
    q.setFromAxisAngle(Y, yaw + Math.PI + Math.sin(f.t * 9 + i) * 0.12); s.setScalar(f.s); M.compose(P, q, s); F.im.setMatrixAt(i, M); });
  F.im.instanceMatrix.needsUpdate = true;
}
