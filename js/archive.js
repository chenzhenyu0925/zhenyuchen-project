// THE ARCHIVE — a full-screen search of the 300 pieces.
// A wall of the real photographs; as you type, the wall rearranges by how well each piece matches (its name, maker,
// material, kind — and what London's weather has done to it: "rusty", "mossy", "faded"…). Choose one and its photograph
// gives way to the 3D piece as it is NOW, rising out of a scan line from the floor up. "Find it in the garden" flies there.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const viaCache = (u) => `api/img?u=${encodeURIComponent(u)}`;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CAT = { '椅': 'chair seat', '桌': 'table desk', '床': 'bed', '柜架': 'cabinet storage shelf', '门屏': 'screen door', '灯': 'lamp light', '其他': 'object' };
// words that ask for what the weather did, and the ageing key they point at
const AGE = { rust: 'rust', rusty: 'rust', rusted: 'rust', corroded: 'rust', moss: 'moss', mossy: 'moss', green: 'moss', mould: 'mould', mouldy: 'mould', mold: 'mould', moldy: 'mould',
  faded: 'fade', fade: 'fade', bleached: 'fade', cracked: 'crack', crack: 'crack', split: 'crack', yellow: 'yellow', yellowed: 'yellow', fungus: 'fungus', mushrooms: 'fungus', weathered: '*', old: '*', aged: '*' };
const AGE_KEYS = ['rust', 'moss', 'mould', 'fade', 'crack', 'yellow', 'fungus'];
const SYN = { steel: 'steel tubular chrome metal iron aluminium', metal: 'steel metal iron aluminium chrome', wood: 'wood beech oak plywood walnut pine birch', wooden: 'wood beech oak plywood', leather: 'leather', glass: 'glass', plastic: 'plastic fibreglass polypropylene acrylic', chair: 'chair seat stool armchair', table: 'table desk', lamp: 'lamp light' };

export class ArchiveSearch {
  constructor({ M, byId, items, toast }) {
    this.M = M; this.byId = byId; this.items = items; this.toast = toast || (() => {}); this.active = false; this.sel = null;
    this.css(); this.dom();
    const b = document.createElement('button'); b.id = 'bArchive'; b.textContent = '◎ Search the archive'; b.title = 'Search the 300 pieces ( / )'; b.onclick = (e) => { e.stopPropagation(); this.open(); };
    const bar = document.querySelector('#hint .right'); if (bar) bar.prepend(b);
    addEventListener('keydown', (e) => { if (e.key === '/' && !this.active && !/INPUT|TEXTAREA/.test(e.target.tagName) && !window.__pav?.active) { e.preventDefault(); this.open(); } else if (e.key === 'Escape' && this.active) { e.stopImmediatePropagation(); this.close(); } }, true);
  }
  // ---------- the room ----------
  dom() {
    const r = this.root = document.createElement('div'); r.id = 'arcRoom'; r.hidden = true; r.setAttribute('translate', 'no');
    r.innerHTML = `<header><div class="k">THE ARCHIVE · 300 PIECES OF DESIGN HISTORY</div>
        <label class="q"><span>Search</span><input type="text" spellcheck="false" placeholder="a rusty steel chair, faded leather, a mossy wooden table…"></label>
        <div class="meta"><b class="n">300</b> pieces · <span class="hint">ranked by name, maker, material — and by what London's weather has done to them</span></div>
        <button class="x" title="Back to the garden (Esc)">×</button></header>
      <div class="wall"></div>
      <aside class="det"><div class="ph"><img alt=""><canvas></canvas><div class="scan"></div></div>
        <div class="txt"></div><div class="acts"><button class="see">See it now ▸</button><button class="go">Find it in the garden ›</button></div></aside>`;
    document.body.appendChild(r); const $ = (s) => r.querySelector(s); this.$ = $;
    this.input = $('.q input'); this.input.oninput = () => this.search(this.input.value);
    this.input.onkeydown = (e) => { if (e.key === 'Enter' && this.order?.length) this.choose(this.order[0].id); };
    $('.x').onclick = () => this.close(); $('.see').onclick = () => this.reveal(); $('.go').onclick = () => this.goGarden();
    this.wall = $('.wall'); this.tiles = new Map();
    for (const it of this.items) { const t = document.createElement('figure'); t.className = 'tile'; t.dataset.id = it.id; t.innerHTML = `<img alt="" loading="lazy"><figcaption><b>${esc(it.name)}</b><span>${esc(it.designer)} · ${esc(it.year)}</span></figcaption><em></em>`;
      t.onclick = () => this.choose(it.id); this.wall.appendChild(t); this.tiles.set(it.id, t); }
    addEventListener('resize', () => { if (this.active) { this.layout(); this.size3d(); } });
  }
  photo(id) { const p = window.__photosUI?.data?.[id]; return p?.thumb ? viaCache(p.thumb) : ''; }
  open() {
    if (this.active) return; this.active = true; this.root.hidden = false; requestAnimationFrame(() => this.root.classList.add('on'));
    for (const [id, t] of this.tiles) { const im = t.querySelector('img'); if (!im.src) { const u = this.photo(id); if (u) im.src = u; } }
    this.input.value = ''; this.sel = null; this.root.classList.remove('picked', 'three'); this.search(''); setTimeout(() => this.input.focus(), 300);
    this.drift = true; const t0 = performance.now(); const loop = () => { if (!this.active) return; if (!this.q) this.wall.style.transform = `translateX(${Math.sin((performance.now() - t0) / 9000) * 18}px)`; requestAnimationFrame(loop); }; requestAnimationFrame(loop);
  }
  close() { if (!this.active) return; this.active = false; this.root.classList.remove('on'); this.stop3d(); setTimeout(() => { if (!this.active) this.root.hidden = true; }, 500); }
  // ---------- ranking ----------
  ageOf(id, k) { const f = window.__ageScore; if (f) return f(id, k) || 0; const st = window.__hw?.getW?.()?.state?.[id] || {}; return st[k] || 0; }
  score(it, words) {
    if (!words.length) return 0; let s = 0, any = 0;
    const hay = { name: it.name.toLowerCase(), maker: `${it.designer} ${it.year} ${it.origin}`.toLowerCase(), mat: `${it.material_en || ''} ${it.archetype || ''}`.toLowerCase(), kind: `${CAT[it.category] || ''} ${it.archetype || ''}`.toLowerCase(), more: (it.highlight_en || '').toLowerCase() };
    for (const w of words) {
      const age = AGE[w]; if (age) { const v = age === '*' ? Math.max(...AGE_KEYS.map((k) => this.ageOf(it.id, k))) : this.ageOf(it.id, age); s += 2.4 * v; any += v > 0.2 ? 1 : 0; continue; }
      const alts = (SYN[w] || w).split(' '); let hit = 0;
      for (const a of alts) { if (a.length < 2) continue; if (hay.name.includes(a)) hit = Math.max(hit, 3); if (hay.kind.includes(a)) hit = Math.max(hit, 2.2); if (hay.mat.includes(a)) hit = Math.max(hit, 2); if (hay.maker.includes(a)) hit = Math.max(hit, 2.5); if (hay.more.includes(a)) hit = Math.max(hit, 0.8); }
      s += hit; any += hit ? 1 : 0;
    }
    return any ? s / (words.length * 2.8) : 0;
  }
  search(q) {
    this.q = q.trim().toLowerCase(); const words = this.q.split(/[^a-z0-9]+/).filter((w) => w && !['a', 'an', 'the', 'of', 'with', 'and'].includes(w));
    const list = this.items.map((it) => ({ id: it.id, s: this.score(it, words) }));
    if (words.length) list.sort((a, b) => b.s - a.s); this.order = list.filter((x) => !words.length || x.s > 0.05); this.all = list;
    this.$('.meta .n').textContent = words.length ? `${this.order.length}` : '300';
    this.$('.meta .hint').textContent = words.length ? `match “${this.q}”` : "ranked by name, maker, material — and by what London's weather has done to them";
    this.layout();
  }
  layout() {
    const W = this.wall.clientWidth, H = this.wall.clientHeight, words = !!this.q, picked = !!this.sel; this.wall.style.transform = words ? 'none' : this.wall.style.transform;
    const top = words ? this.order.slice(0, 5) : [], rest = this.all.filter((x) => !top.includes(x));
    const usableW = picked ? W - 470 : W; let y0 = 8;
    // the five best: a row of large photographs at the front, with their match
    if (top.length) { const big = Math.min(220, (usableW - 60) / 5 - 16); const x0 = (usableW - (big + 16) * top.length + 16) / 2;
      top.forEach((x, i) => this.place(x.id, x0 + i * (big + 16), y0, big, 1, Math.round(Math.min(0.99, x.s) * 100), i === 0)); y0 += big + 70; }
    // everything else: a quiet grid behind; the closer the match, the brighter
    const sz = top.length ? 62 : 84, gap = 8, cols = Math.max(1, Math.floor((usableW - 20) / (sz + gap))), x0 = (usableW - cols * (sz + gap) + gap) / 2;
    rest.forEach((x, i) => { const c = i % cols, rw = Math.floor(i / cols), yy = y0 + rw * (sz + gap); const op = !words ? 0.92 : x.s > 0.05 ? 0.35 + 0.6 * Math.min(1, x.s) : 0.1;
      this.place(x.id, x0 + c * (sz + gap), yy, sz, op, null, false, yy > H + 40); });
  }
  place(id, x, y, s, op, pct, first, hide) {
    const t = this.tiles.get(id); if (!t) return; t.style.transform = `translate(${x}px,${y}px)`; t.style.width = t.style.height = `${s}px`; t.style.opacity = hide ? 0 : op;
    t.classList.toggle('big', pct != null); t.classList.toggle('first', !!first); t.classList.toggle('on', this.sel === id); t.querySelector('em').textContent = pct != null ? `${pct}%` : '';
  }
  // ---------- one piece ----------
  choose(id) {
    const it = this.byId.get(id); if (!it) return; this.sel = id; this.root.classList.add('picked'); this.root.classList.remove('three'); this.stop3d();
    const img = this.$('.det .ph img'); img.src = this.photo(id) || ''; const p = window.__photosUI?.data?.[id];
    const ag = AGE_KEYS.map((k) => [k, this.ageOf(id, k)]).filter(([, v]) => v > 0.05).sort((a, b) => b[1] - a[1]).slice(0, 3);
    const nm = { rust: 'rust', moss: 'moss', mould: 'mould', fade: 'fading', crack: 'cracks', yellow: 'yellowing', fungus: 'fungi' };
    this.$('.det .txt').innerHTML = `<div class="k">${esc(it.id)} · BAY ${esc(it.hall)}</div><h2>${esc(it.name)}</h2><p class="by">${esc(it.designer)} · ${esc(it.year)} · ${esc(it.origin)}</p>
      <p class="mat">${esc(it.material_en || '')}</p><p class="hl">${esc(it.highlight_en || '')}</p>
      <div class="age"><span>In the garden since 1 June</span>${ag.map(([k, v]) => `<div class="ar"><em>${nm[k]} ${Math.round(v * 100)}%</em><i><b style="width:${Math.round(v * 100)}%"></b></i></div>`).join('') || '<div class="ar"><em>barely touched yet</em></div>'}</div>
      ${p ? `<p class="cr">Photograph: ${esc(p.artist || '')} · ${esc(p.license || '')} · Wikimedia Commons</p>` : ''}`;
    this.layout(); this.size3d();
  }
  // the photograph gives way to the piece as it is now, rising out of a scan line
  reveal() {
    const ex = this.M.exhibits.get(this.sel); if (!ex?.userData.model) return; this.root.classList.add('three'); this.init3d();
    if (this.obj) { this.scene.remove(this.obj); this.unclip(); }
    const obj = this.obj = ex.userData.model.clone(true); obj.position.set(0, 0, 0); obj.rotation.set(0, 0, 0); obj.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(obj), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3()); obj.position.set(-c.x, -box.min.y, -c.z); this.scene.add(obj);
    this.h = sz.y; const R = Math.max(sz.x, sz.y, sz.z); this.camR = R * 2.35; this.camY = sz.y * 0.5 + R * 0.62; this.look = sz.y * 0.42;
    this.mats = new Set(); obj.traverse((o) => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => this.mats.add(m)); });
    this.plane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0); for (const m of this.mats) { m.clippingPlanes = [this.plane]; m.needsUpdate = true; }
    if (this.ring) this.scene.remove(this.ring); this.ring = new THREE.Mesh(new THREE.PlaneGeometry(Math.max(sz.x, sz.z) * 1.25, Math.max(sz.x, sz.z) * 1.25), new THREE.MeshBasicMaterial({ color: 0xe2a184, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    this.ring.rotation.x = -Math.PI / 2; this.scene.add(this.ring);
    this.t0 = performance.now(); this.run3d();
  }
  unclip() { for (const m of this.mats || []) { m.clippingPlanes = null; m.needsUpdate = true; } this.mats = null; }
  init3d() {
    if (this.r) return; const cv = this.$('.det .ph canvas'); this.r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true }); this.r.localClippingEnabled = true; this.r.setPixelRatio(Math.min(2, devicePixelRatio));
    this.r.outputColorSpace = THREE.SRGBColorSpace; this.r.toneMapping = THREE.ACESFilmicToneMapping; this.r.toneMappingExposure = 1.05;
    this.scene = new THREE.Scene(); this.scene.environment = new THREE.PMREMGenerator(this.r).fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.add(new THREE.HemisphereLight(0xfff4e6, 0x3a332b, 0.9)); const d = new THREE.DirectionalLight(0xffffff, 1.6); d.position.set(3, 5, 4); this.scene.add(d);
    this.cam = new THREE.PerspectiveCamera(34, 1, 0.01, 100); this.size3d();
  }
  size3d() { if (!this.r) return; const el = this.$('.det .ph'), w = el.clientWidth, h = el.clientHeight; this.r.setSize(w, h, false); this.cam.aspect = w / Math.max(1, h); this.cam.updateProjectionMatrix(); }
  run3d() {
    if (this.raf) cancelAnimationFrame(this.raf);
    const step = () => { if (!this.active || !this.obj) return; const t = (performance.now() - this.t0) / 1000, u = Math.min(1, t / 2.6), e = u < 1 ? 1 - Math.pow(1 - u, 3) : 1, y = -0.02 + e * (this.h + 0.06);
      this.plane.constant = y; this.ring.position.y = y; this.ring.material.opacity = u < 1 ? 0.32 : Math.max(0, 0.32 - (t - 2.6) * 0.5); this.$('.det .scan').style.opacity = u < 1 ? 1 : 0;
      if (u >= 1 && this.mats) this.unclip();
      const a = 0.85 + t * 0.22; this.cam.position.set(Math.sin(a) * this.camR, this.camY, Math.cos(a) * this.camR); this.cam.lookAt(0, this.look, 0);
      this.r.render(this.scene, this.cam); this.raf = requestAnimationFrame(step); };
    this.raf = requestAnimationFrame(step);
  }
  stop3d() { if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; this.unclip(); if (this.obj && this.scene) this.scene.remove(this.obj); this.obj = null; }
  goGarden() { const id = this.sel; if (!id) return; this.close(); setTimeout(() => { this.M.flyTo?.(id); this.M.select?.(id); }, 350); }
  css() {
    const s = document.createElement('style'); s.textContent = `
#arcRoom{position:fixed;inset:0;z-index:8600;background:#14161a;color:#ece6da;font-family:'IBM Plex Sans',system-ui,sans-serif;opacity:0;transition:opacity .45s;overflow:hidden}
#arcRoom.on{opacity:1}
#arcRoom header{position:absolute;left:44px;right:44px;top:30px;height:150px}
#arcRoom .k{font:600 11px 'IBM Plex Mono',monospace;letter-spacing:.2em;color:#c9a36a}
#arcRoom .q{display:flex;align-items:baseline;gap:18px;margin-top:14px;border-bottom:1px solid rgba(236,230,218,.25);padding-bottom:10px;max-width:980px}
#arcRoom .q span{font:600 11px 'IBM Plex Mono',monospace;letter-spacing:.16em;color:#8d8577}
#arcRoom .q input{flex:1;background:none;border:0;outline:0;color:#f6f0e6;font:italic 400 40px/1.1 'Instrument Serif',Georgia,serif;caret-color:#e2a184}
#arcRoom .q input::placeholder{color:rgba(236,230,218,.28)}
#arcRoom .meta{margin-top:10px;font-size:13px;color:#9c9384}#arcRoom .meta b{color:#f6f0e6;font-weight:600}
#arcRoom .x{position:absolute;right:0;top:-6px;background:none;border:1px solid rgba(236,230,218,.25);color:#ece6da;border-radius:999px;width:40px;height:40px;font-size:22px;cursor:pointer}
#arcRoom .wall{position:absolute;left:44px;right:44px;top:200px;bottom:30px;transition:transform 1.2s ease}
#arcRoom .tile{position:absolute;left:0;top:0;margin:0;border-radius:6px;overflow:hidden;background:#24272c;cursor:pointer;transition:transform .9s cubic-bezier(.2,.8,.2,1),width .9s cubic-bezier(.2,.8,.2,1),height .9s cubic-bezier(.2,.8,.2,1),opacity .7s,box-shadow .4s}
#arcRoom .tile img{width:100%;height:100%;object-fit:cover;display:block;filter:saturate(.85)}
#arcRoom .tile figcaption{position:absolute;left:0;right:0;bottom:0;padding:22px 10px 8px;background:linear-gradient(transparent,rgba(10,10,12,.85));font-size:12px;line-height:1.25;opacity:0;transition:opacity .4s}
#arcRoom .tile figcaption b{display:block;font:italic 400 17px 'Instrument Serif',Georgia,serif;color:#f6f0e6}#arcRoom .tile figcaption span{color:#b6ad9e}
#arcRoom .tile.big figcaption{opacity:1}
#arcRoom .tile em{position:absolute;right:8px;top:8px;font:600 12px 'IBM Plex Mono',monospace;font-style:normal;color:#14161a;background:#e8dfcf;border-radius:999px;padding:2px 8px;opacity:0;transition:opacity .4s}
#arcRoom .tile.big em{opacity:1}#arcRoom .tile.first{box-shadow:0 0 0 3px #e2a184}#arcRoom .tile.first em{background:#e2a184}
#arcRoom .tile.on{box-shadow:0 0 0 3px #f6f0e6}
#arcRoom .det{position:absolute;right:44px;top:200px;bottom:30px;width:430px;transform:translateX(480px);opacity:0;transition:transform .7s cubic-bezier(.2,.8,.2,1),opacity .5s;display:flex;flex-direction:column;gap:12px}
#arcRoom.picked .det{transform:none;opacity:1}
#arcRoom .ph{position:relative;height:47%;min-height:220px;border-radius:10px;overflow:hidden;background:#1d2025}
#arcRoom .ph img,#arcRoom .ph canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transition:opacity 1.1s,filter 1.1s}
#arcRoom .ph canvas{opacity:0;background:radial-gradient(circle at 50% 60%,#2a2d33,#16181c)}
#arcRoom.three .ph img{opacity:0;filter:grayscale(1) contrast(1.4) blur(6px)}#arcRoom.three .ph canvas{opacity:1}
#arcRoom .scan{position:absolute;left:0;right:0;bottom:12px;text-align:center;font:600 10px 'IBM Plex Mono',monospace;letter-spacing:.2em;color:#e2a184;opacity:0;transition:opacity .4s}#arcRoom.three .scan::after{content:'REBUILDING FROM THE ARCHIVE · AS IT IS TODAY'}
#arcRoom .txt .k{color:#8d8577}#arcRoom .txt h2{font:italic 400 32px/1.1 'Instrument Serif',Georgia,serif;margin:4px 0 4px;color:#f6f0e6}
#arcRoom .txt p{margin:0 0 5px;font-size:13px;color:#b6ad9e}#arcRoom .txt .hl{color:#ddd5c7}#arcRoom .txt .cr{font-size:11px;color:#7a7265}
#arcRoom .age{margin:8px 0 6px;font-size:12px}#arcRoom .age span{display:block;font:600 10px 'IBM Plex Mono',monospace;letter-spacing:.16em;color:#c9a36a;margin-bottom:5px}
#arcRoom .ar{display:grid;grid-template-columns:120px 1fr;gap:10px;align-items:center;margin:3px 0}#arcRoom .ar em{font-style:normal;color:#ddd5c7}#arcRoom .ar i{height:4px;background:rgba(236,230,218,.12);border-radius:2px}#arcRoom .ar i b{display:block;height:100%;background:#c9785e;border-radius:2px}
#arcRoom .acts{display:flex;gap:8px;margin-top:auto}#arcRoom .acts button{flex:1;border-radius:999px;padding:11px;font:600 13px system-ui,sans-serif;cursor:pointer;border:1px solid rgba(236,230,218,.3);background:none;color:#ece6da}#arcRoom .acts .go{background:#f6f0e6;color:#14161a;border-color:#f6f0e6}
#bArchive{background:#26221d;color:#f6f0e6;border:0;border-radius:999px;padding:7px 14px;font:600 12px sans-serif;cursor:pointer;margin-right:6px}`;
    document.head.appendChild(s);
  }
}
