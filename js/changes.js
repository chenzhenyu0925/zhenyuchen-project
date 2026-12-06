// Part 3 · Examples of changed elements
// An archive wall of the pieces the weather has changed: a live picture of each piece as it looks now,
// what changed (rust, moss, mould…), how much weather it took, and where in the garden it stands.
// The clearest example of every kind of change is shown first; then every changed piece, sortable and filterable.
import * as THREE from 'three';
import { DataUtils } from 'three';

const TH = 0.15; // below this a change is too faint to count
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const ZH = { moss: '青苔', fungus: '菌类', rust: '锈蚀', mould: '霉斑', fade: '褪色', crack: '开裂', yellow: '泛黄' };

export class ChangeArchive {
  constructor(o) {
    Object.assign(this, o); this.cache = new Map(); this.queue = []; this.filter = 'all'; this.bay = 'all'; this.sort = 'most';
    this.size = 240; this.rt = null; this.buildDom();
    setInterval(() => this.updateCount(), 8000); setTimeout(() => this.updateCount(), 3000);
  }
  // ---------- data ----------
  rows() {
    return this.collection.map((it) => { const st = this.M.stateOf(it.id) || {}; const ks = this.AGING_KEYS.map((k) => [k, st[k] || 0]).sort((a, b) => b[1] - a[1]);
      return { it, st, worst: ks[0][1], top: ks.filter(([, v]) => v >= TH), sum: ks.reduce((s, [, v]) => s + v, 0), t: this.getTotals()?.[it.id] || null, e: this.M.exposureOf(it.id) || {} }; });
  }
  updateCount() { const n = this.rows().filter((r) => r.worst >= TH).length; const b = document.querySelector('#chgN'); if (b) b.textContent = n; }
  // ---------- DOM ----------
  buildDom() {
    const btn = document.createElement('button'); btn.id = 'bChg'; btn.title = 'Part 3 · examples of changed elements'; btn.innerHTML = 'Changed <b id="chgN">0</b>';
    const ref = document.querySelector('#bArch'); if (ref) ref.after(btn); else document.body.appendChild(btn);
    const s = this.el = document.createElement('section'); s.id = 'changes'; s.hidden = true;
    s.innerHTML = `<header><div><div class="k">PART 3 · EXAMPLES OF CHANGED ELEMENTS · 变化档案</div><h3>What the weather has done to the collection</h3></div>
      <div class="tools"><select id="chBay"><option value="all">All bays</option>${Object.keys(this.HALLS).map((h) => `<option value="${h}">Bay ${h} · ${esc(this.HALLS[h].title)}</option>`).join('')}</select>
      <select id="chSort"><option value="most">Most changed</option><option value="rain">Most rain</option><option value="bay">By bay</option><option value="id">By number</option></select><button class="x" id="chClose">×</button></div></header>
      <div id="chStats"></div><div id="chKinds"></div>
      <h4>The clearest example of each change <span>每种变化最典型的一件</span></h4><div id="chEx" class="grid ex"></div>
      <h4 id="chAllH"></h4><div id="chGrid" class="grid"></div>`;
    document.body.appendChild(s);
    btn.onclick = () => this.show(s.hidden); s.querySelector('#chClose').onclick = () => this.show(false);
    s.querySelector('#chBay').onchange = (e) => { this.bay = e.target.value; this.render(); };
    s.querySelector('#chSort').onchange = (e) => { this.sort = e.target.value; this.render(); };
    s.addEventListener('click', (e) => { const k = e.target.closest('[data-kind]'); if (k) { this.filter = k.dataset.kind; this.render(); return; }
      const b = e.target.closest('button[data-a]'); const card = e.target.closest('[data-id]'); if (!b || !card) return; const id = card.dataset.id;
      if (b.dataset.a === 'go') { this.show(false); this.M.flyTo(id); } else if (b.dataset.a === 'st') { this.show(false); this.openStates(id); } });
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && !s.hidden) this.show(false); });
    this.io = new IntersectionObserver((ents) => { for (const en of ents) if (en.isIntersecting) { this.io.unobserve(en.target); this.queue.push(en.target); } this.pump(); }, { root: s, rootMargin: '200px' });
  }
  show(on) { this.el.hidden = !on; document.querySelector('#bChg')?.classList.toggle('on', on); if (on) this.render(); else this.queue.length = 0; }
  card(r, label) {
    const { it, t } = r; const kinds = r.top.slice(0, 3);
    const where = [r.e.wet > 0.55 ? 'by the water' : '', r.e.sun > 0.7 ? 'full sun' : r.e.sun < 0.35 ? 'in shade' : '', r.e.wet < 0.2 ? 'under cover' : ''].filter(Boolean).join(' · ');
    return `<article class="cc" data-id="${it.id}">${label ? `<div class="lab" style="--c:${this.BARC[label]}">${this.AGING_LABEL[label]} <i>${ZH[label]}</i></div>` : ''}
      <div class="th"><canvas width="${this.size}" height="${this.size}"></canvas><span class="no">${esc(it.id)} · ${it.hall}</span></div>
      <div class="nm">${esc(it.name)}</div><div class="by">${esc(it.designer)} · ${esc(it.year)}${it.material ? ` · ${esc(it.material)}` : ''}</div>
      <div class="bars">${kinds.length ? kinds.map(([k, v]) => `<div class="b"><span>${this.AGING_LABEL[k]}</span><i><b style="width:${Math.round(v * 100)}%;background:${this.BARC[k]}"></b></i><em>${Math.round(v * 100)}%</em></div>`).join('') : '<div class="new">as new</div>'}</div>
      <div class="w">${t ? `${t.days} days · ${Math.round(t.rainMM || 0)} mm rain · ${Math.round(t.sunH || 0)} h sun${t.frostH ? ` · ${Math.round(t.frostH)} h frost` : ''}` : 'no weather yet'}${where ? `<br><span>${where}</span>` : ''}</div>
      <div class="acts"><button data-a="go">Locate</button><button data-a="st">All states</button></div></article>`;
  }
  render() {
    const all = this.rows(); const changed = all.filter((r) => r.worst >= TH);
    const avg = (f) => changed.length ? changed.reduce((s, r) => s + f(r), 0) / changed.length : 0;
    this.el.querySelector('#chStats').innerHTML = `<div class="big"><b>${changed.length}</b> of ${all.length} pieces have changed</div>
      <div class="sm">on average ${Math.round(avg((r) => r.t?.rainMM || 0))} mm of rain and ${Math.round(avg((r) => r.t?.sunH || 0))} hours of sun each · the most changed: ${esc(changed.slice().sort((a, b) => b.worst - a.worst)[0]?.it.name || '—')}</div>`;
    const counts = Object.fromEntries(this.AGING_KEYS.map((k) => [k, all.filter((r) => (r.st[k] || 0) >= TH).length]));
    this.el.querySelector('#chKinds').innerHTML = `<button data-kind="all" class="${this.filter === 'all' ? 'on' : ''}">All changes <b>${changed.length}</b></button>` +
      this.AGING_KEYS.map((k) => `<button data-kind="${k}" class="${this.filter === k ? 'on' : ''}" style="--c:${this.BARC[k]}"><i></i>${this.AGING_LABEL[k]} <small>${ZH[k]}</small> <b>${counts[k]}</b></button>`).join('');
    // one example per kind: the piece where that change has gone furthest
    const used = new Set(); const ex = []; // a different piece for every kind of change, where that change is strongest and dominates the piece
    for (const k of this.AGING_KEYS) { const r = all.filter((r) => !used.has(r.it.id) && (r.st[k] || 0) >= TH).sort((a, b) => ((b.st[k] || 0) * 2 - b.sum * 0.3) - ((a.st[k] || 0) * 2 - a.sum * 0.3))[0]; if (r) { used.add(r.it.id); ex.push([k, r]); } }
    this.el.querySelector('#chEx').innerHTML = ex.length ? ex.map(([k, r]) => this.card(r, k)).join('') : '<div class="empty">Nothing has changed yet — give it some weather.</div>';
    let list = changed.filter((r) => (this.filter === 'all' || (r.st[this.filter] || 0) >= TH) && (this.bay === 'all' || r.it.hall === this.bay));
    const by = { most: (a, b) => (this.filter === 'all' ? b.worst - a.worst : (b.st[this.filter] || 0) - (a.st[this.filter] || 0)), rain: (a, b) => (b.t?.rainMM || 0) - (a.t?.rainMM || 0), bay: (a, b) => a.it.hall.localeCompare(b.it.hall) || b.worst - a.worst, id: (a, b) => a.it.id.localeCompare(b.it.id) };
    list.sort(by[this.sort]);
    this.el.querySelector('#chAllH').innerHTML = `${this.filter === 'all' ? 'Every changed piece' : `Every piece showing ${this.AGING_LABEL[this.filter].toLowerCase()}`} <span>${list.length}</span>`;
    this.el.querySelector('#chGrid').innerHTML = list.length ? list.map((r) => this.card(r)).join('') : '<div class="empty">No piece matches.</div>';
    this.queue.length = 0; this.el.querySelectorAll('.cc').forEach((c) => this.io.observe(c));
  }
  // ---------- live pictures of the pieces as they are now ----------
  pump() { if (this.pumping) return; this.pumping = true; const step = () => { if (this.el.hidden || !this.queue.length) { this.pumping = false; return; } for (let k = 0; k < 3 && this.queue.length; k++) this.paint(this.queue.shift()); requestAnimationFrame(step); }; requestAnimationFrame(step); }
  paint(card) {
    const id = card.dataset.id, cv = card.querySelector('canvas'); if (!cv) return; const st = this.M.stateOf(id) || {};
    const key = id + ':' + this.AGING_KEYS.map((k) => Math.round((st[k] || 0) * 20)).join('');
    let img = this.cache.get(key); if (!img) { img = this.snap(id); if (img) this.cache.set(key, img); }
    if (img) cv.getContext('2d').putImageData(img, 0, 0);
  }
  snap(id) {
    const M = this.M, R = M.renderer, ex = M.exhibits.get(id); if (!ex || !R) return null; const S = this.size, L = 5;
    if (!this.rt) { this.rt = new THREE.WebGLRenderTarget(S, S, { type: THREE.HalfFloatType, samples: 4 }); this.cam = new THREE.PerspectiveCamera(28, 1, 0.05, 60); this.cam.layers.set(L); this.buf = new Uint16Array(S * S * 4); this.img = new ImageData(S, S); }
    M.scene.traverse((o) => { if (o.isLight) o.layers.enable(L); });
    ex.traverse((o) => o.layers.enable(L)); ex.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(ex.userData.model || ex); box.min.y = Math.min(box.min.y, ex.position.y + 0.02);
    const c = box.getCenter(new THREE.Vector3()), r = Math.max(0.35, box.getSize(new THREE.Vector3()).length() / 2);
    const a = ex.rotation.y + 0.62, d = r / Math.sin(THREE.MathUtils.degToRad(14)) * 0.92; // three-quarter view from the front, a little from above
    this.cam.position.set(c.x + Math.sin(a) * d * 0.9, c.y + d * 0.42, c.z + Math.cos(a) * d * 0.9); this.cam.lookAt(c); this.cam.updateMatrixWorld();
    const keep = { rt: R.getRenderTarget(), auto: R.shadowMap.autoUpdate, sun: M.sun?.intensity, hemi: M.hemi?.intensity, cc: R.getClearColor(new THREE.Color()), ca: R.getClearAlpha(), bg: M.scene.background };
    try {
      R.shadowMap.autoUpdate = false; if (M.sun) M.sun.intensity = Math.max(keep.sun, 2.2); if (M.hemi) M.hemi.intensity = Math.max(keep.hemi, 1.0); M.scene.background = null; // daylight for the picture, whatever the hour
      R.setRenderTarget(this.rt); R.setClearColor(0xf1ece2, 1); R.clear(); R.render(M.scene, this.cam);
      R.readRenderTargetPixels(this.rt, 0, 0, S, S, this.buf);
    } finally {
      R.setRenderTarget(keep.rt); R.shadowMap.autoUpdate = keep.auto; if (M.sun) M.sun.intensity = keep.sun; if (M.hemi) M.hemi.intensity = keep.hemi; R.setClearColor(keep.cc, keep.ca); M.scene.background = keep.bg;
      ex.traverse((o) => o.layers.disable(L));
    }
    // filmic tone mapping and sRGB by hand (the render target holds linear light), flipped the right way up
    const B = this.buf, D = this.img.data, X = R.toneMappingExposure || 1;
    const aces = (v) => { v *= X * 0.8; return Math.min(1, Math.max(0, (v * (2.51 * v + 0.03)) / (v * (2.43 * v + 0.59) + 0.14))); };
    const srgb = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055) * 255;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = ((S - 1 - y) * S + x) * 4, o = (y * S + x) * 4;
      D[o] = srgb(aces(DataUtils.fromHalfFloat(B[i]))); D[o + 1] = srgb(aces(DataUtils.fromHalfFloat(B[i + 1]))); D[o + 2] = srgb(aces(DataUtils.fromHalfFloat(B[i + 2]))); D[o + 3] = 255; }
    return new ImageData(new Uint8ClampedArray(D), S, S);
  }
}
