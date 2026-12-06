// Photos of the real pieces (Wikimedia Commons / Wikipedia, free licences, matched by name and checked by eye).
// When a piece is selected: a framed photo of the original floats beside it in the garden, and a small one sits in the card,
// each with the photographer and licence. Pieces without a reliable photo show none.
import * as THREE from 'three';

// through the local server the photo is downloaded once and kept in data/photo_cache (works offline, no hotlink blocks)
const FRAME_OFF = true;
const viaCache = (u) => `api/img?u=${encodeURIComponent(u)}`;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export class PiecePhotos {
  constructor({ M, byId }) {
    this.M = M; this.byId = byId; this.data = {}; this.id = null; this.k = 0; this.tex = new Map();
    fetch('data/photos.json').then((r) => r.json()).then((j) => { const all = j.photos || {}; /* showNonFree: false hides every photo that is not under a free licence (for publishing the site) */ this.data = j.showNonFree === false ? Object.fromEntries(Object.entries(all).filter(([, p]) => p.free !== false)) : all; this.id = null; }).catch(() => {});
    // the card: a small photo under the facts
    const meta = document.querySelector('#cMeta'); this.fig = document.createElement('figure'); this.fig.id = 'cPhoto'; this.fig.hidden = true; meta?.after(this.fig);
    // the garden: a frame that turns to face you
    const g = this.g = new THREE.Group(); g.visible = false;
    this.mat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
    this.plane = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat); g.add(this.plane);
    this.back = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x2c2620, transparent: true, opacity: 0, depthWrite: false })); this.back.position.z = -0.01; g.add(this.back);
    M.scene.add(g);
    const loop = () => { this.tick(); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  }
  credit(p) { return p.free === false ? `photo: ${esc(p.source || 'web')} · used for study` : `photo ${p.artist ? esc(p.artist) + ' · ' : ''}${esc(p.license || 'free licence')} · Wikimedia Commons`; }
  // the photo with a caption strip, drawn once per piece (Commons serves images with CORS)
  texture(id, p) {
    if (this.tex.has(id)) return this.tex.get(id);
    const pr = new Promise((res) => { const img = new Image(); img.crossOrigin = 'anonymous'; img.onload = () => {
      const w = 512, h = Math.round((img.height / img.width) * w), cap = 46, c = document.createElement('canvas'); c.width = w; c.height = h + cap; const x = c.getContext('2d');
      x.drawImage(img, 0, 0, w, h); x.fillStyle = '#f3eee4'; x.fillRect(0, h, w, cap); x.fillStyle = '#b8664f'; x.font = '600 15px IBM Plex Mono, monospace'; x.fillText('THE REAL PIECE', 12, h + 19);
      x.fillStyle = '#5d5246'; x.font = '12px IBM Plex Mono, monospace'; x.fillText((p.free === false ? `photo: ${p.source || 'web'} · used for study` : `${p.artist ? p.artist.slice(0, 30) + ' · ' : ''}${p.license} · Wikimedia Commons`).slice(0, 66), 12, h + 37);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; res({ t, aspect: (h + cap) / w }); };
      img.onerror = () => { if (img.dataset.direct) return res(null); img.dataset.direct = 1; img.src = p.thumb; }; img.src = viaCache(p.thumb); });
    this.tex.set(id, pr); return pr;
  }
  async show(id) {
    const p = id && this.data[id];
    if (!p) { this.fig.hidden = true; this.want = 0; return; }
    this.fig.hidden = false;
    this.fig.innerHTML = `<a href="${esc(p.page)}" target="_blank" rel="noopener"><img src="${esc(viaCache(p.thumb))}" onerror="if(!this.dataset.d){this.dataset.d=1;this.src='${esc(p.thumb)}'}" alt="The real ${esc(this.byId.get(id)?.name)}"></a><figcaption>The real piece · ${this.credit(p)}</figcaption>`;
    if (FRAME_OFF) { this.want = 0; return; } // the floating photo frame in the garden is switched off; the photo stays in the card
    const r = await this.texture(id, p); if (this.id !== id || !r) return;
    this.mat.map = r.t; this.mat.needsUpdate = true; const W = 0.8; this.plane.scale.set(W, W * r.aspect, 1); this.back.scale.set(W + 0.06, W * r.aspect + 0.06, 1); this.want = 1;
  }
  tick() {
    const M = this.M, sel = M.selected?.userData.item.id || null;
    if (sel !== this.id) { this.id = sel; this.k = 0; this.want = 0; this.show(sel); }
    this.k += ((this.want || 0) - this.k) * 0.08; this.mat.opacity = this.k; this.back.material.opacity = this.k * 0.9; this.g.visible = this.k > 0.01;
    if (!this.g.visible || !sel) return;
    const ex = M.exhibits.get(sel); if (!ex) return;
    // beside the piece, on your right as you face it; turns about its vertical axis to face the camera
    const cam = M.camera.position, dx = cam.x - ex.position.x, dz = cam.z - ex.position.z, d = Math.hypot(dx, dz) || 1, rx = -dz / d, rz = dx / d, off = (ex.userData.radius || 0.8) + 0.9;
    if (this.boxFor !== sel) { this.boxFor = sel; this.top = new THREE.Box3().setFromObject(ex).max.y; }
    const side = Math.min(off, (ex.userData.radius || 0.8) + 0.55); /* to its right as you face it, standing low: the card covers the top of the screen and the list the left */
    this.g.position.set(ex.position.x - rx * side, ex.position.y + 0.3 + this.plane.scale.y / 2, ex.position.z - rz * side);
    this.g.rotation.set(0, Math.atan2(cam.x - this.g.position.x, cam.z - this.g.position.z), 0);
  }
}
