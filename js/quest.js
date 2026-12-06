// Scan Expedition: a five-level exploration game inside scan view.
// Each level is one bay with three pieces to find and laser-scan. Ask a (point-cloud) person for directions:
// they tell you where the piece is and a beacon, a trail of floor arrows and an edge-of-screen compass appear.
import * as THREE from 'three';

export const LEVELS = [
  { bay: 'A', title: 'Prelude', intro: 'Bentwood, Shakers and the Arts & Crafts — where modern furniture began.', targets: ['M001', 'M302', 'M033'] },
  { bay: 'B', title: 'Bauhaus Weimar', intro: 'The school opens in 1919: workshops for wood, metal, weaving and stage.', targets: ['M310', 'M050', 'M311'] },
  { bay: 'C', title: 'Dessau & Berlin', intro: 'Steel tubes, glass walls and the machine age.', targets: ['M074', 'M094', 'M313'] },
  { bay: 'D', title: 'Contemporaries', intro: 'Bent plywood, streamlining and the pieces that answered the Bauhaus.', targets: ['M135', 'M322', 'M326'] },
  { bay: 'E', title: 'Legacy', intro: 'After 1933: plastic, foam and fibreglass carry the ideas on.', targets: ['M235', 'M336', 'M335'] },
];
const KEY = 'gh-expedition-v1';
const CYAN = 0x7fe9ff;

export class Expedition {
  constructor(museum, collection) {
    this.M = museum; this.items = new Map(collection.map((i) => [i.id, i]));
    this.state = { level: 0, done: {}, revealed: {}, finished: false };
    try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && typeof s.level === 'number') this.state = { ...this.state, ...s }; } catch { /* storage unavailable */ }
    this.active = false; this.showGuide = true;
    // beacon: a tall column of glowing points + a pulsing ring on the floor
    const N = 500, pos = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const a = Math.random() * 6.28, r = Math.random() * 0.25; pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = Math.random() * 7; pos[i * 3 + 2] = Math.sin(a) * r; }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.beacon = new THREE.Group();
    this.beaconPts = new THREE.Points(bg, new THREE.PointsMaterial({ color: CYAN, size: 0.05, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.05, 48), new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.03; this.beacon.add(this.beaconPts, this.ring); this.beacon.visible = false; museum.scene.add(this.beacon);
    // floor arrows (chevrons) that flow toward the target
    const chev = new THREE.Shape(); chev.moveTo(-0.28, -0.1); chev.lineTo(0, 0.18); chev.lineTo(0.28, -0.1); chev.lineTo(0.28, -0.24); chev.lineTo(0, 0.04); chev.lineTo(-0.28, -0.24); chev.closePath();
    const cg = new THREE.ShapeGeometry(chev); cg.rotateX(-Math.PI / 2);
    this.arrowMat = new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.arrows = []; for (let i = 0; i < 14; i++) { const a = new THREE.Mesh(cg, this.arrowMat.clone()); a.visible = false; museum.scene.add(a); this.arrows.push(a); }
    this.t = 0;
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.state)); } catch { /* ignore */ } }
  get level() { return LEVELS[Math.min(this.state.level, LEVELS.length - 1)]; }
  current() { if (this.state.finished) return null; return this.level.targets.find((id) => !this.state.done[id]) || null; }
  item(id) { return this.items.get(id); }
  reset() { this.state = { level: 0, done: {}, revealed: {}, finished: false }; this.save(); }
  // a person explains where the current target is (relative to where they stand)
  directions(person) {
    const id = this.current(); if (!id) return null; const it = this.item(id); const ex = this.M.exhibits.get(id); if (!ex) return null;
    const from = person ? person.root.position : this.M.camera.position; const d = ex.position.clone().sub(from); d.y = 0; const dist = Math.round(d.length());
    const ahead = d.z < 0 ? 'further along the nave' : 'back towards the entrance'; const side = ex.position.x < -1 ? 'on the left side' : ex.position.x > 1 ? 'on the right side' : 'in the middle';
    this.state.revealed[id] = true; this.save();
    return `The ${it.name}? Bay ${it.hall}, ${ahead}, ${side} — about ${dist} metres from here. I've marked it for you: follow the arrows.`;
  }
  // called when a scan finishes; returns a message if it completed something
  scanned(id) {
    const lv = this.level; if (!lv.targets.includes(id) || this.state.done[id]) return null;
    this.state.done[id] = true; let msg = `Target scanned: ${this.item(id).name}.`;
    if (lv.targets.every((t) => this.state.done[t])) {
      if (this.state.level >= LEVELS.length - 1) { this.state.finished = true; msg = 'Expedition complete! Every bay has been scanned. Try "Export scan → Blender".'; }
      else { this.state.level++; msg = `Level complete! Next: Bay ${this.level.bay} · ${this.level.title}. Ask someone for directions.`; }
    }
    this.save(); return msg;
  }
  update(dt, scanOn) {
    this.t += dt; const id = this.current(); const show = this.active && scanOn && this.showGuide && id && this.state.revealed[id];
    const ex = id && this.M.exhibits.get(id);
    this.beacon.visible = !!(show && ex);
    for (const a of this.arrows) a.visible = false;
    if (!show || !ex) return null;
    this.beacon.position.set(ex.position.x, 0, ex.position.z); const s = 1 + 0.15 * Math.sin(this.t * 3); this.ring.scale.set(s, s, s); this.beaconPts.rotation.y += dt * 0.6;
    // arrow trail from the visitor's feet toward the target (straight line on the floor)
    const cam = this.M.camera.position; const from = new THREE.Vector3(cam.x, 0.04, cam.z); const to = new THREE.Vector3(ex.position.x, 0.04, ex.position.z);
    const dir = to.clone().sub(from); const L = dir.length(); dir.normalize(); const yaw = Math.atan2(dir.x, dir.z);
    const spacing = 1.4, phase = (this.t * 1.2) % 1;
    for (let i = 0; i < this.arrows.length; i++) {
      const dd = 1.6 + (i + phase) * spacing; if (dd > L - 1.2) break; const a = this.arrows[i];
      a.position.copy(from).addScaledVector(dir, dd); a.rotation.set(0, yaw + Math.PI, 0); a.visible = true;
      a.material.opacity = 0.85 * Math.min(1, (L - 1.2 - dd) / 2) * (i === 0 ? phase : 1);
    }
    return { ex, dist: L };
  }
}
