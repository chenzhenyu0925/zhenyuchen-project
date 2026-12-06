// Weather plaques: a small Scarpa-style lectern in front of the pieces nearest to you.
// Dark bronze when you are far away; as you come within a few metres it lights up like a sheet of e-paper and shows,
// for that piece, the weather it has had since June, what it did, and what today is adding. Click it for the full panel.
import * as THREE from 'three';
import { AGING_KEYS, AGING_LABEL } from './aging.js';

const N = 7, NEAR = 5.5, W = 512, H = 384;
export class WeatherPlaques {
  constructor(o) {
    Object.assign(this, o); this.pool = []; this.cache = new Map(); this.ray = new THREE.Raycaster();
    const conc = new THREE.MeshStandardMaterial({ color: 0x9d9a93, roughness: 0.85 }), bronze = new THREE.MeshStandardMaterial({ color: 0x5a4630, metalness: 0.85, roughness: 0.4 });
    const post = new THREE.BoxGeometry(0.16, 0.78, 0.12); post.translate(0, 0.39, 0); const foot = new THREE.BoxGeometry(0.3, 0.05, 0.22); foot.translate(0, 0.025, 0);
    for (let i = 0; i < N; i++) {
      const g = new THREE.Group(); g.add(new THREE.Mesh(post, conc), new THREE.Mesh(foot, conc));
      const head = new THREE.Group(); head.position.set(0, 0.82, 0.02); head.rotation.x = -0.62; g.add(head); // the reading face, tilted towards you
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.51, 0.03), bronze); frame.position.z = -0.016; head.add(frame);
      const cv = document.createElement('canvas'); cv.width = W * 2; cv.height = H * 2; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
      const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, toneMapped: false });
      const face = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.465), mat); face.position.z = 0.001; face.userData.plaque = i; head.add(face);
      g.visible = false; this.M.scene.add(g); this.pool.push({ g, face, mat, tex, cv, id: null, k: 0 });
    }
    setInterval(() => this.update(), 250); this.tick();
    const el = this.M.renderer.domElement; let down = null;
    el.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
    el.addEventListener('pointerup', (e) => { if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return; const p = this.pick(e.clientX, e.clientY); if (p) { e.stopImmediatePropagation(); this.trace.open(p); } }, true);
  }
  pick(x, y) { this.ray.setFromCamera(this.M.ndc(x, y), this.M.camera); const faces = this.pool.filter((p) => p.g.visible && p.k > 0.3).map((p) => p.face); const h = this.ray.intersectObjects(faces, false)[0]; return h ? this.pool[h.object.userData.plaque].id : null; }
  update() {
    const M = this.M, c = M.camera.position; if (M.overview) { this.pool.forEach((p) => (p.want = null)); return; }
    const near = []; for (const [id, ex] of M.exhibits) { if (ex === M.held || !ex.visible) continue; const d = Math.hypot(ex.position.x - c.x, ex.position.z - c.z); if (d < NEAR + 3) near.push([d, id, ex]); }
    near.sort((a, b) => a[0] - b[0]); const want = near.slice(0, N);
    const keep = new Set(want.map((w) => w[1]));
    for (const p of this.pool) if (p.id && !keep.has(p.id)) { p.want = null; }
    for (const [d, id, ex] of want) { let p = this.pool.find((q) => q.id === id) || this.pool.find((q) => !q.id || (q.want === null && q.k < 0.05)); if (!p) continue;
      if (p.id !== id) { p.id = id; this.place(p, ex); this.draw(p, id); } p.want = d < NEAR ? 1 : 0.25; p.dist = d; }
  }
  place(p, ex) { // in front of the plinth, a little to one side so it never hides the piece
    const r = ex.rotation.y, reach = (ex.userData.radius || 0.8) + 0.95, side = 0.75, fx = Math.sin(r), fz = Math.cos(r), sx = Math.cos(r), sz = -Math.sin(r);
    p.g.position.set(ex.position.x + fx * reach + sx * side, ex.position.y, ex.position.z + fz * reach + sz * side); p.g.rotation.y = r; p.g.visible = true;
  }
  draw(p, id) {
    const it = this.byId.get(id), S = this.trace.summary(id), g = p.cv.getContext('2d'), D = S.H.days; g.setTransform(2, 0, 0, 2, 0, 0); // drawn at twice the resolution so it stays sharp
    g.fillStyle = '#f3eee4'; g.fillRect(0, 0, W, H); g.fillStyle = '#b8664f'; g.font = '600 13px IBM Plex Mono, monospace'; g.fillText(`${it.id} · BAY ${it.hall} · WEATHER → CHANGE`, 22, 30);
    g.fillStyle = '#2c2620'; g.font = 'italic 34px Instrument Serif, Georgia, serif'; g.fillText(it.name.length > 28 ? it.name.slice(0, 27) + '…' : it.name, 22, 64);
    g.fillStyle = '#7a6e5e'; g.font = '500 15px IBM Plex Mono, monospace'; g.fillText(`${it.designer}`.slice(0, 40) + ` · ${it.year}`, 22, 86);
    const T = S.H.tot, e = S.e; const spot = e.wet > 0.55 ? 'by the water' : e.wet < 0.25 ? 'sheltered' : 'open ground';
    g.fillStyle = '#3a3028'; g.font = '500 15px IBM Plex Mono, monospace'; g.fillText(`Since June · ${Math.round(T.rain)} mm rain · ${Math.round(T.sun)} h sun`, 22, 114);
    g.fillText(`${spot} · ${S.K.map(([k]) => S.KIND_EN[k]).slice(0, 2).join(' + ') || '—'}`, 22, 132);
    // mini timeline: rain underneath, the changes it can show above
    const x0 = 22, x1 = W - 22, top = 148, mid = 238, bot = 268, x = (i) => x0 + (i / Math.max(1, D.length - 1)) * (x1 - x0), mr = Math.max(10, ...D.map((d) => d.rain));
    g.fillStyle = 'rgba(79,127,166,.5)'; D.forEach((d, i) => { const h = (d.rain / mr) * (bot - mid - 4); g.fillRect(x(i) - 0.8, bot - h, 1.6, h); });
    g.strokeStyle = 'rgba(60,50,40,.15)'; g.beginPath(); g.moveTo(x0, mid); g.lineTo(x1, mid); g.stroke();
    const shown = AGING_KEYS.map((k) => [k, Math.min(1, (S.now[k] || 0) * S.vis(k))]).sort((a, b) => b[1] - a[1]);
    for (const [k] of shown.slice(0, 3)) { if (S.vis(k) < 0.02) continue; g.strokeStyle = this.BARC[k]; g.lineWidth = 2.5; g.beginPath(); D.forEach((d, i) => { const y = mid - 4 - Math.min(1, d.st[k] * S.vis(k)) * (mid - top - 8); i ? g.lineTo(x(i), y) : g.moveTo(x(i), y); }); g.stroke(); }
    g.fillStyle = '#8a7d6c'; g.font = '11px IBM Plex Mono, monospace'; g.fillText('Jun', x0, bot + 14); g.fillText('today', x1 - 36, bot + 14);
    // the strongest changes as bars
    const Src = window.__sources?.(id); // London solid, visitors' hands striped
    let y = 300; for (const [k, v] of shown.slice(0, 2)) { if (v < 0.01) continue; g.fillStyle = '#3a3028'; g.font = '500 15px IBM Plex Mono, monospace'; g.fillText(AGING_LABEL[k], 22, y); g.fillStyle = '#e6dccb'; g.fillRect(170, y - 10, 270, 9);
      const s = Src?.keys[k], lv = s && s.total > 0 ? v * Math.min(1, s.london / s.total) : v; g.fillStyle = this.BARC[k]; g.fillRect(170, y - 10, 270 * lv, 9);
      if (v > lv) { g.save(); g.beginPath(); g.rect(170 + 270 * lv, y - 10, 270 * (v - lv), 9); g.clip(); g.strokeStyle = this.BARC[k]; g.lineWidth = 2; for (let xx = 170 + 270 * lv - 12; xx < 170 + 270 * v + 12; xx += 5) { g.beginPath(); g.moveTo(xx, y + 1); g.lineTo(xx + 10, y - 11); g.stroke(); } g.restore(); }
      g.fillStyle = '#3a3028'; g.fillText(`${Math.round(v * 100)}%`, 450, y); y += 22; }
    if (Src) { const hk = AGING_KEYS.filter((k) => Math.abs(Src.keys[k].hand) > 0.005).sort((a, b) => Math.abs(Src.keys[b].hand) - Math.abs(Src.keys[a].hand))[0];
      const parts = ['■ London'].concat(hk ? [`▨ hands ${AGING_LABEL[hk].toLowerCase()} ${Src.keys[hk].hand >= 0 ? '+' : '−'}${Math.round(Math.abs(Src.keys[hk].hand) * 100)}%`] : []).concat(Src.anyFace ? [`✿ faces grew ${Math.round(Src.growth * 100)}%`] : []);
      g.fillStyle = '#7a6e5e'; g.font = '12px IBM Plex Mono, monospace'; g.fillText(parts.join(' · '), 22, Math.min(y + 2, H - 34)); }
    if (S.today && S.td) { const tk = AGING_KEYS.map((k) => [k, S.today[k] * S.vis(k)]).sort((a, b) => b[1] - a[1])[0];
      g.fillStyle = '#b8664f'; g.font = '12px IBM Plex Mono, monospace'; g.fillText(`Today ${S.td.rainMM.toFixed(1)} mm · ${S.td.sunH.toFixed(1)} h sun → ${tk && tk[1] > 1e-5 ? `${AGING_LABEL[tk[0]]} +${(tk[1] * 100).toFixed(2)}%` : 'no change'}`, 22, H - 18); }
    g.fillStyle = '#8a7d6c'; g.font = '10px IBM Plex Mono, monospace'; g.fillText('click for the full story', W - 160, 30);
    p.tex.needsUpdate = true;
  }
  tick() { // fade in and out smoothly
    const step = () => { for (const p of this.pool) { const t = p.want == null ? 0 : p.want; p.k += (t - p.k) * 0.12; p.mat.opacity = Math.min(1, p.k * 1.05); if (p.want == null && p.k < 0.02) { p.g.visible = false; p.id = null; } } requestAnimationFrame(step); }; requestAnimationFrame(step);
  }
}
