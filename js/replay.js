// Replay: the whole garden from 1 June to today in under a minute.
// Every piece ages together, day by day, under that day's real London weather; the camera rises over the site and
// comes down the avenue at the end. A date, the rain and sun so far, and the season's rain strip run along the bottom.
import * as THREE from 'three';
import { dayDelta, addDelta, emptyState, AGING_KEYS } from './aging.js';
import { daylight, hourOf } from './weather.js';

const SECS = 48; // length of the replay
export class Replay {
  constructor(o) {
    Object.assign(this, o); this.on = false;
    const b = document.createElement('button'); b.id = 'bReplay'; b.title = 'Replay the garden from 1 June to today'; b.textContent = '▶ Replay Jun → today';
    const ref = document.querySelector('#bChg') || document.querySelector('#bArch'); if (ref) ref.after(b); else document.body.appendChild(b); b.onclick = () => (this.on ? this.stop() : this.start());
    const d = this.el = document.createElement('div'); d.id = 'replay'; d.hidden = true;
    d.innerHTML = `<div class="t"><div class="k">THE BAUHAUS GARDEN · JUNE → TODAY</div><div id="rpDate"></div><div id="rpSub"></div></div>
      <div class="s"><canvas id="rpStrip" width="1200" height="60"></canvas></div><button id="rpStop">■ Stop (Esc)</button>`;
    document.body.appendChild(d); d.querySelector('#rpStop').onclick = () => this.stop();
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.on) this.stop(); });
  }
  prepare() { // every piece's state on every logged day
    const W = this.getW(), log = (W.log || []).filter((d) => d.date >= this.START).sort((a, b) => a.date.localeCompare(b.date));
    const ids = [...this.M.exhibits.keys()], per = new Map();
    for (const id of ids) { const e = this.M.exposureOf(id), start = W.repairedOn?.[id] || this.START, st = emptyState(), list = [];
      for (const d0 of log) { if (d0.date >= start && !this.M.jars.has(id)) addDelta(st, dayDelta({ uvMax: 3, tmax: 12, ...d0 }, e)); list.push(AGING_KEYS.map((k) => st[k])); }
      per.set(id, list); }
    let rain = 0, sun = 0; const acc = log.map((d) => ({ rain: (rain += d.rainMM || 0), sun: (sun += d.sunH || 0) }));
    return { log, per, acc };
  }
  start() {
    const M = this.M; if (M.held) { this.toast?.('Place the piece first'); return; }
    this.D = this.prepare(); if (!this.D.log.length) { this.toast?.('No weather logged yet'); return; }
    this.keep = { preview: M.preview, atmo: M.atmo && { ...M.atmo }, /* a copy: the sky object is changed in place during the replay */ cam: M.camera.position.clone(), tgt: M.controls.target.clone(), maxD: M.controls.maxDistance, minD: M.controls.minDistance };
    M.controls.maxDistance = 400; M.tween = null; this.on = true;
    this.setAtmo = M.setAtmosphere.bind(M); M.setAtmosphere = (a) => { this.liveAtmo = a; }; /* hold the sky: the live weather is kept aside and comes back at the end */ this.t0 = performance.now(); this.last = -1;
    document.body.classList.add('replaying'); this.el.hidden = false; document.querySelector('#bReplay').textContent = '■ Stop replay'; this.strip();
    const step = () => { if (!this.on) return; try { this.frame((performance.now() - this.t0) / 1000); } catch (err) { console.error('replay', err); } requestAnimationFrame(step); }; requestAnimationFrame(step);
  }
  frame(t) {
    const M = this.M, D = this.D, n = D.log.length, k = Math.min(1, t / SECS), i = Math.min(n - 1, Math.floor(k * n));
    // the camera: a slow climb and turn over the whole site, then down onto the cemetery avenue for the last days
    const c = new THREE.Vector3(-11, 0, -12), a = -2.2 + k * 2.6, rise = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3, ease = rise * rise * (3 - 2 * rise);
    const far = new THREE.Vector3(c.x + Math.cos(a) * 82, 46, c.z + Math.sin(a) * 82), near = new THREE.Vector3(-42.5, 3.4, 19);
    M.camera.position.copy(near).lerp(far, ease); M.controls.target.copy(new THREE.Vector3(-14, 1, 19)).lerp(c, ease); M.tween = null;
    if (i !== this.last) { this.last = i; const d = D.log[i];
      M.preview = {}; for (const [id, list] of D.per) M.preview[id] = Object.fromEntries(AGING_KEYS.map((key, j) => [key, list[i][j]])); M.refreshAllAging();
      const kind = d.rainMM > 14 ? 'thunder' : d.frostH > 6 && (d.tmax ?? 10) < 2 ? 'snow' : d.rainMM > 2 ? 'rain' : d.sunH > 6 ? 'clear' : d.sunH > 2.5 ? 'cloudy' : 'overcast';
      const cloud = { clear: 0.1, cloudy: 0.5, overcast: 0.92, rain: 1, thunder: 1, snow: 0.95 }[kind];
      const doy = (Date.parse(d.date) - Date.parse(d.date.slice(0, 4) + '-01-01')) / 864e5, len = 12.2 + 4.4 * Math.cos((doy - 172) / 365 * 2 * Math.PI), dst = d.date > d.date.slice(0, 4) + '-03-29' && d.date < d.date.slice(0, 4) + '-10-25' ? 1 : 0; // London day length when the log has no sunrise
      const sr = d.sunrise ? hourOf(d.sunrise) : 12.05 + dst - len / 2, ss = d.sunset ? hourOf(d.sunset) : 12.05 + dst + len / 2;
      this.setAtmo({ ...daylight(13, sr, ss), cloud, kind, az: 0.3 });
      const date = new Date(d.date + 'T12:00'); const ic = { clear: '☀', cloudy: '⛅', overcast: '☁', rain: '☂', thunder: 'ϟ', snow: '❄' }[kind];
      this.el.querySelector('#rpDate').textContent = date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
      this.el.querySelector('#rpSub').innerHTML = `${ic} ${(d.rainMM || 0).toFixed(1)} mm · ${(d.sunH || 0).toFixed(1)} h sun &nbsp;|&nbsp; day ${i + 1} of ${n} · ${Math.round(D.acc[i].rain)} mm of rain and ${Math.round(D.acc[i].sun)} h of sun so far`;
      this.mark(i); }
    if (k >= 1) { if (!this.endT) this.endT = performance.now(); if (performance.now() - this.endT > 3500) this.stop(); }
  }
  strip() { // the whole season's rain as a strip; a marker runs along it
    const cv = this.el.querySelector('#rpStrip'), g = cv.getContext('2d'), L = this.D.log, mr = Math.max(10, ...L.map((d) => d.rainMM || 0));
    g.clearRect(0, 0, cv.width, cv.height); L.forEach((d, i) => { const x = (i / Math.max(1, L.length - 1)) * (cv.width - 4) + 2, h = ((d.rainMM || 0) / mr) * 44; g.fillStyle = 'rgba(160,200,230,.75)'; g.fillRect(x - 1.5, 50 - h, 3, h); g.fillStyle = `rgba(255,210,120,${Math.min(1, (d.sunH || 0) / 12)})`; g.fillRect(x - 1.5, 52, 3, 6); });
    const months = new Set(); g.fillStyle = 'rgba(255,255,255,.6)'; g.font = '11px IBM Plex Mono, monospace'; L.forEach((d, i) => { const m = d.date.slice(0, 7); if (!months.has(m)) { months.add(m); g.fillText(new Date(d.date + 'T12:00').toLocaleDateString('en-GB', { month: 'short' }), (i / Math.max(1, L.length - 1)) * (cv.width - 4) + 4, 12); } });
    this.base = g.getImageData(0, 0, cv.width, cv.height);
  }
  mark(i) { const cv = this.el.querySelector('#rpStrip'), g = cv.getContext('2d'); g.putImageData(this.base, 0, 0); const x = (i / Math.max(1, this.D.log.length - 1)) * (cv.width - 4) + 2; g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, 0, cv.width - x, cv.height); g.fillStyle = '#fff'; g.fillRect(x - 1, 0, 2, cv.height); }
  stop() {
    if (!this.on) return; const M = this.M, K = this.keep; this.on = false; this.endT = null; this.atmo = null;
    M.setAtmosphere = this.setAtmo; M.preview = K.preview; M.refreshAllAging(); const back = this.liveAtmo || K.atmo; this.liveAtmo = null; if (back) M.setAtmosphere(back); M.controls.maxDistance = K.maxD;
    M.tween = { t0: performance.now(), dur: 1800, fromT: M.controls.target.clone(), fromC: M.camera.position.clone(), toT: K.tgt, toC: K.cam };
    document.body.classList.remove('replaying'); this.el.hidden = true; document.querySelector('#bReplay').textContent = '▶ Replay Jun → today';
  }
}
