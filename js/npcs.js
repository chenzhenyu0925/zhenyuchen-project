// People in the glasshouse: low-poly visitors and staff who wander the aisles and talk when you click them.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { PSH } from './particles.js';

// Realistic, rigged people (Mixamo rigs). Women use the three.js example character "Michelle", the guard uses "Soldier";
// men use whatever realistic Mixamo characters are dropped into the project's people/ folder (man1 … man8, .glb or .fbx).
// Walk / idle motion comes from the three.js "Xbot" clips, retargeted by bone name.
const EX = 'https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/models/gltf/';
const BODY = { okafor: 'm', tom: 'm', walter: 'm', leo: 'm', sam: 'm', raj: 'm', felix: 'm', lindqvist: 'm', henrik: 'm' };
let ASSETS = null;
// world-space retargeting between Mixamo rigs: sample the source motion, and give each target bone the same
// change of world rotation (relative to its rest pose) as the source bone of the same name
const bname = (o) => o.name.replace(/^mixamorig:?/, ''); // 'mixamorigHips', 'mixamorig:Hips' and 'Hips' are the same bone
function worldRest(scene) { scene.updateMatrixWorld(true); const m = {}; scene.traverse((o) => { if (o.isBone) m[bname(o)] = o.getWorldQuaternion(new THREE.Quaternion()); }); return m; }
function retargetSampled(srcGltf, clip, tgtScene, fps = 30) {
  const src = SkeletonUtils.clone(srcGltf.scene); const sRest = worldRest(src);
  const tgt = SkeletonUtils.clone(tgtScene); const tRest = worldRest(tgt);
  const sb = {}; src.traverse((o) => { if (o.isBone) sb[bname(o)] = o; });
  const order = []; tgt.traverse((o) => { if (o.isBone) order.push(o); });
  const staticParent = new Map(); for (const o of order) if (!o.parent.isBone) staticParent.set(o, o.parent.getWorldQuaternion(new THREE.Quaternion()));
  const mixer = new THREE.AnimationMixer(src); mixer.clipAction(clip).play();
  const N = Math.max(2, Math.round(clip.duration * fps)); const times = []; const vals = new Map(order.map((o) => [o, []]));
  const W = new Map(); const q = new THREE.Quaternion(), d = new THREE.Quaternion(), inv = new THREE.Quaternion();
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * clip.duration; mixer.setTime(t); src.updateMatrixWorld(true); times.push(t);
    for (const o of order) {
      const n = bname(o); const pw = o.parent.isBone ? W.get(o.parent) : staticParent.get(o);
      let w;
      if (sb[n] && sRest[n]) { sb[n].getWorldQuaternion(q); d.copy(sRest[n]).invert(); w = q.clone().multiply(d).multiply(tRest[n]); }
      else w = pw.clone().multiply(o.quaternion);
      W.set(o, w); const local = inv.copy(pw).invert().multiply(w); vals.get(o).push(local.x, local.y, local.z, local.w);
    }
  }
  const tracks = order.map((o) => new THREE.QuaternionKeyframeTrack(o.name + '.quaternion', times, vals.get(o)));
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}
async function tryLoad(url) {
  let buf; try { const r = await fetch(url); if (!r.ok) return null; buf = await r.arrayBuffer(); } catch { return null; }
  try {
    if (/\.fbx$/i.test(url)) { const o = new FBXLoader().parse(buf, ''); return { scene: o, animations: o.animations, fbx: true }; }
    return await new GLTFLoader().parseAsync(buf, '');
  } catch (e) { console.warn('could not read', url, e); return null; }
}
function loadAssets() {
  if (ASSETS) return ASSETS;
  const g = new GLTFLoader();
  ASSETS = (async () => {
    const TH = 'https://cdn.jsdelivr.net/gh/met4citizen/TalkingHead@main/avatars/';
    const opt = (u) => g.loadAsync(u).catch((e) => { console.warn('avatar failed', u, e); return null; });
    const [michelle, soldier, xbot, man, avaturn, mpfb, brunette] = await Promise.all([g.loadAsync(EX + 'Michelle.glb'), g.loadAsync(EX + 'Soldier.glb'), g.loadAsync(EX + 'Xbot.glb'),
      opt(TH + 'avatarsdk.glb'), opt(TH + 'avaturn.glb'), opt('https://raw.githubusercontent.com/met4citizen/TalkingHead/main/avatars/mpfb.glb'), opt(TH + 'brunette.glb')]);
    if (man) man.kind = 'avatarsdk';
    const src = { idle: xbot.animations.find((a) => a.name === 'idle'), walk: xbot.animations.find((a) => a.name === 'walk') };
    const clips = (asset) => { if (!asset._clips) asset._clips = { idle: retargetSampled(xbot, src.idle, asset.scene), walk: retargetSampled(xbot, src.walk, asset.scene) }; return asset._clips; };
    const men = [];
    const women = [];
    for (let i = 1; i <= 10; i++) { const a = (await tryLoad(`people/man${i}.glb`)) || (await tryLoad(`people/man${i}.fbx`)); if (a) men.push(a); else if (i > 1) break; }
    for (let i = 1; i <= 10; i++) { const a = (await tryLoad(`people/woman${i}.glb`)) || (await tryLoad(`people/woman${i}.fbx`)); if (a) women.push(a); else if (i > 1) break; }
    if (!men.length && man) men.push(man);
    if (!women.length) { for (const w of [avaturn, mpfb, brunette]) if (w) women.push(w); women.push(michelle); }
    return { michelle, soldier, men, women, clips };
  })();
  return ASSETS;
}

const S = (c, r = 0.8) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// ---------- one low-poly person ----------
function makePerson(sp) {
  const root = new THREE.Group(); const body = new THREE.Group(); root.add(body);
  const skin = S(sp.skin, 0.6), shirt = S(sp.shirt), pants = S(sp.pants), shoe = S(0x2a2420, 0.5), hair = S(sp.hair, 0.9);
  const add = (geo, m, x, y, z, parent = body) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; parent.add(o); return o; };
  const legs = [], arms = [];
  for (const s of [-1, 1]) {
    const hip = new THREE.Group(); hip.position.set(s * 0.09, 0.82, 0); body.add(hip); legs.push(hip);
    add(new THREE.CylinderGeometry(0.07, 0.055, 0.78, 8), pants, 0, -0.39, 0, hip);
    add(new THREE.BoxGeometry(0.11, 0.07, 0.24), shoe, 0, -0.79, 0.04, hip);
    const sh = new THREE.Group(); sh.position.set(s * 0.235, 1.43, 0); body.add(sh); arms.push(sh);
    add(new THREE.CylinderGeometry(0.055, 0.045, 0.6, 8), sp.coat ? S(sp.coat) : shirt, 0, -0.3, 0, sh);
    add(new THREE.SphereGeometry(0.05, 8, 6), skin, 0, -0.63, 0, sh);
  }
  if (sp.skirt) add(new THREE.CylinderGeometry(0.17, 0.3, 0.55, 12), pants, 0, 0.76, 0);
  add(new THREE.CylinderGeometry(0.18, 0.2, 0.62, 12), sp.coat ? S(sp.coat) : shirt, 0, 1.15, 0);
  if (sp.coat) add(new THREE.BoxGeometry(0.16, 0.5, 0.02), shirt, 0, 1.18, 0.19);
  add(new THREE.CylinderGeometry(0.05, 0.06, 0.1, 8), skin, 0, 1.5, 0);
  const head = add(new THREE.SphereGeometry(0.12, 16, 12), skin, 0, 1.64, 0); head.scale.set(1, 1.1, 1);
  const eye = S(0x1d1a18, 0.4); for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.014, 6, 4), eye, s * 0.042, 1.66, 0.11);
  if (sp.bald) add(new THREE.SphereGeometry(0.125, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.3), hair, 0, 1.63, -0.01);
  else { const h = add(new THREE.SphereGeometry(0.128, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), hair, 0, 1.655, -0.012); h.scale.set(1, 1.1, 1.05); if (sp.longHair) add(new THREE.BoxGeometry(0.24, 0.26, 0.08), hair, 0, 1.53, -0.1); }
  const x = sp.extra || [];
  if (x.includes('strawhat')) { add(new THREE.CylinderGeometry(0.26, 0.26, 0.015, 20), S(0xd8c58c), 0, 1.77, 0); add(new THREE.CylinderGeometry(0.12, 0.13, 0.1, 16), S(0xd8c58c), 0, 1.82, 0); add(new THREE.CylinderGeometry(0.131, 0.131, 0.025, 16), S(0x6b4a2e), 0, 1.79, 0); }
  if (x.includes('cap')) { add(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 16), S(0x1f2a3a), 0, 1.77, 0); add(new THREE.BoxGeometry(0.16, 0.012, 0.1), S(0x1f2a3a), 0, 1.74, 0.12); add(new THREE.BoxGeometry(0.05, 0.03, 0.01), S(0xc89b55, 0.3), 0, 1.78, 0.13); }
  if (x.includes('glasses')) for (const s of [-1, 1]) add(new THREE.TorusGeometry(0.03, 0.005, 6, 16), S(0x222222, 0.3), s * 0.045, 1.665, 0.12);
  if (x.includes('apron')) add(new THREE.BoxGeometry(0.3, 0.6, 0.02), S(0x4f6b3e), 0, 0.98, 0.2);
  if (x.includes('lanyard')) { add(new THREE.TorusGeometry(0.11, 0.006, 6, 20, Math.PI), S(0xb8664f), 0, 1.42, 0.08).rotation.z = Math.PI; add(new THREE.BoxGeometry(0.06, 0.08, 0.01), S(0xf6f0e6), 0, 1.25, 0.2); }
  if (x.includes('scarf')) add(new THREE.TorusGeometry(0.09, 0.035, 8, 16), S(0xb8664f), 0, 1.5, 0).rotation.x = Math.PI / 2;
  if (x.includes('beret')) { const b = add(new THREE.SphereGeometry(0.13, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.35), S(0x8c2f2a), 0.02, 1.73, 0); b.scale.set(1.15, 0.6, 1.15); }
  if (x.includes('sketchbook')) { arms[1].rotation.x = -1.0; add(new THREE.BoxGeometry(0.22, 0.015, 0.3), S(0xf3ecdc), 0, -0.6, 0.08, arms[1]); }
  if (x.includes('clipboard')) { arms[0].rotation.x = -0.8; add(new THREE.BoxGeometry(0.2, 0.012, 0.28), S(0x8a6a48), 0, -0.6, 0.06, arms[0]); }
  if (x.includes('can')) { const c = add(new THREE.CylinderGeometry(0.08, 0.09, 0.2, 12), S(0x6f8f6a, 0.4), 0, -0.72, 0.02, arms[0]); c.rotation.z = 0.1; add(new THREE.CylinderGeometry(0.012, 0.02, 0.22, 6), S(0x6f8f6a, 0.4), 0, -0.68, 0.14, arms[0]).rotation.x = 1.0; }
  if (x.includes('cane')) add(new THREE.CylinderGeometry(0.012, 0.012, 0.85, 6), S(0x3a2a1c), 0, -1.0, 0.05, arms[1]);
  if (x.includes('camera')) add(new THREE.BoxGeometry(0.13, 0.08, 0.06), S(0x1d1d1d, 0.3), 0, 1.3, 0.2);
  if (x.includes('umbrella')) { arms[0].rotation.x = -2.6; add(new THREE.CylinderGeometry(0.01, 0.01, 0.7, 6), S(0x222222), 0, -0.85, 0, arms[0]); const u = add(new THREE.ConeGeometry(0.32, 0.18, 10, 1, true), new THREE.MeshStandardMaterial({ color: sp.flag || 0xe4b62b, side: THREE.DoubleSide, roughness: 0.6 }), 0, -1.2, 0, arms[0]); u.rotation.x = Math.PI; }
  if (x.includes('tube')) { const t = add(new THREE.CylinderGeometry(0.045, 0.045, 0.75, 10), S(0x2b2b29, 0.4), 0.05, 1.25, -0.22); t.rotation.z = 0.5; }
  if (x.includes('backpack')) add(new THREE.BoxGeometry(0.3, 0.38, 0.14), S(sp.pack || 0x4f6b3e), 0, 1.18, -0.24);
  if (x.includes('headphones')) { add(new THREE.TorusGeometry(0.135, 0.012, 6, 20, Math.PI), S(0x1d1d1d, 0.4), 0, 1.66, 0).rotation.y = Math.PI / 2; for (const s2 of [-1, 1]) add(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 12), S(0x1d1d1d, 0.4), s2 * 0.13, 1.64, 0).rotation.z = Math.PI / 2; }
  if (x.includes('bun')) add(new THREE.SphereGeometry(0.06, 10, 8), hair, 0, 1.78, -0.07);
  if (x.includes('tie')) add(new THREE.BoxGeometry(0.04, 0.3, 0.01), S(0x8c2f2a), 0, 1.27, 0.2);
  if (x.includes('mop')) { arms[1].rotation.x = -0.35; add(new THREE.CylinderGeometry(0.012, 0.012, 1.3, 6), S(0x9a7f5a), 0, -0.55, 0.1, arms[1]); add(new THREE.CylinderGeometry(0.12, 0.08, 0.1, 10), S(0xd8d4cc), 0, -1.2, 0.1, arms[1]); }
  if (x.includes('phone')) { arms[0].rotation.x = -2.2; arms[0].rotation.z = 0.3; add(new THREE.BoxGeometry(0.08, 0.15, 0.01), S(0x111111, 0.2), 0, -0.68, 0.02, arms[0]); }
  if (x.includes('tray')) { arms[0].rotation.x = -1.3; add(new THREE.CylinderGeometry(0.2, 0.2, 0.015, 16), S(0xc0c4c8, 0.3), 0.05, -0.62, 0.05, arms[0]); add(new THREE.CylinderGeometry(0.04, 0.035, 0.08, 10), S(0xf3ecdc), 0.05, -0.57, 0.05, arms[0]); }
  if (x.includes('leaflets')) { arms[1].rotation.x = -0.9; add(new THREE.BoxGeometry(0.15, 0.04, 0.21), S(0xb8664f), 0, -0.62, 0.05, arms[1]); }
  if (x.includes('book')) { arms[1].rotation.x = -1.1; add(new THREE.BoxGeometry(0.17, 0.035, 0.24), S(0x2d4a7a), 0, -0.62, 0.06, arms[1]); }
  if (x.includes('magnifier')) { arms[0].rotation.x = -1.4; add(new THREE.TorusGeometry(0.05, 0.008, 6, 16), S(0xc89b55, 0.3), 0, -0.72, 0.05, arms[0]); }
  let balloon = null;
  if (x.includes('balloon')) { balloon = new THREE.Group(); root.add(balloon); const b = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), S(0xd8463a, 0.35)); b.scale.set(1, 1.15, 1); b.position.y = 2.25; balloon.add(b); const str = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 1.0, 4), S(0xeeeeee)); str.position.set(0, 1.6, 0); balloon.add(str); balloon.position.x = 0.24; }
  root.traverse((o) => { if (o.isMesh) o.userData.npc = sp.id; });
  return { root, body, legs, arms, head, balloon };
}

// ---------- the cast (fictional people) ----------
const CAST = [
  { id: 'ada', name: 'Ada', role: 'Curator', colour: '#b8664f', skin: 0xe6c3a2, shirt: 0x2d3340, pants: 0x2d3340, hair: 0x3b2a20, skirt: true, longHair: true, extra: ['lanyard', 'clipboard', 'glasses'], where: 'entrance', speed: 0.5,
    lines: [
      () => 'Welcome to the Bauhaus Glasshouse! Three hundred pieces of furniture, five bays, one very leaky Victorian roof.',
      (c) => c.weatherLine('ada'),
      () => 'Bay A is the prelude — bentwood and Arts & Crafts. Then Weimar, Dessau, the contemporaries, and the legacy at the far end.',
      () => 'Everything here is ageing with the real London weather since the first of June. Nothing is reset when you leave.',
      () => 'If you get lost, the guide is behind the "?" button. Enjoy the walk!',
    ] },
  { id: 'tom', name: 'Tom', role: 'Gardener', colour: '#6f8f6a', skin: 0xc89a78, shirt: 0x8a9b6e, pants: 0x5a4a3a, hair: 0x6a5a48, extra: ['strawhat', 'apron', 'can'], where: 'lane', side: -1, halls: ['A', 'B'], speed: 0.45,
    lines: [
      (c) => c.weatherLine('tom'),
      (c) => { const n = c.near(); return n ? `See the ${n.name} over there? ${n.moss > 0.3 ? 'Proper moss on it now. I keep telling them the roof drips right above it.' : 'Still clean. Lucky spot, away from the leaks.'}` : 'The ferns love the damp. The furniture… less so.'; },
      () => 'Two leaks per bay, I counted. Moss grows where the drips land — wood first, then the cane seats.',
      () => 'Hit H for the heat map. Blue is wet, gold is sunny. I water by it.',
      () => 'Mushrooms on a chair means it\'s had a wet autumn. Nature always wins in a glasshouse.',
    ] },
  { id: 'ines', name: 'Inès', role: 'Conservator', colour: '#8fb6c4', skin: 0xd9b08f, shirt: 0x6d8aa0, pants: 0x3c3a38, coat: 0xf2efe8, hair: 0x1f1a17, longHair: true, extra: ['glasses'], where: 'lane', side: 1, halls: ['C'], speed: 0.4,
    lines: [
      (c) => { const n = c.near(); if (!n) return 'I look after the pieces. Rust, fading, cracks — I log all of it.'; const w = n.worst; return `The ${n.name} is my worry today: ${w.label.toLowerCase()} at ${Math.round(w.v * 100)}%.`; },
      () => 'Chrome gets a patina, oak goes grey in the sun, leather cracks when it\'s cold. Each material ages differently.',
      () => '"Restore this piece" on the card cleans it. I only do it when I must — the history is part of the object.',
    ] },
  { id: 'okafor', name: 'Mr. Okafor', role: 'Security', colour: '#1f2a3a', skin: 0x6b4630, shirt: 0x24324a, pants: 0x1c2230, hair: 0x111111, bald: true, extra: ['cap'], where: 'aisle', halls: ['D'], speed: 0.55,
    lines: [
      () => 'Usually I\'d say "please don\'t touch". Here? Pinch a piece to pick it up, pinch again to put it down.',
      () => 'No nodding needed any more. Just pinch. Much easier for my neck.',
      () => 'If you\'re carrying something and change your mind, press Esc. It goes straight back.',
      () => 'Every moved piece is written down in the layout. I check it every morning.',
      () => 'Night shift is my favourite. Click "Night" and the string lights come on.',
    ] },
  { id: 'mila', name: 'Mila', role: 'Art student', colour: '#8c2f2a', skin: 0xf0d2b8, shirt: 0xe4b62b, pants: 0x2b2b29, hair: 0x9a5a34, longHair: true, extra: ['beret', 'sketchbook'], where: 'still', halls: ['B'], speed: 0,
    lines: [
      () => 'Shh — I\'m sketching. The Bauhaus wanted art and craft in one workshop. I\'m trying both at once.',
      (c) => { const n = c.near(); return n ? `I\'m drawing the ${n.name}. ${n.designer} made it in ${n.year}. Look how little there is to it.` : 'Everything here is just lines and planes, really.'; },
      () => 'Weaving, metal, wood, stage — every workshop had a master of form and a master of craft.',
      () => 'Which piece is your favourite? Mine changes every bay.',
    ] },
  { id: 'walter', name: 'Walter', role: 'Visitor', colour: '#7a7063', skin: 0xe8c9b0, shirt: 0x7a6a58, pants: 0x4a4540, coat: 0x5c5248, hair: 0xd8d4cc, extra: ['cane', 'scarf'], where: 'lane', side: 1, halls: ['E'], speed: 0.25,
    lines: [
      () => 'My mother had a tubular steel chair. Cold in winter, but she wouldn\'t part with it.',
      (c) => { const n = c.near(); return n ? `That ${n.name}, from ${n.year}… older than me, and in better shape.` : 'Everything in here is older than me. Almost.'; },
      () => 'They called it modern furniture. Now it\'s in a glasshouse with the ferns. Funny, that.',
      (c) => c.weatherLine('walter'),
    ] },
  { id: 'leo', name: 'Leo', role: 'Young visitor', colour: '#d8463a', skin: 0xf2d3b8, shirt: 0x3f7fbf, pants: 0x2d3a52, hair: 0x5a3a24, scale: 0.62, extra: ['balloon'], where: 'lane', side: -1, halls: ['E'], speed: 0.8,
    lines: [
      () => 'The ball chair looks like a space egg!! I want to sit in it.',
      () => 'Did you know you can FLY? Press P, then W and Q. You can go right up to the roof!',
      () => 'My balloon is red. Like the Red Blue Chair. But not blue.',
    ] },
  { id: 'sam', name: 'Sam', role: 'Photographer', colour: '#3d4743', skin: 0xc79a7a, shirt: 0x3d4743, pants: 0x6b6458, hair: 0x2a2018, extra: ['camera'], where: 'lane', side: -1, halls: ['C', 'D'], speed: 0.5,
    lines: [
      () => 'I\'m photographing the collection for a book. The light changes every hour in here.',
      () => 'Quality: smooth is handy on a laptop. Quality: high for the photos.',
      (c) => c.weatherLine('sam'),
    ] },
  { id: 'hanna', name: 'Hanna', role: 'Tour guide', colour: '#e4b62b', skin: 0xf0cfb0, shirt: 0xe4b62b, pants: 0x2d3340, hair: 0xc9a46a, flag: 0xe4b62b, extra: ['umbrella', 'bun'], where: 'aisle', halls: ['B'], speed: 0.4,
    lines: [
      () => 'Follow the yellow umbrella! This bay is Weimar, 1919 to 1925 — where the Bauhaus began.',
      () => 'Walter Gropius opened the school in 1919. Painters, weavers, carpenters and metalworkers, all under one roof.',
      () => 'In 1925 the school moved to Dessau, then to Berlin in 1932. It closed in 1933 — but the ideas travelled the world.',
      () => 'Students began with the preliminary course: colour, material, form. Only then did they choose a workshop.',
      () => 'Next stop, Dessau! Mind the leaks on the way.',
    ] },
  { id: 'raj', name: 'Raj', role: 'Architecture student', colour: '#2d4a7a', skin: 0x9c6b4c, shirt: 0xd9d0bf, pants: 0x2d4a7a, hair: 0x111111, extra: ['tube', 'glasses'], where: 'lane', side: 1, lane: 8.4, halls: ['C'], speed: 0.55,
    lines: [
      () => 'The Dessau building had a glass curtain wall. Kind of like this glasshouse, minus the palms.',
      () => 'The story goes that Breuer got the idea for tubular steel from the handlebars of his bicycle.',
      () => 'Steel tubes were industrial, cheap and light. Furniture that could be made in a factory — that was the dream.',
      (c) => { const n = c.near(); return n ? `I'm measuring the ${n.name} for my model. ${n.designer}, ${n.year}. The proportions are perfect.` : 'I need a chair to measure. They keep moving them around.'; },
    ] },
  { id: 'yuki', name: 'Yuki', role: 'Furniture designer', colour: '#3a4541', skin: 0xf2d6bd, shirt: 0x1d1d1d, pants: 0x1d1d1d, hair: 0x111111, longHair: true, extra: ['glasses', 'book'], where: 'lane', side: 1, lane: 8.4, halls: ['D'], speed: 0.4,
    lines: [
      () => 'A cantilever chair has no back legs. It sits on a single bent loop of steel — and it still holds you.',
      () => 'Stam, Breuer, Mies — all of them worked on the cantilever in the 1920s. There were even arguments about who came first.',
      () => 'Aalto did the same trick with bent birch plywood. Warmer to touch than steel.',
      (c) => { const n = c.near(); return n ? `Look at the ${n.name}. Every joint tells you how it was made.` : 'Good design hides nothing. You can read how it\'s made.'; },
    ] },
  { id: 'nora', name: 'Nora', role: 'Parent', colour: '#3f7fbf', skin: 0xf2d3b8, shirt: 0x3f7fbf, pants: 0x4a4540, hair: 0x5a3a24, longHair: true, extra: ['backpack'], pack: 0x8c2f2a, where: 'lane', side: -1, lane: 8.4, halls: ['E'], speed: 0.7,
    lines: [
      () => 'Have you seen a small boy with a red balloon? That\'s Leo. He\'s mine.',
      () => 'I\'d love the Componibili for our flat. Round storage — no corners for him to bump into.',
    ] },
  { id: 'felix', name: 'Felix', role: 'Café host', colour: '#c89b55', skin: 0xe0b896, shirt: 0xf2efe8, pants: 0x1d1d1d, hair: 0x6a5a48, extra: ['tray', 'apron', 'tie'], where: 'lane', side: -1, lane: 8.4, halls: ['B'], speed: 0.5,
    lines: [
      () => 'Tea? Served in a Bauhaus-style infuser, of course. Brass, hemispherical, very serious.',
      () => 'The steam from the fountains keeps the glasshouse at about eighty percent humidity. Lovely for ferns. Terrible for my biscuits.',
      () => 'Café chairs were the first mass-produced furniture. Bentwood — light enough to stack and carry.',
    ] },
  { id: 'lindqvist', name: 'Prof. Lindqvist', role: 'Historian', colour: '#7a7063', skin: 0xf0d6c4, shirt: 0xd9d0bf, pants: 0x5c5248, coat: 0x4a4540, hair: 0xe8e4dc, bald: true, extra: ['glasses', 'book', 'tie'], where: 'lane', side: 1, halls: ['E'], speed: 0.3, lane: 8.4,
    lines: [
      () => 'This last bay is the legacy — what came after 1933. Teachers emigrated and took the Bauhaus with them.',
      () => 'In Ulm, after the war, a new design school picked up the thread. Their students designed radios and record players for Braun.',
      () => '"Less, but better" — a later designer\'s motto, but the Bauhaus would have agreed.',
      () => 'Plastic, fibreglass, foam — the 1960s took the same ideas and made them round and colourful.',
    ] },
  { id: 'patel', name: 'Dr. Patel', role: 'Botanist', colour: '#4f6b3e', skin: 0x8f6448, shirt: 0x4f6b3e, pants: 0x6b6458, hair: 0x1f1a17, longHair: true, extra: ['magnifier', 'backpack'], pack: 0x6d7a64, where: 'still', halls: ['D'], at: [-8.4, -1.5], speed: 0,
    lines: [
      () => 'I study the ferns. They\'re thriving — the same damp that\'s growing moss on your chairs.',
      () => 'Moss needs water and shade. Fungi need warmth and stillness. Put the two together and you get mushrooms on oak.',
      (c) => c.weatherLine('tom'),
      () => 'A Wardian case — a sealed glass box — let Victorians ship plants across oceans. There\'s one in Bay A.',
    ] },
  { id: 'bea', name: 'Bea', role: 'Night cleaner', colour: '#8fb6c4', skin: 0xd9a988, shirt: 0x6d8aa0, pants: 0x3c3a38, hair: 0x2a2018, extra: ['mop', 'headphones'], where: 'lane', side: 1, lane: 8.4, halls: ['A'], speed: 0.35,
    lines: [
      () => 'Dust everywhere. I leave it — the dust is part of the record now.',
      () => 'Leaks again by Bay A. I mop, it drips. Every single day.',
    ] },
  { id: 'zoe', name: 'Zoe', role: 'Visitor', colour: '#d77a9c', skin: 0xf2d3b8, shirt: 0xd77a9c, pants: 0xf2efe8, hair: 0xe0c070, longHair: true, extra: ['phone'], where: 'still', halls: ['E'], at: [1.6, -7], speed: 0,
    lines: [
      () => 'Hold on — getting a selfie with the Ball Chair. The light in here is unreal.',
      () => 'The Living Tower is my favourite. You can literally climb into it.',
    ] },
  { id: 'henrik', name: 'Henrik', role: 'Retired carpenter', colour: '#9a6a40', skin: 0xe8c4a4, shirt: 0x9a6a40, pants: 0x3a3530, hair: 0xb8b2a8, extra: ['apron'], where: 'still', halls: ['A'], at: [4.9, -2.0], speed: 0,
    lines: [
      () => 'Bentwood. You steam the beech until it bends, clamp it in an iron mould, and let it dry for days.',
      () => 'The No. 14 chair: six wooden parts, ten screws, two nuts. Shipped flat in a box. Millions of them.',
      () => 'People think modern means steel. But the Shakers were making plain, honest furniture a century before the Bauhaus.',
      (c) => { const n = c.near(); return n ? `That ${n.name}… ${n.moss > 0.2 ? 'needs drying out, and soon' : 'is holding up well'}. Good wood forgives a lot.` : 'Good wood forgives a lot.'; },
    ] },
  { id: 'amara', name: 'Amara', role: 'Volunteer', colour: '#b8664f', skin: 0x7a4f36, shirt: 0xb8664f, pants: 0x2d3340, hair: 0x111111, extra: ['leaflets', 'lanyard', 'bun'], where: 'lane', side: 1, lane: 4.9, halls: ['D'], speed: 0.5,
    lines: [
      () => 'Leaflet? It explains how to move a piece: select it, "Pick up & move", then Space or pinch to put it down.',
      () => 'Wherever you place things, the layout is saved. The next visitor sees your version of the glasshouse.',
      () => 'You can replace any piece with your own 3D model — upload a .glb from its card.',
      () => 'Overview mode shows the whole glasshouse from above. Click the floor to land anywhere.',
    ] }
];


// ---------- props for the rigged figure (sizes in metres; attached to bones) ----------
function propsFor(sp) {
  const x = sp.extra || []; const out = []; const hairM = S(sp.hair, 0.85);
  const mk = (bone, upright, build) => { const g = new THREE.Group(); build(g); out.push({ bone, upright, g }); };
  const m = (geo, mat, px = 0, py = 0, pz = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(px, py, pz); o.castShadow = true; return o; };
  // hair (smooth caps, no hard primitives on the body)
  if (!sp.bald) mk('Head', false, (g) => {
    const cap = m(new THREE.SphereGeometry(0.105, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55), hairM, 0, 0.115, -0.012); cap.scale.set(1.05, 1.0, 1.12); g.add(cap);
    if (sp.longHair) { const back = m(new THREE.SphereGeometry(0.1, 16, 12), hairM, 0, 0.04, -0.06); back.scale.set(1.05, 1.5, 0.6); g.add(back); }
    if (x.includes('bun')) g.add(m(new THREE.SphereGeometry(0.05, 14, 10), hairM, 0, 0.2, -0.08));
  });
  if (x.includes('strawhat')) mk('Head', false, (g) => { const st = S(0xd8c58c); const brim = m(new THREE.SphereGeometry(0.26, 24, 6, 0, Math.PI * 2, 0, Math.PI * 0.12), st, 0, 0.12, 0); brim.scale.y = 0.35; g.add(brim); g.add(m(new THREE.SphereGeometry(0.11, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), st, 0, 0.16, 0)); });
  if (x.includes('cap')) mk('Head', false, (g) => { const c = S(0x1f2a3a); const top = m(new THREE.SphereGeometry(0.115, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), c, 0, 0.14, 0); top.scale.y = 0.7; g.add(top); const peak = m(new THREE.SphereGeometry(0.09, 16, 6, 0, Math.PI, 0, Math.PI * 0.5), c, 0, 0.145, 0.06); peak.scale.set(1, 0.12, 1); peak.rotation.y = -Math.PI / 2; g.add(peak); });
  if (x.includes('beret')) mk('Head', false, (g) => { const b = m(new THREE.SphereGeometry(0.13, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.4), S(0x8c2f2a), 0.02, 0.15, 0); b.scale.y = 0.55; g.add(b); });
  if (x.includes('glasses')) mk('Head', false, (g) => { for (const s of [-1, 1]) { const r = m(new THREE.TorusGeometry(0.026, 0.004, 8, 20), S(0x1d1d1d, 0.3), s * 0.038, 0.075, 0.1); g.add(r); } });
  if (x.includes('headphones')) mk('Head', false, (g) => { const k = S(0x1d1d1d, 0.4); const band = m(new THREE.TorusGeometry(0.115, 0.01, 8, 24, Math.PI), k, 0, 0.09, 0); band.rotation.y = Math.PI / 2; g.add(band); for (const s of [-1, 1]) { const e = m(new THREE.SphereGeometry(0.042, 14, 10), k, s * 0.11, 0.07, 0); e.scale.x = 0.55; g.add(e); } });
  if (x.includes('scarf')) mk('Neck', false, (g) => { const sc = m(new THREE.TorusGeometry(0.075, 0.03, 10, 20), S(0xb8664f), 0, 0.02, 0); sc.rotation.x = Math.PI / 2; g.add(sc); });
  if (x.includes('backpack')) mk('Spine2', false, (g) => { const b = m(new THREE.SphereGeometry(0.17, 18, 12), S(sp.pack || 0x4f6b3e), 0, -0.05, -0.17); b.scale.set(1, 1.15, 0.55); g.add(b); });
  if (x.includes('tube')) mk('Spine2', false, (g) => { const t = m(new THREE.CapsuleGeometry(0.045, 0.7, 4, 12), S(0x2b2b29, 0.4), 0.05, 0, -0.16); t.rotation.z = 0.5; g.add(t); });
  if (x.includes('apron')) mk('Spine', false, (g) => { const a = m(new THREE.SphereGeometry(0.2, 18, 12, -Math.PI * 0.35, Math.PI * 0.7, Math.PI * 0.25, Math.PI * 0.55), new THREE.MeshStandardMaterial({ color: 0x4f6b3e, roughness: 0.9, side: THREE.DoubleSide }), 0, -0.1, 0.0); a.scale.set(1, 2.2, 1.05); g.add(a); });
  if (x.includes('lanyard')) mk('Spine2', false, (g) => g.add(m(new THREE.BoxGeometry(0.06, 0.085, 0.01), S(0xf6f0e6), 0, 0.02, 0.15)));
  if (x.includes('camera')) mk('Spine2', false, (g) => g.add(m(new THREE.BoxGeometry(0.13, 0.08, 0.06), S(0x1d1d1d, 0.3), 0, 0.0, 0.16)));
  // held in a hand, kept upright in the world
  if (x.includes('umbrella')) mk('RightHand', true, (g) => { g.add(m(new THREE.CapsuleGeometry(0.008, 1.0, 2, 6), S(0x222222), 0, 0.5, 0)); const u = m(new THREE.SphereGeometry(0.42, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.32), new THREE.MeshStandardMaterial({ color: sp.flag || 0xe4b62b, side: THREE.DoubleSide, roughness: 0.6 }), 0, 0.75, 0); g.add(u); });
  if (x.includes('cane')) mk('RightHand', true, (g) => g.add(m(new THREE.CapsuleGeometry(0.012, 0.8, 2, 6), S(0x3a2a1c), 0, -0.4, 0.05)));
  if (x.includes('mop')) mk('RightHand', true, (g) => { g.add(m(new THREE.CapsuleGeometry(0.012, 1.2, 2, 6), S(0x9a7f5a), 0, -0.25, 0.12)); const h = m(new THREE.SphereGeometry(0.13, 14, 8), S(0xd8d4cc), 0, -0.88, 0.12); h.scale.y = 0.4; g.add(h); });
  if (x.includes('balloon')) mk('LeftHand', true, (g) => { g.add(m(new THREE.CapsuleGeometry(0.002, 0.95, 2, 4), S(0xeeeeee), 0, 0.5, 0)); const b = m(new THREE.SphereGeometry(0.16, 20, 14), S(0xd8463a, 0.35), 0, 1.1, 0); b.scale.y = 1.15; g.add(b); });
  if (x.includes('can')) mk('LeftHand', true, (g) => { const c = m(new THREE.CapsuleGeometry(0.075, 0.12, 6, 14), S(0x6f8f6a, 0.4), 0, -0.12, 0.02); g.add(c); const sp2 = m(new THREE.CapsuleGeometry(0.012, 0.2, 4, 8), S(0x6f8f6a, 0.4), 0, -0.06, 0.15); sp2.rotation.x = 1.0; g.add(sp2); });
  for (const [key, col, w, h, d] of [['book', 0x2d4a7a, 0.17, 0.24, 0.035], ['sketchbook', 0xf3ecdc, 0.22, 0.3, 0.015], ['clipboard', 0x8a6a48, 0.2, 0.28, 0.012], ['leaflets', 0xb8664f, 0.15, 0.21, 0.04], ['phone', 0x111111, 0.075, 0.15, 0.01], ['tray', 0xc0c4c8, 0.36, 0.015, 0.36]])
    if (x.includes(key)) mk(key === 'phone' || key === 'tray' ? 'LeftHand' : 'RightHand', true, (g) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), S(col, 0.5)); b.position.set(0, key === 'tray' ? 0.02 : -0.02, 0.08); b.castShadow = true; g.add(b); if (key === 'tray') g.add(m(new THREE.CapsuleGeometry(0.035, 0.04, 4, 12), S(0xf3ecdc), 0, 0.07, 0.08)); });
  if (x.includes('magnifier')) mk('LeftHand', true, (g) => { const r = m(new THREE.TorusGeometry(0.05, 0.008, 8, 20), S(0xc89b55, 0.3), 0, 0.02, 0.1); g.add(r); });
  return out;
}

function makeRigged(asset, sp, clips, ownAnims) {
  const root = new THREE.Group(); const model = SkeletonUtils.clone(asset.scene); root.add(model);
  const tint = new THREE.Color(sp.coat || sp.shirt);
  model.traverse((o) => {
    if (!o.isMesh) return; o.castShadow = true; o.receiveShadow = false; o.frustumCulled = false;
    const mats = [].concat(o.material).map((m0) => { const m = m0.clone(); void tint; if ('metalness' in m) m.metalness = Math.min(m.metalness, 0.1); return m; });
    o.material = Array.isArray(o.material) ? mats : mats[0];
  });
  if (asset.kind === 'avatarsdk') model.traverse((o) => { // one realistic man, many outfits
    if (!o.isMesh) return; const m = o.material;
    if (o.name === 'outfit_top') { m.map = null; m.color.set(sp.coat || sp.shirt); m.roughness = 0.85; m.needsUpdate = true; }
    if (o.name === 'outfit_bottom' && !sp.jeans) { m.map = null; m.color.set(sp.pants); m.roughness = 0.8; m.needsUpdate = true; }
  });
  const h = (sp.scale || 1) * (asset.heightFix || 1);
  root.scale.setScalar(h * (asset.fbx ? 0.01 : 1)); root.updateMatrixWorld(true);
  const bones = {}; model.traverse((o) => { if (o.isBone) bones[bname(o)] = o; });
  const v = new THREE.Vector3();
  const props = propsFor({ ...sp, bald: true }).map((p) => { const bn = bones[p.bone]; if (!bn) return null; bn.add(p.g); bn.getWorldScale(v); p.g.scale.setScalar(h / v.x); return p; }).filter(Boolean);
  const mixer = new THREE.AnimationMixer(model);
  const pickClip = (n) => ownAnims ? asset.animations.find((c) => c.name.toLowerCase() === n) : clips(asset)[n];
  const idle = mixer.clipAction(pickClip('idle')); const walk = mixer.clipAction(pickClip('walk'));
  idle.play(); walk.play(); walk.setEffectiveWeight(0); idle.time = Math.random() * 3; walk.time = Math.random();
  return { root, mixer, idle, walk, agree: null, props, rigged: true, wWalk: 0 };
}

// ---------- people as live point clouds (scan view): sample skinned vertices and follow the animation ----------
const AVG = new Map();
function avgColour(m) {
  const base = (m.color || new THREE.Color(1, 1, 1)).clone(); const img = m.map && m.map.image; if (!img) return base;
  if (AVG.has(img)) return base.multiply(AVG.get(img));
  let c = new THREE.Color(0.8, 0.8, 0.8); try { const cv = document.createElement('canvas'); cv.width = cv.height = 8; const g = cv.getContext('2d'); g.drawImage(img, 0, 0, 8, 8); const d = g.getImageData(0, 0, 8, 8).data; let r = 0, gg = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; } c = new THREE.Color(r / 64 / 255, gg / 64 / 255, b / 64 / 255).convertSRGBToLinear(); } catch { /* tainted or not ready */ }
  AVG.set(img, c); return base.multiply(c);
}
// soft Bauhaus palette; each person wears three of these on head / body / legs, with white sparkle
const SOFT = [0xe58f7e, 0xeac46c, 0xf3ede2, 0x93b3dc, 0xa3c9a6, 0xbca9dc, 0xf0a96b, 0x7fc6c0];
const CLOUD_MAT = new THREE.ShaderMaterial({
  uniforms: { uSize: PSH.uSize },
  vertexShader: `uniform float uSize; attribute vec3 color; attribute float aR; varying vec3 vC;
    void main() { vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv;
      gl_PointSize = max(2.2, uSize * 2.0 * (0.7 + aR * 0.6) / max(0.2, -mv.z)); }`,
  fragmentShader: `varying vec3 vC; void main() { vec2 c = gl_PointCoord - 0.5; float d = length(c); if (d > 0.5) discard; gl_FragColor = vec4(vC * (1.05 - d * 0.5), 1.0);
    #include <colorspace_fragment>
  }`,
});
function makeCloud(fig, sp, count = 4800) {
  const meshes = []; fig.root.traverse((o) => { if (o.isSkinnedMesh && o.geometry.attributes.position.count > 50) meshes.push(o); });
  if (!meshes.length) return null;
  fig.root.updateMatrixWorld(true);
  let hs = 2166136261; for (const ch of sp.id) { hs ^= ch.charCodeAt(0); hs = Math.imul(hs, 16777619); } hs >>>= 0;
  const k0 = hs % SOFT.length, k1 = (k0 + 1 + ((hs >>> 4) % (SOFT.length - 2))) % SOFT.length; let k2 = (k1 + 1 + ((hs >>> 9) % (SOFT.length - 2))) % SOFT.length; if (k2 === k0) k2 = (k2 + 1) % SOFT.length;
  const pal = [k0, k1, k2].map((k) => new THREE.Color(SOFT[k]).convertSRGBToLinear()); // three different soft colours per person
  const white = new THREE.Color(0xfff8ee).convertSRGBToLinear();
  const total = meshes.reduce((t, m) => t + m.geometry.attributes.position.count, 0); const picks = [];
  for (const m of meshes) { const n = Math.max(40, Math.round(count * m.geometry.attributes.position.count / total)); for (let i = 0; i < n; i++) picks.push({ m, i: Math.floor(Math.random() * m.geometry.attributes.position.count) }); }
  const baseY = fig.root.getWorldPosition(new THREE.Vector3()).y; const H = 1.75 * (sp.scale || 1);
  const pos = new Float32Array(picks.length * 3), col = new Float32Array(picks.length * 3), rr = new Float32Array(picks.length); const c = new THREE.Color();
  picks.forEach((p, k) => {
    p.m.getVertexPosition(p.i, _v); _v.applyMatrix4(p.m.matrixWorld); const t = (_v.y - baseY) / H; // 0 feet … 1 head
    const band = t > 0.82 ? 0 : t > 0.5 ? 1 : 2; c.copy(pal[band]);
    if (Math.random() < 0.14) c.copy(white); c.multiplyScalar(0.85 + Math.random() * 0.25);
    col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b; rr[k] = Math.random();
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aR', new THREE.BufferAttribute(rr, 1));
  const pts = new THREE.Points(g, CLOUD_MAT); pts.frustumCulled = false; pts.visible = false;
  return { pts, picks };
}
const _v = new THREE.Vector3();
function updateCloud(cloud) { const a = cloud.pts.geometry.attributes.position; cloud.picks.forEach((p, k) => { p.m.getVertexPosition(p.i, _v); _v.applyMatrix4(p.m.matrixWorld); a.setXYZ(k, _v.x, _v.y, _v.z); }); a.needsUpdate = true; }

export class People {
  constructor(museum) {
    this.M = museum; this.list = []; this.group = new THREE.Group(); museum.scene.add(this.group); this.talking = null;
    const hr = museum.hallRange; const halls = Object.keys(hr);
    const hitGeo = new THREE.BoxGeometry(0.6, 1.8, 0.5); hitGeo.translate(0, 0.9, 0); const hitMat = new THREE.MeshBasicMaterial({ visible: false });
    for (const sp of CAST) {
      const holder = new THREE.Group(); this.group.add(holder);
      const hit = new THREE.Mesh(hitGeo, hitMat); hit.userData.npc = sp.id; hit.scale.setScalar(sp.scale || 1); holder.add(hit);
      const pick = (h) => hr[h] || hr[halls[0]];
      let path = museum.npcPath ? museum.npcPath(sp) : null; let look = null; // the venue gives each person a route, or a spot and something to look at
      if (path && !Array.isArray(path)) { look = path.look; path = path.path; }
      if (path) { /* venue route */ } else if (sp.where === 'entrance') path = [[1.3, -5.6], [-1.3, -6.6], [1.5, -7.6]];
      else if (sp.where === 'still') { const r = pick(sp.halls[0]); const [ax, az] = sp.at || [-4.9, 2.2]; path = [[ax, (r.z0 + r.z1) / 2 + az]]; }
      else if (sp.where === 'aisle') { const r = pick(sp.halls[0]); const zc = (r.z0 + r.z1) / 2; path = [[1.4, r.z0 - 2.5], [1.4, zc + 3.4], [-1.4, zc + 3.4], [-1.4, r.z0 - 2.5]]; /* front half only: clear of benches and the pond */ }
      else { const r0 = pick(sp.halls[0]), r1 = pick(sp.halls[sp.halls.length - 1]); const x = (sp.lane || 4.9) * sp.side; path = [[x, r0.z0 - 2.5], [x + 0.25, (r0.z0 + r1.z1) / 2], [x, r1.z1 + 2.5]]; }
      const P = path.map(([x, z]) => V(x, 0, z));
      let h0 = 0; for (const ch of String(sp.id)) h0 = (h0 * 31 + ch.charCodeAt(0)) >>> 0; const k0 = P.length > 2 ? h0 % P.length : 0; // people start spread along their route
      holder.position.copy(P[k0]); const nx = P[k0 + 1] || P[k0 - 1]; if (nx) holder.lookAt(nx.x, 0, nx.z); if (look) holder.lookAt(look[0], 0, look[1]); // standing and looking at a piece or at the water
      this.list.push({ sp, root: holder, fig: null, path: P, i: k0, dir: 1, wait: Math.random() * 3, t: Math.random() * 10, line: 0, balloon: (sp.extra || []).includes('balloon') });
    }
    // dress everyone as a realistic person; men need models in people/ — without them they stay hidden
    loadAssets().then((A) => {
      A.michelle.heightFix = 1.05; let mi = 0, wi = 0;
      for (const n of this.list) {
        const kind = BODY[n.sp.id] || 'f';
        let fig = null;
        if (kind === 'soldier') fig = makeRigged(A.soldier, n.sp, A.clips, true);
        else if (kind === 'f') { fig = makeRigged(A.women.length ? A.women[wi % A.women.length] : A.michelle, n.sp, A.clips, false); wi++; }
        else if (A.men.length) { fig = makeRigged(A.men[mi % A.men.length], n.sp, A.clips, false); mi++; }
        if (fig) { n.fig = fig; n.root.add(fig.root); n.cloud = makeCloud(fig, n.sp); if (n.cloud) museum.scene.add(n.cloud.pts); } else { n.missing = true; n.root.visible = false; }
      }
      this.missing = this.list.filter((n) => n.missing).map((n) => n.sp.name);
    })
      .catch((e) => { console.warn('Xbot failed, using simple figures', e); for (const n of this.list) { const p = makePerson(n.sp); p.root.scale.setScalar(n.sp.scale || 1); n.fig = { ...p, simple: true }; n.root.add(p.root); } });
  }
  meshes() { return this.list.filter((n) => !n.missing).map((n) => n.root.children[0]); }
  pick(raycaster) { const h = raycaster.intersectObjects(this.meshes(), false)[0]; return h ? this.list.find((n) => n.sp.id === h.object.userData.npc) : null; }
  nod() {}
  update(dt, camPos, hidden) {
    this.group.visible = !hidden; const q = new THREE.Quaternion(), qr = new THREE.Quaternion(); this._fr = (this._fr || 0) + 1;
    for (const n of this.list) {
      n.t += dt; const r = n.root; let moving = false;
      if (this.talking === n) {
        const want = Math.atan2(camPos.x - r.position.x, camPos.z - r.position.z); r.rotation.y += Math.atan2(Math.sin(want - r.rotation.y), Math.cos(want - r.rotation.y)) * Math.min(1, dt * 5);
      } else if (n.path.length > 1 && n.sp.speed > 0) {
        if (n.wait > 0) n.wait -= dt;
        else {
          const tgt = n.path[n.i]; const d = V(tgt.x - r.position.x, 0, tgt.z - r.position.z); const L = d.length();
          if (L < 0.15) { n.i += n.dir; if (n.i >= n.path.length || n.i < 0) { n.dir *= -1; n.i += 2 * n.dir; } n.wait = 1.5 + Math.random() * 4; }
          else { const step = Math.min(L, n.sp.speed * dt); r.position.addScaledVector(d.normalize(), step); const want = Math.atan2(d.x, d.z); r.rotation.y += Math.atan2(Math.sin(want - r.rotation.y), Math.cos(want - r.rotation.y)) * Math.min(1, dt * 4); moving = true; }
        }
      }
      const f = n.fig; if (!f) continue;
      const near = n.root.position.distanceTo(camPos) < 60;
      if (n.cloud) n.cloud.pts.visible = hidden && near && !n.missing;
      if (hidden && !near) continue;
      if (f.rigged) {
        f.wWalk += ((moving ? 1 : 0) - f.wWalk) * Math.min(1, dt * 6); f.walk.setEffectiveWeight(f.wWalk); f.idle.setEffectiveWeight(1 - f.wWalk);
        f.walk.timeScale = Math.max(0.5, n.sp.speed / 1.05) / (n.sp.scale || 1);
        f.mixer.update(dt);
        r.updateMatrixWorld(true); r.getWorldQuaternion(qr);
        for (const p of f.props) if (p.upright) { p.g.parent.getWorldQuaternion(q); p.g.quaternion.copy(q.invert().multiply(qr)); }
        if (hidden && n.cloud && (this._fr + (n._ix ??= this.list.indexOf(n))) % 2 === 0) updateCloud(n.cloud); // staggered: half the people per frame
      } else { // simple fallback figures
        const sw = moving ? Math.sin(n.t * (5 + n.sp.speed * 4)) * 0.45 : 0;
        f.legs[0].rotation.x = sw; f.legs[1].rotation.x = -sw;
        if (!n.sp.extra?.includes('clipboard')) f.arms[0].rotation.x = -sw * 0.7;
        if (!n.sp.extra?.includes('sketchbook')) f.arms[1].rotation.x = sw * 0.7;
        f.body.position.y = moving ? Math.abs(Math.cos(n.t * (5 + n.sp.speed * 4))) * 0.025 : Math.sin(n.t * 1.6) * 0.006;
      }
    }
  }
}
