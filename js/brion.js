// The Brion site — Carlo Scarpa's Tomba Brion (San Vito d'Altivole, 1969–78), at real scale, as the venue for the collection.
// The L-shaped garden (≈2,200 m²) wraps two sides of the old village cemetery. The route of the visit:
//   cypress road → cemetery gate → avenue between the graves (A, B) → propylaeum with the two interlocking circles →
//   east wing: covered walk, glass door sinking into the water, pool with the meditation pavilion, the water channel (C) →
//   the arcosolium at the corner of the L → north wing: family tombs, chapel in its moat, cypress garden (D) →
//   funeral gate → the fields outside (E).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Planter, outsideTree, FLORA } from './flora.js';
import { lilyFlowers, buildFish, updateFish } from './brion_detail.js';
import { ENV, envify, buildPlanting, buildDaisies, buildTrees, buildLife, updateLife, willowParts, mapleParts, plantTrees, leafLitter, roundTrees, plantHedges, reedParts } from './brion_detail.js';

export const BOUNDS = { x0: -62, x1: 32, z0: -66, z1: 46 };
export const HALL_W = BOUNDS.x1 - BOUNDS.x0;
const POOL = { x0: 2, x1: 21.75, z0: 25, z1: 35.75 };
const CH = { x: 13, w: 0.6, z0: -5.0, z1: 25 };
const ARC = { x: 12, z: -11, r: 5.4 };
const CHAPEL = { x: -30, z: -11, side: 7.6, moat: 13, island: 8.8 };
const CANOPY = { x0: -18, x1: -7, z0: -17.6, z1: -11.6 };
const PROP = { z0: 16.8, z1: 21.2 };
// the Legacy garden (E): a second walled garden in the fields beyond the funeral gate, in the same language —
// a long water axis with stepped weirs and basins, a bridge, six open concrete pavilions, low screen walls making rooms
const LG = { x0: -44, x1: 22, z0: -62, z1: -27, axZ: -44, gx: -24.2, basins: [-31, 4.5, 17], pathN: [-42.0, -40.4], pathS: [-47.6, -46.0] };
const PAVS = [[-36, -34, -1], [-12, -34, -1], [8, -34, -1], [-35, -54, 1], [-4, -54, 1], [15, -54, 1]]; // centre x, z, side the channel is on (−1: north, +1: south)
const SCREENS = [[-27.5, -38.6, -27.5, -30.6], [-1.2, -38.6, -1.2, -30.2], [-14.2, -60.4, -14.2, -49.6], [6.8, -60.4, 6.8, -49.6]];
const inPav = (x, z, r = 0) => PAVS.some(([px, pz]) => Math.abs(x - px) < 3.6 + r && Math.abs(z - pz) < 2.8 + r);
export const ROUTE = [[-52, 19], [-44, 19], [-20, 19], [-2, 19], [2.8, 19], [2.8, 16.2], [4.6, 14], [4.6, -6.2], [-19.4, -6.2], [-19.4, -15.5], [-24.2, -18], [-24.2, -25], [-24.2, -41.2], [16, -41.2]];
const SEG = { entrance: [0, 1], A: [1, 2], B: [2, 3], C: [5, 7], D: [7, 8], E: [11, 13] };
export const VIEWS = {
  A: { cam: [-50.5, 1.75, 19], tgt: [-40, 1.3, 19] }, B: { cam: [-22, 1.75, 19], tgt: [-12, 1.2, 19] },
  C: { cam: [4.6, 1.75, 13], tgt: [10, 1.0, 4] }, D: { cam: [4.2, 1.9, -5.2], tgt: [-6, 1.0, -12] }, E: { cam: [-25.4, 2.0, -29.0], tgt: [-14, 0.8, -42] },
};

// ---------- helpers ----------
const k0 = (a, b, y) => (y < -0.04 ? b : a);
let seed = 1969; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
function canvasTex(w, h, draw, rep) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping; if (rep) t.repeat.set(rep, rep); return t; }
function worldUV(g, s) {
  const p = g.attributes.position, n = g.attributes.normal; const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i)); let u, v;
    if (ay >= ax && ay >= az) { u = p.getX(i); v = p.getZ(i); } else if (ax >= az) { u = p.getZ(i); v = p.getY(i); } else { u = p.getX(i); v = p.getY(i); }
    uv[i * 2] = u / s; uv[i * 2 + 1] = v / s; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
// collects geometry by material, merges it at the end (a few hundred draw calls become a few dozen)
class Kit {
  constructor() { this.b = new Map(); }
  putM(geo, mat, m, uvS = 3) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone(); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.clearGroups(); g.applyMatrix4(m); if (!g.attributes.normal) g.computeVertexNormals(); if (uvS) worldUV(g, uvS); else if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!this.b.has(mat)) this.b.set(mat, []); this.b.get(mat).push(g);
  }
  put(geo, mat, pos = [0, 0, 0], rot = [0, 0, 0], uvS = 3) { const o = new THREE.Object3D(); o.position.set(...pos); o.rotation.set(...rot); o.updateMatrix(); this.putM(geo, mat, o.matrix, uvS); }
  box(w, h, d, x, y, z, mat, ry = 0, uvS = 3) { this.put(new THREE.BoxGeometry(w, h, d), mat, [x, y, z], [0, ry, 0], uvS); }
  boxY(w, y0, y1, d, x, z, mat, ry = 0) { this.box(w, y1 - y0, d, x, (y0 + y1) / 2, z, mat, ry); } // a box from y0 to y1
  build(scene, out, shadow = true) { for (const [mat, list] of this.b) for (let i = 0; i < list.length; i += 600) { const m = new THREE.Mesh(mergeGeometries(list.slice(i, i + 600), false), mat); m.castShadow = shadow; m.receiveShadow = true; scene.add(m); out.push(m); } this.b.clear(); }
}

// ---------- textures ----------
function bumpFrom(tex, k = 1) { const src = tex.image; const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const g = c.getContext('2d'); g.filter = `grayscale(1) contrast(${1.4 * k})`; g.drawImage(src, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
function stoneTex() { // a base course of roughly squared stone (Prun / Istrian limestone tones), set in lime mortar
  return canvasTex(1024, 512, (g, w, h) => { g.fillStyle = '#8f877a'; g.fillRect(0, 0, w, h); let y = 0;
    while (y < h) { const rh = 40 + Math.random() * 50; let x = -Math.random() * 60; while (x < w) { const bw = 70 + Math.random() * 130; const v = 165 + Math.random() * 55, tint = Math.random() * 14;
        g.fillStyle = `rgb(${v + tint},${v + tint * 0.6},${v - 8})`; g.fillRect(x + 3, y + 3, bw - 6, rh - 6);
        for (let k = 0; k < 140; k++) { const s = Math.random() * 3 + 1; g.fillStyle = `rgba(${Math.random() < 0.5 ? '70,64,56' : '235,230,220'},${Math.random() * 0.35})`; g.fillRect(x + 3 + Math.random() * (bw - 6), y + 3 + Math.random() * (rh - 6), s, s); }
        g.fillStyle = 'rgba(40,36,30,.18)'; g.fillRect(x + 3, y + rh - 8, bw - 6, 5); x += bw; } y += rh; } });
}
function lawnTex() { // fine turf: thousands of short blade strokes in many greens, a little clover and moss
  return canvasTex(1024, 1024, (g, w, h) => { g.fillStyle = '#56722f'; g.fillRect(0, 0, w, h); const C = ['#4a662a', '#6a8a3a', '#5c7a32', '#7c9646', '#3e5824', '#88a04e', '#6f8740'];
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '40,60,20' : '120,140,60'},0.08)`; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 60 + Math.random() * 160, 0, 6.3); g.fill(); }
    g.lineCap = 'round'; for (let i = 0; i < 90000; i++) { const x = Math.random() * w, y = Math.random() * h, l = 3 + Math.random() * 7, a = -1.57 + (Math.random() - 0.5) * 1.2; g.strokeStyle = C[(Math.random() * C.length) | 0]; g.globalAlpha = 0.5 + Math.random() * 0.5; g.lineWidth = 1 + Math.random(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
    g.globalAlpha = 1; for (let i = 0; i < 260; i++) { g.fillStyle = 'rgba(120,150,70,.6)'; const x = Math.random() * w, y = Math.random() * h; for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(x + Math.cos(k * 2.1) * 3, y + Math.sin(k * 2.1) * 3, 3, 0, 6.3); g.fill(); } } });
}
function plasterTex() { // lime render (intonaco) on old brick: warm mottling, sand grain, trowel arcs, hairline cracks, patches where it has fallen and the brick shows
  return canvasTex(1024, 1024, (g, w, h) => { g.fillStyle = '#e2d5bd'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) { const r = 30 + Math.random() * 170; const gr = g.createRadialGradient(0, 0, 0, 0, 0, r); const c = Math.random() < 0.55 ? '196,178,150' : Math.random() < 0.6 ? '240,232,214' : '170,160,128';
      gr.addColorStop(0, `rgba(${c},${0.12 + Math.random() * 0.18})`); gr.addColorStop(1, `rgba(${c},0)`); g.save(); g.translate(Math.random() * w, Math.random() * h); g.scale(1, 0.6 + Math.random()); g.fillStyle = gr; g.fillRect(-r, -r, 2 * r, 2 * r); g.restore(); }
    g.lineWidth = 2; for (let i = 0; i < 220; i++) { g.strokeStyle = `rgba(${Math.random() < 0.5 ? '255,250,238' : '150,135,110'},.10)`; g.beginPath(); const x = Math.random() * w, y = Math.random() * h, r = 40 + Math.random() * 80; g.arc(x, y, r, Math.random() * 6, Math.random() * 6 + 0.8); g.stroke(); }
    for (let i = 0; i < 60000; i++) { const v = Math.random(); g.fillStyle = v < 0.5 ? `rgba(120,105,80,${Math.random() * 0.25})` : `rgba(255,252,240,${Math.random() * 0.3})`; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 1.5, 1 + Math.random() * 1.5); }
    for (let i = 0; i < 70; i++) { const x = Math.random() * w; const y0 = Math.random() * h * 0.3, L = 120 + Math.random() * 500; const gr = g.createLinearGradient(0, y0, 0, y0 + L); gr.addColorStop(0, 'rgba(95,95,80,.22)'); gr.addColorStop(1, 'rgba(95,95,80,0)'); g.fillStyle = gr; g.fillRect(x, y0, 3 + Math.random() * 14, L); } // rain streaks
    g.strokeStyle = 'rgba(80,70,55,.45)'; g.lineWidth = 1; for (let i = 0; i < 14; i++) { let x = Math.random() * w, y = Math.random() * h; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 9; k++) { x += (Math.random() - 0.5) * 30; y += 8 + Math.random() * 18; g.lineTo(x, y); } g.stroke(); }
    for (let i = 0; i < 2; i++) { const px = Math.random() * w, py = h * (0.45 + Math.random() * 0.35), pw = 40 + Math.random() * 60, ph = 26 + Math.random() * 30; g.save(); g.beginPath(); g.ellipse(px, py, pw / 2, ph / 2, Math.random(), 0, 6.3); g.clip();
      g.fillStyle = '#b9a58a'; g.fillRect(px - pw, py - ph, 2 * pw, 2 * ph); for (let by = py - ph; by < py + ph; by += 14) for (let bx = px - pw + ((by / 14) % 2) * 16; bx < px + pw; bx += 32) { g.fillStyle = `rgb(${150 + Math.random() * 40},${80 + Math.random() * 25},${60 + Math.random() * 20})`; g.fillRect(bx + 1, by + 1, 29, 11); } g.restore();
      g.strokeStyle = 'rgba(90,75,55,.25)'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(px, py, pw / 2, ph / 2, 0, 0, 6.3); g.stroke(); }
    const gr = g.createLinearGradient(0, h * 0.82, 0, h); gr.addColorStop(0, 'rgba(110,115,85,0)'); gr.addColorStop(1, 'rgba(110,115,85,.35)'); g.fillStyle = gr; g.fillRect(0, h * 0.82, w, h * 0.18); }); // rising damp at the foot
}
function andoTex(bumpOnly = false) { // fair-faced concrete after Tadao Ando: 900 × 1800 mm form panels, six cone tie holes each, fine pores, a faint cloudiness; one tile = 1.8 × 1.8 m
  return canvasTex(1024, 1024, (g, w, h) => { let sd = 11; const rn = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    for (const px of [0, 512]) { const v = bumpOnly ? 150 : 178 + rn() * 12; g.fillStyle = bumpOnly ? '#969696' : `rgb(${v},${v - 1},${v - 5})`; g.fillRect(px, 0, 512, h); }
    if (!bumpOnly) for (let i = 0; i < 90; i++) { const r = 40 + rn() * 160; const gr = g.createRadialGradient(0, 0, 0, 0, 0, r); const c = rn() < 0.5 ? '120,122,120' : '235,233,226'; gr.addColorStop(0, `rgba(${c},${0.05 + rn() * 0.08})`); gr.addColorStop(1, `rgba(${c},0)`); g.save(); g.translate(rn() * w, rn() * h); g.scale(1, 0.5 + rn() * 1.5); g.fillStyle = gr; g.fillRect(-r, -r, 2 * r, 2 * r); g.restore(); }
    if (!bumpOnly) for (let i = 0; i < 40; i++) { const x = rn() * w, y = rn() * h, L = 60 + rn() * 260; const gr = g.createLinearGradient(0, y, 0, y + L); gr.addColorStop(0, 'rgba(90,92,88,.10)'); gr.addColorStop(1, 'rgba(90,92,88,0)'); g.fillStyle = gr; g.fillRect(x, y, 2 + rn() * 6, L); } // faint drips
    for (let i = 0; i < 2600; i++) { const r = 0.6 + rn() * 1.6; g.fillStyle = `rgba(40,40,38,${0.35 + rn() * 0.4})`; g.beginPath(); g.arc(rn() * w, rn() * h, r, 0, 6.3); g.fill(); } // bug holes
    g.fillStyle = bumpOnly ? '#2a2a2a' : 'rgba(70,70,66,.55)'; g.fillRect(0, 0, w, 2); g.fillRect(0, 0, 2, h); g.fillRect(511, 0, 2, h); // panel joints
    if (!bumpOnly) { g.fillStyle = 'rgba(255,255,250,.08)'; g.fillRect(3, 0, 3, h); g.fillRect(514, 0, 3, h); }
    for (const px of [0, 512]) for (const hx of [128, 384]) for (const hy of [171, 512, 853]) { const x = px + hx, y = hy; const gr = g.createRadialGradient(x, y, 0, x, y, 14);
      gr.addColorStop(0, bumpOnly ? '#000' : '#4a4a46'); gr.addColorStop(0.55, bumpOnly ? '#222' : '#76756f'); gr.addColorStop(0.75, bumpOnly ? '#7a7a7a' : '#a9a8a2'); gr.addColorStop(1, bumpOnly ? 'rgba(150,150,150,0)' : 'rgba(200,200,195,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, 14, 0, 6.3); g.fill(); } });
}
// sample a texture by world position from three sides (no stretching on any face, the same small scale everywhere), with a bump from the same three projections
function triplanar(mat, tex, bump, { scale = 1 / 1.8, bumpK = 1.0, tint = 1 } = {}) {
  const prev = mat.onBeforeCompile, pk = mat.customProgramCacheKey ? mat.customProgramCacheKey() : ''; mat.map = null; mat.bumpMap = bump; mat.color.setScalar(1);
  mat.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r); sh.uniforms.tTri = { value: tex }; sh.uniforms.tTriB = { value: bump };
    if (!sh.vertexShader.includes('vEnvW')) sh.vertexShader = 'varying vec3 vEnvW; varying vec3 vEnvN;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vEnvW = (modelMatrix * vec4(transformed, 1.0)).xyz; vEnvN = normalize(mat3(modelMatrix) * objectNormal);');
    if (!sh.fragmentShader.includes('varying vec3 vEnvW')) sh.fragmentShader = 'varying vec3 vEnvW; varying vec3 vEnvN;\n' + sh.fragmentShader;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D tTri; uniform sampler2D tTriB;')
      .replace('#include <map_fragment>', `vec3 triW = pow(abs(vEnvN), vec3(6.0)); triW /= dot(triW, vec3(1.0)); vec3 triP = vEnvW * ${scale.toFixed(5)};
        vec3 triC = texture2D(tTri, triP.zy).rgb * triW.x + texture2D(tTri, triP.xz).rgb * triW.y + texture2D(tTri, triP.xy).rgb * triW.z; vec3 triQ = triP * 0.137 + 0.31; float triM = texture2D(tTri, triQ.zy).g * triW.x + texture2D(tTri, triQ.xz).g * triW.y + texture2D(tTri, triQ.xy).g * triW.z; diffuseColor.rgb *= triC * (0.62 + 0.55 * triM) * ${tint.toFixed(3)};`)
      .replace('#include <normal_fragment_maps>', `{ float th = texture2D(tTriB, triP.zy).r * triW.x + texture2D(tTriB, triP.xz).r * triW.y + texture2D(tTriB, triP.xy).r * triW.z;
        normal = perturbNormalArb(-vViewPosition, normal, vec2(dFdx(th), dFdy(th)) * ${bumpK.toFixed(3)}, faceDirection); }`); };
  mat.customProgramCacheKey = () => pk + '-tri' + tint + bumpK; mat.needsUpdate = true; return mat;
}
function plainConcTex(bumpOnly = false) { // plain cast concrete as Scarpa left it: no ties, no joints; soft cloudiness, fine aggregate, a few pores (one tile = 1.4 m)
  return canvasTex(1024, 1024, (g, w, h) => { let sd = 29; const rn = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    g.fillStyle = bumpOnly ? '#8a8a8a' : '#bcb9b1'; g.fillRect(0, 0, w, h);
    const blob = (x, y, r, c, a) => { for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); gr.addColorStop(0, `rgba(${c},${a})`); gr.addColorStop(1, `rgba(${c},0)`); g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, 2 * r, 2 * r); } }; // wraps, so the tile has no seams
    for (let i = 0; i < 140; i++) blob(rn() * w, rn() * h, 30 + rn() * 150, rn() < 0.5 ? '128,126,118' : '228,225,216', bumpOnly ? 0.05 : 0.06 + rn() * 0.08);
    for (let i = 0; i < 70000; i++) { const v = rn(); g.fillStyle = v < 0.5 ? `rgba(90,88,82,${rn() * 0.22})` : `rgba(240,238,230,${rn() * 0.22})`; g.fillRect(rn() * w, rn() * h, 1 + rn() * 1.4, 1 + rn() * 1.4); }
    for (let i = 0; i < 700; i++) { g.fillStyle = `rgba(45,44,40,${0.3 + rn() * 0.4})`; g.beginPath(); g.arc(rn() * w, rn() * h, 0.6 + rn() * 1.3, 0, 6.3); g.fill(); } });
}
function softTex() { return canvasTex(64, 64, (g) => { const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); }); }
function coppiTex() { // old terracotta tiles: every tile a little different, lichen and soot
  return canvasTex(512, 512, (g, w, h) => { g.fillStyle = '#7a3a26'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 64) for (let x = 0; x < w; x += 32) { const r = 150 + Math.random() * 50, gg = 70 + Math.random() * 30, b = 45 + Math.random() * 20; const gr = g.createLinearGradient(x, 0, x + 32, 0); gr.addColorStop(0, `rgb(${r * 0.6},${gg * 0.6},${b * 0.6})`); gr.addColorStop(0.5, `rgb(${r},${gg},${b})`); gr.addColorStop(1, `rgb(${r * 0.55},${gg * 0.55},${b * 0.55})`); g.fillStyle = gr; g.fillRect(x + 1, y + (x / 32 % 2) * 8, 30, 62); }
    for (let i = 0; i < 22000; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '40,25,15' : '230,170,120'},${Math.random() * 0.25})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    for (let i = 0; i < 90; i++) { g.fillStyle = Math.random() < 0.6 ? 'rgba(200,190,110,.55)' : 'rgba(225,225,205,.5)'; g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 2 + Math.random() * 7, 0, 6.3); g.fill(); } // lichen
    for (let i = 0; i < 20; i++) { g.fillStyle = 'rgba(30,30,25,.18)'; g.fillRect(Math.random() * w, Math.random() * h, 20 + Math.random() * 60, 8 + Math.random() * 30); } });
}
function concreteTex() { // béton brut cast against narrow boards: Scarpa's horizontal bands
  return canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#b3afa5'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 32) { const v = 162 + Math.random() * 26; g.fillStyle = `rgb(${v},${v - 3},${v - 10})`; g.fillRect(0, y, w, 31); g.fillStyle = 'rgba(70,64,56,.45)'; g.fillRect(0, y + 30, w, 2); }
    for (let i = 0; i < 14000; i++) { const v = Math.random() * 80 + 100; g.fillStyle = `rgba(${v},${v - 2},${v - 8},.22)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(80,90,60,.10)'; const x = Math.random() * w; g.fillRect(x, 0, 6 + Math.random() * 14, h); } // rain streaks
    for (let y = 48; y < h; y += 128) for (let x = 40; x < w; x += 128) { g.fillStyle = 'rgba(60,56,50,.55)'; g.beginPath(); g.arc(x, y, 4, 0, 6.3); g.fill(); g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.arc(x + 1, y + 1, 4, 0, 1.6); g.fill(); } // form-tie holes
  });
}
function noiseTex(base, spread, n = 20000, size = 512, rep) { return canvasTex(size, size, (g, w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); for (let i = 0; i < n; i++) { const c = spread[(Math.random() * spread.length) | 0]; g.fillStyle = c; g.globalAlpha = 0.25 + Math.random() * 0.5; g.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 3, 1 + Math.random() * 3); } g.globalAlpha = 1; }, rep); }
function fieldTex() { // strips of crops and ploughed earth, north–south like the fields around Altivole
  return canvasTex(1024, 1024, (g, w, h) => {
    const C = ['#7d8a4c', '#8f9752', '#6f7d43', '#9a8a5c', '#86904d', '#a3995f', '#6c7a40'];
    let x = 0; while (x < w) { const sw = 30 + Math.random() * 90; g.fillStyle = C[(Math.random() * C.length) | 0]; g.fillRect(x, 0, sw, h); for (let y = 0; y < h; y += 6) { g.fillStyle = 'rgba(40,40,20,.08)'; g.fillRect(x, y, sw, 2); } x += sw; }
    for (let i = 0; i < 30000; i++) { g.fillStyle = `rgba(${40 + Math.random() * 60},${50 + Math.random() * 60},20,.2)`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
  });
}
function mosaicTex() { // the blue and gold tesserae under the arch
  return canvasTex(256, 256, (g, w, h) => { const C = ['#1d3a72', '#28508f', '#142c5a', '#2f5c9e', '#c9a24a', '#e2c172']; for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) { const k = Math.random(); g.fillStyle = k < 0.12 ? C[4 + ((Math.random() * 2) | 0)] : C[(Math.random() * 4) | 0]; g.fillRect(x + 0.6, y + 0.6, 6.8, 6.8); } });
}
function tileRimTex(cols) { return canvasTex(128, 32, (g, w, h) => { for (let x = 0; x < w; x += 6) for (let y = 0; y < h; y += 6) { g.fillStyle = cols[(Math.random() * cols.length) | 0]; g.fillRect(x + 0.5, y + 0.5, 5, 5); } }); }

// ---------- water: one shader for the pool, channel and moat; rain rings when it rains ----------
function waterMat(U) {
  const m = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, fog: true,
    vertexShader: '#include <fog_pars_vertex>\nvarying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader: `#include <fog_pars_fragment>
      uniform float uTime, uRain, uNight; varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){ vec2 p = vW.xz * 2.2; vec2 c = floor(p); float r = 0.0;
        for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec2 g = c + vec2(float(i), float(j)); float t = fract(uTime * 0.7 + h(g)); vec2 o = g + vec2(h(g + 1.3), h(g + 7.1)); float d = length(p - o);
          r += (1.0 - smoothstep(0.0, 0.05, abs(d - t * 0.7))) * (1.0 - t) * step(h(g + 3.7 + floor(uTime * 0.7 + h(g))), uRain * 0.9); }
        float sh = 0.5 + 0.5 * sin(vW.x * 1.7 + vW.z * 0.9 + uTime * 0.4) * sin(vW.z * 1.3 - uTime * 0.3);
        vec3 col = mix(vec3(0.09, 0.17, 0.16), vec3(0.26, 0.37, 0.34), sh * 0.6) + r * 0.35 + vec3(0.5, 0.55, 0.55) * pow(sh, 8.0) * 0.25;
        col *= 1.0 - uNight * 0.7;
        gl_FragColor = vec4(col, 0.6 + 0.15 * sh);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }` });
  m.color = new THREE.Color(0x2b5a5c); // what the point-cloud sampler reads
  return m;
}

// ---------- the layout of the 300 pieces along the route ----------
function poisson(rects, ok, n, dmin, seedK) {
  for (let d = dmin; d > 1.5; d -= 0.1) {
    seed = seedK; const pts = [];
    const area = rects.reduce((a, r) => a + (r[1] - r[0]) * (r[3] - r[2]), 0);
    for (let tries = 0; tries < 9000 && pts.length < n; tries++) {
      let k = rnd() * area, R = rects[0]; for (const r of rects) { const a = (r[1] - r[0]) * (r[3] - r[2]); if (k < a) { R = r; break; } k -= a; }
      const x = R[0] + rnd() * (R[1] - R[0]), z = R[2] + rnd() * (R[3] - R[2]);
      if (!ok(x, z)) continue; if (pts.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < d * d)) continue; pts.push({ x, z, R });
    }
    if (pts.length >= n) return pts;
  }
  return null;
}
const moatD = (x, z) => { const a = ((x - CHAPEL.x) + (z - CHAPEL.z)) / Math.SQRT2, b = ((x - CHAPEL.x) - (z - CHAPEL.z)) / Math.SQRT2; return Math.max(Math.abs(a), Math.abs(b)); };
// ---------- where a piece may stand when it is moved by hand: footprints, overlap, valid ground, floor height ----------
export function displayBounds(x, z, rot = 0, size = { x: 1, z: 1 }, slot) { const inside = !!(slot && slot.inside), mg = inside ? 0.12 : 0.3; // the plinth is a little larger than the piece
  return { x, z, rot, hx: Math.max(0.3, (size?.x || 1) / 2 + mg), hz: Math.max(0.3, (size?.z || 1) / 2 + mg), inside }; }
function boxCorners(b) { const c = Math.cos(b.rot), s = Math.sin(b.rot); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => [b.x + u * b.hx * c + v * b.hz * s, b.z - u * b.hx * s + v * b.hz * c]); }
export function planOverlap(a, b, margin = 0) { // separating-axis test on two turned rectangles, with a gap between them
  const ca = boxCorners(a), cb = boxCorners(b);
  for (const r of [a.rot, b.rot]) for (const [nx, nz] of [[Math.cos(r), -Math.sin(r)], [Math.sin(r), Math.cos(r)]]) {
    let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
    for (const [x, z] of ca) { const p = x * nx + z * nz; a0 = Math.min(a0, p); a1 = Math.max(a1, p); }
    for (const [x, z] of cb) { const p = x * nx + z * nz; b0 = Math.min(b0, p); b1 = Math.max(b1, p); }
    if (a1 + margin <= b0 || b1 + margin <= a0) return false; }
  return true; }
const onGround = (x, z) => { // inside the walls of the site or of the Legacy garden, and not in water
  const inSite = x > -43.6 && x < 21.6 && z > LG.z0 + 0.4 && z < 35.6; // one enclosure now: the Brion and the Legacy garden on a single plane if (!inSite) return false;
  if (x > POOL.x0 - 0.1 && x < POOL.x1 + 0.1 && z > POOL.z0 - 0.1 && z < POOL.z1 + 0.1) return false;
  if (Math.abs(x - CH.x) < CH.w / 2 + 0.15 && z > CH.z0 && z < CH.z1) return false;
  const md = moatD(x, z); if (md > 4.3 && md < 6.6) return false; if (Math.hypot(x - ARC.x, z - ARC.z) < ARC.r) return false;
  if (x > LG.x0 && x < LG.x1 && Math.abs(z - LG.axZ) < 1.0) return false; if (LG.basins.some((bx) => Math.abs(x - bx) < 1.3 && Math.abs(z - LG.axZ) < 1.3)) return false;
  return true; };
export function validExhibitSite(box, height = 1) {
  const pts = [[box.x, box.z], ...boxCorners(box)]; if (!pts.every(([x, z]) => onGround(x, z))) return false;
  if (inPav(box.x, box.z) && height > 2.3) return false; // under a pavilion roof
  if (box.x > CANOPY.x0 && box.x < CANOPY.x1 && box.z > CANOPY.z0 && box.z < CANOPY.z1 && height > 2.2) return false;
  return true; }
export function exhibitFloor(x, z) { return inPav(x, z) ? 0.025 : 0; } // the pavilion floors stand a little proud of the ground
const segBox = (x0, z0, x1, z1, t = 0.35) => { const dx = x1 - x0, dz = z1 - z0; return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, rot: Math.atan2(-dz, dx), hx: Math.hypot(dx, dz) / 2, hz: t }; };
export function brionLayout(items) {
  const byYear = (a, b) => (parseInt(a.year) || 0) - (parseInt(b.year) || 0);
  const H = (h) => items.filter((i) => i.hall === h && !slot[i.id]).sort(byYear);
  const slot = {}, hallRange = {};
  const sq = (a, b) => [CHAPEL.x + (a + b) / Math.SQRT2, CHAPEL.z + (a - b) / Math.SQRT2]; // chapel coordinates: a towards the door, b across
  const INSIDE = { M094: [13.2, 29.3, Math.PI + 0.25, 'brion'], M096: [14.6, 29.0, Math.PI, 'brion'], // a Mies pair in the meditation pavilion, looking back over the water
    M127: [...sq(0.5, -1.3), Math.PI / 4, 'brion'], M126: [...sq(0.6, 1.2), Math.PI / 4, 'brion'], M132: [...sq(-1.9, 1.9), Math.PI / 4, 'brion'] }; // Eileen Gray in the chapel, by the altar
  for (const [id, [x, z, rot, style]] of Object.entries(INSIDE)) if (items.some((i) => i.id === id)) slot[id] = { x, z, rot, style, inside: true };
  const jit = (k) => (rnd() - 0.5) * k;
  // A + B: the old cemetery, in rows like graves either side of the avenue, from the gate towards the propylaeum
  // spread evenly over all ten rows of graves (15 × 10 = 150 plots), from the gate towards the propylaeum; the plots left over keep their old headstones
  seed = 7; const ab = [...H('A'), ...H('B')]; let i = 0; const cells = [];
  for (let k = 0; k < 15; k++) for (const z of CEM_ROWS) cells.push([-41.6 + k * 2.6, z]);
  cells.forEach(([x, z], c) => { if (i < ab.length && Math.floor((c + 1) * ab.length / cells.length) > Math.floor(c * ab.length / cells.length)) { slot[ab[i].id] = { x, z, rot: (z < 19 ? 0 : Math.PI) + jit(0.08), style: 'grave' }; i++; } });
  // C: the east wing — lawns either side of the water channel, from the pool northwards
  const Cok = (x, z) => !(x > 1.6 && x < 7.4 && z > 20.6 && z < 25.4) && !(x > -0.6 && x < 4.3 && z > 15 && z < 23) && Math.abs(x - CH.x) > 1.15 && Math.hypot(x - ARC.x, z - ARC.z) > 7.3;
  const Cl = H('C'), Dl = H('D');
  const cp = poisson([[6.9, 11.6, -3.6, 24.0], [14.4, 20.8, -3.6, 24.0], [1.1, 2.7, -3.6, 14.6]], Cok, Cl.length, 2.9, 11) || [];
  cp.sort((a, b) => b.z - a.z).forEach((p, k) => { const it = Cl[k]; if (!it) return; const face = p.x < 3.5 ? Math.PI / 2 : -Math.PI / 2; slot[it.id] = { x: p.x, z: p.z, rot: face + jit(0.7), style: 'brion' }; });
  // D: the north wing — between the arcosolium, the family tombs, the chapel and the cypress garden
  const Dok = (x, z) => !(x > CANOPY.x0 - 0.9 && x < CANOPY.x1 + 0.9 && z > CANOPY.z0 - 0.7 && z < CANOPY.z1 + 0.6) && !(x > -28.8 && x < -19.4 && z > -27.6 && z < -14.2) && !(x > -20.6 && x < -18.2 && z > -16 && z < -4.6)
    && moatD(x, z) > 7.8 && Math.hypot(x - ARC.x, z - ARC.z) > 7.6 && !(z > -7.8 && z < -4.6) && !CYP_GARDEN.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < 1.5);
  const dp = poisson([[-5.8, 20.4, -21.0, -7.8], [-19.6, -6.6, -10.6, -7.8], [-19.6, -6.6, -21.0, -18.9], [-36.4, 4.0, -4.4, -1.0], [-43.0, -37.0, -21.0, -1.2], [-42.4, 20.4, -26.2, -21.4]], Dok, Dl.length, 3.6, 23) || [];
  dp.sort((a, b) => b.x - a.x).forEach((p, k) => { const it = Dl[k]; if (!it) return; const face = p.x < -36.8 ? Math.PI / 2 : p.z > -4.6 ? Math.PI : 0; slot[it.id] = { x: p.x, z: p.z, rot: face + jit(0.6), style: 'brion' }; });
  // E: out through the funeral gate, in loose rows across the fields
  seed = 31; const e = H('E'); i = 0;
  // five pieces in each pavilion, facing the water; the rest in the lawn rooms between the screens, also turned to the water
  for (const [px, pz, side] of [...PAVS].sort((a, b) => a[0] - b[0])) for (const [dx, dz] of [[-2.2, 0.8], [0, 0.8], [2.2, 0.8], [-1.1, -0.9], [1.1, -0.9]]) { if (i >= e.length) break; slot[e[i].id] = { x: px + dx, z: pz - side * dz, rot: (side < 0 ? Math.PI : 0) + jit(0.3), style: 'brion', inside: true }; i++; }
  const Eok = (x, z) => !inPav(x, z, 1.1) && !(Math.abs(x - LG.gx) < 1.9) && !SCREENS.some(([x0, z0, x1, z1]) => Math.abs(x - x0) < 1.0 && z > Math.min(z0, z1) - 1 && z < Math.max(z0, z1) + 1) && !LG.basins.some((bx) => Math.abs(x - bx) < 2.6 && Math.abs(z - LG.axZ) < 3);
  const rest = e.slice(i); const ep = poisson([[-42.8, 20.8, -39.4, -28.4], [-42.8, 20.8, -60.6, -48.6]], Eok, rest.length, 3.4, 41) || [];
  ep.sort((a, b) => a.x - b.x).forEach((p, k) => { const it = rest[k]; if (!it) return; slot[it.id] = { x: p.x, z: p.z, rot: (p.z > LG.axZ ? Math.PI : 0) + jit(0.6), style: 'brion' }; });
  for (const h of ['A', 'B', 'C', 'D', 'E']) { const list = items.filter((i) => i.hall === h); const zs = list.map((it) => slot[it.id]?.z).filter((z) => z != null); hallRange[h] = { z0: Math.max(...zs), z1: Math.min(...zs), list }; }
  // anything that could not be placed (should not happen) goes to the fields
  let extra = 0; for (const it of items) if (!slot[it.id]) { slot[it.id] = { x: -40 + (extra % 10) * 6.4, z: -61 + Math.floor(extra / 10) * 0.0 - 0, rot: 0, style: 'field' }; extra++; }
  return { slot, hallRange, views: VIEWS };
}
const CEM_ROWS = [15.0, 23.0, 12.2, 25.8, 9.4, 28.6, 6.6, 31.4, 3.8, 34.0];
const CYP_GARDEN = [[-42.1, -19.6], [-38.6, -16.8], [-42.0, -13.4], [-38.4, -10.2], [-41.9, -6.9], [-38.6, -3.8], [-42.2, -1.9]]; // the hidden garden: a grove of Japanese maples

// a route for each person, along the paths of the visit
// places where people stop to look at the water and the architecture: [x, z, look x, look z]
const VIEWPOINTS = [[8, 24.3, 10, 30], [17.2, 24.4, 15, 30], [15.6, 31.4, 14.5, 26], [12.1, 10, 13, 10], [13.9, 2.5, 13, 2.5], [12, -4.6, 12, -11], [6.2, -11.6, 12, -11], [17.8, -10.2, 12, -11],
  [-20, -11, -30, -11], [-24.4, -5.6, -27, -8.4], [-30.2, -0.9, -30, -11], [2.3, 19.3, 3.4, 19], [-31, -41.3, -31, -44], [4.5, -46.7, 4.5, -44], [17, -41.3, 17, -44], [-24.2, -59.4, -24.2, -62], [-12, -42.0, -12, -44], [-40, -33, -36, -34]];
export function npcPath(sp, slots = {}, items = []) {
  // spread people out: some walk the main route, some go from piece to piece looking at the furniture, some stand and look at the water
  let h0 = 0; for (const ch of String(sp.id || '')) h0 = (h0 * 131 + ch.charCodeAt(0)) >>> 0; const mode = sp.where === 'entrance' ? -1 : h0 % 5;
  if (sp.where === 'entrance') { const j = (h0 % 5) * 0.7; return { path: [[-41.6 + j, 16.3 - (h0 % 3) * 0.4]], look: [-45, 19] }; } // just inside the gate, off the avenue, turned towards whoever opens it
  // viewers are dealt round-robin over all five zones, so every room of the garden has people standing at the pieces
  const ZN = ['A', 'B', 'C', 'D', 'E'], hall0 = ZN[(npcPath.n = (npcPath.n || 0) + 1) % 5];
  const front = (p, d = 1.25) => { const a = (p.rot || 0) + ((h0 >>> 9) % 5 - 2) * 0.35; return [p.x + Math.sin(a) * d, p.z + Math.cos(a) * d]; };
  if (mode === 4) { const v = VIEWPOINTS[(h0 >>> 3) % VIEWPOINTS.length]; const j = ((h0 >>> 7) % 7 - 3) * 0.25; return { path: [[v[0] + j, v[1] - j * 0.5]], look: [v[2], v[3]] }; }
  if (mode === 1 || mode === 2 || mode === 3) { const mine = items.filter((it) => it.hall === hall0 && slots[it.id]).map((it) => slots[it.id]); if (mine.length) {
    const k0 = (h0 >>> 4) % mine.length, pick = [0, 1, 2].map((k) => mine[(k0 + k * 5) % mine.length]);
    if (mode !== 3 || sp.where === 'still' || sp.speed === 0) return { path: [front(pick[0])], look: [pick[0].x, pick[0].z] }; // stands at one piece and looks
    return { path: pick.map((p) => front(p, 1.5)), look: null }; } } // drifts from piece to piece
  return npcRoute(sp);
}
function npcRoute(sp) {
  const off = (pts, d) => pts.map((p, k) => { const a = pts[Math.max(0, k - 1)], b = pts[Math.min(pts.length - 1, k + 1)]; let dx = b[0] - a[0], dz = b[1] - a[1]; const L = Math.hypot(dx, dz) || 1; return [p[0] - dz / L * d, p[1] + dx / L * d]; });
  const halls = (sp.halls && sp.halls.length ? sp.halls : ['A']).filter((h) => SEG[h]); if (!halls.length) halls.push('A');
  const side = sp.side || 1;
  if (sp.where === 'entrance') return [[-41.6, 16.3]]; // inside the gate, to one side of the avenue, waiting for the visitor
  const s0 = SEG[halls[0]], s1 = SEG[halls[halls.length - 1]];
  let hh = 0; for (const ch of String(sp.id || '')) hh = (hh * 31 + ch.charCodeAt(0)) >>> 0;
  if (sp.where === 'still') { const a = ROUTE[s0[0]], b = ROUTE[s0[1]]; const t = 0.15 + (hh % 71) / 100; return off([[a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], b], 1.0 * side).slice(0, 1); }
  if (sp.where === 'aisle') return off([ROUTE[s0[0]], ROUTE[s0[1]]], 0.7 * side);
  const raw = ROUTE.slice(Math.min(s0[0], s1[0]), Math.max(s0[1], s1[1]) + 1), dense = [raw[0]];
  for (let k = 1; k < raw.length; k++) { const [ax, az] = raw[k - 1], [bx, bz] = raw[k]; const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / 6)); for (let j = 1; j <= n; j++) dense.push([ax + (bx - ax) * j / n, az + (bz - az) * j / n]); } // a waypoint every ~6 m, so people spread out along it
  return off(dense, (0.55 + (hh % 5) * 0.12) * side);
}

// ---------- how wet / sunny / cold each spot is (feeds the weathering) ----------
export function brionExposure(x, z) {
  const dRect = (x0, x1, z0, z1) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1));
  const pool = dRect(POOL.x0, POOL.x1, POOL.z0, POOL.z1), chan = z > CH.z0 - 1 && z < CH.z1 ? Math.abs(x - CH.x) : 99;
  const md = moatD(x, z), moat = md < 4.4 ? 4.4 - md : md > 6.5 ? md - 6.5 : 0, arcR = Math.abs(Math.hypot(x - ARC.x, z - ARC.z) - 0);
  const lgc = x > LG.x0 && x < LG.x1 ? Math.abs(z - LG.axZ) : 99;
  const water = Math.max(Math.exp(-pool * pool / 6), 0.8 * Math.exp(-chan * chan / 3), 0.9 * Math.exp(-moat * moat / 5), 0.75 * Math.exp(-lgc * lgc / 5));
  const shelter = (Math.abs(x - ARC.x) < 4.3 && Math.abs(z - ARC.z) < 1.9) || (x > CANOPY.x0 && x < CANOPY.x1 && z > CANOPY.z0 && z < CANOPY.z1) || (x > 1.8 && x < 6.8 && z > 21.4 && z < 25) || (x > -2.2 && x < 3.4 && z > PROP.z0 && z < PROP.z1) || (x > 10.8 && x < 17.6 && z > 27.6 && z < 32.8) || md < 3.8 || inPav(x, z);
  const field = !(x > -44 && x < 22 && z > LG.z0 && z < 36), cem = x < 0 && z > 0;
  let shade = 0; for (const [cx, cz] of CYP_GARDEN) shade = Math.max(shade, Math.exp(-((x - cx) ** 2 + (z - cz) ** 2) / 3));
  if (cem && Math.abs(z - 19) < 3.5) shade = Math.max(shade, 0.35); // the cypresses of the avenue
  const sunkLawn = arcR < ARC.r ? 0.2 : 0; // the sunken circle holds the damp
  let wet = 0.42 + 0.5 * water + sunkLawn + (field ? 0.08 : 0), sun = 0.9 - 0.45 * shade, leak = 1;
  if (shelter) { wet = 0.12 + 0.3 * water; sun = 0.25; leak = 0.08; }
  const cold = Math.min(1, (field ? 0.55 : 0.4) + 0.15 * water - (shelter ? 0.2 : 0));
  return { wet: Math.min(1, wet), sun: Math.max(0.08, Math.min(1, sun)), cold, leak, warm: 0 };
}

// ---------- building it ----------
export function buildBrion(m) {
  const S = m.scene, arch = [], outside = [];
  const conc = new THREE.MeshStandardMaterial({ map: concreteTex(), color: 0xd6d2c8, roughness: 0.9 }); conc.bumpMap = bumpFrom(conc.map); conc.bumpScale = 1.2; // board marks and pits in relief
  const stoneW = new THREE.MeshStandardMaterial({ map: stoneTex(), roughness: 0.85 }); stoneW.bumpMap = bumpFrom(stoneW.map, 1.4); stoneW.bumpScale = 2.2;
  const concD = conc.clone(); concD.color.set(0xa9a59b);
  const concS = conc.clone(); concS.side = THREE.DoubleSide;
  const paveM = new THREE.MeshStandardMaterial({ roughness: 0.82, map: canvasTex(1024, 1024, (g, w, h) => { // light grey stone paving, 1 m squares in a running grid, the same tone as the old cemetery
      let sd = 5; const rn = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }; g.fillStyle = '#9d9b95'; g.fillRect(0, 0, w, h);
      for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { const v = 200 + rn() * 18; g.fillStyle = `rgb(${v},${v - 1},${v - 5})`; g.fillRect(i * 256 + 2, j * 256 + 2, 252, 252);
        for (let k = 0; k < 2500; k++) { g.fillStyle = `rgba(${rn() < 0.5 ? '120,118,112' : '240,238,232'},${rn() * 0.3})`; g.fillRect(i * 256 + 2 + rn() * 252, j * 256 + 2 + rn() * 252, 1.5, 1.5); } } }) });
  paveM.bumpMap = bumpFrom(paveM.map, 1.2); paveM.bumpScale = 1.2; envify(paveM, { puddles: true, moss: true });
  const lawnM = new THREE.MeshStandardMaterial({ map: lawnTex(), color: 0xffffff, roughness: 1 }); lawnM.bumpMap = bumpFrom(lawnM.map, 1.6); lawnM.bumpScale = 1.5;
  const gravel = new THREE.MeshStandardMaterial({ map: noiseTex('#c4c2bc', ['#b3b1ab', '#d2d0ca', '#a9a7a1', '#dcdad4', '#9c9a94'], 30000, 512, 1), roughness: 1 });
  const gravelD = gravel.clone(); gravelD.color.set(0xf2f1ee); // the same cool light grey as the paving in the other gardens
  const plaster = new THREE.MeshStandardMaterial({ map: plasterTex(), roughness: 0.95 }), terra = new THREE.MeshStandardMaterial({ map: coppiTex(), roughness: 0.75 }); plaster.roughness = 0.62; terra.bumpMap = bumpFrom(terra.map, 1.3); terra.bumpScale = 2.5;
  const marble = new THREE.MeshStandardMaterial({ color: 0xece8e0, roughness: 0.3 }), stoneM = new THREE.MeshStandardMaterial({ color: 0xa8a49a, roughness: 0.85 });
  const larch = new THREE.MeshStandardMaterial({ map: noiseTex('#8e6440', ['#7a5434', '#a3784e', '#6d4a2c'], 9000, 256, 1), roughness: 0.75 });
  const ebony = new THREE.MeshStandardMaterial({ color: 0x2a1d16, roughness: 0.45 });
  const steel = new THREE.MeshStandardMaterial({ color: 0x24272a, roughness: 0.5, metalness: 0.6 }), bronze = new THREE.MeshStandardMaterial({ color: 0x6d4f2c, roughness: 0.35, metalness: 0.8 });
  const mosaic = new THREE.MeshStandardMaterial({ map: mosaicTex(), roughness: 0.3, metalness: 0.2, emissive: 0x16244a, emissiveIntensity: 0.25, side: THREE.DoubleSide });
  const cyprM = new THREE.MeshStandardMaterial({ color: 0x2b3b25, roughness: 0.95 }), poplarM = new THREE.MeshStandardMaterial({ color: 0x5d7a3c, roughness: 0.95 });
  const glassM = new THREE.MeshStandardMaterial({ color: 0xcfe2e0, transparent: true, opacity: 0.25, roughness: 0.05, metalness: 0.1, depthWrite: false });
  { const c = lawnM.map.image.getContext('2d'); for (let y = 0; y < 1024; y += 256) { c.fillStyle = 'rgba(255,255,240,0.06)'; c.fillRect(0, y, 1024, 128); } lawnM.map.needsUpdate = true; } // mowing stripes, a metre wide
  { const at = plainConcTex(), ab = plainConcTex(true); ab.colorSpace = THREE.NoColorSpace; m.andoTex = [at, ab]; } stoneW.map = null; stoneW.roughness = 0.5; envify(stoneW, {});
  envify(conc, { stain: true, moss: true }); envify(concD, { puddles: true, moss: true }); envify(concS, { stain: true, moss: true }); envify(lawnM, { snowK: 0.9 }); envify(gravel, { puddles: true }); envify(gravelD, { puddles: true }); envify(plaster, { moss: false }); envify(stoneM, { moss: true });
  triplanar(plaster, m.andoTex[0], m.andoTex[1], { scale: 1 / 1.4, bumpK: 0.9, tint: 1.12 }); triplanar(stoneW, m.andoTex[0], m.andoTex[1], { scale: 1 / 1.1, bumpK: 0.7, tint: 0.86 });
  triplanar(conc, m.andoTex[0], m.andoTex[1], { scale: 1 / 1.4, bumpK: 0.9, tint: 1.08 }); triplanar(concD, m.andoTex[0], m.andoTex[1], { scale: 1 / 1.4, bumpK: 0.8, tint: 0.86 }); if (typeof concS !== 'undefined') triplanar(concS, m.andoTex[0], m.andoTex[1], { scale: 1 / 1.4, bumpK: 0.8, tint: 0.97 }); // Ando's fair-faced concrete on the old walls; a darker honed band at the foot
  const mortar = new THREE.MeshStandardMaterial({ color: 0x5b5852, roughness: 1 }); const slabM = envify(new THREE.MeshStandardMaterial({ map: concreteTex(), color: 0xcfcac0, roughness: 0.85 }), { puddles: true, moss: true });
  const stoneSlab = envify(new THREE.MeshStandardMaterial({ map: noiseTex('#cfc8b8', ['#bdb5a4', '#ddd6c6', '#b2aa98', '#e6e0d2'], 16000, 256, 1), roughness: 0.7 }), { puddles: true });
  const K = new Kit();
  m.features = [];
  const WALLS = [];

  // sky dome
  const skyU = m.skyU = { top: { value: new THREE.Color(0x8fb4d9) }, bottom: { value: new THREE.Color(0xf3e3c8) }, tA: { value: null }, tB: { value: null }, tC: { value: null }, uLoaded: { value: 0 }, wOver: { value: 0 }, wSun: { value: 0 }, uNight: { value: 0 }, uBright: { value: 1 }, uRot: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(460, 48, 24), new THREE.ShaderMaterial({ uniforms: skyU, side: THREE.BackSide, depthWrite: false, fog: false,
    vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 bottom; uniform sampler2D tA, tB, tC; uniform float uLoaded, wOver, wSun, uNight, uBright, uRot; varying vec3 vP;
      float hs(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main(){ vec3 d = normalize(vP); float h = clamp(d.y * 1.6 + 0.08, 0.0, 1.0); vec3 grad = mix(bottom, top, h);
        vec3 c = grad;
        if (uLoaded > 0.5) { vec2 uv = vec2(atan(d.z, d.x) / 6.2831853 + 0.5 + uRot, asin(clamp(max(d.y, 0.005), -1.0, 1.0)) / 3.14159265 + 0.5);
          vec3 a = texture2D(tA, uv).rgb, b = texture2D(tB, uv).rgb, s = texture2D(tC, uv).rgb;
          vec3 photo = mix(mix(a, s, wSun * (1.0 - wOver)), b, wOver) * uBright;
          c = mix(photo, grad, clamp(uNight * 1.1, 0.0, 1.0)); c = mix(grad, c, smoothstep(-0.02, 0.05, d.y)); }
        if (uNight > 0.3 && d.y > 0.02) { vec2 g = floor(vec2(atan(d.z, d.x), asin(d.y)) * 260.0); float st = step(0.9965, hs(g)); c += vec3(st) * (uNight - 0.3) * 1.2 * (1.0 - wOver) * (0.6 + 0.4 * sin(hs(g + 3.0) * 40.0)); }
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }` }));
  { const L = new THREE.TextureLoader(); let n = 0; const done = () => { if (++n === 3) { skyU.uLoaded.value = 1; try { const pm = new THREE.PMREMGenerator(m.renderer); m.scene.environment = pm.fromEquirectangular(skyU.tA.value).texture; } catch (e) { console.warn(e); } } };
    for (const [k, f] of [['tA', 'sky_partly'], ['tB', 'sky_overcast'], ['tC', 'sky_sunset']]) L.load(`textures/sky/${f}.jpg`, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.mapping = THREE.EquirectangularReflectionMapping; t.wrapS = THREE.RepeatWrapping; skyU[k].value = t; done(); }, undefined, () => {}); }
  sky.position.set(-15, 0, -10); S.add(sky); m.sky = sky;
  // the fields of the Veneto all around (not part of the point cloud)
  const ft = fieldTex(); ft.repeat.set(1 / 46, 1 / 46);
  { const P2 = (x, z) => new THREE.Vector2(x, -z); const fs = new THREE.Shape([P2(-335, -330), P2(305, -330), P2(305, 310), P2(-335, 310)]); fs.holes.push(new THREE.Path([P2(-44, LG.z0), P2(22, LG.z0), P2(22, 36), P2(-44, 36)])); // a hole where the site is, so the pool and the sunken circle stay open
    const fg = new THREE.ShapeGeometry(fs); fg.rotateX(-Math.PI / 2);
    const fM = new THREE.MeshStandardMaterial({ map: ft, roughness: 1 }); const lt = lawnTex(); const lb = bumpFrom(lt, 1.6);
    fM.onBeforeCompile = (sh) => { sh.uniforms.tLawn = { value: lt }; sh.uniforms.tLB = { value: lb };
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP; uniform sampler2D tLawn; uniform sampler2D tLB;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          { vec2 q = vWP.xz; float dx = max(max(-44.0 - q.x, q.x - 22.0), 0.0), dz = max(max(-66.0 - q.y, q.y - 36.0), 0.0); float d = length(vec2(dx, dz));
            float near = 1.0 - smoothstep(9.0, 34.0, d); vec3 lawn = texture2D(tLawn, q / 3.2).rgb * 0.85 + texture2D(tLawn, q / 23.0).rgb * 0.25;
            float macro = texture2D(tLB, q / 61.0).r; lawn *= 0.78 + 0.4 * macro; lawn = mix(lawn, lawn * vec3(1.08, 1.0, 0.72), smoothstep(0.55, 0.8, texture2D(tLB, q / 37.0 + 0.3).r) * 0.5);
            diffuseColor.rgb = mix(diffuseColor.rgb * (0.85 + 0.3 * macro), lawn, near); }`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          { vec2 q = vWP.xz / 3.2; float e = 1.0 / 1024.0; float h0 = texture2D(tLB, q).r, hx = texture2D(tLB, q + vec2(e, 0.0)).r, hz = texture2D(tLB, q + vec2(0.0, e)).r; normal = normalize(normal + vec3(h0 - hx, 0.0, h0 - hz) * 1.4 * (1.0 - smoothstep(25.0, 45.0, length(vViewPosition)))); }`); };
    const fields = new THREE.Mesh(fg, fM); fields.position.y = -0.02; fields.receiveShadow = true; S.add(fields); m.lawn = fields; }

  // ---- ground: the Brion lawn (an L with the pool, channel, sunken circle and moat cut out), the old cemetery's gravel ----
  const P = (x, z) => new THREE.Vector2(x, -z);
  const L = new THREE.Shape([P(-44, -22), P(22, -22), P(22, 36), P(0, 36), P(0, 0), P(-44, 0)].reverse());
  L.holes.push(new THREE.Path([P(POOL.x0, POOL.z0), P(CH.x - CH.w / 2, POOL.z0), P(CH.x - CH.w / 2, CH.z0), P(CH.x + CH.w / 2, CH.z0), P(CH.x + CH.w / 2, POOL.z0), P(POOL.x1, POOL.z0), P(POOL.x1, POOL.z1), P(POOL.x0, POOL.z1)]));
  { const pts = []; for (let k = 0; k < 64; k++) { const a = (k / 64) * Math.PI * 2; pts.push(P(ARC.x + Math.cos(a) * ARC.r, ARC.z + Math.sin(a) * ARC.r)); } L.holes.push(new THREE.Path(pts)); }
  { const h = CHAPEL.moat / Math.SQRT2; L.holes.push(new THREE.Path([P(CHAPEL.x + h, CHAPEL.z), P(CHAPEL.x, CHAPEL.z + h), P(CHAPEL.x - h, CHAPEL.z), P(CHAPEL.x, CHAPEL.z - h)])); }
  { const g = new THREE.ShapeGeometry(L, 4); g.rotateX(-Math.PI / 2); K.putM(g, paveM, new THREE.Matrix4(), 4); } // paved, like the old cemetery
  K.box(44, 0.02, 36, -22, 0.0, 18, gravel, 0, 4); // the old cemetery
  K.box(44, 0.02, 4, -22, 0.012, 19, gravelD, 0, 4); // its avenue
  K.box(14, 0.02, 4, -51, 0.006, 19, gravelD, 0, 4); // the cypress road up to the gate
  // paths inside the garden (cast concrete)
  // precast slabs laid with open joints (grass grows in them on the lawn; dark mortar in the paved rooms)
  seed = 515;
  const slabs = (x0, x1, z0, z1, sw, sd, mat, base, joint = 0.04, yTop = 0.07) => { if (base) K.box(x1 - x0, 0.02, z1 - z0, (x0 + x1) / 2, 0.01, (z0 + z1) / 2, base);
    for (let x = x0; x < x1 - 0.05; x += sw) for (let z = z0; z < z1 - 0.05; z += sd) { const w = Math.min(sw, x1 - x) - joint, d = Math.min(sd, z1 - z) - joint; K.box(w, 0.07, d, x + joint / 2 + w / 2, yTop - 0.035 + (rnd() - 0.5) * (yTop > 0.05 ? 0.008 : 0), z + joint / 2 + d / 2, mat); } };
  slabs(3.8, 5.4, -7.0, 14.4, 0.8, 0.8, slabM); slabs(-25.6, 5.4, -7.0, -5.4, 1.6, 0.8, slabM); slabs(-20.2, -18.6, -15.8, -7.0, 0.8, 0.8, slabM);
  slabs(-27.7, -20.7, -21.7, -15.4, 1.0, 1.0, slabM, mortar); // receiving area inside the funeral gate
  for (const [x, z, w, d] of [[3.78, 3.7, 0.025, 21.4], [5.42, 3.7, 0.025, 21.4], [-10.1, -7.02, 31.0, 0.025], [-10.1, -5.38, 31.0, 0.025]]) K.box(w, 0.06, d, x, 0.03, z, steel); // steel edging
  // the old cemetery: stone kerbs along the avenue, a cobbled gutter down the middle
  for (const z of [16.85, 21.15]) K.box(41.6, 0.12, 0.16, -23.1, 0.06, z, stoneM);
  for (let x = -43.6; x < -2.6; x += 0.32) K.box(0.28, 0.05, 0.28, x, 0.03, 19, stoneSlab);
  for (let k = 0; k < 9; k++) K.box(0.9, 0.04, 0.5, 8.0 + k * 0.5, 0.02, -5.0 - k * 0.55, conc, -0.6); // stepping slabs towards the arcosolium

  // ---- the enclosure: a concrete wall leaning inwards, a stepped coping on top ----
  const UP = new THREE.Vector3(0, 1, 0);
  function wall(x0, z0, x1, z1, nx, nz, h = 1.35, y0 = -0.95) {
    WALLS.push([x0, z0, x1, z1, nx, nz, h]);
    let a = new THREE.Vector3(x0, 0, z0), b = new THREE.Vector3(x1, 0, z1); const n = new THREE.Vector3(nx, 0, nz).normalize();
    let d = b.clone().sub(a); const len = d.length(); d.normalize(); if (n.clone().cross(UP).dot(d) < 0) { [a, b] = [b, a]; d.negate(); }
    const t = 0.42, lean = 0.22; const sh = new THREE.Shape([new THREE.Vector2(-t / 2 - 0.1, y0), new THREE.Vector2(t / 2 - 0.1, y0), new THREE.Vector2(t / 2 - 0.1, 0), new THREE.Vector2(t / 2 + lean - 0.1, h), new THREE.Vector2(-t / 2 + lean + 0.02 - 0.1, h), new THREE.Vector2(-t / 2 - 0.1, 0)]);
    const g = new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false });
    const M = new THREE.Matrix4().makeBasis(n, UP, d).setPosition(a); K.putM(g, conc, M);
    // stepped coping: a run of small blocks along the top (Scarpa's dentils)
    for (let s = 0.35; s < len - 0.3; s += 0.7) { const p = a.clone().addScaledVector(d, s).addScaledVector(n, lean - 0.07 - 0.1); const ry = Math.atan2(d.x, d.z); K.box(0.36, 0.09, 0.3, p.x, h + 0.045, p.z, concD, ry); }
  }
  const W = (x0, z0, x1, z1, nx, nz, h) => wall(x0, z0, x1, z1, nx, nz, h);
  // (no north wall any more: the site runs on into the Legacy garden; the funeral gate stands free as a threshold)
  W(22, LG.z0, 22, 22.6, -1, 0); W(22, 22.6, 22, 36, -1, 0, 2.9); W(22, 36, 0, 36, 0, -1, 2.9); // east and south: tall around the pool
  W(0, 36, 0, 22.6, 1, 0, 2.9); W(0, 22.6, 0, PROP.z1 + 0.2, 1, 0); W(0, PROP.z0 - 0.2, 0, 0, 1, 0); // the side against the cemetery, the propylaeum between
  W(0, 0, -44, 0, 0, -1); W(-44, 0, -44, LG.z0, 1, 0);
  // stepped ends of the walls at the openings (the ziggurat motif)
  for (const [x, z, ry] of []) for (let k = 0; k < 4; k++) K.box(0.5 - k * 0.08, 1.35 + 0.3 * (3 - k), 0.62 - k * 0.1, x, (1.35 + 0.3 * (3 - k)) / 2 - 0.0, z, conc, ry);
  // the funeral gate: two posts, a stepped lintel
  K.box(0.5, 2.7, 0.7, -26.5, 1.35, -22, conc); K.box(0.5, 2.7, 0.7, -22.0, 1.35, -22, conc);
  for (let k = 0; k < 3; k++) K.box(5.1 - k * 0.5, 0.18, 0.8 - k * 0.12, -24.25, 2.79 + k * 0.18, -22, conc);

  // ---- the old cemetery: plastered walls with a terracotta coping, the gate, old headstones in the outer rows ----
  const gapM = new THREE.MeshStandardMaterial({ roughness: 0.8 }); envify(gapM, {}); triplanar(gapM, m.andoTex[0], m.andoTex[1], { scale: 1 / 1.4, bumpK: 0.8, tint: 0.96 }); // a weathered band between base and wall
  const capM = new THREE.MeshStandardMaterial({ roughness: 0.72 }); envify(capM, { stain: true, moss: true }); triplanar(capM, m.andoTex[0], m.andoTex[1], { scale: 1 / 0.9, bumpK: 1.4, tint: 0.9 }); capM.color.set(0xe4d8c4); // the post caps: warm stone-coloured concrete
  { const cz = new THREE.CylinderGeometry(0.085, 0.075, 0.44, 8, 1, true, Math.PI / 2, Math.PI); cz.rotateX(Math.PI / 2); const cx = cz.clone(); cx.rotateY(Math.PI / 2); let sd = 3;
    const rn = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; };
    const coppi = (len, x, z, alongZ, y, wid) => { for (let t = -len / 2 + 0.2; t < len / 2 - 0.15; t += 0.36) for (const o of [-wid / 3, 0, wid / 3]) { const j = (rn() - 0.5) * 0.02; K.put(alongZ ? cz : cx, terra, alongZ ? [x + o + j, y + (o === 0 ? 0.02 : 0), z + t + (o ? 0.18 : 0)] : [x + t + (o ? 0.18 : 0), y + (o === 0 ? 0.02 : 0), z + o + j], [(rn() - 0.5) * 0.06, 0, (rn() - 0.5) * 0.06], 0.6); } };
    for (const [w, d, x, z] of [[0.4, 17, -44.2, 8.5], [0.4, 15, -44.2, 28.5], [44.4, 0.4, -22, 36.2]]) { K.boxY(w, 0.41, 2.3, d, x, z, plaster); K.boxY(w + 0.02, -0.95, 0.36, d + 0.02, x, z, stoneW); K.boxY(w + 0.002, 0.36, 0.45, d + 0.002, x, z, gapM); // flush: no ledge to catch the light // honed base, a 5 cm shadow gap, then the wall floats
      K.box(w + 0.1, 0.08, d + 0.06, x, 2.34, z, capM); } // a plain concrete coping, no tiles
    for (const z of [16.8, 21.2]) { K.boxY(0.8, 0.5, 3.0, 0.8, -44.2, z, plaster); K.boxY(0.82, -0.95, 0.45, 0.82, -44.2, z, stoneW); K.boxY(0.802, 0.45, 0.56, 0.802, -44.2, z, gapM); K.box(0.95, 0.12, 0.95, -44.2, 3.06, z, capM); } }
  { // the gate: two leaves of flat bronzed-steel blades stepping up towards the middle like Scarpa's dentils, a brass prism on every blade; the two circles of Brion lock the leaves together
    const gate = new THREE.Group(), leaves = [], blades = []; const iron = new THREE.MeshStandardMaterial({ color: 0x23201c, metalness: 0.8, roughness: 0.42 });
    const glow = new THREE.MeshStandardMaterial({ color: 0x1a1a18, metalness: 0.5, roughness: 0.4, emissive: 0x5fe0ff, emissiveIntensity: 0 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xb8904c, metalness: 0.95, roughness: 0.3, emissive: 0xffa94d, emissiveIntensity: 0 });
    const haloM = new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.4, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, map: canvasTex(256, 256, (c) => { const gr = c.createRadialGradient(128, 128, 0, 128, 128, 128); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0)'); gr.addColorStop(0.6, 'rgba(255,255,255,0.75)'); gr.addColorStop(0.64, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, 256, 256); }) }); // a soft light around each ring
    const prism = new THREE.ConeGeometry(0.05, 0.16, 3); const capG = new THREE.SphereGeometry(0.06, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2); capG.scale(1, 0.7, 1.4); const capM = new THREE.MeshStandardMaterial({ color: 0xf4f7fb, roughness: 0.8 }); const bladeG = new THREE.BoxGeometry(0.012, 1, 0.13); const edgeG = new THREE.BoxGeometry(0.016, 1, 0.012);
    for (const s of [-1, 1]) { const leaf = new THREE.Group(); leaf.position.set(-44.2, 0, 19); leaf.userData.s = s;
      for (let k = 0; k < 10; k++) { const zc = s * (0.12 + k * 0.175), H = 2.7 - Math.floor(k / 2) * 0.12; const bl = new THREE.Group(); bl.position.set(0, 0, zc); bl.userData = { k, s, H };
        const b = new THREE.Mesh(bladeG, iron); b.scale.y = H - 0.1; b.position.y = 0.05 + (H - 0.1) / 2; b.castShadow = true; bl.add(b);
        const e = new THREE.Mesh(edgeG, glow); e.scale.y = H - 0.3; e.position.set(0, 0.2 + (H - 0.3) / 2, -s * 0.07); bl.add(e); // a light line along the inner edge of every blade
        const p = new THREE.Mesh(prism, brass); p.position.y = H + 0.03; bl.add(p); const cap = new THREE.Mesh(capG, capM); cap.position.y = H + 0.1; cap.visible = false; bl.add(cap); bl.userData.cap = cap; leaf.add(bl); blades.push(bl); }
      for (const y of [0.22, 1.05]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 1.74), iron); rail.position.set(0.02 * s, y, s * 0.91); leaf.add(rail); }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.028, 10, 72), brass); ring.rotation.y = Math.PI / 2; ring.position.set(-0.05 - (s + 1) * 0.012, 1.75, s * 0.34); leaf.add(ring);
      const ringG = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.012, 6, 64), glow); ringG.rotation.y = Math.PI / 2; ringG.position.copy(ring.position); leaf.add(ringG); leaf.userData.ring = [ring, ringG]; const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), haloM); halo.rotation.y = -Math.PI / 2; halo.position.set(-0.11 - (s + 1) * 0.01, 1.75, s * 0.34); halo.renderOrder = 3; leaf.add(halo);
      gate.add(leaf); leaves.push(leaf); }
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.02, 3.7), glow); sill.position.set(-44.2, 0.012, 19); gate.add(sill);
    const lamp = new THREE.PointLight(0x8fe8ff, 0, 10, 2); lamp.position.set(-45.4, 1.6, 19); gate.add(lamp); const warm = new THREE.PointLight(0xffb066, 0, 6, 2); warm.position.set(-44.6, 2.9, 19); gate.add(warm);
    S.add(gate); m.gate = { haloM, leaves, blades, glow, brass, iron, lamp, warm, charge: 0, open: 0, opening: false, t: 0, night: 0, mode: 'sun', x: -44.2, z: 19 }; buildGateFX(S, m.gate); }
  m.flashLight = new THREE.AmbientLight(0xc8d6ff, 0); S.add(m.flashLight); // lightning
  seed = 101;
  const taken = Object.values(m.slot || {}).filter((p) => p.style === 'grave');
  if (false) for (const z of CEM_ROWS) for (let k = 0; k < 15; k++) { const x0 = -41.6 + k * 2.6; if (taken.some((p) => Math.abs(p.x - x0) < 0.5 && Math.abs(p.z - z) < 0.5) || rnd() < 0.12) continue; const x = x0 + (rnd() - 0.5) * 0.2; const f = z < 19 ? 1 : -1; const sm = rnd() < 0.5 ? marble : stoneM;
    K.box(0.9, 0.12, 1.9, x, 0.06, z, stoneM); K.box(0.8, 0.06, 1.8, x, 0.13, z, gravel);
    const hh = 0.7 + rnd() * 0.5; K.box(0.65, hh, 0.1, x, 0.12 + hh / 2, z - f * 0.85, sm);
    if (rnd() < 0.35) { K.box(0.06, 0.45, 0.06, x, 0.12 + hh + 0.2, z - f * 0.85, sm); K.box(0.26, 0.06, 0.06, x, 0.12 + hh + 0.27, z - f * 0.85, sm); } }

  // ---- the propylaeum: two tall walls, a stepped lintel, and the end wall with the two interlocking circles ----
  for (const z of [PROP.z0 - 0.2, PROP.z1 + 0.2]) K.boxY(4.6, -0.95, 5.2, 0.42, 0, z, conc);
  for (let k = 0; k < 4; k++) K.box(4.6 + 0.3 * k, 0.22, 5.0 - 0.36 * k, 0, 5.2 + 0.22 * k, 19, conc);
  slabs(-2.3, 3.4, 16.8, 21.2, 1.14, 0.88, stoneSlab, mortar, 0.03); K.box(5.7, 0.012, 0.14, 0.55, 0.076, 19, mosaic); // stone floor with a mosaic inlay running to the circles
  { const r = 0.86, o = 0.5, yi = Math.sqrt(r * r - o * o), a0 = Math.atan2(yi, o); const cy = 1.75;
    const sh = new THREE.Shape([new THREE.Vector2(-3.4, 0), new THREE.Vector2(3.4, 0), new THREE.Vector2(3.4, 3.9), new THREE.Vector2(-3.4, 3.9)]);
    const hole = new THREE.Path(); hole.absarc(-o, cy, r, a0, Math.PI * 2 - a0, false); hole.absarc(o, cy, r, Math.PI + a0 - Math.PI * 2, Math.PI - a0, false); sh.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(sh, { depth: 0.42, bevelEnabled: false, curveSegments: 48 }); K.put(g, conc, [3.4, 0, 19], [0, Math.PI / 2, 0]);
    for (let k = 0; k < 3; k++) K.box(0.42 + 0.14 * k, 0.16, 6.8 - 0.5 * k, 3.61, 3.98 + 0.16 * k, 19, conc);
    const rimR = new THREE.MeshStandardMaterial({ map: tileRimTex(['#c4574a', '#d97464', '#a8463c', '#e39a84']), roughness: 0.4 }), rimB = new THREE.MeshStandardMaterial({ map: tileRimTex(['#3f6fae', '#5d8cc4', '#2d5590', '#9cb8d8']), roughness: 0.4 });
    for (const [zz, mat] of [[19 + o, rimR], [19 - o, rimB]]) for (const x of [3.39, 3.83]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.055, 10, 64), mat); t.position.set(x, cy, zz); t.rotation.y = Math.PI / 2; S.add(t); arch.push(t); } }
  // ---- the covered walk to the meditation pavilion and the glass door that sinks into the water ----
  slabs(2.0, 6.4, 21.4, 25.0, 1.1, 0.9, stoneSlab, mortar, 0.03); K.boxY(0.4, -0.95, 2.95, 3.8, 6.6, 23.3, conc); K.box(5.2, 0.24, 3.9, 4.2, 3.05, 23.3, conc); K.box(4.6, 0.03, 3.5, 4.2, 2.92, 23.3, larch);
  for (let k = 0; k < 3; k++) K.box(5.2 - 0.3 * k, 0.12, 0.2, 4.2, 3.23 + 0.12 * k, 21.4 + 0.1 * k, conc);
  { const door = new THREE.Group(); const f = (w, h, d, x, y) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bronze); b.position.set(x, y, 0); b.castShadow = true; door.add(b); };
    f(0.08, 2.5, 0.08, -1.95, 1.25); f(0.08, 2.5, 0.08, 1.95, 1.25); f(3.98, 0.08, 0.08, 0, 2.5); f(3.98, 0.08, 0.08, 0, 0.04); f(3.98, 0.05, 0.05, 0, 1.25);
    const gl = new THREE.Mesh(new THREE.PlaneGeometry(3.85, 2.42), glassM); gl.position.y = 1.25; door.add(gl);
    door.position.set(4.25, 0, 25.15); S.add(door); m.brionDoor = door; }
  // ---- the pool: stepped edge, the meditation pavilion on the water, stepping slabs, lilies ----
  K.boxY(POOL.x1 - POOL.x0, -1.0, -0.9, POOL.z1 - POOL.z0, (POOL.x0 + POOL.x1) / 2, (POOL.z0 + POOL.z1) / 2, concD);
  K.boxY(10.84, -0.95, 0.05, 0.3, 7.12, POOL.z0 - 0.15, conc); K.boxY(8.29, -0.95, 0.05, 0.3, 17.6, POOL.z0 - 0.15, conc);
  K.boxY(0.3, -0.95, 0.05, POOL.z1 - POOL.z0, POOL.x0 - 0.15, (POOL.z0 + POOL.z1) / 2, conc);
  for (let x = 1.75; x < 21.6; x += 0.92) { if (x > 12.3 && x < 13.6) continue; K.box(0.88, 0.05, 0.4, x + 0.44, 0.075, POOL.z0 - 0.15, stoneSlab); }
  for (let k = 0; k < 3; k++) K.boxY(POOL.x1 - POOL.x0, -0.9, -0.28 - k * 0.2, 0.45, (POOL.x0 + POOL.x1) / 2, POOL.z0 + 0.22 + k * 0.45, concD); // steps going down into the water
  for (let k = 0; k < 5; k++) K.box(1.2, 0.14, 1.1, 4.25 + (k > 1 ? (k - 1) * 1.55 : 0), -0.02, 26.0 + Math.min(k, 1) * 1.5 + 0.1, conc);
  for (let k = 0; k < 2; k++) K.box(1.2, 0.14, 1.1, 10.45 - k * 1.5 + 1.5, -0.02, 27.55, conc);
  { const px = 14.2, pz = 30.2; K.boxY(6.4, -0.9, 0.0, 5.2, px, pz, conc); for (const [dx, dz] of [[-2.6, -2.0], [2.6, -2.0], [-2.6, 2.0], [2.6, 2.0]]) { const c = new THREE.CylinderGeometry(0.05, 0.05, 2.5, 8); K.put(c, steel, [px + dx, 1.37, pz + dz]); }
    K.box(5.4, 2.2, 0.14, px, 1.22, pz + 2.35, larch); for (let k = 0; k < 18; k++) K.box(0.06, 2.2, 0.08, px - 2.6 + k * 0.306, 1.22, pz + 2.2, larch); // slatted back wall
    K.box(0.14, 1.0, 4.2, px - 2.65, 0.62, pz + 0.2, larch); K.box(0.14, 1.0, 4.2, px + 2.65, 0.62, pz + 0.2, larch);
    for (let k = 0; k < 4; k++) K.box(7.2 - 0.5 * k, 0.12, 6.0 - 0.5 * k, px, 2.68 + 0.12 * k, pz, k % 2 ? larch : conc); // stepped roof
    K.box(2.4, 0.4, 0.6, px, 0.32, pz + 1.4, larch); // bench looking back at the garden
    K.box(5.0, 0.14, 0.2, px, 2.0, pz + 2.22, ebony); } // the slit: the viewing device
  // lilies
  { seed = 77; const pad = new THREE.CircleGeometry(0.3, 14, 0.35, Math.PI * 2 - 0.35); pad.rotateX(-Math.PI / 2); const padM = new THREE.MeshStandardMaterial({ color: 0x3f6a2e, roughness: 0.6 }), flM = new THREE.MeshStandardMaterial({ color: 0xf0c6cf, roughness: 0.5 });
    const pads = [], flowers = []; const M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
    const addPad = (x, z, y) => { const s = 0.6 + rnd() * 0.9; q.setFromAxisAngle(UP, rnd() * 6.28); sc.set(s, 1, s); pads.push(M4.clone().compose(new THREE.Vector3(x, y, z), q, sc)); if (rnd() < 0.3) flowers.push([x, y + 0.01, z, rnd() < 0.35]); };
    for (let k = 0; k < 140; k++) { const x = POOL.x0 + 0.5 + rnd() * (POOL.x1 - POOL.x0 - 1), z = POOL.z0 + 1.6 + rnd() * (POOL.z1 - POOL.z0 - 2.1); if (x > 10.6 && x < 17.8 && z > 27.2) continue; if (x < 11.6 && z < 28.4 && x > 3.4) continue; addPad(x, z, -0.11); }
    for (let k = 0; k < 90; k++) { const a = rnd() * 6.28, rr = 4.6 + rnd() * 1.7; const u = Math.cos(a) * rr, v = Math.sin(a) * rr; const x = CHAPEL.x + (u + v) / Math.SQRT2 * 0.92, z = CHAPEL.z + (u - v) / Math.SQRT2 * 0.92; if (moatD(x, z) < 4.6 || moatD(x, z) > 6.3) continue; addPad(x, z, -0.12); }
    const pm = new THREE.InstancedMesh(pad, padM, pads.length); pads.forEach((x, k) => pm.setMatrixAt(k, x)); pm.receiveShadow = true; S.add(pm); arch.push(pm);
    for (const bx of LG.basins) for (let k = 0; k < 6; k++) addPad(bx + (rnd() - 0.5) * 2.2, LG.axZ + (rnd() - 0.5) * 2.2, -0.12);
    const pm2 = new THREE.InstancedMesh(pad, padM, pads.length - pm.count); for (let k = pm.count; k < pads.length; k++) pm2.setMatrixAt(k - pm.count, pads[k]); S.add(pm2); arch.push(pm2); void flM;
    lilyFlowers(S, arch, flowers); }

  // ---- the water channel: from the pool to the arcosolium, with small stepped weirs and a stepped end ----
  K.boxY(CH.w, -0.4, -0.32, CH.z1 - CH.z0, CH.x, (CH.z0 + CH.z1) / 2, concD);
  for (const s of [-1, 1]) K.boxY(0.16, -0.4, 0.05, CH.z1 - CH.z0 + 0.2, CH.x + s * (CH.w / 2 + 0.08), (CH.z0 + CH.z1) / 2 - 0.1, conc);
  K.boxY(CH.w + 0.32, -0.4, 0.05, 0.16, CH.x, CH.z0 - 0.08, conc);
  for (let z = 20; z > CH.z0; z -= 5) { K.boxY(CH.w, -0.32, -0.16, 0.22, CH.x, z, conc); K.boxY(CH.w, -0.16, -0.1, 0.1, CH.x, z - 0.06, conc); }
  for (let k = 0; k < 3; k++) K.boxY(CH.w, -0.32, -0.08 - k * 0.07, 0.25 - k * 0.07, CH.x, CH.z0 + 0.12 + k * 0.03, concD);

  // ---- the arcosolium: a sunken circle of lawn, the flattened arch with mosaic underneath, the two sarcophagi leaning together ----
  { const prof = [[ARC.r, 0.0], [ARC.r, -0.2], [ARC.r - 0.6, -0.2], [ARC.r - 0.6, -0.4], [ARC.r - 1.2, -0.4], [ARC.r - 1.2, -0.6]].map(([r, y]) => new THREE.Vector2(r, y));
    const lg = new THREE.LatheGeometry(prof, 72); K.put(lg, concS, [ARC.x, 0, ARC.z]);
    const fl = new THREE.CircleGeometry(ARC.r - 1.2, 48); fl.rotateX(-Math.PI / 2); K.put(fl, paveM, [ARC.x, -0.6, ARC.z], [0, 0, 0], 4);
    const base = -0.6, Ro = 4.8, Ri = 4.4, cy = base - 2.2, depth = 3.6;
    const shp = (ro, ri) => { const s = new THREE.Shape(); const a0 = Math.asin((base - cy) / ro), a1 = Math.asin((base - cy) / ri); s.absarc(0, cy, ro, a0, Math.PI - a0, false); s.absarc(0, cy, ri, Math.PI - a1, a1, true); return s; };
    K.put(new THREE.ExtrudeGeometry(shp(Ro, Ri), { depth, bevelEnabled: false, curveSegments: 48 }), conc, [ARC.x, 0, ARC.z - depth / 2]);
    K.put(new THREE.ExtrudeGeometry(shp(Ri - 0.005, Ri - 0.03), { depth: depth - 0.04, bevelEnabled: false, curveSegments: 48 }), mosaic, [ARC.x, 0, ARC.z - depth / 2 + 0.02], [0, 0, 0], 0.7);
    const hs = Math.sqrt(Ro * Ro - (base - cy) ** 2);
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { const h = 1.5 - k * 0.32; K.boxY(0.42, base, base + h, depth - 0.25 * k, ARC.x + s * (hs + 0.2 + k * 0.42), ARC.z, conc); } // stepped abutments
    for (let k = 0; k < 3; k++) K.boxY(3.6 - k * 0.7, base, base + 0.12 + k * 0.12, 2.8 - k * 0.5, ARC.x, ARC.z, k === 2 ? marble : concD); // stepped base
    for (const s of [-1, 1]) { const g = new THREE.Group(); const body = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.62, 2.1), marble); body.position.y = 0.31; const lid = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.1, 2.16), ebony); lid.position.y = 0.67; const band = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.05, 2.12), new THREE.MeshStandardMaterial({ color: 0x8a5a3a, roughness: 0.5 })); band.position.y = 0.6; g.add(body, lid, band); g.traverse((o) => { o.castShadow = o.receiveShadow = true; }); g.position.set(ARC.x + s * 0.5, base + 0.36, ARC.z); g.rotation.z = s * 0.14; S.add(g); arch.push(g); } }

  // ---- the family tombs under a sloping concrete roof ----
  { const cx = (CANOPY.x0 + CANOPY.x1) / 2, cz = (CANOPY.z0 + CANOPY.z1) / 2, w = CANOPY.x1 - CANOPY.x0, d = CANOPY.z1 - CANOPY.z0;
    K.boxY(w + 0.4, -0.95, 2.6, 0.45, cx, CANOPY.z0 - 0.2, conc);
    const roof = new THREE.BoxGeometry(w + 1.0, 0.26, d + 0.9); K.put(roof, conc, [cx, 2.55, cz], [0.08, 0, 0]); K.put(new THREE.BoxGeometry(w + 0.6, 0.04, d + 0.5), larch, [cx, 2.39, cz], [0.08, 0, 0]);
    for (const x of [CANOPY.x0 + 0.1, CANOPY.x1 - 0.1]) K.put(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 10), steel, [x, 1.1, CANOPY.z1 + 0.25]);
    for (const x of [CANOPY.x0 - 0.2, CANOPY.x1 + 0.2]) for (let k = 0; k < 4; k++) K.box(0.4, 2.6 - k * 0.5, 0.45 + k * 0.3, x + Math.sign(x - cx) * k * 0.0, (2.6 - k * 0.5) / 2, CANOPY.z0 - 0.2 + 0.15 * k + 0.15, conc);
    for (let k = 0; k < 7; k++) { const x = CANOPY.x0 + 1.0 + k * 1.5; K.box(0.8, 0.36, 1.9, x, 0.18, cz - 0.2, k % 2 ? marble : stoneM); K.box(0.6, 0.04, 1.6, x, 0.38, cz - 0.2, ebony); } }

  // ---- the chapel: a square turned at 45° in its moat, stepped crown, door on the garden side, stepping stones ----
  { const cx = CHAPEL.x, cz = CHAPEL.z, r45 = Math.PI / 4, hd = CHAPEL.moat / 2;
    K.put(new THREE.BoxGeometry(CHAPEL.moat, 0.1, CHAPEL.moat), concD, [cx, -0.85, cz], [0, r45, 0]);
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const nx = sx / Math.SQRT2, nz = sz / Math.SQRT2; const off = hd + 0.15; const ry = Math.atan2(nx, nz); K.put(new THREE.BoxGeometry(CHAPEL.moat + 0.3, 1.0, 0.3), conc, [cx + nx * off * 1.0, -0.45, cz + nz * off], [0, ry, 0]); }
    K.put(new THREE.BoxGeometry(CHAPEL.island, 0.9, CHAPEL.island), conc, [cx, -0.45, cz], [0, r45, 0]);
    const hs = CHAPEL.side / 2, th = 0.45, H = 5.2;
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const nx = sx / Math.SQRT2, nz = sz / Math.SQRT2; const ry = Math.atan2(nx, nz); const px = cx + nx * (hs - th / 2), pz = cz + nz * (hs - th / 2);
      if (sx === 1 && sz === 1) { const tx = -nz, tz = nx; for (const s of [-1, 1]) { const o = s * (hs + 0.9) / 2; K.put(new THREE.BoxGeometry(hs - 0.9 + 0.0, H, th), conc, [px + tx * o, H / 2, pz + tz * o], [0, ry, 0]); }
        K.put(new THREE.BoxGeometry(1.8, H - 3.0, th), conc, [px, 3.0 + (H - 3.0) / 2, pz], [0, ry, 0]);
        for (let k = 0; k < 3; k++) for (const s of [-1, 1]) K.put(new THREE.BoxGeometry(0.16, 3.0 - k * 0.2, th + 0.1 + k * 0.08), concD, [px + tx * s * (0.98 + k * 0.16), (3.0 - k * 0.2) / 2, pz + tz * s * (0.98 + k * 0.16)], [0, ry, 0]); } // stepped jambs
      else K.put(new THREE.BoxGeometry(CHAPEL.side, H, th), conc, [px, H / 2, pz], [0, ry, 0]);
      K.put(new THREE.BoxGeometry(CHAPEL.side + 0.3, 0.2, 0.2), concD, [cx + nx * (hs + 0.05), H - 0.6, cz + nz * (hs + 0.05)], [0, ry, 0]); }
    for (let k = 0; k < 6; k++) K.put(new THREE.BoxGeometry(CHAPEL.side + 0.5 - 1.25 * k, 0.34, CHAPEL.side + 0.5 - 1.25 * k), k % 2 ? concD : conc, [cx, H + 0.17 + 0.34 * k, cz], [0, r45, 0]); // stepped crown
    K.put(new THREE.BoxGeometry(0.7, 0.9, 0.7), bronze, [cx, H + 2.5, cz], [0, r45, 0]);
    K.put(new THREE.BoxGeometry(CHAPEL.side - 0.9, 0.02, CHAPEL.side - 0.9), marble, [cx, 0.005, cz], [0, r45, 0]); K.put(new THREE.BoxGeometry(1.6, 0.95, 0.8), marble, [cx - 1.2, 0.5, cz - 1.2], [0, r45, 0]);
    for (let k = 0; k < 4; k++) { const t = (k + 0.5) / 4; K.put(new THREE.BoxGeometry(0.95, 0.16, 0.95), conc, [cx + 4.45 - t * 1.3, -0.04, cz + 4.45 - t * 1.3], [0, r45, 0]); } }

  // ---- cypresses: the hidden garden behind the chapel, the avenue, the road; poplars and trees in the fields ----
  const cyp = (() => { const pts = [[0.07, 0], [0.09, 0.5], [0.42, 0.8], [0.6, 1.8], [0.58, 3.2], [0.46, 4.6], [0.26, 5.8], [0.06, 6.6], [0, 6.8]].map(([r, y]) => new THREE.Vector2(r, y)); return new THREE.LatheGeometry(pts, 10); })();
  const inst = (geo, mat, list, out) => { const im = new THREE.InstancedMesh(geo, mat, list.length); const q = new THREE.Quaternion(); list.forEach(([x, z, s, sy], k) => { q.setFromAxisAngle(UP, k * 1.7); im.setMatrixAt(k, new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, sy ?? s, s))); }); im.castShadow = true; im.receiveShadow = true; S.add(im); out.push(im); return im; };
  seed = 303;
  const WIL_AV = [1, 2, 3].map((k) => willowParts(7.4, k, 1.95)), WIL = [4, 5].map((k) => willowParts(7.8, k, 0.45)), MAP = [1, 2, 3].map((k) => mapleParts(4.4, k));
  const avenue = []; for (let x = -38; x < -3; x += 7.8) for (const z of [16.4, 21.6]) avenue.push([x + 1.3, z, 0.8 + rnd() * 0.12]); // weeping willows over the cemetery avenue, pruned high enough to walk under
  plantTrees(S, arch, avenue, WIL_AV);
  const grove = CYP_GARDEN.map(([x, z]) => [x, z, 0.85 + rnd() * 0.3]); plantTrees(S, arch, grove, MAP);
  const willows = [[19.9, 23.2, 0.95], [-53, -36, 1.05], [27, 12, 1.0], [-40.5, 27.5, 0.9]]; plantTrees(S, arch, willows, WIL); // by the pool, in the fields, in a corner of the old cemetery
  leafLitter(S, outside, [...avenue.map(([x, z]) => [x, z, 3.0, 'willow']), ...grove.map(([x, z]) => [x, z, 1.9, 'maple']), ...willows.map(([x, z]) => [x, z, 3.2, 'willow'])]);
  m.extraTrees = [...avenue.map(([x, z, s2]) => ({ x, z, h: 6.5 * s2, r: 2.6 })), ...grove.map(([x, z, s2]) => ({ x, z, h: 4 * s2, r: 1.8 })), ...willows.map(([x, z, s2]) => ({ x, z, h: 6.8 * s2, r: 3 }))];
  // round field trees along the road and the windbreak, instead of the cypresses and poplars
  // only a few slender birches along the road in: the fields stay open, as around the real site
  const FAR_SCENERY = false; // the birches by the road, the ring of distant trees and the hills (they read as white shapes in the haze): off for now
  if (FAR_SCENERY) buildTrees(S, outside, [['birch', -52, 15.6, 8], ['birch', -61, 22.4, 9], ['birch', -72, 15.8, 8.5], ['birch', -86, 22.2, 9]]);
  if (FAR_SCENERY) { const T = new Planter(); const kinds = [outsideTree(9), outsideTree(12), outsideTree(15)]; for (let k = 0; k < 12; k++) { const a = rnd() * 6.28, d = 130 + rnd() * 90; const x = -15 + Math.cos(a) * d, z = -10 + Math.sin(a) * d; T.add(kinds[k % 3], x, 0, z, rnd() * 6, 0.8 + rnd() * 0.6); } outside.push(...T.build(S)); }
  // the Asolo hills and Monte Grappa to the north
  if (FAR_SCENERY) { const N = 220, pos = [], idx = []; for (let i = 0; i <= N; i++) { const t = i / N, a = Math.PI * (0.12 + 0.76 * t), R = 380; const x = -15 + Math.cos(a) * R * 1.3, z = -10 - Math.sin(a) * R; const h = 26 + 40 * Math.pow(Math.sin(t * Math.PI), 1.6) + 14 * Math.sin(t * 23) * Math.sin(t * 7 + 1) + 6 * Math.sin(t * 61); pos.push(x, -2, z, x, h, z); if (i < N) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); const hm = m.hillMat = new THREE.MeshBasicMaterial({ color: 0x8c9bb0, fog: false, side: THREE.DoubleSide }); const hills = new THREE.Mesh(g, hm); S.add(hills); outside.push(hills); }

  // ---- the Legacy garden beyond the funeral gate ----
  { const G = LG, P3 = (x, z) => new THREE.Vector2(x, -z), hw = 0.3;
    // its lawn, with the water axis and its three basins cut out
    const sh = new THREE.Shape([P3(G.x0, G.z0), P3(G.x1, G.z0), P3(G.x1, -22), P3(G.x0, -22)]); // paved right up to the Brion: no strip of grass between
    const top = [P3(-40, G.axZ - hw)], bot = [P3(18, G.axZ + hw)];
    for (const bx of G.basins) top.push(P3(bx - 1.5, G.axZ - hw), P3(bx - 1.5, G.axZ - 1.5), P3(bx + 1.5, G.axZ - 1.5), P3(bx + 1.5, G.axZ - hw));
    for (const bx of [...G.basins].reverse()) bot.push(P3(bx + 1.5, G.axZ + hw), P3(bx + 1.5, G.axZ + 1.5), P3(bx - 1.5, G.axZ + 1.5), P3(bx - 1.5, G.axZ + hw));
    sh.holes.push(new THREE.Path([...top, P3(18, G.axZ - hw), ...bot, P3(-40, G.axZ + hw)]));
    const lg = new THREE.ShapeGeometry(sh, 2); lg.rotateX(-Math.PI / 2); K.putM(lg, paveM, new THREE.Matrix4(), 4);
    // the enclosure: leaning concrete walls; the entrance on the axis of the funeral gate; a tall panel with the two circles at the far end
    W(G.x1, G.z0, -20.6, G.z0, 0, 1); W(-27.8, G.z0, G.x0, G.z0, 0, 1); // only the far wall: the sides are the Brion's walls carried on
    
    { const r = 0.86, o = 0.5, yi = Math.sqrt(r * r - o * o), a0 = Math.atan2(yi, o), cy = 1.6; const sh2 = new THREE.Shape([new THREE.Vector2(-3.6, -0.95), new THREE.Vector2(3.6, -0.95), new THREE.Vector2(3.6, 3.0), new THREE.Vector2(-3.6, 3.0)]);
      const hole = new THREE.Path(); hole.absarc(-o, cy, r, a0, Math.PI * 2 - a0, false); hole.absarc(o, cy, r, a0 - Math.PI, Math.PI - a0, false); sh2.holes.push(hole);
      K.put(new THREE.ExtrudeGeometry(sh2, { depth: 0.42, bevelEnabled: false, curveSegments: 48 }), conc, [G.gx, 0, G.z0 - 0.21]);
      for (let k = 0; k < 3; k++) K.box(7.2 - 0.5 * k, 0.16, 0.42 + 0.14 * k, G.gx, 3.08 + 0.16 * k, G.z0, conc);
      const rimR = new THREE.MeshStandardMaterial({ map: tileRimTex(['#c4574a', '#d97464', '#a8463c', '#e39a84']), roughness: 0.4 }), rimB = new THREE.MeshStandardMaterial({ map: tileRimTex(['#3f6fae', '#5d8cc4', '#2d5590', '#9cb8d8']), roughness: 0.4 });
      for (const [xx, mt] of [[G.gx - o, rimB], [G.gx + o, rimR]]) for (const z of [G.z0 + 0.22, G.z0 - 0.22]) { const t = new THREE.Mesh(new THREE.TorusGeometry(r, 0.055, 10, 64), mt); t.position.set(xx, cy, z); S.add(t); } }
    // the passage from the funeral gate to the Legacy garden: walls each side, a stepped concrete roof, a stone floor, a rill of water along one side
    { slabs(-25.8, -22.6, -27.2, -21.8, 0.8, 0.8, stoneSlab, mortar, 0.03); 
    }
    // low screen walls that make rooms of the lawn
    for (const [x0, z0, x1, z1] of SCREENS) wall(x0, z0, x1, z1, 1, 0, 1.15);
    // the paths: precast slabs; the bridge over the water
    slabs(-25.0, -23.4, G.pathN[1], -27.2, 0.8, 0.8, slabM); slabs(-25.0, -23.4, -58.6, G.pathS[0], 0.8, 0.8, slabM); slabs(-28.2, -20.2, -61.6, -58.6, 1.0, 1.0, slabM, mortar);
    slabs(-40.6, 18.6, G.pathN[0], G.pathN[1], 1.6, 0.8, slabM); slabs(-40.6, 18.6, G.pathS[0], G.pathS[1], 1.6, 0.8, slabM);
    K.box(2.1, 0.16, 4.4, G.gx, 0.04, G.axZ, conc); for (const s2 of [-1, 1]) K.box(0.16, 0.3, 4.4, G.gx + s2 * 1.0, 0.2, G.axZ, concD); // bridge
    // the water axis: floor, walls, weirs; the stepped basins; the water itself
    K.boxY(58, -0.42, -0.34, 2 * hw, -11, G.axZ, concD); for (const sz of [-1, 1]) K.boxY(58.2, -0.42, 0.05, 0.16, -11, G.axZ + sz * (hw + 0.08), conc);
    for (const ex of [-40.1, 18.1]) K.boxY(0.16, -0.42, 0.05, 2 * hw + 0.32, ex, G.axZ, conc);
    for (let x = -37; x < 17; x += 6) { if (G.basins.some((bx) => Math.abs(x - bx) < 2.2) || Math.abs(x - G.gx) < 1.6) continue; K.boxY(2 * hw, -0.34, -0.18, 0.22, x, G.axZ, conc); K.boxY(2 * hw, -0.18, -0.12, 0.1, x + 0.06, G.axZ, conc); }
    for (const bx of G.basins) { K.boxY(3.0, -0.95, -0.85, 3.0, bx, G.axZ, concD); for (let k = 0; k < 3; k++) { const w = 3.0 - k * 0.5, top2 = -0.12 - k * 0.22; for (const [dx, dz, ww, dd] of [[0, -(w / 2 - 0.12), w, 0.24], [0, w / 2 - 0.12, w, 0.24], [-(w / 2 - 0.12), 0, 0.24, w], [w / 2 - 0.12, 0, 0.24, w]]) K.boxY(ww, -0.85, top2 + 0.1, dd, bx + dx, G.axZ + dz, k ? concD : conc); } }
    G.waterPlanes = [[58, 2 * hw, -11, G.axZ], ...G.basins.map((bx) => [3.0, 3.0, bx, G.axZ])];
    // six open pavilions: a stone floor, a concrete back wall with a mosaic band, thin black columns, a roof stepped like the chapel's crown
    for (const [px, pz, side] of PAVS) { const back = pz - side * 2.75;
      slabs(px - 3.4, px + 3.4, pz - 2.5, pz + 2.5, 1.13, 1.0, stoneSlab, mortar, 0.03, 0.025); // floor flush enough for the pieces to stand on
      K.boxY(7.3, -0.1, 0.016, 5.5, px, pz, conc); K.boxY(7.7, -0.1, 0.008, 5.9, px, pz, concD); // two thin stepped edges
      K.boxY(7.0, -0.2, 2.75, 0.36, px, back, conc); K.box(6.2, 0.1, 0.02, px, 1.45, back + side * 0.19, mosaic);
      K.box(0.36, 1.6, 2.2, px + 3.3, 0.8, back + side * 1.1, conc); // a short side wall
      for (const dx of [-3.3, 3.3]) K.put(new THREE.CylinderGeometry(0.045, 0.045, 2.7, 10), steel, [px + dx, 1.35, pz + side * 2.35]);
      K.box(7.8, 0.22, 6.0, px, 2.86, pz, conc); K.box(7.4, 0.03, 5.6, px, 2.74, pz, larch);
      for (let k = 1; k <= 3; k++) K.box(7.8 - 0.55 * k, 0.12, 6.0 - 0.55 * k, px, 2.97 + 0.12 * (k - 1) + 0.06, pz, k % 2 ? concD : conc); }
  }

  // ---- planting: an English garden inside Scarpa's concrete ----
  const dRect = (x, z, x0, x1, z0, z1, r) => x > x0 - r && x < x1 + r && z > z0 - r && z < z1 + r;
  const PATHS = [[3.6, 5.6, -7.2, 14.6], [-25.8, 5.6, -7.2, -5.2], [-20.4, -18.4, -16, -6.8], [-28, -20.4, -22, -15.2], [-2.6, 4.0, 16.4, 21.6], [1.8, 7.0, 21.2, 25.4], [-46, 0, 16.7, 21.3], [-60, -44, 16.8, 21.2], [-26.4, -22.0, -27.3, -21.7], [-25.0, -23.4, -61.6, -27.2], [LG.x0, LG.x1, LG.pathN[0], LG.pathN[1]], [LG.x0, LG.x1, LG.pathS[0], LG.pathS[1]], [-28.2, -20.2, -61.9, -58.6]];
  const slotList = Object.values(m.slot || {});
  const blocked = (x, z, r) => PATHS.some((p) => dRect(x, z, ...p, r)) || dRect(x, z, POOL.x0, POOL.x1, POOL.z0, POOL.z1, r) || (Math.abs(x - CH.x) < 0.45 + r && z > CH.z0 - 0.3 && z < CH.z1)
    || moatD(x, z) < 6.9 + r || Math.hypot(x - ARC.x, z - ARC.z) < ARC.r + 0.25 + r || dRect(x, z, CANOPY.x0 - 0.6, CANOPY.x1 + 0.6, CANOPY.z0 - 0.7, CANOPY.z1 + 0.5, r)
    || CYP_GARDEN.some(([cx, cz]) => Math.hypot(x - cx, z - cz) < 0.8 + r) || inPav(x, z, 0.4 + r) || (x > LG.x0 && x < LG.x1 && Math.abs(z - LG.axZ) < 0.5 + r) || LG.basins.some((bx) => Math.abs(x - bx) < 1.7 + r && Math.abs(z - LG.axZ) < 1.7 + r);
  const free = (x, z, r) => !blocked(x, z, r) && !slotList.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < (r + 0.95) ** 2);
  const inL = (x, z) => (z > LG.z0 + 0.3 && z < -0.3 && x > -43.7 && x < 21.7) || (x > 0.3 && x < 21.7 && z > -0.3 && z < 35.7);
  const lawnAt = () => false; // inside the walls it is all paving now: no grass tufts or daisies there
  const fieldAt = (x, z) => !(x > -44.8 && x < 22.8 && z > LG.z0 - 0.8 && z < 36.8) && !blocked(x, z, 0.1);
  // fixed things a moved piece must keep clear of: every wall, the old cemetery walls, the chapel, the pool pavilion, the gate
  m.displayObstacles = [...WALLS.map(([x0, z0, x1, z1]) => segBox(x0, z0, x1, z1)), segBox(-44.2, 0, -44.2, 17), segBox(-44.2, 21, -44.2, 36), segBox(-44.4, 36.2, 0.4, 36.2),
    { x: CHAPEL.x, z: CHAPEL.z, rot: Math.PI / 4, hx: CHAPEL.side / 2 + 0.3, hz: CHAPEL.side / 2 + 0.3 }, { x: 14.2, z: 30.2, rot: 0, hx: 3.3, hz: 2.7 }, { x: -44.2, z: 19, rot: 0, hx: 2.5, hz: 2.4 }];
  // ---- wall details: expansion joints, drain holes at the foot, gravel strips along the base, bronze spouts on the tall walls ----
  { const dark = new THREE.MeshStandardMaterial({ color: 0x3e3b36, roughness: 1 }); const UPV = new THREE.Vector3(0, 1, 0);
    for (const [x0, z0, x1, z1, nx, nz, h] of WALLS) {
      const a = new THREE.Vector3(x0, 0, z0), b = new THREE.Vector3(x1, 0, z1), L = a.distanceTo(b), d = b.clone().sub(a).normalize(), n = new THREE.Vector3(nx, 0, nz).normalize(); const lean = 0.22, f0 = 0.11, f1 = 0.33;
      K.put(new THREE.BoxGeometry(0.12, 0.4, L - 0.1), stoneW, [(x0 + x1) / 2 + n.x * 0.16, 0.2, (z0 + z1) / 2 + n.z * 0.16], [0, Math.atan2(d.x, d.z), 0], 1.6); // stone base course
      K.put(new THREE.BoxGeometry(0.16, 0.05, L - 0.1), marble, [(x0 + x1) / 2 + n.x * 0.18, 0.425, (z0 + z1) / 2 + n.z * 0.18], [0, Math.atan2(d.x, d.z), 0], 2); // Istrian stone cap on it
      K.put(new THREE.BoxGeometry(0.5, 0.025, L - 0.2), gravelD, [(x0 + x1) / 2 + n.x * 0.42, 0.012, (z0 + z1) / 2 + n.z * 0.42], [0, Math.atan2(d.x, d.z), 0], 2);
      for (let sx = 2.1; sx < L - 0.5; sx += 4.2) {
        const p0 = a.clone().addScaledVector(d, sx).addScaledVector(n, f0), p1 = a.clone().addScaledVector(d, sx).addScaledVector(n, f1).addScaledVector(UPV, h); const v = p1.clone().sub(p0); const len = v.length(); v.normalize(); const zz = new THREE.Vector3().crossVectors(d, v).normalize();
        const Mx = new THREE.Matrix4().makeBasis(d, v, zz).setPosition(p0.clone().add(p1).multiplyScalar(0.5).addScaledVector(n, 0.006)); K.putM(new THREE.BoxGeometry(0.035, len, 0.02), dark, Mx, 0); // joint
        const pd = a.clone().addScaledVector(d, sx + 2.1).addScaledVector(n, f0 + 0.02 * 0.12 / 0.2 + 0.004); if (sx + 2.1 < L - 0.3) K.box(0.12, 0.1, 0.02, pd.x, 0.12, pd.z, dark, Math.atan2(d.x, d.z)); // drain hole
        if (h > 2 && sx % 8.4 < 4.3) { const ps = a.clone().addScaledVector(d, sx + 1.0).addScaledVector(n, f1 + 0.12); K.box(0.12, 0.08, 0.34, ps.x, h - 0.25, ps.z, bronze, Math.atan2(n.x, n.z)); } // spout
      } } }
  // ---- the chapel's slit windows: tall narrow openings with dark glass, two in each closed wall ----
  { const slit = new THREE.MeshStandardMaterial({ color: 0x1b1e22, roughness: 0.15, metalness: 0.4 });
    for (const [sx, sz] of [[1, -1], [-1, 1], [-1, -1]]) { const nx = sx / Math.SQRT2, nz = sz / Math.SQRT2, ry = Math.atan2(nx, nz); for (const o of [-1.8, 1.8]) for (const io of [CHAPEL.side / 2 + 0.005, CHAPEL.side / 2 - 0.455]) K.put(new THREE.BoxGeometry(0.14, 3.3, 0.02), slit, [CHAPEL.x + nx * io + nz * o, 2.1, CHAPEL.z + nz * io - nx * o], [0, ry, 0], 0); } }
  // ---- Scarpa's concrete benches with larch seats, where there is room and a view ----
  { const cand = [[8.6, -5.2, 0], [17.5, -5.2, 0], [9.6, 23.6, Math.PI], [-3.0, -4.9, Math.PI], [-21.6, -9.0, Math.PI / 2], [-34.4, -6.2, Math.PI / 2], [-30, -39.5, Math.PI], [-6, -39.5, Math.PI], [12.5, -39.5, Math.PI], [-18, -48.7, 0], [10, -48.7, 0], [-39.8, 21.6, Math.PI], [-12.2, 16.4, 0]];
    let nb = 0; for (const [x, z, ry] of cand) { if (!free(x, z, 0.9)) continue; nb++; const c = Math.cos(ry), sN = Math.sin(ry);
      for (const o of [-0.7, 0.7]) K.put(new THREE.BoxGeometry(0.22, 0.4, 0.5), conc, [x + c * o, 0.2, z - sN * o], [0, ry, 0]); for (let k = 0; k < 2; k++) K.put(new THREE.BoxGeometry(0.3 - k * 0.08, 0.06, 0.6 - k * 0.08), concD, [x + c * (k ? -0.95 : 0.95) * 0, 0.03 + k * 0.06, z], [0, ry, 0], 3);
      K.put(new THREE.BoxGeometry(1.9, 0.07, 0.46), larch, [x, 0.435, z], [0, ry, 0]); }
    m.benchCount = nb; }
  // ---- low bronze path lights that glow at night ----
  { const capM = m.bollardMat = new THREE.MeshStandardMaterial({ color: 0x6d4f2c, metalness: 0.7, roughness: 0.35, emissive: 0xffc27a, emissiveIntensity: 0 });
    const posts = []; for (let z = 12; z > -6; z -= 6) posts.push([3.45, z]); for (let x = 2; x > -24; x -= 6.5) posts.push([x, -7.35]); for (let x = -40; x < 18; x += 7) { posts.push([x, LG.pathN[1] + 0.15]); posts.push([x + 3.5, LG.pathS[0] - 0.15]); }
    for (let x = -42; x < -3; x += 7.8) for (const z of [16.42, 21.58]) posts.push([x + 4.2, z]); // just outside the stone kerbs
    for (const [x, z] of posts) { K.box(0.14, 0.5, 0.14, x, 0.25, z, conc); K.box(0.16, 0.06, 0.16, x, 0.53, z, capM, 0, 0); } }
  // ---- clipped box hedges in the Legacy garden, along the water walks, broken where the pieces stand ----
  { const mods = []; for (let x = -39.2; x < 18; x += 1.5) { if (Math.abs(x - LG.gx) < 2.2 || LG.basins.some((bx) => Math.abs(x - bx) < 2.4)) continue; for (const z of [LG.pathN[1] + 0.45, LG.pathS[0] - 0.45]) if (!slotList.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 1.3)) mods.push([x, z, 0, 1.5]); }
    plantHedges(S, outside, mods); }
  // ---- reeds at the water: along the garden's water axis, in the corners of the pool, round the moat ----
  { const RV = [1, 2, 3].map((k) => reedParts(k)); const reeds = [];
    for (let x = -39; x < 17.5; x += 1.3) { if (Math.abs(x - LG.gx) < 1.6 || LG.basins.some((bx) => Math.abs(x - bx) < 2.0)) continue; for (const z of [LG.axZ - 0.95, LG.axZ + 0.95]) if (rnd() < 0.45 && !slotList.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 1.4)) reeds.push([x, z, 0.8 + rnd() * 0.5]); }
    for (let z = 27; z < 35.2; z += 1.2) if (rnd() < 0.8) reeds.push([21.2 - rnd() * 0.4, z, 0.9 + rnd() * 0.4]); for (let x = 3; x < 21; x += 1.3) if (rnd() < 0.6 && (x < 10.4 || x > 18)) reeds.push([x, 35.2 - rnd() * 0.3, 0.9 + rnd() * 0.4]);
    for (let k = 0; k < 44; k++) { const ang = (k / 44) * Math.PI * 2; const u = Math.cos(ang), v = Math.sin(ang); const sc = 6.2 / Math.max(Math.abs(u), Math.abs(v)); const a2 = u * sc, b2 = v * sc; const x = CHAPEL.x + (a2 + b2) / Math.SQRT2, z = CHAPEL.z + (a2 - b2) / Math.SQRT2; if (rnd() < 0.5 && !(x > CHAPEL.x + 3 && z > CHAPEL.z + 3)) reeds.push([x, z, 0.8 + rnd() * 0.4]); }
    plantTrees(S, outside, reeds, RV); }

  const H = buildPlanting(S, { walls: WALLS, free, lawnAt, fieldAt, inner: { x0: -44, x1: 22, z0: -62, z1: 36 }, outer: { x0: -62, x1: 34, z0: -64, z1: 46 }, wet: (x, z) => brionExposure(x, z).wet });
  { let sd = 91; const rn = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647; }; // meadow grass thick along the walls, the road and the gate outside
    for (let k = 0; k < 9000; k++) { const x = -62 + rn() * 96, z = -68 + rn() * 116; const dx = Math.max(-44 - x, x - 22, 0), dz = Math.max(-66 - z, z - 36, 0); const d = Math.hypot(dx, dz); if (d > 14 || rn() < d / 16 || !fieldAt(x, z) || !free(x, z, 0.3)) continue; H.add('tuft', x, 0, z, rn() * 6.28, 0.6 + rn() * 0.7, 0.6 + rn() * 1.0); }
    for (let k = 0; k < 1400; k++) { const x = -58 + rn() * 14, z = 15 + (rn() < 0.5 ? -rn() * 9 : 4 + rn() * 9) ; if (!fieldAt(x, z) || !free(x, z, 0.25)) continue; H.add('tuft', x, 0, z, rn() * 6.28, 0.7 + rn() * 0.6, 0.7 + rn() * 0.8); } }
  H.build(S, outside); // (plants stay out of the point cloud: it would be all leaves)
  buildDaisies(S, outside, { inner: { x0: -44, x1: 22, z0: -62, z1: 36 }, lawnAt, free });
  buildDaisies(S, outside, { inner: { x0: -60, x1: -44.6, z0: 2, z1: 36 }, lawnAt: fieldAt, free }); // wild flowers in the meadow by the gate
  { const spots = [['birch', -42.6, 34.6, 7.5], ['birch', -3.2, 34.4, 8.5], ['birch', -42.4, 1.6, 7], ['birch', -34.4, -20.6, 8], ['birch', -31.6, -21.0, 6.5], ['birch', 20.9, -20.9, 8], ['birch', 21.0, -1.0, 7], ['willow', 19.7, 23.4, 7.5],
      ['birch', -47, -30, 9], ['birch', -46.5, -41, 8], ['birch', -47.5, -52, 10], ['birch', 24.5, -31, 8.5], ['birch', 25, -45, 9], ['birch', 24.2, -57, 8], ['willow', -53, -36, 8.5], ['willow', 27, 12, 8]];
    const ok = spots.filter(([, x, z]) => !slotList.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < 1.3 ** 2));
    m.brionTrees = (FAR_SCENERY ? buildTrees(S, outside, ok.filter((t) => t[0] !== 'willow')) : []).concat(m.extraTrees || []); } // the white birches go with the far scenery
  buildLife(m, S, outside, m.brionTrees);
  { const L = m.chapelLight = new THREE.PointLight(0xffc98a, 0, 16, 1.6); L.position.set(CHAPEL.x, 2.6, CHAPEL.z); S.add(L); }
  K.build(S, arch);
  // ---- water surfaces ----
  const WU = m.waterU = { uTime: { value: 0 }, uRain: { value: 0 }, uNight: { value: 0 }, ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog) };
  const wm = waterMat(WU);
  const plane = (w, d, x, y, z, ry = 0) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), wm); p.rotation.set(-Math.PI / 2, 0, ry); p.position.set(x, y, z); p.renderOrder = 2; S.add(p); arch.push(p); return p; };
  plane(POOL.x1 - POOL.x0, POOL.z1 - POOL.z0, (POOL.x0 + POOL.x1) / 2, -0.12, (POOL.z0 + POOL.z1) / 2);
  plane(CH.w, CH.z1 - CH.z0, CH.x, -0.09, (CH.z0 + CH.z1) / 2);
  for (const [w, d, x, z] of LG.waterPlanes || []) plane(w, d, x, -0.13, z);
  if (m.rill) plane(0.26, 5.2, m.rill[0], -0.15, m.rill[1]);
  buildFish(m, S, outside, [{ kind: 'rect', x0: 2.6, x1: 21.2, z0: 26.0, z1: 35.2, y: -0.4, n: 16, avoid: (x, z) => x > 10.9 && x < 17.5 && z > 27.5 && z < 32.9 }, { kind: 'ring', cx: CHAPEL.x, cz: CHAPEL.z, r0: 5.6, r1: 7.6, y: -0.38, n: 8 }, ...LG.basins.map((bx) => ({ kind: 'rect', x0: bx - 1.1, x1: bx + 1.1, z0: LG.axZ - 1.1, z1: LG.axZ + 1.1, y: -0.45, n: 2 }))]);
  { const g = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-CHAPEL.moat / 2, -CHAPEL.moat / 2), new THREE.Vector2(CHAPEL.moat / 2, -CHAPEL.moat / 2), new THREE.Vector2(CHAPEL.moat / 2, CHAPEL.moat / 2), new THREE.Vector2(-CHAPEL.moat / 2, CHAPEL.moat / 2)])); const p = new THREE.Mesh(g, wm); p.rotation.set(-Math.PI / 2, 0, Math.PI / 4); p.position.set(CHAPEL.x, -0.13, CHAPEL.z); p.renderOrder = 2; S.add(p); arch.push(p); }

  // ---- rain (and snow) around the visitor ----
  { const N = 9000, R = 34; const seedA = new Float32Array(N * 2 * 3), end = new Float32Array(N * 2);
    for (let i = 0; i < N; i++) { const x = (Math.random() * 2 - 1) * R, z = (Math.random() * 2 - 1) * R, ph = Math.random(); for (let k = 0; k < 2; k++) { seedA.set([x, z, ph], (i * 2 + k) * 3); end[i * 2 + k] = k; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3)); g.setAttribute('aSeed', new THREE.BufferAttribute(seedA, 3)); g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
    const U = m.rainU = m.streakU = { uTime: { value: 0 }, uRain: { value: 0 }, uSnow: { value: 0 }, uWind: { value: new THREE.Vector3(0.3, 0, -0.1) }, uNight: { value: 0 } };
    const mat = new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false,
      vertexShader: `attribute vec3 aSeed; attribute float aEnd; uniform float uTime, uRain, uSnow; uniform vec3 uWind; varying float vA;
        void main(){ float sp = mix(1.0, 0.13, uSnow); float k = fract(uTime * sp + aSeed.z); vec3 p = vec3(aSeed.x, 14.0 - k * 14.5, aSeed.y);
          p.xz += uWind.xz * (k - 0.5) * (2.0 + uSnow * 6.0) + uSnow * vec2(sin(uTime * 1.3 + aSeed.z * 40.0), cos(uTime * 1.1 + aSeed.z * 30.0)) * 0.4;
          vA = step(fract(aSeed.z * 91.7), uRain) * step(0.0, p.y) * mix(0.42, 0.9, uSnow);
          p += vec3(-uWind.x * 0.12, 0.42, -uWind.z * 0.12) * aEnd * (1.0 - uSnow * 0.92);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: 'uniform float uNight, uSnow; varying float vA; void main(){ if (vA < 0.01) discard; gl_FragColor = vec4(mix(vec3(0.8, 0.85, 0.9), vec3(1.0), uSnow) * (1.0 - uNight * 0.6), vA); }' });
    const rain = m.rainStreaks = new THREE.LineSegments(g, mat); rain.frustumCulled = false; rain.renderOrder = 5; S.add(rain); outside.push(rain); m.rainTarget = 0; }

  m.treeMeshes = outside; // never sampled into the point cloud
  m.startView = VIEWS.A;
  m.hemiBase = m.hemi.intensity;
  void arch;
}

// ---------- weather → light, sky, water ----------
const C = (h) => new THREE.Color(h);
export function brionAtmosphere(m, a) {
  const { day, golden, cloud, kind } = a; const night = 1 - day; if (m.gate) m.gate.night = Math.max(0, Math.min(1, (night - 0.35) / 0.4));
  const top = C(0x86acd6).lerp(C(0x9aa3c6), golden * 0.7).lerp(C(0xb4babf), cloud * 0.8);
  const bot = C(0xf1e4cc).lerp(C(0xf6b98c), golden * 0.8).lerp(C(0xd6d8d6), cloud * 0.7);
  if (kind === 'rain' || kind === 'thunder') { top.lerp(C(0x6f777f), 0.6); bot.lerp(C(0xa8adb0), 0.6); }
  if (kind === 'fog') { top.lerp(C(0xdfe2e2), 0.8); bot.lerp(C(0xe6e7e5), 0.9); }
  if (kind === 'snow') { top.lerp(C(0xcdd3da), 0.6); bot.lerp(C(0xeef0f2), 0.7); }
  if (kind === 'thunder') { top.lerp(C(0x2f3540), 0.8); bot.lerp(C(0x56606a), 0.75); }
  top.lerp(C(0x0c1530), Math.min(1, night * 1.05)); bot.lerp(C(0x2a3350), Math.min(1, night * 1.05));
  m.skyU.top.value.copy(top); m.skyU.bottom.value.copy(bot);
  m.skyU.wOver.value = kind === 'rain' || kind === 'thunder' || kind === 'fog' || kind === 'snow' || kind === 'overcast' ? 1 : Math.max(0, Math.min(1, (cloud - 0.45) * 2.2)); m.skyU.wSun.value = Math.min(1, golden * 1.3); m.skyU.uNight.value = night; m.skyU.uBright.value = (0.55 + 0.45 * day) * (kind === 'rain' || kind === 'thunder' ? 0.72 : 1);
  m.scene.background = null;
  m.scene.fog.color.copy(bot.clone().lerp(C(0xe8e2d4), 0.25 * day));
  m.scene.fog.near = kind === 'fog' ? 6 : 45; m.scene.fog.far = kind === 'fog' ? 45 : 190;
  if (m.hillMat) m.hillMat.color.copy(C(0x8c9bb0).lerp(bot, kind === 'fog' ? 0.95 : kind === 'rain' || kind === 'thunder' ? 0.7 : 0.35 + cloud * 0.25).lerp(C(0x101626), night * 0.85));
  m.sun.color.copy(night > 0.7 ? C(0xbfcde8) : C(0xfff1dc).lerp(C(0xffb27a), golden * 0.85).lerp(C(0xc9d2dc), cloud * 0.6));
  m.sun.castShadow = m.quality === 'high' && night < 0.7 && cloud < 0.85;
  m.sun.intensity = night > 0.7 ? 0.35 : 0.5 + day * 2.9 * (1 - cloud * 0.75);
  m.hemi.intensity = 0.22 + day * 1.0; m.hemi.color.copy(night > 0.7 ? C(0x9fb0d8) : C(0xfff4e2).lerp(C(0xdde3ea), cloud * 0.5));
  m.hemi.groundColor.copy(C(0x5a5a40).lerp(C(0x14141c), night));
  m.scene.environmentIntensity = 0.2 + day * 0.42; m.hemiBase = m.hemi.intensity;
  if (m.bloom) { m.bloom.strength = 0.04 + night * 0.12; m.bloom.threshold = night > 0.5 ? 1.6 : 4.0; m.bloom.radius = 0.4; }
  if (m.dust) m.dust.material.opacity = 0.1 + 0.35 * day * (1 - cloud * 0.6);
  m.rainTarget = kind === 'thunder' ? 1 : kind === 'rain' ? 0.75 : kind === 'snow' ? 0.8 : 0; m.rainU.uSnow.value = kind === 'snow' ? 1 : 0; m.rainU.uNight.value = night;
  if (m.waterU) m.waterU.uNight.value = night;
  m.renderer.toneMappingExposure = 0.95 + night * 0.08;
  // surfaces: how wet the garden is getting, snow lying, cloud shadows drifting on a broken-cloud day, mist, wind in the plants, the chapel lit at night
  const rainy = kind === 'rain' || kind === 'thunder';
  m.envTarget = { wet: rainy ? 1 : kind === 'fog' ? 0.35 : kind === 'snow' ? 0.3 : 0, snow: kind === 'snow' ? 1 : 0 };
  if (!m._envInit) { m._envInit = true; ENV.uWet.value = m.envTarget.wet; ENV.uSnow.value = m.envTarget.snow * 0.6; }
  ENV.uCloudShadow.value = day * Math.min(1, 4 * cloud * (1 - cloud)) * (rainy || kind === 'fog' ? 0 : 1);
  m.mistTarget = kind === 'fog' ? 0.95 : rainy ? 0.15 : Math.min(0.6, night * 0.35 + golden * 0.3);
  FLORA.uWind.value = kind === 'thunder' ? 3 : rainy ? 1.9 : kind === 'snow' ? 1.3 : 1;
  if (m.chapelLight) m.chapelLight.intensity = 2.2 + night * 6;
  if (m.bollardMat) m.bollardMat.emissiveIntensity = night > 0.4 ? 6 * night : 0;
  // each weather gets a look of its own, and the gate its own colour and event
  const mode = kind === 'thunder' ? 'storm' : kind === 'rain' ? 'rain' : kind === 'snow' ? 'snow' : night > 0.55 ? 'night' : kind === 'fog' || kind === 'overcast' || cloud > 0.6 ? 'cloud' : 'sun';
  if (m.gate) m.gate.mode = mode; m.wMode = mode;
  const fogC = m.scene.fog.color; const L2 = ({ sun: [70, 260, 0xf3e3c4, 1.02], cloud: [22, 135, 0xc3c8cc, 0.9], rain: [12, 85, 0x7f8a94, 0.8], storm: [7, 62, 0x4a525c, 0.66], snow: [16, 105, 0xe2e9f1, 1.08], night: [m.scene.fog.near, m.scene.fog.far, null, m.renderer.toneMappingExposure] })[mode];
  if (kind !== 'fog') { m.scene.fog.near = L2[0]; m.scene.fog.far = L2[1]; } if (L2[2] !== null && night < 0.55) fogC.lerp(C(L2[2]), 0.7); m.renderer.toneMappingExposure = L2[3];
  if (mode === 'sun') { m.sun.intensity *= 1.18; m.sun.color.lerp(C(0xffe2b0), 0.25); } if (mode === 'cloud') { m.sun.intensity *= 0.55; m.hemi.color.lerp(C(0xc9d2dc), 0.6); }
  if (mode === 'rain') { m.sun.intensity *= 0.35; m.hemi.intensity *= 0.8; m.hemi.color.lerp(C(0x9aa8b6), 0.6); } if (mode === 'storm') { m.sun.intensity *= 0.2; m.hemi.intensity *= 0.55; m.hemi.color.lerp(C(0x7d8a7e), 0.6); }
  if (mode === 'snow') { m.sun.intensity *= 0.6; m.hemi.intensity *= 1.15; m.hemi.color.lerp(C(0xe6f0ff), 0.7); }
  m.hemiBase = m.hemi.intensity; if (m.skyU) m._skyB = m.skyU.uBright.value *= mode === 'storm' ? 0.55 : mode === 'rain' ? 0.75 : 1;
}
// ---------- the gate in every weather: each has its own colour and its own small event ----------
const MODE = { // charge colour, what the iron looks like
  sun: { col: 0xffc860, iron: 0x2a241c, rough: 0.4 }, cloud: { col: 0xe6eeff, iron: 0x2b2b2b, rough: 0.5 }, rain: { col: 0x3fd4ff, iron: 0x111111, rough: 0.12 },
  snow: { col: 0x9fe6ff, iron: 0x6e7f8e, rough: 0.7 }, storm: { col: 0xb07cff, iron: 0x17151c, rough: 0.2 }, night: { col: 0x66ffd8, iron: 0x1d1b18, rough: 0.42 } };
function buildGateFX(S, g) {
  const soft = softTex(); const fx = g.fx = {};
  const pts = (n, color, size) => { const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3).fill(-99), 3)); const p = new THREE.Points(geo, new THREE.PointsMaterial({ color, size, map: soft, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); p.frustumCulled = false; S.add(p); return p; };
  fx.spark = pts(20, 0xfff3c4, 0.5); fx.drip = pts(90, 0x9feaff, 0.07); fx.fly = pts(46, 0xffd27a, 0.13); fx.puff = pts(160, 0xffffff, 0.1);
  fx.flyP = Array.from({ length: 46 }, (_, i) => [-44.2 - 5 + Math.random() * 10, 0.4 + Math.random() * 2, 19 - 4 + Math.random() * 8, Math.random() * 6.28]);
  fx.puffV = Array.from({ length: 160 }, () => [0, 0, 0, 0, 0, 0]);
  fx.ripples = []; for (let i = 0; i < 5; i++) { const r = new THREE.Mesh(new THREE.RingGeometry(0.08, 0.1, 32), new THREE.MeshBasicMaterial({ color: 0x9feaff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); r.rotation.x = -Math.PI / 2; r.position.y = 0.035; r.userData.t = i * 0.3; S.add(r); fx.ripples.push(r); }
  const arcGeo = new THREE.BufferGeometry(); arcGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(10 * 6 * 2 * 3).fill(-99), 3)); fx.arc = new THREE.LineSegments(arcGeo, new THREE.LineBasicMaterial({ color: 0xd9c4ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); fx.arc.frustumCulled = false; S.add(fx.arc); fx.arcT = 0; fx.arcP = new THREE.Points(arcGeo, new THREE.PointsMaterial({ color: 0xc9a8ff, size: 0.09, map: soft, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); fx.arcP.frustumCulled = false; S.add(fx.arcP);
  fx.mist = []; for (let i = 0; i < 7; i++) { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft, color: 0xe4e9ee, transparent: true, opacity: 0, depthWrite: false })); sp.scale.set(5 + Math.random() * 3, 1.1 + Math.random() * 0.6, 1); sp.userData = { x: -46.5 + Math.random() * 4.6, y: 0.35 + Math.random() * 0.9, z: 15 + Math.random() * 8, v: (Math.random() < 0.5 ? -1 : 1) * (0.15 + Math.random() * 0.2) }; S.add(sp); fx.mist.push(sp); }
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 2.1, 5.5, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, map: (() => { const t = canvasTex(8, 128, (c) => { const gr = c.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.3, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0.2)'); c.fillStyle = gr; c.fillRect(0, 0, 8, 128); }); return t; })() }));
  beam.position.set(-43.2, 2.6, 19); beam.rotation.z = -0.5; S.add(beam); fx.beam = beam;
}
function prismPos(bl, out) { out.set(-44.2, bl.userData.H + 0.08, bl.parent.position.z + bl.position.z); return out; }
const _pp = new THREE.Vector3(), _pq = new THREE.Vector3();
function animateGateFX(m, dt) { const g = m.gate, fx = g && g.fx; if (!fx) return; const now = performance.now() / 1000, md = g.mode, c = g.charge, op = g.open, closed = op < 0.05;
  // sun: glints jump from prism to prism; a shaft of light through the gate as it charges and opens
  { const P = fx.spark.geometry.attributes.position.array; for (let i = 0; i < 20; i++) { const on = md === 'sun' && closed && Math.sin(now * (2.3 + i * 0.37) + i * 7.1) > 0.82 - c * 0.5; prismPos(g.blades[i], _pp); P[i * 3] = on ? _pp.x - 0.05 : -99; P[i * 3 + 1] = _pp.y; P[i * 3 + 2] = _pp.z; } fx.spark.geometry.attributes.position.needsUpdate = true; fx.spark.material.opacity = md === 'sun' ? 1 : 0;
    fx.beam.material.opacity = md === 'sun' ? c * 0.22 + (g.opening ? Math.min(1, g.t / 1.5) * 0.3 * (1 - Math.max(0, g.t - 6) / 3) : 0) : 0; fx.beam.visible = fx.beam.material.opacity > 0.003; }
  // rain: water runs down every blade, glowing as it charges; rings spread on the wet sill
  { const P = fx.drip.geometry.attributes.position.array; for (let i = 0; i < 90; i++) { const bl = g.blades[i % 20]; prismPos(bl, _pp); const k = ((now * (0.55 + (i % 7) * 0.08) + i * 0.137) % 1); const on = md === 'rain' && op < 0.2; P[i * 3] = on ? -44.2 + ((i >> 2) % 2 ? 0.012 : -0.012) : -99; P[i * 3 + 1] = (bl.userData.H - 0.1) * (1 - k); P[i * 3 + 2] = _pp.z + bl.userData.s * 0.06; }
    fx.drip.geometry.attributes.position.needsUpdate = true; fx.drip.material.opacity = md === 'rain' ? 0.35 + c * 0.65 : 0; fx.drip.material.size = 0.05 + c * 0.05;
    for (const r of fx.ripples) { r.userData.t += dt * (0.8 + c); if (r.userData.t > 1.2) { r.userData.t = 0; r.position.set(-45.6 + Math.random() * 1.3, 0.035, 17.4 + Math.random() * 3.2); } const k = r.userData.t / 1.2; r.scale.setScalar(1 + k * 7); r.material.opacity = md === 'rain' ? (1 - k) * (0.35 + c * 0.6) : 0; } }
  // snow: caps on the prisms that melt as the gate charges; a burst of powder when it opens
  { for (const bl of g.blades) { const cap = bl.userData.cap; cap.visible = md === 'snow' && op < 0.3; cap.scale.setScalar(Math.max(0.05, 1 - c * 0.7)); }
    const P = fx.puff.geometry.attributes.position.array, V = fx.puffV;
    if (md === 'snow' && g.opening && !fx.puffed) { fx.puffed = true; for (let i = 0; i < 160; i++) { prismPos(g.blades[i % 20], _pp); V[i] = [_pp.x, _pp.y - Math.random() * 1.5, _pp.z, (Math.random() - 0.5) * 1.6, Math.random() * 1.2, (Math.random() - 0.5) * 1.6]; } fx.puffT = 0; }
    if (fx.puffed && md === 'snow') { fx.puffT += dt; for (let i = 0; i < 160; i++) { const v = V[i]; v[4] -= dt * 0.9; v[0] += v[3] * dt; v[1] = Math.max(0.02, v[1] + v[4] * dt); v[2] += v[5] * dt; v[3] *= 0.98; v[5] *= 0.98; P[i * 3] = v[0]; P[i * 3 + 1] = v[1]; P[i * 3 + 2] = v[2]; } fx.puff.material.opacity = Math.max(0, 1 - fx.puffT / 4); fx.puff.geometry.attributes.position.needsUpdate = true; } else fx.puff.material.opacity = 0; }
  // storm: arcs crackle between the prisms, more and brighter with the charge; a lightning flash when it opens
  { fx.arcT -= dt; const P = fx.arc.geometry.attributes.position.array; if (fx.arcT <= 0) { fx.arcT = 0.05 + Math.random() * 0.1; P.fill(-99); if (md === 'storm' && closed) { const n = Math.random() < 0.25 + c ? 1 + Math.floor(c * 9) : 0; for (let a = 0; a < n; a++) { const i = Math.floor(Math.random() * 19); prismPos(g.blades[i], _pp); prismPos(g.blades[i === 9 ? 19 : i + 1], _pq);
          let px = _pp.x, py = _pp.y, pz = _pp.z; for (let sgm = 0; sgm < 6; sgm++) { const t2 = (sgm + 1) / 6; const nx = _pp.x + (Math.random() - 0.5) * 0.1, ny = _pp.y + (_pq.y - _pp.y) * t2 + Math.sin(t2 * Math.PI) * (0.1 + c * 0.25) + (Math.random() - 0.5) * 0.08, nz = _pp.z + (_pq.z - _pp.z) * t2 + (Math.random() - 0.5) * 0.05;
            const o = (a * 6 + sgm) * 6; P[o] = px; P[o + 1] = py; P[o + 2] = pz; P[o + 3] = sgm === 5 ? _pq.x : nx; P[o + 4] = sgm === 5 ? _pq.y : ny; P[o + 5] = sgm === 5 ? _pq.z : nz; px = nx; py = ny; pz = nz; } } } fx.arc.geometry.attributes.position.needsUpdate = true; }
    fx.arc.material.opacity = md === 'storm' ? 0.6 + c * 0.4 : 0; fx.arcP.material.opacity = fx.arc.material.opacity; if (md === 'storm' && g.opening && !fx.struck) { fx.struck = true; m.flash = 1.4; } }
  // cloud and fog: mist drifts through the bars; it is drawn into the gate as it charges, and parts when it opens
  for (const sp of fx.mist) { const u = sp.userData; u.z += u.v * dt; if (u.z > 24) u.z = 14; if (u.z < 14) u.z = 24; const pull = c * (g.opening ? -1.5 : 0.6); const z = u.z + (19 - u.z) * Math.min(0.8, Math.max(-0.6, pull)); sp.position.set(u.x + (g.opening ? -op * 2 : 0), u.y, z); sp.material.opacity = md === 'cloud' ? 0.22 + c * 0.2 : md === 'snow' ? 0.08 : 0; }
  // night: fireflies wander about the gate and gather into the two circles as it charges, then scatter
  { const P = fx.fly.geometry.attributes.position.array; fx.flyP.forEach((p, i) => { p[3] += dt * (0.6 + (i % 5) * 0.1); const wx = p[0] + Math.sin(p[3] + i) * 0.4, wy = p[1] + Math.sin(p[3] * 1.3 + i * 2) * 0.25, wz = p[2] + Math.cos(p[3] * 0.8 + i) * 0.4;
      const ring = i % 2 ? 1 : -1, a = now * 1.4 + i * 0.6, tx = -44.4, ty = 1.75 + Math.sin(a) * 0.42, tz = 19 + ring * 0.34 + Math.cos(a) * 0.42; const k = g.opening ? 0 : Math.min(1, c * 1.4);
      P[i * 3] = wx + (tx - wx) * k; P[i * 3 + 1] = wy + (ty - wy) * k; P[i * 3 + 2] = wz + (tz - wz) * k; }); fx.fly.geometry.attributes.position.needsUpdate = true; fx.fly.material.opacity = md === 'night' ? 0.55 + 0.45 * Math.sin(now * 3) * 0.5 + c * 0.4 : 0; }
}
// ---------- small lights at the foot of every plinth: on at night, half on in a storm or rain ----------
function plinthLights(m, dt) {
  if (!m.slot || !m.exhibits || m.exhibits.size < 200) return;
  if (!m.plinthL) { const n = m.items.length; const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: softTex(), color: 0xffc98e, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }), n);
    const led = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.05, 0.08), new THREE.MeshStandardMaterial({ color: 0x2b2620, metalness: 0.8, roughness: 0.4, emissive: 0xffd7a0, emissiveIntensity: 0 }), n);
    pool.frustumCulled = led.frustumCulled = false; m.scene.add(pool, led); m.plinthL = { pool, led, k: 0, t: 99 }; }
  const L = m.plinthL; L.t += dt; if (L.t > 2) { L.t = 0; const M4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(); let i = 0;
    for (const it of m.items) { const s2 = m.placement ? m.placement(it.id) : m.slot[it.id]; if (!s2) continue; const r = s2.rot || 0; const big = s2.inside ? 2.2 : 3.0;
      M4.compose(p.set(s2.x, 0.03 + (i % 7) * 0.0006, s2.z), q.identity(), sc.set(big, 1, big)); L.pool.setMatrixAt(i, M4);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), r); M4.compose(p.set(s2.x + Math.sin(r) * 1.05, 0.03, s2.z + Math.cos(r) * 1.05), q, sc.set(1, 1, 1)); L.led.setMatrixAt(i, M4); i++; }
    L.pool.count = L.led.count = i; L.pool.instanceMatrix.needsUpdate = L.led.instanceMatrix.needsUpdate = true; }
  const target = m.gate ? ({ night: 1, storm: 0.7, rain: 0.5, cloud: 0.12, snow: 0.25, sun: 0 })[m.gate.mode] : 0; L.k += (target - L.k) * Math.min(1, dt * 1.5);
  L.pool.material.opacity = L.k * 0.85; L.led.material.emissiveIntensity = L.k * 5; L.pool.visible = L.led.visible = L.k > 0.01;
}
export function gateCharge(m, v) { if (m.gate && !m.gate.opening) m.gate.target = Math.max(0, Math.min(1, v)); }
export function openGate(m) { const g = m.gate; if (!g || g.opening) return false; g.opening = true; g.t = 0; g.target = 1; return true; }
function animateGate(m, dt) { const g = m.gate; if (!g) return; g.charge += ((g.target || 0) - g.charge) * Math.min(1, dt * 4); const now = performance.now() / 1000;
  let flash = 0; if (g.opening) { g.t += dt; g.open = Math.min(1, Math.max(0, (g.t - 0.3) / 2.6)); flash = Math.exp(-Math.pow((g.t - 0.2) / 0.3, 2)) * 3; if (g.t > 4) g.target = 0.3; }
  const ss = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };
  for (const bl of g.blades) { const { k, s } = bl.userData; const lit = ss(g.charge * 11 - (9 - k)); // light climbs from the hinge to the middle as the charge grows
    bl.children[1].scale.x = 0.2 + lit; bl.children[1].visible = lit > 0.02 || g.night > 0.4;
    bl.rotation.y = s * 1.35 * ss(g.open * 3 - (k * 0.12)); bl.position.x = Math.sin(now * 13 + k) * 0.004 * g.charge * (g.opening ? 0 : 1); } // louvres turn in a wave from the middle; a faint tremble while charging
  for (const l of g.leaves) { const s = l.userData.s; l.position.z = 19 + s * 1.95 * ss(g.open * 2 - 1); } // the circles turn over, then the leaves slide into the wall
  const pulse = 0.75 + 0.25 * Math.sin(now * 5.5);
  g.glow.emissiveIntensity = g.charge * 4.5 * pulse + flash * 5 + g.night * 0.6; g.brass.emissiveIntensity = g.charge * 0.6 + flash + g.night * (1.6 + 0.3 * Math.sin(now * 1.3)); // at night the brass prisms glow like small lanterns
  g.lamp.intensity = g.charge * 7 + flash * 30; g.warm.intensity = g.night * 3;
  const md = MODE[g.mode] || MODE.sun; if (g._mode !== g.mode) { g._mode = g.mode; g.glow.emissive.setHex(md.col); g.lamp.color.setHex(md.col); g.iron.color.setHex(md.iron); g.iron.roughness = md.rough; g.fx.arc.material.color.setHex(0xe2d4ff); }
  g.haloM.color.setHex(g.mode === 'night' || g.mode === 'sun' ? 0xffd08a : md.col); g.haloM.opacity = Math.min(1, 0.32 + 0.12 * Math.sin(performance.now() / 700) + g.charge * 0.6 + flash * 0.4);
  if (g.mode !== 'night') g.brass.emissiveIntensity = g.charge * 0.6 + flash + (g.mode === 'storm' ? Math.random() * g.charge * 1.5 : 0); }
export function animateBrion(m, dt, t) {
  animateGate(m, dt); animateGateFX(m, dt); plinthLights(m, dt);
  if (m.flashLight) { if (m.gate && m.gate.mode === 'storm') { m._lt = (m._lt ?? 3) - dt; if (m._lt < 0) { m._lt = 4 + Math.random() * 8; m.flash = 0.7 + Math.random() * 0.6; } } // lightning every few seconds in a storm
    m.flash = Math.max(0, (m.flash || 0) - dt * 2.2); const f = m.flash > 0 ? m.flash * (0.6 + 0.4 * Math.random()) : 0; m.flashLight.intensity = f * 5; if (m.skyU) m.skyU.uBright.value = (m._skyB ?? m.skyU.uBright.value) * (1 + f * 1.5); }
  const r = m.rainU.uRain; r.value += (m.rainTarget - r.value) * Math.min(1, dt * 0.8); if (Math.abs(r.value - m.rainTarget) < 0.005) r.value = m.rainTarget; m.rainU.uTime.value = t;
  m.rainStreaks.visible = r.value > 0.01; const c = m.camera.position; m.rainStreaks.position.set(Math.round(c.x / 4) * 4, 0, Math.round(c.z / 4) * 4);
  if (m.waterU) { m.waterU.uTime.value = t; m.waterU.uRain.value = r.value; }
  if (m.envTarget) { const e = m.envTarget, sunny = (m.atmo?.day ?? 1) * (1 - (m.atmo?.cloud ?? 0.5)); ENV.uWet.value += (e.wet - ENV.uWet.value) * Math.min(1, dt * (e.wet > ENV.uWet.value ? 0.05 : 0.008 + sunny * 0.02)); ENV.uSnow.value += (e.snow - ENV.uSnow.value) * Math.min(1, dt * (e.snow > ENV.uSnow.value ? 0.025 : 0.006)); }
  ENV.uTime.value = t; FLORA.uTime.value = t; m.skyU.uRot.value = t * 0.0006; // the clouds drift { const w = m.rainU.uWind.value; if (w.lengthSq() > 1e-4) ENV.uWindDir.value.set(w.x, w.z).normalize(); }
  updateLife(m, dt, t); updateFish(m, dt, t);
  if (m.brionDoor) { const k = (t % 40) / 40; const down = k < 0.4 ? 0 : k < 0.5 ? (k - 0.4) / 0.1 : k < 0.9 ? 1 : 1 - (k - 0.9) / 0.1; m.brionDoor.position.y = -2.6 * (down * down * (3 - 2 * down)); } // the glass door sinks into the water and rises again
}
