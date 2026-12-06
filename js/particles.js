// Particles: weathering turns surfaces into drifting dust, carrying turns a piece into a particle stream,
// and "scan view" turns the whole glasshouse into a point cloud.
import * as THREE from 'three';
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js';

// uniforms shared by every particle material (one object, so one update reaches all)
export const PSH = {
  uTime: { value: 0 }, uWind: { value: new THREE.Vector3(0.3, 0, -0.1) }, uRain: { value: 0 },
  uHand: { value: new THREE.Vector3(0, -99, 0) }, uHandR: { value: 0.45 }, uSize: { value: 10 }, uScan: { value: 0 },
};

const NOISE = `
float agH(vec3 p){ p = fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float agN(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
  return mix(mix(mix(agH(i),agH(i+vec3(1,0,0)),f.x),mix(agH(i+vec3(0,1,0)),agH(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(agH(i+vec3(0,0,1)),agH(i+vec3(1,0,1)),f.x),mix(agH(i+vec3(0,1,1)),agH(i+vec3(1,1,1)),f.x),f.y),f.z); }
float agF(vec3 p){ return agN(p)*0.55 + agN(p*2.1+7.0)*0.3 + agN(p*4.3+3.0)*0.15; }
`;
export const ERODE_GLSL = NOISE;

const VERT = `
uniform float uMould, uFade;
uniform float uTime, uErode, uCarry, uScan, uSize, uRain, uMoss, uRust, uRot, uFloor, uHandR, uScale, uBoost, uSweep, uSweepOn;
uniform vec3 uWind, uVel, uCenter, uHand;
uniform vec4 uFlow; // scan view motion: type, speed, amplitude, phase
uniform vec3 uMood; // live expression on this piece: frown (damp, moss), smile (sun), surprise (burst)
attribute vec3 aColor; attribute float aRand; attribute float aMetal;
varying vec3 vCol; varying float vAlpha;
${NOISE}
vec3 scanHue(float h) { return clamp(abs(mod(h * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0); }
void main() {
  float n = uErode > 0.0 ? agF(position * 8.0) : 1.0;
  float dust = step(n, uErode);                       // this bit of surface has weathered away
  float loose = dust * step(aRand, 0.45);              // and some of it is drifting off
  vec3 p = position;
  float alpha = max(dust * 0.95, uScan);
  // wind (world) -> exhibit-local
  float c = cos(-uRot), s = sin(-uRot);
  vec3 w = vec3(c * uWind.x - s * uWind.z, 0.0, s * uWind.x + c * uWind.z);
  if (loose > 0.5) {
    float ph = fract(uTime * (0.04 + aRand * 0.09) + aRand * 13.0);
    p += w * ph * 1.8 + vec3(sin(uTime * 0.7 + aRand * 40.0) * 0.06, -ph * ph * (0.25 + uRain * 1.4), cos(uTime * 0.6 + aRand * 30.0) * 0.06);
    p.y = max(p.y, uFloor);
    alpha *= 1.0 - ph * 0.75;
  }
  // carried: the piece becomes a swirling stream that trails behind the hand
  vec3 sw = uCenter + (position - uCenter) * (1.0 + 0.7 * aRand)
          + vec3(sin(uTime * 2.1 + aRand * 50.0), cos(uTime * 1.7 + aRand * 70.0), sin(uTime * 1.3 + aRand * 90.0)) * 0.22 * aRand
          - uVel * aRand * 0.7;
  // scan view: every piece flows in its own way (drift, wave, swirl, breathe, rain, shimmer)
  float flowBand = 1.0;
  if (uScan > 0.01 && uFlow.z > 0.0) {
    int ty = int(uFlow.x + 0.5); float sp = uFlow.y, am = uFlow.z; vec3 off = vec3(0.0);
    float ft = uTime * sp + uFlow.w + aRand * 6.2831;
    if (ty == 0) { float k = fract(uTime * sp * 0.3 + aRand); off.y = (k - 0.5) * am * 2.4; alpha *= sin(k * 3.14159); }
    else if (ty == 1) { off.y = sin(position.x * 7.0 + position.z * 5.0 - uTime * sp * 2.5) * am; off.x = cos(position.y * 6.0 - uTime * sp * 2.0) * am * 0.5; }
    else if (ty == 2) { float a = sin(uTime * sp * 0.8 + position.y * 3.0 + uFlow.w) * am * 4.0; vec2 d = position.xz - uCenter.xz; float c = cos(a), s = sin(a); off.xz = vec2(c * d.x - s * d.y, s * d.x + c * d.y) - d; }
    else if (ty == 3) { off = (position - uCenter) * sin(uTime * sp * 1.2 + uFlow.w) * am * 2.5; }
    else if (ty == 4) { float k = fract(uTime * sp * 0.22 + aRand); off.y = -k * am * 4.0; off.xz += vec2(sin(ft), cos(ft)) * am * 0.3; alpha *= 1.0 - k * k; }
    else { off = vec3(sin(ft * 1.3), sin(ft * 1.7 + 1.0), cos(ft * 1.1)) * am; }
    p += off * uScan;
    flowBand = 0.8 + 0.4 * (0.5 + 0.5 * sin(position.y * 9.0 - uTime * sp * 2.5 + uFlow.w)); // a light band travelling over the piece
  }
  p = mix(p, sw, uCarry); alpha = mix(alpha, 1.0, uCarry);
  float streamK = 0.0, sWave = 0.0, rWave = 0.0, orbK = 0.0, rad = 0.0;
  if (uSweepOn > 1.5) { // scan on the SOLID piece: the captured points breathe, twist, burst, orbit and stream off the surface
    float captured = step(position.y, uSweep); float ft = uTime * 1.4 + aRand * 6.2831;
    vec3 rel = position - uCenter; rad = length(rel);
    float cyc = fract(uTime / 14.0);                                                   // a 14 s cycle of moods
    float wSwirl = smoothstep(0.10, 0.22, cyc) * (1.0 - smoothstep(0.40, 0.50, cyc));  // twist
    float wBurst = smoothstep(0.55, 0.64, cyc) * (1.0 - smoothstep(0.78, 0.92, cyc));  // breathe out, gather back
    sWave = 0.5 + 0.5 * sin(position.y * 14.0 - uTime * 3.0 + aRand * 2.0);          // a ripple climbing the piece
    rWave = 0.5 + 0.5 * sin(rad * 24.0 - uTime * 4.0);                                 // rings spreading from the centre
    p += normal * (0.006 + 0.014 * sWave + 0.03 * pow(rWave, 6.0)) * captured;        // breathing off the surface
    p += vec3(sin(ft + position.y * 6.0), cos(ft * 0.8 + position.x * 5.0), sin(ft * 1.2 + position.z * 6.0)) * 0.012 * captured; // a slow current
    { vec3 q = p - uCenter; float ang = wSwirl * captured * 0.9 * q.y * sin(uTime * 1.3); float cs = cos(ang), sn = sin(ang);
      q.xz = vec2(cs * q.x - sn * q.z, sn * q.x + cs * q.z); p = uCenter + q; }        // the piece twists about its axis
    p += normalize(rel + 1e-4) * wBurst * captured * (0.02 + 0.13 * aRand * aRand) * (0.8 + 0.2 * sin(ft)); // shell of points drifts outward
    if (aRand > 0.93) { float k = (aRand - 0.93) / 0.07; float an = uTime * (0.5 + k * 0.9) + k * 40.0; float rr = 0.32 + rad * 0.45 + k * 0.25;
      vec3 orb = uCenter + vec3(cos(an) * rr, sin(uTime * 0.45 + k * 21.0) * 0.45 + (k - 0.5) * 0.5, sin(an) * rr);
      orbK = captured * (0.55 + 0.45 * sin(uTime * 0.35 + k * 9.0)); p = mix(p, orb, orbK); } // a few points leave and orbit in a halo
    else if (aRand < 0.20) { streamK = fract(uTime * (0.22 + aRand * 1.2) + aRand * 17.0) * captured;  // some peel away and rise, like data pulled into the scanner
      p += (normal * 0.09 + vec3(sin(ft) * 0.08, 0.36, cos(ft) * 0.08)) * streamK; }
  }
  float moodPat = 0.0;
  if (uMood.x + uMood.y + uMood.z > 0.01) { // the face acts on the cloud in real time
    moodPat = step(0.52, agN(position * 7.0 + vec3(0.0, uTime * 0.15, 0.0)));
    p += normal * uMood.x * (0.015 + 0.12 * moodPat * (0.55 + 0.45 * sin(uTime * 3.0 + aRand * 6.2831)));   // frown: damp patches swell and sprout
    if (aRand > 0.82) { float k = fract(uTime * (0.25 + aRand * 0.4) + aRand * 9.0); p += vec3(sin(aRand * 40.0 + uTime) * 0.08, k * 0.8, cos(aRand * 30.0 + uTime) * 0.08) * uMood.x; } // spores rise
    p += normal * uMood.y * 0.02 * sin(uTime * 5.0 + position.y * 18.0);                                // smile: the surface shimmers in the heat
    p += normalize(position - uCenter + 1e-4) * uMood.z * (0.04 + 0.32 * aRand * aRand) * (0.6 + 0.4 * sin(uTime * 7.0 + aRand * 20.0)); // surprise: it bursts
  }
  vec4 wp = modelMatrix * vec4(p, 1.0);
  // an open palm pushes the dust away
  vec3 dh = wp.xyz - uHand; float hd = length(dh);
  if (hd < uHandR) wp.xyz += normalize(dh + 1e-4) * (uHandR - hd) * 0.9;
  vec3 col = aColor;
  if (uMoss > 0.0 && aMetal < 0.5) col = mix(col, vec3(0.30, 0.42, 0.12), uMoss * step(0.55, agN(position * 9.0)) * clamp(normal.y + 0.4, 0.0, 1.0) * 0.85);
  else if (uRust > 0.0 && aMetal > 0.5) col = mix(col, vec3(0.50, 0.21, 0.07), uRust * 0.85 * step(0.4, n));
  if (uMould > 0.0 && aMetal < 0.5) col = mix(col, vec3(0.20, 0.22, 0.17), uMould * step(0.58, agN(position * 15.0 + 3.0)) * 0.75); // mould speckles
  if (uFade > 0.0) { float lum = dot(col, vec3(0.3, 0.59, 0.11)); col = mix(col, vec3(lum) * vec3(1.1, 1.0, 0.78), uFade * 0.7); } // sun: bleached and yellowed
  col *= 1.0 + uBoost * uScan;
  col *= mix(1.0, flowBand, uScan);
  float sb = 1.0;
  if (uSweepOn > 1.5) { // scan on the SOLID piece: captured points appear on its surface as the laser climbs, in shifting false colour
    float done = step(position.y, uSweep); float band = 1.0 - smoothstep(0.0, 0.04, abs(position.y - uSweep));
    vec3 spec = scanHue(fract((position.y - uCenter.y) * 0.9 + rad * 0.7 - uTime * 0.07 + aRand * 0.06));   // spectral bands sliding up the piece
    float lit = 0.6 + 0.5 * clamp(dot(normal, normalize(vec3(0.4, 0.8, 0.3))), 0.0, 1.0);
    float fk = 0.32 + 0.22 * sin(uTime * 0.5 + position.y * 3.0 + rad * 4.0);       // how much false colour shows, drifting
    col = mix(col * 1.35, spec * 1.05, fk) * lit;                                     // the aged colours stay underneath
    col += vec3(0.6, 1.0, 1.0) * band * 1.6;
    col += mix(vec3(0.25, 0.75, 1.0), vec3(1.0, 0.42, 0.85), 0.5 + 0.5 * sin(uTime * 0.6)) * 0.4 * sWave * done; // pulses that change hue
    col += vec3(1.0, 0.88, 0.62) * pow(rWave, 10.0) * 0.7 * done;                     // bright rings spreading out
    col += vec3(1.0) * step(0.975, fract(aRand * 91.0 + floor(uTime * 7.0) * 0.137)) * 0.9 * done; // glints
    col = mix(col, scanHue(fract(aRand * 3.0 + uTime * 0.1)) * 1.4 + 0.2, max(streamK, orbK * 0.85)); // rising and orbiting points glow in their own colours
    alpha = max(done * 0.95, band) * (1.0 - streamK * streamK); sb = 1.0 + band * 1.4 + streamK * 0.6 + orbK * 0.5;
  } else if (uSweepOn > 0.5) { // single-piece scan in scan view: a laser climbs; captured points light up in shifting false colour
    float done = step(position.y, uSweep); float band = 1.0 - smoothstep(0.0, 0.045, abs(position.y - uSweep));
    float rr = length(position - uCenter); float rw = 0.5 + 0.5 * sin(rr * 24.0 - uTime * 4.0);
    vec3 spec = scanHue(fract((position.y - uCenter.y) * 0.9 + rr * 0.7 - uTime * 0.07 + aRand * 0.06));
    float lit = 0.6 + 0.5 * clamp(dot(normal, normalize(vec3(0.4, 0.8, 0.3))), 0.0, 1.0);
    vec3 live = mix(col * 1.3, spec * 1.1, 0.4 + 0.2 * sin(uTime * 0.5 + position.y * 3.0)) * lit;
    live += vec3(1.0, 0.88, 0.62) * pow(rw, 10.0) * 0.8 + vec3(1.0) * step(0.975, fract(aRand * 91.0 + floor(uTime * 7.0) * 0.137)) * 0.9;
    col = mix(col * 0.22, live, done) + vec3(0.45, 0.95, 1.0) * band * 1.8;
    alpha = max(alpha, 0.3 + 0.7 * done); sb = 1.0 + band * 1.6;
  }
  if (uMood.x + uMood.y + uMood.z > 0.01) {
    col = mix(col, vec3(0.22, 0.95, 0.32) * (0.7 + 0.8 * moodPat), min(1.0, uMood.x * 0.85));              // frown: vivid green damp
    col = mix(col, vec3(1.0, 0.80, 0.40), min(1.0, uMood.y * 0.7)); col += vec3(1.0, 0.85, 0.5) * uMood.y * 0.35 * (0.5 + 0.5 * sin(uTime * 6.0 + aRand * 10.0)); // smile: golden glare
    col += vec3(0.85, 0.95, 1.0) * uMood.z * 0.7 * (0.5 + 0.5 * sin(uTime * 9.0 + aRand * 30.0));        // surprise: white flashes
    sb += (uMood.x * moodPat + uMood.z) * 0.6;
    alpha = max(alpha, clamp(uMood.x * moodPat * 0.85 + uMood.x * step(0.82, aRand) * 0.9 + uMood.y * step(0.78, aRand) * 0.75 + uMood.z * step(0.5, aRand) * 0.85, 0.0, 1.0)); // also shows over the SOLID piece
  }
  col *= 1.0 - uRain * 0.25;
  vCol = col; vAlpha = alpha;
  vec4 mv = viewMatrix * wp; gl_Position = projectionMatrix * mv;
  gl_PointSize = min(uSize * uScale * sb * (0.55 + aRand * 0.9) * (1.0 + 0.35 * uScan) / max(0.2, -mv.z), mix(64.0, 5.0, uScan) * sb);
}`;
const FRAG = `
varying vec3 vCol; varying float vAlpha;
void main() {
  if (vAlpha < 0.02) discard;
  vec2 c = gl_PointCoord - 0.5; float d = length(c); if (d > 0.5) discard;
  gl_FragColor = vec4(vCol, vAlpha * (1.0 - smoothstep(0.28, 0.5, d)));
  #include <colorspace_fragment>
}`;

// average colour of a canvas texture (wood grain etc.)
const AVG = new Map();
function texColor(tex) {
  if (!tex || !tex.image) return null; if (AVG.has(tex.uuid)) return AVG.get(tex.uuid);
  const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d');
  try { g.drawImage(tex.image, 0, 0, 8, 8); const d = g.getImageData(0, 0, 8, 8).data; let r = 0, gg = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; } const col = new THREE.Color(r / 64 / 255, gg / 64 / 255, b / 64 / 255).convertSRGBToLinear(); AVG.set(tex.uuid, col); return col; } catch { return null; }
}
function matColor(m) {
  const base = (m.color || new THREE.Color(1, 1, 1)).clone(); const t = texColor(m.map);
  if (t) base.multiply(t); if (m.emissive && m.emissiveIntensity > 0.2) base.add(m.emissive.clone().multiplyScalar(0.4));
  return base;
}
function triArea(geo) { const p = geo.attributes.position; let a = 0; const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(); const n = geo.index ? geo.index.count : p.count; for (let i = 0; i < n; i += 3) { const i0 = geo.index ? geo.index.getX(i) : i, i1 = geo.index ? geo.index.getX(i + 1) : i + 1, i2 = geo.index ? geo.index.getX(i + 2) : i + 2; A.fromBufferAttribute(p, i0); B.fromBufferAttribute(p, i1); C.fromBufferAttribute(p, i2); a += B.sub(A).cross(C.sub(A)).length() / 2; } return a; }

// sample points over the meshes of `root`, expressed in the local space of `space`
function sampleMeshes(meshes, space, budget, density, minPer = 60, roleOf = null) {
  space.updateMatrixWorld(true); const inv = space.matrixWorld.clone().invert();
  const items = meshes.map((m) => { m.updateMatrixWorld(true); const s = new THREE.Vector3(); m.matrixWorld.decompose(new THREE.Vector3(), new THREE.Quaternion(), s); const area = triArea(m.geometry) * Math.abs(s.x * s.y * s.z) ** (2 / 3) * (m.isInstancedMesh ? m.count : 1); const r = roleOf ? roleOf(m) : null; return { m, area: area * (r?.w ?? 1), r }; });
  const total = items.reduce((t, x) => t + x.area, 0) || 1;
  const N = Math.min(budget, Math.max(minPer * items.length, total * density));
  const pos = [], nrm = [], col = [], rnd = [], met = [];
  const p = new THREE.Vector3(), n = new THREE.Vector3(), M = new THREE.Matrix4(), IM = new THREE.Matrix4(), NM = new THREE.Matrix3();
  for (const { m, area, r } of items) {
    const k = Math.max(minPer, Math.round(N * area / total)); if (!m.geometry.attributes.position) continue;
    let sampler; try { sampler = new MeshSurfaceSampler(new THREE.Mesh(m.geometry)).build(); } catch { continue; }
    const c = r?.col || matColor(Array.isArray(m.material) ? m.material[0] : m.material);
    const kind = (m.material.userData && (m.material.userData.agingKind || m.material.userData.kind)) || '';
    const metal = /steel|brass|chrome|copper|metal/.test(kind) ? 1 : 0;
    for (let i = 0; i < k; i++) {
      sampler.sample(p, n);
      if (m.isInstancedMesh) { m.getMatrixAt(Math.floor(Math.random() * m.count), IM); M.multiplyMatrices(m.matrixWorld, IM); } else M.copy(m.matrixWorld);
      M.premultiply(inv); p.applyMatrix4(M); NM.getNormalMatrix(M); n.applyMatrix3(NM).normalize();
      pos.push(p.x, p.y, p.z); nrm.push(n.x, n.y, n.z); const j = 0.85 + Math.random() * 0.3; col.push(c.r * j, c.g * j, c.b * j); rnd.push(Math.random()); met.push(metal);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('aRand', new THREE.Float32BufferAttribute(rnd, 1)); g.setAttribute('aMetal', new THREE.Float32BufferAttribute(met, 1));
  return g;
}

export function particleMaterial() {
  const u = { ...PSH, uScale: { value: 1 }, uBoost: { value: 0.25 }, uSweep: { value: 99 }, uSweepOn: { value: 0 }, uMood: { value: new THREE.Vector3() }, uFlow: { value: new THREE.Vector4(5, 1, 0, 0) }, uErode: { value: 0 }, uCarry: { value: 0 }, uMoss: { value: 0 }, uRust: { value: 0 }, uMould: { value: 0 }, uFade: { value: 0 }, uRot: { value: 0 }, uFloor: { value: 0.012 }, uVel: { value: new THREE.Vector3() }, uCenter: { value: new THREE.Vector3() } };
  return new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false });
}

// particles for one exhibit (in the exhibit group's local space)
export function buildExhibitParticles(model, ex, hi = false) {
  const meshes = []; model.traverse((o) => { if (o.isMesh) meshes.push(o); });
  const keep = ex.position.y; ex.position.y = 0;
  const geo = hi ? sampleMeshes(meshes, ex, 60000, 16000, 300) : sampleMeshes(meshes, ex, 9000, 2600, 40);
  ex.position.y = keep;
  geo.computeBoundingBox(); const ctr = geo.boundingBox.getCenter(new THREE.Vector3());
  const pts = new THREE.Points(geo, particleMaterial()); pts.frustumCulled = false; pts.renderOrder = 2;
  pts.material.uniforms.uCenter.value.copy(ctr); pts.material.uniforms.uRot.value = ex.rotation.y;
  if (!hi) { // each piece gets its own flow, chosen from its id
    let h = 2166136261; for (const ch of String(ex.userData.item?.id || Math.random())) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } h >>>= 0;
    const r = (k) => ((h >>> k) & 255) / 255;
    pts.material.uniforms.uFlow.value.set(h % 6, 0.45 + r(3) * 1.2, 0.01 + r(11) * 0.022, r(19) * 6.28);
  }
  return pts;
}

// the whole glasshouse as a point cloud (built once, on first use)
export function buildScanCloud(objects, scene, density = 22) {
  const meshes = []; for (const o of objects) o.traverse((x) => { if ((x.isMesh || x.isInstancedMesh) && x.userData.wasVisible !== false && x.visible !== false) meshes.push(x); });
  const holder = new THREE.Object3D(); scene.add(holder);
  // colour the building by what it is, so the frame, the glass skin and the plants read apart in the dark
  const ROLE = { structure: { col: new THREE.Color(1.0, 0.66, 0.28), w: 1.6 }, glass: { col: new THREE.Color(0.12, 0.30, 0.72), w: 0.3 }, stone: { col: new THREE.Color(0.86, 0.62, 0.46), w: 1 } };
  const roleOf = (m) => { const mt = Array.isArray(m.material) ? m.material[0] : m.material; const r = mt?.userData?.scanRole; if (r) return ROLE[r]; if (mt && mt.transparent && (mt.opacity ?? 1) < 0.4) return ROLE.glass; return null; };
  const geo = sampleMeshes(meshes, holder, 900000, density, 300, roleOf);
  scene.remove(holder);
  const mat = particleMaterial(); mat.uniforms.uErode.value = 0; mat.uniforms.uScale.value = 1.5; mat.uniforms.uBoost.value = 0.6; // static, slightly larger and glowing
  mat.blending = THREE.AdditiveBlending;
  mat.uniforms.uFlow.value.set(5, 0.45, 0.006, 1.3); // the building, plants and floor shimmer very gently
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false;
  return pts;
}

// a point cloud file (.ply) that Rhino and most 3D tools can open
export function toPLY(points, worldMatrix) {
  const g = points.geometry, p = g.attributes.position, c = g.attributes.aColor, n = p.count; const v = new THREE.Vector3();
  const lines = [`ply`, `format ascii 1.0`, `comment The Bauhaus Glasshouse`, `element vertex ${n}`, `property float x`, `property float y`, `property float z`, `property uchar red`, `property uchar green`, `property uchar blue`, `end_header`];
  const col = new THREE.Color();
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(p, i); if (worldMatrix) v.applyMatrix4(worldMatrix); col.setRGB(c.getX(i), c.getY(i), c.getZ(i)).convertLinearToSRGB(); lines.push(`${v.x.toFixed(4)} ${(-v.z).toFixed(4)} ${v.y.toFixed(4)} ${Math.round(col.r * 255)} ${Math.round(col.g * 255)} ${Math.round(col.b * 255)}`); }
  return lines.join('\n');
}

// binary PLY (x, y, z + colour), Z-up for Blender. `parts` = [[points, matrix], ...]
export function toPLYBinary(parts) {
  let n = 0; for (const [pts] of parts) n += pts.geometry.attributes.position.count;
  const header = `ply\nformat binary_little_endian 1.0\ncomment The Bauhaus Glasshouse point cloud\nelement vertex ${n}\nproperty float x\nproperty float y\nproperty float z\nproperty uchar red\nproperty uchar green\nproperty uchar blue\nend_header\n`;
  const hb = new TextEncoder().encode(header); const buf = new ArrayBuffer(hb.length + n * 15); new Uint8Array(buf).set(hb);
  const dv = new DataView(buf); let o = hb.length; const v = new THREE.Vector3(), col = new THREE.Color();
  for (const [pts, m] of parts) {
    const p = pts.geometry.attributes.position, c = pts.geometry.attributes.aColor;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); if (m) v.applyMatrix4(m);
      dv.setFloat32(o, v.x, true); dv.setFloat32(o + 4, -v.z, true); dv.setFloat32(o + 8, v.y, true);
      col.setRGB(c.getX(i), c.getY(i), c.getZ(i)).convertLinearToSRGB();
      dv.setUint8(o + 12, Math.min(255, Math.round(col.r * 255))); dv.setUint8(o + 13, Math.min(255, Math.round(col.g * 255))); dv.setUint8(o + 14, Math.min(255, Math.round(col.b * 255)));
      o += 15;
    }
  }
  return buf;
}
