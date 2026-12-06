// Weather → change: makes the translation visible for one piece.
// London's daily weather (from June 2026) × how exposed this spot is × what the piece is made of = the moss, rust and mould you see.
// A four-column flow (weather → this spot → change → on its materials), a timeline from June to today with a slider
// that turns the piece in the garden back to how it looked on that day, and one line for what today is doing to it.
import { dayDelta, addDelta, emptyState, kindOf, AGING_KEYS, AGING_LABEL } from './aging.js';

const SENS = { // the same sensitivities the ageing shader uses: what each material can show
  wood: { moss: 1, fungus: 1, mould: 0.5, fade: 0.8, crack: 0.8 }, fibre: { moss: 0.6, fungus: 0.8, mould: 0.9, fade: 1, crack: 0.9 },
  fabric: { moss: 0.3, fungus: 0.5, mould: 1, fade: 1, crack: 0 }, leather: { mould: 0.9, fade: 0.7, crack: 1 }, steel: { rust: 1 }, brass: { rust: 0.8 },
  paint: { fade: 0.7, crack: 0.6, mould: 0.3 }, paper: { yellow: 1, mould: 0.6, fade: 0.3 }, stone: { moss: 0.4, mould: 0.3 }, glass: {} };
const KIND_EN = { wood: 'wood', fibre: 'cane / rush', fabric: 'textile', leather: 'leather', steel: 'steel', brass: 'brass / copper', paint: 'lacquer / plastic', paper: 'paper / opal glass', stone: 'stone / ceramic', glass: 'glass' };
const ZH = { moss: '青苔', fungus: '菌类', rust: '锈蚀', mould: '霉斑', fade: '褪色', crack: '开裂', yellow: '泛黄' };
const IN = [{ k: 'damp', label: 'Rain & damp', zh: '雨与潮湿', col: '#4f7fa6' }, { k: 'sun', label: 'Sun & UV', zh: '日照', col: '#d9a441' }, { k: 'frost', label: 'Frost', zh: '霜冻', col: '#9fb8c9' }];
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const pct = (v) => `${Math.round(v * 100)}%`;
const fmtD = (s) => new Date(s + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

// one day split by where it came from: damp, sun or frost (the same formula as aging.js dayDelta, taken apart)
function split(day, e) {
  const damp = Math.min(1, 0.2 + (day.humid / 100) * 0.45 + Math.min(day.rainMM, 12) / 12 * 0.7 * (e.leak || 0));
  const warm = Math.max(0, Math.min(1, ((day.tmax ?? 12) + (e.warm || 0) - 3) / 15));
  const sun = Math.min(1, day.sunH / 10) * (0.5 + Math.min(day.uvMax ?? 3, 8) / 16) * 0.85, cold = Math.min(1, day.frostH / 12), w = damp * e.wet;
  return { damp: { moss: 0.012 * w * warm, fungus: 0.009 * w * warm * (damp > 0.6 ? 1 : 0.25), rust: 0.014 * w, mould: 0.009 * w * (0.4 + warm * 0.6), crack: 0.004 * w * 0.2, yellow: 0.003 * w },
    sun: { fade: 0.007 * sun * e.sun, crack: 0.004 * sun * e.sun * 0.4, yellow: 0.005 * sun * e.sun }, frost: { rust: 0.006 * cold * e.cold, crack: 0.004 * cold * e.cold } };
}

export class WeatherTrace {
  constructor(o) { Object.assign(this, o); this.id = null; this.build(); }
  build() {
    const s = this.el = document.createElement('section'); s.id = 'trace'; s.hidden = true;
    s.innerHTML = `<header><div><div class="k">WEATHER → CHANGE · 天气如何变成这样</div><h3 id="trName"></h3><div id="trMeta"></div></div><button class="x" id="trClose">×</button></header>
      <div id="trToday"></div>
      <h4>How London's weather became this <span>伦敦的天气 × 这个位置 × 它的材料 = 它现在的样子</span></h4><div id="trFlow"></div>
      <h4>Who changed it <span>伦敦的天气 · 参观者的手 · 参观者的表情</span></h4><div id="trWho"></div>
      <h4>From June to today <span>拖动滑块，花园里的它会回到那一天</span></h4>
      <div id="trTime"><canvas id="trCv" width="1060" height="250"></canvas><input id="trSl" type="range" min="0" max="1" value="1"><div id="trAt"></div><button id="trNow">Back to today</button><button id="trFull">Show the diagram</button></div>`;
    document.body.appendChild(s);
    s.querySelector('#trClose').onclick = () => this.close();
    s.querySelector('#trNow').onclick = () => { const sl = s.querySelector('#trSl'); sl.value = sl.max; this.scrub(+sl.max); };
    s.querySelector('#trSl').oninput = (e) => this.scrub(+e.target.value);
    s.querySelector('#trSl').addEventListener('pointerdown', () => s.classList.add('peek')); // while scrubbing the panel drops to the bottom so the piece in the garden can be seen changing
    s.querySelector('#trFull').onclick = () => s.classList.remove('peek');
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && !s.hidden) this.close(); });
    const st = document.querySelector('#bStates'); if (st) { const b = document.createElement('button'); b.id = 'bTrace'; b.textContent = '☂ Weather → change'; b.onclick = () => { const id = this.M.selected?.userData.item.id; if (id) this.open(id); }; st.after(b); }
  }
  kinds(id) { // what the piece is made of, by share of its surfaces
    const ex = this.M.exhibits.get(id), n = {}; let all = 0;
    ex?.userData.model?.traverse((o) => { if (!o.isMesh || !o.material) return; const m = Array.isArray(o.material) ? o.material[0] : o.material; const k = kindOf(m.userData?.kind || ''); const v = o.geometry?.attributes?.position?.count || 1; n[k] = (n[k] || 0) + v; all += v; });
    return Object.entries(n).map(([k, v]) => [k, v / (all || 1)]).filter(([, v]) => v > 0.04).sort((a, b) => b[1] - a[1]);
  }
  history(id, e) { // replay every logged day for this spot
    const W = this.getW(), start = W.repairedOn?.[id] || this.START, st = emptyState(), src = { damp: {}, sun: {}, frost: {} }, tot = { rain: 0, sun: 0, frost: 0, humid: 0, n: 0 }, days = [];
    for (const d0 of (W.log || [])) { if (d0.date < start) continue; const d = { uvMax: 3, tmax: 12, ...d0 };
      addDelta(st, dayDelta(d, e)); const sp = split(d, e); for (const g of Object.keys(sp)) for (const [k, v] of Object.entries(sp[g])) src[g][k] = (src[g][k] || 0) + v;
      tot.rain += d.rainMM; tot.sun += d.sunH; tot.frost += d.frostH; tot.humid += d.humid; tot.n++; days.push({ date: d.date, rain: d.rainMM, sun: d.sunH, st: { ...st } }); }
    return { st, src, tot, days };
  }
  who(id) { // the three ledgers side by side: London's weather, visitors' hands (surface), visitors' faces (growth)
    const S = window.__sources?.(id); const el = this.el.querySelector('#trWho'); if (!S || !el) return;
    const p = (v) => `${Math.round(v * 100)}%`, sg = (v) => `${v >= 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)}%`;
    const rows = AGING_KEYS.filter((k) => S.keys[k].total > 0.005 || Math.abs(S.keys[k].hand) > 0.005).map((k) => { const s = S.keys[k], c = this.BARC[k], lw = Math.min(s.london, s.total) * 100, hw = Math.max(0, s.total - Math.min(s.london, s.total)) * 100;
      return `<span class="k">${AGING_LABEL[k]} <i>${ZH[k]}</i></span><span class="st"><b style="width:${lw}%;background:${c}"></b><b class="h" style="width:${hw}%;--c:${c}"></b></span><span class="n">${p(s.total)}</span><span class="l">London ${p(s.london)}</span><span class="hd${Math.abs(s.hand) > 0.005 ? '' : ' z'}">hands ${Math.abs(s.hand) > 0.005 ? sg(s.hand) : '0'}</span>`; }).join('');
    el.innerHTML = `<div class="g">${rows || '<span class="k">As new</span>'}</div>
      <p class="face"><b>✿ Faces</b> ${S.anyFace ? `grew vines, moss and mushrooms on it: <b>${p(S.growth)}</b>` : 'have not grown anything on it yet'} <span>表情只让它长出东西，不改变表面</span></p>
      <p class="note">■ solid = London’s real weather since June · ▨ striped = what visitors’ left hands added (sun can also take some away) · 实心 = 伦敦天气，斜纹 = 参观者的手</p>`;
  }
  open(id) {
    if (this.M.held) { this.toast?.('Place the piece first'); return; }
    this.release(); this.id = id; const it = this.byId.get(id), e = this.M.exposureOf(id), now = this.M.stateOf(id), H = this.H = this.history(id, e), K = this.K = this.kinds(id);
    const $ = (q) => this.el.querySelector(q);
    $('#trName').textContent = it.name;
    this.who(id);
    const spot = [e.wet > 0.55 ? 'by the water' : e.wet < 0.25 ? 'sheltered' : 'open ground', e.sun > 0.7 ? 'full sun' : e.sun < 0.35 ? 'in shade' : 'part sun', e.cold > 0.7 ? 'exposed to frost' : ''].filter(Boolean).join(' · ');
    $('#trMeta').innerHTML = `${esc(it.designer)} · ${esc(it.year)} · Bay ${it.hall} · ${esc(it.id)}<br><span>${spot} · made of ${K.map(([k, v]) => `${KIND_EN[k]} ${Math.round(v * 100)}%`).join(', ') || '—'}</span>`;
    // today
    const td = this.getWeather?.()?.today; if (td) { const d = dayDelta({ uvMax: 3, tmax: 12, ...td }, e); const top = AGING_KEYS.map((k) => [k, d[k] * this.vis(k)]).filter(([, v]) => v > 1e-5).sort((a, b) => b[1] - a[1]).slice(0, 3);
      $('#trToday').innerHTML = `<b>Today in London</b> ${td.rainMM.toFixed(1)} mm rain · ${td.sunH.toFixed(1)} h sun · ${Math.round(td.humid)}% humidity${td.frostH ? ` · ${td.frostH.toFixed(0)} h frost` : ''} <i>→</i> <b>on this piece</b> ${top.length ? top.map(([k, v]) => `<span style="--c:${this.BARC[k]}">${AGING_LABEL[k]} +${(v * 100).toFixed(2)}%</span>`).join(' ') : 'nothing today'}`; }
    else $('#trToday').innerHTML = '';
    this.flow(e, now); this.timeline(); const sl = $('#trSl'); sl.max = Math.max(0, H.days.length - 1); sl.value = sl.max; this.scrub(+sl.max, true);
    this.el.classList.remove('peek'); this.el.hidden = false;
  }
  summary(id) { const e = this.M.exposureOf(id), H = this.history(id, e), K = this.kinds(id); const vis = (k) => K.reduce((s, [kind, share]) => s + share * ((SENS[kind] || SENS.fabric)[k] || 0), 0);
    const td = this.getWeather?.()?.today; const today = td ? dayDelta({ uvMax: 3, tmax: 12, ...td }, e) : null; return { e, H, K, vis, today, td, now: this.M.stateOf(id), KIND_EN }; }
  vis(k) { return this.K.reduce((s, [kind, share]) => s + share * ((SENS[kind] || SENS.fabric)[k] || 0), 0); } // how much of a change this mix of materials can show
  flow(e, now) {
    const H = this.H, W = 1060, Hh = 330, X = [20, 290, 560, 850], NW = 170, Wd = (v) => Math.max(2, v);
    const inAmt = { damp: H.tot.n ? (H.tot.humid / H.tot.n) / 100 * 0.5 + Math.min(1, H.tot.rain / 900) * 0.5 : 0, sun: Math.min(1, H.tot.sun / 1800), frost: Math.min(1, H.tot.frost / 300) };
    const spotAmt = { damp: e.wet, sun: e.sun, frost: e.cold };
    const raw = Object.fromEntries(AGING_KEYS.map((k) => [k, now[k] || 0])), shown = Object.fromEntries(AGING_KEYS.map((k) => [k, Math.min(1, (now[k] || 0) * this.vis(k))]));
    const y3 = (i) => 30 + i * 42, y1 = (i) => 60 + i * 90;
    let svg = `<svg viewBox="0 0 ${W} ${Hh}" width="100%">`;
    const head = ['Weather since June', 'This spot', 'Change from the weather', 'What its materials show'];
    head.forEach((t, i) => { svg += `<text x="${X[i]}" y="14" class="hd">${t}</text>`; });
    const link = (x0, y0, x1, y1, w, col, op = 0.45) => { const mx = (x0 + x1) / 2; svg += `<path d="M${x0},${y0} C${mx},${y0} ${mx},${y1} ${x1},${y1}" stroke="${col}" stroke-width="${Wd(w)}" fill="none" stroke-opacity="${op}"/>`; };
    // weather → spot
    IN.forEach((g, i) => link(X[0] + NW, y1(i) + 14, X[1], y1(i) + 14, inAmt[g.k] * 22, g.col));
    // spot → change: width by how much each source added to each change
    const total = Object.fromEntries(AGING_KEYS.map((k) => [k, IN.reduce((s, g) => s + (H.src[g.k][k] || 0), 0)]));
    IN.forEach((g, i) => AGING_KEYS.forEach((k, j) => { const v = H.src[g.k][k] || 0; if (v > 1e-4) link(X[1] + NW, y1(i) + 14, X[2], y3(j) + 12, Math.min(1, v) * 26 + 1, g.col, 0.35); }));
    // change → shown on its materials
    AGING_KEYS.forEach((k, j) => link(X[2] + NW, y3(j) + 12, X[3], y3(j) + 12, shown[k] * 22, this.BARC[k], shown[k] > 0.01 ? 0.6 : 0.12));
    const node = (x, y, h, col, label, sub, val) => { svg += `<rect x="${x}" y="${y}" width="${NW}" height="${h}" rx="6" fill="#fff" stroke="${col}" stroke-width="1.4"/><rect x="${x}" y="${y}" width="5" height="${h}" rx="2" fill="${col}"/>
      <text x="${x + 12}" y="${y + 16}" class="nl">${label}</text>${sub ? `<text x="${x + 12}" y="${y + h - 7}" class="ns">${sub}</text>` : ''}${val != null ? `<text x="${x + NW - 8}" y="${y + 16}" class="nv" text-anchor="end">${val}</text>` : ''}`; };
    const T = H.tot; const inTxt = { damp: `${Math.round(T.rain)} mm · ${T.n ? Math.round(T.humid / T.n) : 0}% hum.`, sun: `${Math.round(T.sun)} h of sun`, frost: `${Math.round(T.frost)} h of frost` };
    IN.forEach((g, i) => node(X[0], y1(i), 52, g.col, g.label, inTxt[g.k], ''));
    const spTxt = { damp: e.wet > 0.55 ? 'wet: water close by' : e.wet < 0.25 ? 'dry: under a roof' : 'normal ground', sun: e.sun > 0.7 ? 'open sky' : e.sun < 0.35 ? 'shaded' : 'part shade', frost: e.cold > 0.7 ? 'open to frost' : 'some shelter' };
    IN.forEach((g, i) => node(X[1], y1(i), 52, g.col, ['Damp here', 'Sun here', 'Cold here'][i], spTxt[g.k], pct(spotAmt[g.k])));
    AGING_KEYS.forEach((k, j) => node(X[2], y3(j), 34, this.BARC[k], `${AGING_LABEL[k]} ${ZH[k]}`, null, pct(raw[k])));
    AGING_KEYS.forEach((k, j) => node(X[3], y3(j), 34, this.BARC[k], `${AGING_LABEL[k]}`, null, this.vis(k) < 0.02 ? 'cannot show' : pct(shown[k])));
    svg += '</svg>';
    const best = AGING_KEYS.slice().sort((a, b) => shown[b] - shown[a])[0], why = IN.slice().sort((a, b) => (H.src[b.k][best] || 0) - (H.src[a.k][best] || 0))[0];
    this.el.querySelector('#trFlow').innerHTML = svg + `<p class="why">Its strongest change is <b style="color:${this.BARC[best]}">${AGING_LABEL[best].toLowerCase()}</b> (${pct(shown[best])}), mostly from <b>${why.label.toLowerCase()}</b> ${why.k === 'damp' ? `— ${Math.round(T.rain)} mm of rain on a spot that is ${pct(e.wet)} damp` : why.k === 'sun' ? `— ${Math.round(T.sun)} hours of sun on a spot that is ${pct(e.sun)} open` : `— ${Math.round(T.frost)} hours of frost`}; its ${this.K.map(([k]) => KIND_EN[k]).join(' and ') || 'materials'} ${this.vis(best) > 0.6 ? 'take it fully' : 'take only part of it'}.${total.rust > 0.05 && this.vis('rust') < 0.02 ? ' The weather would rust steel here, but there is no steel in it.' : ''}</p>`;
  }
  timeline() {
    const cv = this.el.querySelector('#trCv'), g = cv.getContext('2d'), D = this.H.days, Wc = cv.width, Hc = cv.height, L = 40, R = 14, top = 12, mid = 160, bot = Hc - 22;
    g.clearRect(0, 0, Wc, Hc); g.font = '10px IBM Plex Mono, monospace'; g.fillStyle = '#8a7d6c';
    if (!D.length) { g.fillText('No weather logged yet.', L, 40); return; }
    const x = (i) => L + (i / Math.max(1, D.length - 1)) * (Wc - L - R), maxR = Math.max(10, ...D.map((d) => d.rain));
    // the weather underneath: daily rain as bars, sunshine as a line
    for (let i = 0; i < D.length; i++) { const h = (D[i].rain / maxR) * (bot - mid - 6); g.fillStyle = 'rgba(79,127,166,.55)'; g.fillRect(x(i) - 1.2, bot - h, 2.4, h); }
    g.strokeStyle = 'rgba(217,164,65,.8)'; g.lineWidth = 1.2; g.beginPath(); D.forEach((d, i) => { const y = bot - (Math.min(14, d.sun) / 14) * (bot - mid - 6); i ? g.lineTo(x(i), y) : g.moveTo(x(i), y); }); g.stroke();
    g.fillStyle = '#4f7fa6'; g.fillText('rain', 4, bot - 4); g.fillStyle = '#b8862e'; g.fillText('sun', 4, mid + 14);
    // what it did: each change as it built up (what its materials can show)
    g.strokeStyle = 'rgba(60,50,40,.12)'; g.beginPath(); g.moveTo(L, mid); g.lineTo(Wc - R, mid); g.stroke();
    for (const k of AGING_KEYS) { const vk = this.vis(k); if (vk < 0.02) continue; g.strokeStyle = this.BARC[k]; g.lineWidth = 2; g.beginPath(); D.forEach((d, i) => { const y = mid - 6 - Math.min(1, d.st[k] * vk) * (mid - top - 10); i ? g.lineTo(x(i), y) : g.moveTo(x(i), y); }); g.stroke(); }
    g.fillStyle = '#8a7d6c'; g.fillText('100%', 4, top + 8); g.fillText('0', 4, mid - 4);
    const months = new Set(); D.forEach((d, i) => { const m = d.date.slice(0, 7); if (!months.has(m)) { months.add(m); g.fillStyle = '#8a7d6c'; g.fillText(new Date(d.date + 'T12:00').toLocaleDateString('en-GB', { month: 'short' }), x(i), Hc - 6); g.fillStyle = 'rgba(60,50,40,.1)'; g.fillRect(x(i), top, 1, bot - top); } });
    this.base = g.getImageData(0, 0, Wc, Hc); this.xOf = x;
  }
  scrub(i, quiet) {
    const D = this.H?.days; if (!D?.length || !this.id) return; i = Math.max(0, Math.min(D.length - 1, i)); const d = D[i], last = i === D.length - 1;
    const cv = this.el.querySelector('#trCv'), g = cv.getContext('2d'); if (this.base) g.putImageData(this.base, 0, 0);
    g.strokeStyle = '#2c2620'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(this.xOf(i), 8); g.lineTo(this.xOf(i), cv.height - 20); g.stroke();
    const top = AGING_KEYS.map((k) => [k, d.st[k] * this.vis(k)]).filter(([, v]) => v > 0.005).sort((a, b) => b[1] - a[1]).slice(0, 4);
    this.el.querySelector('#trAt').innerHTML = `<b>${fmtD(d.date)}</b> · ${d.rain.toFixed(1)} mm · ${d.sun.toFixed(1)} h sun · ${top.length ? top.map(([k, v]) => `<span style="--c:${this.BARC[k]}">${AGING_LABEL[k]} ${pct(v)}</span>`).join(' ') : 'as new'}${last ? ' · <i>today (weather only; mood growth not shown)</i>' : ''}`;
    if (quiet) return;
    // the piece in the garden goes back to that day
    const M = this.M; if (!this.prevPreview) this.prevPreview = { v: M.preview }; M.preview = { ...(this.prevPreview.v || {}), [this.id]: last ? M.aging.state[this.id] || d.st : d.st }; M.refreshAging(this.id);
  }
  release() { if (this.prevPreview && this.id) { this.M.preview = this.prevPreview.v; this.M.refreshAging(this.id); } this.prevPreview = null; }
  close() { this.release(); this.el.hidden = true; this.id = null; }
}
