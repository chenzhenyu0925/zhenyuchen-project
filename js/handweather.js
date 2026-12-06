// Left hand = the weather. Right hand still picks up and moves pieces; the face is the mood towards the selected piece.
//   open palm = rain (held long: a storm) · fist = sun · two fingers (V) = snow · palm swaying side to side = fog
//   it only ever falls on the piece you have selected; with nothing selected the hand changes nothing (the sky stays London's)
//   hand down for a while = back to London's real weather
// What the hands do is kept: added to each piece, counted in W.hand so it can be shown apart and cleared.
import * as THREE from 'three';
import { AGING_KEYS, emptyState } from './aging.js';

const RATE = { // change per second at full strength, for a piece right under it (×4 of the first version: 10 s of weather leaves a visible mark)
  rain: { moss: 0.024, fungus: 0.012, rust: 0.032, mould: 0.02, crack: 0.004, yellow: 0.004 },
  storm: { moss: 0.036, fungus: 0.02, rust: 0.052, mould: 0.032, crack: 0.012, yellow: 0.004 },
  sun: { fade: 0.024, yellow: 0.016, crack: 0.008, moss: -0.016, mould: -0.012, fungus: -0.012 },
  snow: { crack: 0.016, rust: 0.012, mould: 0.008 },
  fog: { mould: 0.016, moss: 0.008, rust: 0.008 } };
const HG = 6; // the hands-only layer (shown in the clean view) grows this much faster, so 5–6 s of a gesture leaves a clear mark on a clean piece
const bumpH = (W, id, key, v) => { const h = (W.handOnly = W.handOnly || {})[id] = W.handOnly[id] || emptyState(); h[key] = Math.max(0, Math.min(1, (h[key] || 0) + v * HG)); return h; };
const PRESET = { rain: 'rain', storm: 'thunder', sun: 'clear', snow: 'snow', fog: 'fog' };
const LABEL = { rain: 'rain', storm: 'storm', sun: 'sun', snow: 'snow', fog: 'fog' };
const ICON = { rain: '✋', storm: '⚡', sun: '✊', snow: '✌', fog: '👋' };
const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

export class HandWeather {
  constructor(o) {
    Object.assign(this, o); this.kind = null; this.t0 = 0; this.k = 0; this.scope = 'piece'; this.pos = new THREE.Vector3(); this.want = new THREE.Vector3();
    this.lastSeen = 0; this.globalOn = false; this.night = false; this.both0 = 0; this.xs = []; this.touched = new Set(); this.refreshT = 0; this.saveT = 0; this.allT = 0;
    // the label under the weather panel
    const txt = document.querySelector('#wx .now .txt'); this.tag = document.createElement('div'); this.tag.id = 'hwTag'; if (txt) txt.appendChild(this.tag);
    this.buildFx(); let last = performance.now();
    const loop = () => { const now = performance.now(); this.tick(Math.min(0.1, (now - last) / 1000), now); last = now; requestAnimationFrame(loop); }; requestAnimationFrame(loop);
    // keys for recording without a camera: 1 rain · 2 sun · 3 snow · 4 fog · 5 night · 0 live
    addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT' || e.metaKey || e.ctrlKey) return; const m = { 1: 'rain', 2: 'clear', 3: 'snow', 4: 'fog', 5: 'night', 0: 'live' }[e.key]; if (!m) return; this.globalOn = false; this.night = m === 'night'; this.setWxMode(m); this.toast?.(m === 'live' ? 'Back to London’s real weather' : `Sky only: ${m === 'clear' ? 'sun' : m} · the pieces are not changed`); });
  }
  buildFx() { // a column of rain or snow, a shaft of sun, a pocket of fog, following the hand
    const S = this.M.scene, N = 900, pos = new Float32Array(N * 3); this.seed = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()); this.seed[i * 3] = Math.cos(a) * r; this.seed[i * 3 + 1] = Math.random(); this.seed[i * 3 + 2] = Math.sin(a) * r; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const dot = document.createElement('canvas'); dot.width = dot.height = 32; { const c = dot.getContext('2d'), gr = c.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, 32, 32); }
    this.drops = new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffffff, size: 0.09, map: new THREE.CanvasTexture(dot), transparent: true, opacity: 0, depthWrite: false })); this.drops.frustumCulled = false; S.add(this.drops);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
    this.streaks = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xcfe2f0, transparent: true, opacity: 0, depthWrite: false })); this.streaks.frustumCulled = false; S.add(this.streaks);
    this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 1, 9, 32, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); S.add(this.beam);
    this.glow = new THREE.Mesh(new THREE.CircleGeometry(1, 48), new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); this.glow.rotation.x = -Math.PI / 2; S.add(this.glow);
    this.cloud = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.6, 40), new THREE.MeshBasicMaterial({ color: 0x7c858e, transparent: true, opacity: 0, depthWrite: false })); S.add(this.cloud);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.05, 64), new THREE.MeshBasicMaterial({ color: 0x9fe6ff, transparent: true, opacity: 0, depthWrite: false })); this.ring.rotation.x = -Math.PI / 2; S.add(this.ring);
  }
  // ---------- reading the left hand ----------
  shape(l) {
    const ext = (t, p) => d2(l[t], l[0]) > d2(l[p], l[0]) * 1.12; const i = ext(8, 6), m = ext(12, 10), r = ext(16, 14), p = ext(20, 18);
    const size = d2(l[0], l[9]) || 0.1; if (d2(l[4], l[8]) < size * 0.35) return 'pinch';
    if (!i && !m && !r && !p) return 'fist'; if (i && m && !r && !p) return 'peace'; if (i && m && r && p) return 'palm'; if (i && !m) return 'point'; return 'open';
  }
  swaying(l, now) { this.xs.push([now, l[9].x]); while (this.xs.length && now - this.xs[0][0] > 1400) this.xs.shift(); let turns = 0, dir = 0, lo = 1, hi = 0; for (let j = 1; j < this.xs.length; j++) { const dx = this.xs[j][1] - this.xs[j - 1][1]; lo = Math.min(lo, this.xs[j][1]); hi = Math.max(hi, this.xs[j][1]); if (Math.abs(dx) < 0.004) continue; const s = Math.sign(dx); if (dir && s !== dir) turns++; dir = s; } return turns >= 2 && hi - lo > 0.08; }
  // a steadier reading of the left hand: a new gesture must hold ~150 ms before it counts, and a lost frame keeps the last one for 300 ms
  stableKind(l, now) {
    // fingers only (no pinch test: a flat palm with the thumb tucked in must still read as a palm)
    const ext = (t, p) => d2(l[t], l[0]) > d2(l[p], l[0]) * 1.1; const i = ext(8, 6), m = ext(12, 10), r = ext(16, 14), p = ext(20, 18), n = i + m + r + p;
    const g = n >= 4 || (n === 3 && i && m) ? 'palm' : n === 0 ? 'fist' : i && m && !r && !p ? 'peace' : null;
    let raw = g === 'palm' ? (this.swaying(l, now) ? 'fog' : 'rain') : g === 'fist' ? 'sun' : g === 'peace' ? 'snow' : null;
    if (raw === 'fog') this.fogUntil = now + 700; else if (raw === 'rain' && now < (this.fogUntil || 0)) raw = 'fog'; // swaying latches fog so it doesn't flicker back to rain
    const S = this.st = this.st || { kind: null, cand: null, t: 0, seen: 0 };
    if (raw) S.seen = now;
    if (raw !== S.cand) { S.cand = raw; S.t = now; }
    if (raw && raw !== S.kind && now - S.t > 150) S.kind = raw;
    if (!raw && S.kind && now - S.seen > 300) S.kind = null;
    return S.kind;
  }
  // called every frame the left hand is seen and is not pointing at someone
  input(l, now, sx, sy) {
    let kind = this.stableKind(l, now);
    if (!kind) { this.kind = null; return ''; }
    if (kind === 'rain' && this.kind === 'storm') kind = 'storm'; // a long rain stays a storm
    if (kind !== this.kind && !(this.kind === 'storm' && kind === 'rain')) { this.kind = kind; this.t0 = now; }
    const held = (now - this.t0) / 1000; if (this.kind === 'rain' && held > 5) this.kind = 'storm';
    this.lastSeen = now; const sel = this.M.selected?.userData.item.id;
    if (!sel) { this.kind = null; this.target = null; return `${ICON[kind]} select a piece first · your left hand gives it weather`; }
    this.scope = 'piece'; const ex = this.M.exhibits.get(sel); this.want.copy(ex.position); if (this.target !== sel) { this.pos.copy(ex.position); this.target = sel; }
    this.goal = Math.min(1, 0.25 + held / 1.8); // felt at once, full strength in under 2 s
    const who = `only: ${this.byId.get(sel).name}`;
    return `${ICON[this.kind]} your ${LABEL[this.kind]} · ${who} · ${Math.round(this.k * 100)}%`;
  }
  none(now) { this.kind = null; }
  // ---------- every frame: the weather you make, and what it does ----------
  tick(dt, now) {
    const live = !!this.kind; this.k += ((live ? this.goal || 0 : 0) - this.k) * Math.min(1, dt * (live ? 2.5 : 1.2));
    if (this.globalOn && !live && now - this.lastSeen > 15000) { this.globalOn = false; this.globalPre = null; if (!this.night) { this.setWxMode('live'); this.toast?.('Your weather has passed · back to London’s real weather'); } }
    const scope = this.scope, k = this.k, kind = this.kind || this.lastKind; if (this.kind) this.lastKind = this.kind;
    this.M.setHandLive?.(scope === 'piece' ? this.target : null, kind, k); // the piece answers at once (museum.js applyHandLive)
    // the visuals over the patch or the piece
    const R = scope === 'piece' ? 1.3 : 4; this.pos.lerp(this.want, Math.min(1, dt * 4));
    const local = scope !== 'garden' && k > 0.01; const wet = kind === 'rain' || kind === 'storm', snow = kind === 'snow';
    this.drops.material.opacity = local && snow ? 0.6 * k + 0.25 : 0; this.streaks.material.opacity = local && wet ? 0.45 * k + 0.15 : 0;
    if (this.drops.material.opacity > 0 || this.streaks.material.opacity > 0) { const P = this.drops.geometry.attributes.position.array, Q = this.streaks.geometry.attributes.position.array, sp = snow ? 0.18 : kind === 'storm' ? 1.1 : 0.75, t = now / 1000, len = kind === 'storm' ? 0.55 : 0.35;
      for (let i = 0; i < P.length / 3; i++) { const y = (1 - ((this.seed[i * 3 + 1] + t * sp) % 1)) * 6, x = this.pos.x + this.seed[i * 3] * R + (snow ? Math.sin(t * 1.3 + i) * 0.2 : 0), z = this.pos.z + this.seed[i * 3 + 2] * R;
        P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; Q[i * 6] = x; Q[i * 6 + 1] = y + len; Q[i * 6 + 2] = z; Q[i * 6 + 3] = x + 0.02; Q[i * 6 + 4] = y; Q[i * 6 + 5] = z; }
      this.drops.geometry.attributes.position.needsUpdate = true; this.streaks.geometry.attributes.position.needsUpdate = true; }
    this.cloud.material.opacity = local && (wet || snow || kind === 'fog') ? (kind === 'fog' ? 0.35 : 0.5) * k : 0; this.cloud.position.set(this.pos.x, kind === 'fog' ? 1.2 : 6.3, this.pos.z); this.cloud.scale.set(R * 1.1, kind === 'fog' ? 3.5 : 1, R * 1.1);
    const sunny = local && kind === 'sun'; this.beam.material.opacity = sunny ? 0.18 * k : 0; this.beam.position.set(this.pos.x, 4.5, this.pos.z); this.beam.scale.set(R * 0.9, 1, R * 0.9);
    this.glow.material.opacity = sunny ? 0.35 * k : 0; this.glow.position.set(this.pos.x, 0.04, this.pos.z); this.glow.scale.setScalar(R);
    this.ring.material.opacity = local && scope === 'piece' ? 0.6 : 0; this.ring.position.set(this.pos.x, 0.05, this.pos.z); this.ring.scale.setScalar(R);
    // what it does to the pieces: kept, and counted apart in W.hand
    if (k > 0.03 && this.kind) { /* only while a hand is up: the fade-out is visual only */
      const W = this.getW(), rate = RATE[kind], ids = scope === 'piece' ? [this.target] : scope === 'garden' ? [...this.M.exhibits.keys()] : this.near(R);
      for (const [id, f0] of ids.map((x) => (Array.isArray(x) ? x : [x, 1]))) { if (!id || this.M.jars.has(id)) continue; const f = f0 * k * dt * (scope === 'garden' ? 0.1 : 1);
        this.remember(id); const st = W.state[id] = W.state[id] || emptyState(), base = W.weatherOnly?.[id]?.state || emptyState(), led = (W.hand = W.hand || {})[id] = W.hand[id] || {};
        for (const [key, v] of Object.entries(rate)) { const before = st[key] || 0; const after = Math.max(v < 0 ? base[key] || 0 : 0, Math.min(1, before + v * f)); st[key] = after; led[key] = (led[key] || 0) + (after - before); } { let h; for (const [key, v] of Object.entries(rate)) h = bumpH(W, id, key, v * f); if (h) h.fungus = Math.min(h.fungus, h.moss * 1.2 + h.mould * 0.4); }
        st.fungus = Math.min(st.fungus, st.moss * 1.2 + st.mould * 0.4); this.touched.add(id); if (scope === 'piece') this.accum(id, kind, k, dt, now, st, led); }
      if (now - this.refreshT > 250) { this.refreshT = now; if (scope === 'garden') { if (now - this.allT > 1200) { this.allT = now; this.M.refreshAllAging(); } } else for (const id of this.touched) { this.M.refreshAging(id); const ex = this.M.exhibits.get(id); if (ex?.userData.growthDirty) this.M.rebuildGrowth(ex); } this.touched.clear(); if (this.M.selected && this.renderAge) this.renderAge(this.M.selected.userData.item.id); }
      if (now - this.saveT > 2000) { this.saveT = now; this.save(); }
    }
    const t = this.kind ? '' : this.both0 ? this.tag.textContent : this.globalOn ? `your ${LABEL[this.lastKind] || 'weather'} · the whole garden · back to London in ${Math.max(0, Math.round(15 - (now - this.lastSeen) / 1000))} s` : '';
    if (!this.kind && !this.both0) this.tag.textContent = t;
  }
  // ---------- weather that accumulates: each piece remembers how wet and how cold it is, so the ORDER of the weather matters ----------
  //   rain → sun: the wet moss is baked brown, tide-mark stains, the drying cracks it   ·   rain → snow: water in the joints freezes — frost cracks
  //   sun → rain: rain runs into the sun cracks — they darken and grow mould           ·   snow → sun: the snow melts into water — rust spreads
  //   sun → fog: damp settles on the bleached surface — grey mould blooms               ·   long rain: soaked through — vines and mushrooms start
  //   long sun: bone dry — the growth withers brown
  accum(id, kind, k, dt, now, st, led) {
    const W = this.getW(), mem = (W.mem = W.mem || {})[id] = W.mem[id] || { wet: 0, cold: 0, seq: [] }, f = k * dt;
    const add = (key, v) => { const b = st[key] || 0, a = Math.max(0, Math.min(1, b + v)); st[key] = a; led[key] = (led[key] || 0) + (a - b); bumpH(W, id, key, v); };
    // the sequence (the piece's "weather score")
    const last = mem.seq[mem.seq.length - 1]; if (!last || last[0] !== kind) { mem.seq.push([kind, 0]); if (mem.seq.length > 14) mem.seq.shift(); } mem.seq[mem.seq.length - 1][1] += dt;
    let combo = null; const wet = mem.wet, cold = mem.cold, baked = Math.max(st.crack || 0, (st.fade || 0) * 0.8);
    if (kind === 'rain' || kind === 'storm') {
      if (cold > 0.15) { add('rust', 0.08 * cold * f); mem.cold = Math.max(0, cold - 0.25 * f); combo = 'thaw'; }
      if (baked > 0.15) { add('mould', 0.07 * baked * f); add('moss', 0.03 * baked * f); add('crack', 0.01 * f); combo = combo || 'seep'; }
      mem.wet = Math.min(1, wet + (kind === 'storm' ? 0.22 : 0.13) * f);
      if (mem.wet > 0.85) { const G = W.grow = W.grow || {}; G[id] = Math.min(1, (G[id] || 0) + 0.05 * f); if (W.wither?.[id]) W.wither[id] = Math.max(0, W.wither[id] - 0.1 * f); combo = combo || 'soaked'; }
    } else if (kind === 'sun') {
      if (wet > 0.15) { add('yellow', 0.07 * wet * f); add('crack', 0.05 * wet * f); add('fade', 0.03 * wet * f); add('moss', 0.012 * f); combo = 'bake'; } // the moss stays, but browns
      if (cold > 0.15) { add('rust', 0.1 * cold * f); mem.wet = Math.min(1, mem.wet + 0.2 * cold * f); mem.cold = Math.max(0, cold - 0.3 * f); combo = 'melt'; }
      mem.wet = Math.max(0, mem.wet - 0.16 * f);
      if (mem.wet < 0.05 && (W.grow?.[id] || 0) > 0.05) { const Wi = W.wither = W.wither || {}; Wi[id] = Math.min(1, (Wi[id] || 0) + 0.08 * f); combo = combo || 'wither'; }
    } else if (kind === 'snow') {
      if (wet > 0.2) { add('crack', 0.12 * wet * f); add('rust', 0.02 * f); combo = 'frost'; }
      mem.cold = Math.min(1, cold + 0.16 * f);
    } else if (kind === 'fog') {
      if ((st.fade || 0) > 0.2) { add('mould', 0.06 * f); combo = 'bloom'; }
      mem.wet = Math.min(0.6, wet + 0.06 * f);
    }
    if (combo) this.announce(id, combo, now);
  }
  announce(id, combo, now) {
    const T = { thaw: ['❄→☔', 'Rain on frozen wood — the thaw runs into the metal, rust spreads', '雪后下雨：融水渗进金属，锈迹蔓延'],
      seep: ['☀→☔', 'Rain runs into the sun cracks — they darken and grow mould', '晴后下雨：雨水渗进晒裂的缝，缝变黑、长霉'],
      soaked: ['☔☔', 'Soaked through — vines and mushrooms begin', '湿透了：开始长藤蔓和蘑菇'],
      bake: ['☔→☀', 'The wet moss is baked brown — tide-mark stains, drying cracks', '雨后转晴：湿苔藓被晒成褐色，留下水渍和干裂'],
      melt: ['❄→☀', 'The snow melts into water — rust spreads', '雪后转晴：融雪变成水，锈迹蔓延'],
      wither: ['☀☀', 'Bone dry — the growth withers brown', '晒透了：藤蔓和苔藓枯成褐色'],
      frost: ['☔→❄', 'Water in the joints freezes — frost cracks', '雨后下雪：缝里的水结冰，冻裂'],
      bloom: ['☀→🌫', 'Damp settles on the bleached surface — grey mould blooms', '晴后起雾：潮气落在晒白的表面，长出灰霉'] };
    this._ann = this._ann || {}; const key = id + combo; if (now - (this._ann[key] || -1e9) < 8000) return; this._ann[key] = now;
    const t = T[combo]; this.lastCombo = { id, t, at: now }; this.toast?.(`${t[0]}  ${t[1]} · ${t[2]}`);
  }
  // the card line: this piece's weather score and what the last combination did
  scoreLine(id) {
    const m = this.getW().mem?.[id]; if (!m?.seq?.length) return '';
    const IC = { rain: '☔', storm: '⛈', sun: '☀', snow: '❄', fog: '🌫' };
    const seq = m.seq.filter((x) => x[1] >= 0.5).slice(-8).map(([k, t]) => `${IC[k]} ${Math.round(t)}s`).join(' → ');
    const bar = (v, c) => `<i style="display:inline-block;width:46px;height:5px;border-radius:3px;background:linear-gradient(90deg,${c} ${Math.round(v * 100)}%,rgba(0,0,0,.1) 0);vertical-align:middle"></i>`;
    return `<div class="score" style="margin:6px 0;font-size:11.5px;line-height:1.5"><b>Your weather on it</b> · ${seq || '—'}<br>wet ${bar(m.wet, '#4f7fa8')} cold ${bar(m.cold, '#9fc4e0')}${this.lastCombo?.id === id ? `<br><span style="color:#b8664f">${this.lastCombo.t[0]} ${this.lastCombo.t[1]}</span>` : ''}</div>`;
  }
  near(R) { const out = []; for (const [id, ex] of this.M.exhibits) { const d = Math.hypot(ex.position.x - this.pos.x, ex.position.z - this.pos.z); if (d < R) out.push([id, 1 - (d / R) * 0.7]); } return out; }
  // ---------- clearing what visitors did ----------
  clearPiece(id) { this.k = 0; const W = this.getW(), base = W.weatherOnly?.[id]; if (base) { W.state[id] = { ...base.state }; W.totals[id] = { ...base.totals }; delete W.weatherOnly[id]; } if (W.hand) delete W.hand[id]; if (W.handOnly) delete W.handOnly[id]; if (W.moodBy) delete W.moodBy[id]; if (W.grow) delete W.grow[id]; if (W.mem) delete W.mem[id]; if (W.wither) delete W.wither[id]; if (W.form) delete W.form[id]; this.save(); this.M.refreshAging(id); { const ex = this.M.exhibits.get(id); if (ex?.userData.growthDirty) this.M.rebuildGrowth(ex); } this.renderAge?.(id); }
  status(text) { if (this.kind) this.tag.textContent = text; }
}
