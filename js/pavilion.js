// The 301st Piece — a room of its own, reached from the two circles at the end of the Legacy garden.
// A visitor gives 36 seconds of weather (12 beats of 3 s). Every beat the piece in the garden whose ageing best matches
// that weather gives up a fragment; the fragments are fused onto a new piece of furniture: the 301st of the archive.
//   London's real weather → the walls (stains) · the visitor's hands → the openings · the visitor's face → the growth.
// The originals stay in the garden and only get a bronze ring. Every new piece is kept (localStorage) and keeps ageing.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { MoodReader, TH as MOOD_TH } from './mood.js?v=7';

const V3 = THREE.Vector3;
const KEYS = ['moss', 'fungus', 'rust', 'mould', 'fade', 'crack', 'yellow'];
const KZH = { moss: '青苔', fungus: '菌类', rust: '锈蚀', mould: '霉斑', fade: '褪色', crack: '开裂', yellow: '泛黄' };
const KCOL = { moss: '#6f8f4e', fungus: '#b39a70', rust: '#a8502a', mould: '#46544b', fade: '#b5a582', crack: '#6e655c', yellow: '#c9a94a' };
const RATE = { // the same as the left hand's weather in the garden (handweather.js)
  rain: { moss: 0.006, fungus: 0.003, rust: 0.008, mould: 0.005, crack: 0.001, yellow: 0.001 },
  storm: { moss: 0.009, fungus: 0.005, rust: 0.013, mould: 0.008, crack: 0.003, yellow: 0.001 },
  sun: { fade: 0.006, yellow: 0.004, crack: 0.002 },
  snow: { crack: 0.004, rust: 0.003, mould: 0.002 },
  fog: { mould: 0.004, moss: 0.002, rust: 0.002 } };
const WX = { rain: ['✋', 'rain', '雨'], storm: ['⚡', 'storm', '暴雨'], sun: ['✊', 'sun', '晴'], snow: ['✌', 'snow', '雪'], fog: ['👋', 'fog', '雾'], none: ['☁', 'London', '伦敦'] };
const FACE = { smile: ['☺', 'smile', '笑'], frown: ['☹', 'frown', '皱眉'], surprise: ['😮', 'surprise', '惊讶'], neutral: ['·', 'calm', '平静'], closed: ['◡', 'calm', '平静'] };
const PART = { leg: ['a leg / rail', '腿 / 横档'], panel: ['a panel / seat', '板 / 座面'], body: ['a body', '主体'] };
const BEATS = 12, BEAT_MS = 3000, STORE = 'bg.pavilions';
// ---- the 301st piece: one continuous surface, in the manner of Zaha Hadid's furniture (Z-Chair, Moraine, Mesa) —
//      it rises from the floor, folds into a seat, a back, a top, and lands again. The twelve fragments are set into swellings of it.
//      What kind of furniture it becomes, and how it flows, are read from the ritual. ----
const NK = ['H', 'kw', 'roof', 'wobK', 'h2', 'sweep', 'rs', 'lean', 'flare', 'storm', 'twist'];
// ---------- the designer's hand: sliders that adjust a piece after the weather has made it (rec.adj; 1 / 0 = as the weather left it) ----------
const ADJ0 = { H: 1, kw: 1, lean: 0, twist: 1, roof: 1, wob: 1, holeSize: 1, holeCount: 1, vines: 1, leaves: 1, flowers: 1, mush: 1, moss: 1 };
const adjOf = (rec) => ({ ...ADJ0, ...(rec?.adj || {}) });
const ADJ_UI = [ // wide ranges: pulled to the end, each one changes the piece a lot
  ['Form 形体', [['H', 'Height 高度', 0.5, 2.0], ['kw', 'Width 宽度', 0.5, 1.8], ['lean', 'Lean 倾斜', -0.5, 0.5], ['twist', 'Twist 扭转', 0, 3], ['roof', 'Top curl 顶边内卷', 0.5, 1.8], ['wob', 'Waves 起伏', 0.3, 3]]],
  ['Openings 开孔', [['holeSize', 'Size 大小', 0.4, 2.6], ['holeCount', 'Number 数量', 0, 3]]],
  ['Growth 生长', [['vines', 'Vines 藤蔓', 0, 5], ['leaves', 'Leaves 叶子', 0, 3], ['flowers', 'Flowers 花', 0, 6], ['mush', 'Mushrooms 蘑菇', 0, 4], ['moss', 'Moss 苔藓', 0, 3]]]];
const adjLabel = (k, v) => (k === 'lean' ? `${v >= 0 ? '+' : ''}${Math.round(v * 100)}` : `${v >= 1 ? '+' : ''}${Math.round((v - 1) * 100)}%`);
const TYPES = { chair: ['flowing chair', '流线椅', 'calm, or London alone 平静或伦敦'], armchair: ['enveloping armchair', '包裹扶手椅', 'rain and storm 雨和暴雨'], lounge: ['wave chaise', '波浪躺椅', 'sun 晴天'], cabinet: ['cocoon cabinet', '茧形柜', 'fog and mould 雾和霉斑'], table: ['flowing table', '流线桌', 'snow and cracks 雪和开裂'] };
const ord = (n) => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');
const UP = new V3(0, 1, 0), V = (x, y, z) => new V3(x, y, z);
const rng = (a) => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pct = (v) => `${Math.round(v * 100)}%`;
const top = (o, n = 2) => Object.entries(o).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);
const NSF = 150, NVF = 18, PW = 1024, PH = 256;
let FORM = null;
function formFrom(rec) {
  const d = rec?.donors || [], n = Math.max(1, d.length), f = {}; KEYS.forEach((k) => (f[k] = 0)); d.forEach((x) => (f[x.key] += 1 / n));
  const b = rec?.beats || [], m = Math.max(1, b.length), w = { rain: 0, storm: 0, sun: 0, snow: 0, fog: 0, none: 0 }, F = { smile: 0, frown: 0, surprise: 0 };
  b.forEach((x) => { w[x.w] = (w[x.w] || 0) + 1 / m; if (F[x.f] != null) F[x.f] += 1 / m; });
  const wet = w.rain + w.storm, cl = (x, a, z) => Math.max(a, Math.min(z, x));
  const P = { f, w, F,
    H: cl(2.9 + 0.9 * w.sun + 0.6 * f.fade - 0.7 * (f.moss + f.mould) - 0.4 * F.frown + 0.5 * F.surprise, 2.3, 4.0),
    kw: cl(1 + 0.35 * (f.moss + f.mould + f.fungus) + 0.15 * wet - 0.25 * f.fade - 0.15 * w.sun, 0.75, 1.4),
    roof: cl(1 - 0.35 * w.sun + 0.2 * w.storm + 0.1 * F.frown, 0.6, 1.18),
    wobK: cl(1 + 1.6 * (f.rust + f.crack) + 0.8 * w.storm - 0.6 * f.moss, 0.4, 3), h2: 0.28 * (f.rust + f.crack) + 0.15 * w.storm,
    sweep: cl(1.4 + 0.35 * w.fog + 0.2 * f.mould + 0.1 * wet - 0.3 * w.sun, 1.0, 1.85) * Math.PI,
    rs: cl(1 + 0.18 * f.fade + 0.12 * w.sun - 0.15 * w.snow - 0.1 * f.crack, 0.8, 1.25),
    lean: 0.2 * F.frown - 0.14 * F.smile, flare: 0.7 * F.surprise, storm: w.storm, twist: 1 };
  const A = adjOf(rec); P.H *= A.H; P.kw *= A.kw; P.lean += A.lean; P.roof *= A.roof; P.wobK *= A.wob; P.twist = A.twist; // the designer's hand, on top of the weather
  return P;
}
function typeFrom(P) { const { w, f } = P, s = { chair: 0.3 + 0.8 * w.none, armchair: w.rain + w.storm + 0.4 * (f.rust + f.moss), lounge: w.sun + 0.4 * (f.fade + f.yellow), cabinet: w.fog + 0.5 * (f.mould + f.fungus), table: w.snow + 0.5 * f.crack };
  return Object.entries(s).sort((a, b) => b[1] - a[1])[0][0]; }
function describeForm(P) { const o = [];
  if (P.H > 3.2) o.push('taller, lifted 更高更轻扬 (sun / fading)'); if (P.H < 2.65) o.push('lower, pressed down 更低更压 (moss / mould / frown)');
  if (P.kw > 1.12) o.push('thicker, fuller surface 曲面更厚更饱满 (damp)'); if (P.kw < 0.9) o.push('thinner, lighter surface 曲面更薄更轻 (sun)');
  if (P.roof < 0.85) o.push('opens and reclines 更打开、更后仰 (sun)'); if (P.roof > 1.06) o.push('curls in 向内卷起 (storm)');
  if (P.wobK > 1.5 || P.h2 > 0.08) o.push('the surface twists, like wrung cloth 曲面扭转如拧过的布 (rust / cracks)'); if (P.wobK < 0.8) o.push('smooth flow 流线平滑 (moss)');
  if (P.sweep > 1.55 * Math.PI) o.push('deeper 更深 (fog / mould)'); if (P.sweep < 1.25 * Math.PI) o.push('shallower 更浅 (sun)');
  if (P.rs < 0.92) o.push('narrower 更窄 (snow / cracks)'); if (P.rs > 1.1) o.push('wider 更宽 (fading / sun)');
  if (P.lean > 0.06) o.push('leans inwards 向内收拢 (frown)'); if (P.lean < -0.05) o.push('opens outwards 向外舒展 (smile)'); if (P.flare > 0.15) o.push('feet flare out 落地处张开 (surprise)');
  return o.length ? o : ['close to the calm form 接近平静时的形态']; }
// the designs: each a few strips, given as control points [x, y, z, width, flags], an "across" direction, and twelve sockets [strip, s, v, side]
const X1 = V(1, 0, 0), Z1 = V(0, 0, 1);
const shellCtrl = (pts, curl, g) => pts.map(([x, z, h], i) => { const k = Math.sin((i / (pts.length - 1)) * Math.PI), c = curl * k, inw = V(-x, 0, -z).normalize(); return { p: V(x, (h * Math.cos(c)) / 2, z), w: h, a: UP.clone().multiplyScalar(Math.cos(c)).addScaledVector(inw, Math.sin(c)), foot: false, shell: true }; });
const DESIGNS = {
  chair: (g) => ({ strips: [{ id: 'body', moss: 'ends', ctrl: [[0, 0.004, 0.34, 0.5, 'foot'], [0, 0.004, 0.08, 0.46, 'foot'], [0, 0.1, -0.13, 0.34], [0, 0.28, -0.06, 0.3], [0, 0.42, 0.22, 0.44], [0, 0.44, 0.02, 0.47], [0, 0.46, -0.16, 0.45, 'back'], [0, 0.67, -0.25, 0.42, 'back'], [0, 0.88, -0.3, 0.4, 'back']].map(([x, y, z, w, fl]) => ({ p: V(x, y, z), w, a: X1, foot: fl === 'foot', back: fl === 'back' })) }],
    sk: [[0, 0.05, 0.2, 1], [0, 0.12, 0.8, 1], [0, 0.25, 0.5, -1], [0, 0.36, 0.25, 1], [0, 0.42, 0.75, -1], [0, 0.52, 0.2, 1], [0, 0.6, 0.8, 1], [0, 0.68, 0.45, 1], [0, 0.78, 0.2, -1], [0, 0.82, 0.78, 1], [0, 0.92, 0.35, 1], [0, 0.96, 0.7, -1]], mark: [0, 0.88, 0.5] }),
  armchair: (g) => ({ strips: [
      { id: 'shell', moss: 'v0', ctrl: shellCtrl([[-0.36, 0.3, 0.5], [-0.42, 0.02, 0.64], [-0.3, -0.28, 0.86], [0, -0.38, 0.96], [0.3, -0.28, 0.86], [0.42, 0.02, 0.64], [0.36, 0.3, 0.5]], 0.32 * g.curl, g) },
      { id: 'seat', moss: 'ends', ctrl: [[0, 0.004, 0.4, 0.5, 'foot'], [0, 0.2, 0.33, 0.52], [0, 0.4, 0.2, 0.56], [0, 0.4, -0.08, 0.58], [0, 0.42, -0.3, 0.6]].map(([x, y, z, w, fl]) => ({ p: V(x, y, z), w, a: X1, foot: fl === 'foot' })) }],
    sk: [[0, 0.1, 0.4, 1], [0, 0.2, 0.75, -1], [0, 0.3, 0.3, 1], [0, 0.42, 0.7, 1], [0, 0.58, 0.7, 1], [0, 0.7, 0.3, 1], [0, 0.8, 0.75, -1], [0, 0.9, 0.4, 1], [1, 0.15, 0.3, 1], [1, 0.35, 0.7, 1], [1, 0.6, 0.25, 1], [1, 0.8, 0.7, 1]], mark: [0, 0.5, 0.72] }),
  lounge: (g) => ({ strips: [{ id: 'wave', moss: 'ends', ctrl: [[0, 0.004, 0.85, 0.5, 'foot'], [0, 0.3, 0.62, 0.52], [0, 0.47, 0.28, 0.54], [0, 0.36, -0.02, 0.56], [0, 0.52, -0.34, 0.54, 'back'], [0, 0.72, -0.56, 0.5, 'back'], [0, 0.7, -0.74, 0.46, 'back'], [0, 0.42, -0.8, 0.4], [0, 0.004, -0.66, 0.44, 'foot']].map(([x, y, z, w, fl]) => ({ p: V(x, y, z), w, a: X1, foot: fl === 'foot', back: fl === 'back' })) }],
    sk: [[0, 0.06, 0.3, 1], [0, 0.14, 0.75, -1], [0, 0.24, 0.4, 1], [0, 0.33, 0.8, 1], [0, 0.42, 0.25, 1], [0, 0.5, 0.65, 1], [0, 0.58, 0.3, -1], [0, 0.66, 0.75, 1], [0, 0.74, 0.4, 1], [0, 0.82, 0.7, -1], [0, 0.88, 0.25, 1], [0, 0.95, 0.6, 1]], mark: [0, 0.64, 0.5] }),
  cabinet: (g) => ({ strips: [
      { id: 'cocoon', moss: 'v0', ctrl: shellCtrl([[0.3, 0.24, 1.0], [0.44, -0.04, 1.15], [0.3, -0.32, 1.25], [0, -0.4, 1.3], [-0.3, -0.32, 1.25], [-0.44, -0.04, 1.15], [-0.3, 0.24, 1.0]], 0.42 * g.curl, g) },
      { id: 'shelf1', moss: 'none', ctrl: [[-0.38, 0.42, -0.06, 0.36], [0, 0.44, 0.02, 0.44], [0.38, 0.42, -0.06, 0.36]].map(([x, y, z, w]) => ({ p: V(x, y, z), w, a: Z1 })) },
      { id: 'shelf2', moss: 'none', ctrl: [[-0.36, 0.82, -0.08, 0.34], [0, 0.85, -0.02, 0.42], [0.36, 0.82, -0.08, 0.34]].map(([x, y, z, w]) => ({ p: V(x, y, z), w, a: Z1 })) }],
    sk: [[0, 0.08, 0.3, -1], [0, 0.16, 0.7, -1], [0, 0.28, 0.4, -1], [0, 0.38, 0.8, -1], [0, 0.5, 0.25, -1], [0, 0.5, 0.65, 1], [0, 0.62, 0.8, -1], [0, 0.72, 0.4, -1], [0, 0.84, 0.7, -1], [0, 0.92, 0.3, -1], [1, 0.5, 0.5, 1], [2, 0.4, 0.5, 1]], mark: [0, 0.5, 0.82] }),
  table: (g) => ({ strips: [
      { id: 'top', moss: 'ends', ctrl: [[-0.56, 0.004, 0, 0.34, 'foot'], [-0.47, 0.36, 0, 0.26], [-0.3, 0.7, 0, 0.62], [0, 0.74, 0, 0.76], [0.3, 0.7, 0, 0.62], [0.47, 0.36, 0, 0.26], [0.56, 0.004, 0, 0.34, 'foot']].map(([x, y, z, w, fl]) => ({ p: V(x, y, z), w, a: Z1, foot: fl === 'foot' })) },
      { id: 'cross', moss: 'ends', ctrl: [[0, 0.004, -0.44, 0.26, 'foot'], [0, 0.36, -0.3, 0.2], [0, 0.64, 0, 0.32], [0, 0.36, 0.3, 0.2], [0, 0.004, 0.44, 0.26, 'foot']].map(([x, y, z, w, fl]) => ({ p: V(x, y, z), w, a: X1, foot: fl === 'foot' })) }],
    sk: [[0, 0.08, 0.5, 1], [0, 0.18, 0.4, 1], [0, 0.35, 0.25, 1], [0, 0.45, 0.7, 1], [0, 0.55, 0.3, 1], [0, 0.65, 0.75, 1], [0, 0.82, 0.6, 1], [0, 0.92, 0.5, 1], [1, 0.12, 0.5, 1], [1, 0.3, 0.5, -1], [1, 0.7, 0.5, -1], [1, 0.88, 0.5, 1]], mark: [0, 0.5, 0.2] }) };
// a strip: its spine through the control points, with width and "across" direction carried along
function prepStrip(S, g, ph) {
  S.ctrl = S.ctrl.map((c) => { const p = c.p.clone(); p.y *= g.Hk; p.x *= g.S * (1 - g.lean * Math.max(0, p.y) * 0.6); p.z *= c.shell ? g.S : g.D; if (c.back) p.z -= g.recl * 0.25 * (p.y / 0.9);
    let w = c.w * Math.pow(g.T, 0.5) * (c.shell ? g.Hk : 1); if (c.foot) { w *= 1 + g.flare * 0.8; p.x *= 1 + g.flare * 0.3; p.y = 0.015 * g.T + 0.003; } if (c.shell) p.y = w / 2 * c.a.y - 0.004; return { ...c, p, w }; });
  S.curve = new THREE.CatmullRomCurve3(S.ctrl.map((c) => c.p), false, 'centripetal'); S.L = S.curve.getLength(); S.t = 0.034 * g.T; S.ph = ph; S.shell = !!S.ctrl[0].shell; S.wob = 0.01 * Math.max(0, g.wobK - 1); S.rip = Math.min(0.12, 0.05 * Math.max(0, g.wobK - 1) + 0.2 * g.h2); // only a slow breathing of the width, never a sawtooth
  S.tw = S.shell ? 0 : Math.max(0, Math.min(0.65, Math.min(0.5, 0.22 * Math.max(0, g.wobK - 1) + 0.8 * g.h2) * (g.twist ?? 1) + 0.3 * Math.max(0, (g.twist ?? 1) - 1))); S.round0 = !S.ctrl[0].foot; S.round1 = !S.ctrl[S.ctrl.length - 1].foot; // rust and cracks twist the surface, like wrung cloth; ends in the air are rounded
  const pts = S.curve.getSpacedPoints(200); S.fr = S.ctrl.map((c) => { let bi = 0, bd = 1e9; pts.forEach((q, i) => { const d = q.distanceToSquared(c.p); if (d < bd) { bd = d; bi = i; } }); return bi / 200; }); S.bumps = []; }
function lerpCtrl(S, s, key) { const fr = S.fr; let i = 0; while (i < fr.length - 2 && s > fr[i + 1]) i++; const k = Math.max(0, Math.min(1, (s - fr[i]) / Math.max(1e-4, fr[i + 1] - fr[i]))); const a = S.ctrl[i][key], b = S.ctrl[i + 1][key]; return typeof a === 'number' ? a + (b - a) * k : a.clone().lerp(b, k); }
function sframe(S, s) { s = Math.max(0, Math.min(1, s)); const p = S.curve.getPointAt(s), T = S.curve.getTangentAt(s), a = lerpCtrl(S, s, 'a'), X = a.clone().addScaledVector(T, -a.dot(T)).normalize();
  if (S.tw) X.applyAxisAngle(T, S.tw * Math.sin(Math.PI * s + S.ph)); const N = new V3().crossVectors(T, X).normalize();
  p.addScaledVector(N, S.wob * Math.sin(s * S.L * 3 + S.ph));
  const round = (x) => (x >= 1 ? 1 : Math.sqrt(Math.max(0, 1 - (1 - x) * (1 - x)))), e = Math.max(0.12, (S.round0 ? round(s / 0.06) : 1) * (S.round1 ? round((1 - s) / 0.06) : 1));
  const W0 = lerpCtrl(S, s, 'w'), W = W0 * (1 + S.rip * Math.sin(2 * Math.PI * s + S.ph * 2) * Math.sin(Math.PI * s)) * e; if (S.shell) p.addScaledVector(X, (W - W0) / 2); // a shell keeps its foot on the floor
  return { p, T, X, N, W }; }
const halfT = (S, v) => (S.t / 2) * (0.28 + 0.72 * Math.sin(Math.PI * v)); // a lens-shaped section: full in the middle, thin and soft at the edges
const bumpAt = (S, s, v, W) => { let o = 0; for (const b of S.bumps) { const ds = (s - b.s) * S.L, dv = (v - b.v) * W; o += b.amp * b.side * Math.exp(-(ds * ds + dv * dv) / 0.012); } return o; };
const sat = (S, s, v) => { const f = sframe(S, s); return f.p.clone().addScaledVector(f.X, (v - 0.5) * f.W).addScaledVector(f.N, bumpAt(S, s, v, f.W)); };
function setForm(rec, P) {
  P = P || formFrom(rec); const type = typeFrom(P), Rn = rng((rec?.seed || 1) + 11);
  const g = { twist: P.twist ?? 1, S: P.rs, Hk: P.H / 2.9, T: P.kw, D: P.sweep / (1.4 * Math.PI), flare: P.flare, lean: P.lean, recl: 1 - P.roof, curl: Math.max(0.3, P.roof + 0.4 * P.storm), wobK: P.wobK, h2: P.h2 };
  const des = DESIGNS[type](g); des.strips.forEach((S) => prepStrip(S, g, Rn() * 6));
  // fusion: where a fragment is set in, the surface swells round it
  (rec?.donors || []).forEach((_, i) => { const [si, s, v, side] = des.sk[i]; des.strips[si].bumps.push({ s, v, side, amp: 0.018 + 0.018 * (0.7 + 0.45 * ((i * 0.43) % 1)) }); });
  let mx = 0; for (const S of des.strips) for (let k = 0; k <= 40; k++) for (const v of [0, 1]) { const q = sat(S, k / 40, v); mx = Math.max(mx, Math.hypot(q.x, q.z)); }
  FORM = { P, type, g, strips: des.strips, sk: des.sk, mark: des.mark, rr: Math.max(0.9, mx + 0.3) }; return FORM;
}
function flowGeo(S) {
  const pos = [], uv = [], idx = [], top = [], bot = [], e0 = [], e1 = [], Vx = (p, u, v) => { pos.push(p.x, p.y, p.z); uv.push(u, v); return pos.length / 3 - 1; };
  for (let i = 0; i <= NSF; i++) { const s = i / NSF, f = sframe(S, s), rt = [], rb = []; for (let j = 0; j <= NVF; j++) { const v = j / NVF, p = f.p.clone().addScaledVector(f.X, (v - 0.5) * f.W).addScaledVector(f.N, bumpAt(S, s, v, f.W)); const ht = halfT(S, v); rt.push(Vx(p.clone().addScaledVector(f.N, ht), s, v)); rb.push(Vx(p.clone().addScaledVector(f.N, -ht), s, v)); }
    top.push(rt); bot.push(rb); e0.push([rt[0], rb[0]]); e1.push([rt[NVF], rb[NVF]]); }
  const q = (a, b, c, d) => idx.push(a, b, c, a, c, d);
  for (let i = 0; i < NSF; i++) { for (let j = 0; j < NVF; j++) { q(top[i][j], top[i + 1][j], top[i + 1][j + 1], top[i][j + 1]); q(bot[i][j], bot[i][j + 1], bot[i + 1][j + 1], bot[i + 1][j]); } q(e0[i][0], e0[i][1], e0[i + 1][1], e0[i + 1][0]); q(e1[i][0], e1[i + 1][0], e1[i + 1][1], e1[i][1]); }
  for (const i of [0, NSF]) for (let j = 0; j < NVF; j++) q(top[i][j], top[i][j + 1], bot[i][j + 1], bot[i][j]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); g.userData.perSlice = NVF * 12 + 12; return g;
}
const circlePts = (r, n = 40) => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r]);
const toUV = (S, s, v, du, dw) => { const s2 = s + du / S.L; return [s2, v + dw / sframe(S, s2).W]; };
function planOpenings(rec) {
  setForm(rec); const R = rng(rec.seed + 7), cnt = {}; for (const d of rec.donors) cnt[d.key] = (cnt[d.key] || 0) + 1;
  const mould = cnt.mould || 0, k = Math.max(0.55, 1 - 0.07 * mould) * 0.24, want = [], n = (key, per) => Math.max(0, Math.round((cnt[key] || 0) / per - mould * 0.15));
  const shape = {
    jagged: (r) => { const N = 11 + Math.floor(R() * 5), a0 = R() * 6; return Array.from({ length: N }, (_, i) => { const a = a0 + (i / N) * Math.PI * 2 + R() * 0.25, rr = r * (i % 2 ? 0.45 + R() * 0.25 : 0.85 + R() * 0.2); return [Math.cos(a) * rr * 1.35, Math.sin(a) * rr]; }); },
    round: (a, b, rot) => Array.from({ length: 44 }, (_, i) => { const t = (i / 44) * Math.PI * 2, x = a * Math.cos(t), y = b * Math.sin(t) * (1 + 0.38 * Math.cos(t)); return [x * Math.cos(rot) - y * Math.sin(rot), x * Math.sin(rot) + y * Math.cos(rot)]; }),
    window: (a, b) => Array.from({ length: 56 }, (_, i) => { const t = (i / 56) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); return [a * Math.sign(c) * Math.pow(Math.abs(c), 0.6), b * Math.sign(s) * Math.pow(Math.abs(s), 1.4)]; }),
    slit: (h, bend) => { const L = [], Rr = []; for (let i = 0; i <= 20; i++) { const t = i / 20, x = bend * Math.sin(Math.PI * t), y = (t - 0.5) * h, w = 0.16 * Math.sin(Math.PI * t) + 0.02; L.push([x - w, y]); Rr.unshift([x + w, y]); } return [...L, ...Rr]; } };
  for (let i = 0; i < n('rust', 1.5); i++) want.push({ kind: 'jagged', pts: shape.jagged(0.2 + R() * 0.16) });
  for (let i = 0; i < n('yellow', 2); i++) want.push({ kind: 'jagged', pts: shape.jagged(0.14 + R() * 0.1) });
  for (let i = 0; i < n('moss', 1.5) + n('fungus', 2); i++) want.push({ kind: 'round', pts: shape.round(0.24 + R() * 0.16, 0.18 + R() * 0.12, R() * 6) });
  for (let i = 0; i < Math.min(2, n('fade', 2)); i++) want.push({ kind: 'window', pts: shape.window(0.85, 0.32) });
  for (let i = 0; i < n('crack', 0.8); i++) want.push({ kind: 'slit', pts: shape.slit(0.9 + R() * 0.7, (R() - 0.5) * 0.3) });
  if (!want.length) want.push({ kind: 'slit', pts: shape.slit(0.8, 0.1) });
  { const A = adjOf(rec), nW = Math.round(want.length * A.holeCount), base = [...want]; // the designer's hand: how many openings, and how big
    if (nW < want.length) want.length = nW; else while (want.length < nW) { const o = base[want.length % base.length], a = R() * 6.28, sc = 0.75 + R() * 0.35; want.push({ kind: o.kind, pts: o.pts.map(([x, y]) => o.kind === 'window' ? [x * sc, y * sc] : [(x * Math.cos(a) - y * Math.sin(a)) * sc, (x * Math.sin(a) + y * Math.cos(a)) * sc]) }); }
    for (const o of want) o.pts = o.pts.map(([x, y]) => [x * k * A.holeSize, y * k * A.holeSize]); }
  const ext = (pts) => [Math.max(...pts.map((p) => Math.abs(p[0]))), Math.max(...pts.map((p) => Math.abs(p[1])))], St = FORM.strips, tot = St.reduce((a, S) => a + S.L, 0), placed = [];
  for (const o of want.sort((a, b) => ext(b.pts)[0] * ext(b.pts)[1] - ext(a.pts)[0] * ext(a.pts)[1])) { const [hx, hy] = ext(o.pts);
    for (let t = 0; t < 400; t++) { let q = R() * tot, si = 0; while (si < St.length - 1 && q > St[si].L) { q -= St[si].L; si++; } const S = St[si], s = 0.08 + R() * 0.84, W = sframe(S, s).W; if (W < 2 * hy + 0.06) continue; const v = 0.5 + (R() - 0.5) * (1 - 2 * (hy + 0.03) / W);
      const d = (s2, v2) => [Math.abs(s2 - s) * S.L, Math.abs(v2 - v) * W];
      if (FORM.sk.some(([s3, s2, v2]) => s3 === si && (() => { const [dx, dy] = d(s2, v2); return dx < hx + 0.07 && dy < hy + 0.07; })())) continue;
      if (FORM.mark[0] === si && (() => { const [dx, dy] = d(FORM.mark[1], FORM.mark[2]); return dx < hx + 0.09 && dy < hy + 0.07; })()) continue;
      if (placed.some((p) => p.strip === si && (() => { const [dx, dy] = d(p.s, p.v); return dx < p.hx + hx + 0.03 && dy < p.hy + hy + 0.03; })()) || s * S.L < hx + 0.05 || (1 - s) * S.L < hx + 0.05) continue;
      placed.push({ ...o, strip: si, s, v, hx, hy }); break; } }
  return placed;
}
function paintStrip(rec, S, si, ageK, growth, dry) {
  const Rn = rng((rec?.seed || 1) + si * 101), c = document.createElement('canvas'); c.width = PW; c.height = PH; const g = c.getContext('2d'), L = rec?.london || {}, k = (x) => Math.min(1, (L[x] || 0) * 2.2 * ageK);
  const f = k('fade'); g.fillStyle = `rgb(${222 + f * 20},${217 + f * 18},${206 + f * 14})`; g.fillRect(0, 0, PW, PH);
  for (let i = 0; i < 4000; i++) { const w = Rn() < 0.5 ? 0 : 255; g.fillStyle = `rgba(${w},${w},${w},${0.03 + Rn() * 0.035})`; g.fillRect(Rn() * PW, Rn() * PH, 1 + Rn() * 2, 1 + Rn() * 2); }
  g.strokeStyle = 'rgba(120,114,104,0.14)'; for (let j = 1; j < 7; j++) { g.lineWidth = 1; g.beginPath(); for (let x = 0; x <= PW; x += 16) g.lineTo(x, (j / 7) * PH + Math.sin(x / 130 + j) * 2); g.stroke(); } // flowing lines, as if the surface had been poured
  if (rec) { const ru = k('rust'); for (let i = 0; i < Math.round(70 * ru); i++) { const x = Rn() * PW, len = 30 + Rn() * 150 * ru, gr = g.createLinearGradient(0, 0, 0, len); gr.addColorStop(0, `rgba(140,66,24,${0.5 * ru + 0.12})`); gr.addColorStop(1, 'rgba(140,66,24,0)'); g.fillStyle = gr; g.fillRect(x, 0, 2 + Rn() * 4, len); }
    const ml = k('mould'); for (let i = 0; i < 120 * ml; i++) { g.fillStyle = `rgba(40,52,46,${0.2 + Rn() * 0.3})`; g.beginPath(); g.arc(Rn() * PW, Rn() * PH, 1 + Rn() * 3, 0, 7); g.fill(); }
    const ye = k('yellow'); if (ye > 0.02) { g.fillStyle = `rgba(205,172,80,${0.2 * ye})`; g.fillRect(0, 0, PW, PH); }
    const cr = k('crack'); g.strokeStyle = 'rgba(45,40,36,0.7)'; for (let i = 0; i < Math.round(30 * cr); i++) { g.lineWidth = 0.6 + Rn(); g.beginPath(); let x = Rn() * PW, y = Rn() * PH; g.moveTo(x, y); for (let s = 0; s < 9; s++) { x += (Rn() - 0.5) * 22; y += (Rn() - 0.5) * 22; g.lineTo(x, y); } g.stroke(); }
    // moss: from the feet (the strip's ends) or from the lower edge (the shells), with a soft wavering edge; a smile leaves dry lichen
    const mo = Math.min(1, k('moss') + k('mould') * 0.5 + growth * 0.8), col = dry ? [176, 150, 96] : [86, 112, 58], ph = Rn() * 9;
    if (S.moss === 'v0') { const base = PH * (0.12 + 0.4 * mo); for (let x = 0; x < PW; x += 3) { const h = base * (0.55 + 0.25 * Math.sin(x / 90 + ph) + 0.15 * Math.sin(x / 23 + ph * 2)); const gr = g.createLinearGradient(0, PH, 0, PH - h); gr.addColorStop(0, `rgba(${col},${0.25 + 0.4 * mo})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(x, PH - h, 3, h); } }
    if (S.moss === 'ends') for (const end of [0, 1]) { const base = PW * (0.06 + 0.22 * mo); for (let y = 0; y < PH; y += 3) { const h = base * (0.55 + 0.3 * Math.sin(y / 30 + ph + end) + 0.15 * Math.sin(y / 9)); const x0 = end ? PW : 0, gr = g.createLinearGradient(x0, 0, end ? PW - h : h, 0); gr.addColorStop(0, `rgba(${col},${0.25 + 0.4 * mo})`); gr.addColorStop(1, `rgba(${col},0)`); g.fillStyle = gr; g.fillRect(end ? PW - h : 0, y, h, 3); } } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function alphaStrip(S, si, holes) { const c = document.createElement('canvas'); c.width = PW; c.height = PH; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, PW, PH); g.fillStyle = '#000';
  for (const h of holes.filter((h) => h.strip === si)) { g.beginPath(); h.pts.forEach(([du, dw], i) => { const [u, w] = toUV(S, h.s, h.v, du, dw); const x = u * PW, y = (1 - w) * PH; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.closePath(); g.fill(); } return new THREE.CanvasTexture(c); }
// a tapered tube along points (vines): thick at the root, a hair at the tip
function taperTube(pts, r0) {
  const pos = [], idx = [], M = 6, n = pts.length; for (let i = 0; i < n; i++) { const p = pts[i], tg = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(); const a = Math.abs(tg.y) < 0.9 ? UP : new V3(1, 0, 0), b1 = new V3().crossVectors(tg, a).normalize(), b2 = new V3().crossVectors(tg, b1);
    const r = r0 * Math.pow(1 - i / n, 0.8) + 0.0025; for (let j = 0; j < M; j++) { const t = (j / M) * Math.PI * 2; pos.push(p.x + r * (Math.cos(t) * b1.x + Math.sin(t) * b2.x), p.y + r * (Math.cos(t) * b1.y + Math.sin(t) * b2.y), p.z + r * (Math.cos(t) * b1.z + Math.sin(t) * b2.z)); } }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + ((j + 1) % M), c = a + M, d = b + M; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const LEAF = (() => { const s = new THREE.Shape(); s.moveTo(0, 0); s.quadraticCurveTo(0.5, 0.42, 1, 0); s.quadraticCurveTo(0.5, -0.42, 0, 0); const g = new THREE.ShapeGeometry(s, 6); g.rotateX(-Math.PI / 2); return g; })(); // a pointed leaf, 1 long, lying in x–z

export class WeatherPavilion {
  constructor({ M, byId, toast }) {
    this.M = M; this.byId = byId; this.toast = toast || (() => {}); this.active = false; this.mood = new MoodReader();
    this.hand = { kind: null, t: 0, since: 0 }; this.manualW = null; this.manualF = null; this.ritual = null; this.cur = null;
    this.list = this.load(); this.buildDom(); this.buildGardenMarks(); this.markDonors(this.list[0]); setTimeout(() => { try { this.showInGarden(null, true); } catch (e) { console.warn('garden plinth', e); } }, 1500); // the plinth starts empty
    const b = document.createElement('button'); b.id = 'bPav'; b.textContent = '🪑 The 301st Piece · 第 301 件'; b.setAttribute('translate', 'no'); b.onclick = (e) => { e.stopPropagation(); this.enter(); };
    const bar = document.querySelector('#hint .right'); if (bar) bar.prepend(b);
  }
  // ---------- storage ----------
  load() { try { return JSON.parse(localStorage.getItem(STORE) || '[]'); } catch { return []; } }
  save() { try { localStorage.setItem(STORE, JSON.stringify(this.list.slice(0, 60))); } catch {} }
  // ---------- the garden side: an entrance in front of the two circles, bronze rings round the donors ----------
  buildGardenMarks() {
    const S = this.M.scene, at = new V3(-24.2, 0.03, -57.3); const bronze = new THREE.MeshStandardMaterial({ color: 0xa8763e, metalness: 0.85, roughness: 0.35, emissive: 0x3a2410 });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.03, 48), bronze); disc.position.copy(at); S.add(disc);
    const two = new THREE.Group(); for (const dx of [-0.16, 0.16]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 8, 40), bronze); t.rotation.x = -Math.PI / 2; t.position.set(dx, 0.05, 0); two.add(t); } two.position.copy(at); S.add(two);
    this.glow = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.75, 64), new THREE.MeshBasicMaterial({ color: 0xffc778, transparent: true, opacity: 0.5, depthWrite: false })); this.glow.rotation.x = -Math.PI / 2; this.glow.position.set(at.x, 0.05, at.z); S.add(this.glow);
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 128; const g = cv.getContext('2d'); g.fillStyle = 'rgba(25,22,18,0.75)'; g.beginPath(); g.roundRect(4, 4, 504, 120, 40); g.fill(); g.fillStyle = '#f3dfb8'; g.font = '600 44px Georgia, serif'; g.textAlign = 'center'; g.fillText('The 301st Piece  ›', 256, 62); g.font = '30px sans-serif'; g.fillStyle = '#d9c29a'; g.fillText('第 301 件 · click to enter', 256, 104);
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), depthWrite: false, transparent: true })); sp.scale.set(1.6, 0.4, 1); sp.position.set(at.x, 1.35, at.z); this.enterSprite = sp; S.add(sp); // rises above the piece once one stands on the plinth
    this.entrance = [disc, two, sp]; this.donorRings = new THREE.Group(); S.add(this.donorRings);
    const el = this.M.renderer.domElement, rc = new THREE.Raycaster(); let down = null;
    el.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
    el.addEventListener('click', (e) => { if (this.active || !down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return; rc.setFromCamera(this.M.ndc(e.clientX, e.clientY), this.M.camera); if (rc.intersectObjects(this.entrance, true).length) this.enter(); });
    const pulse = () => { if (!this.active) this.glow.material.opacity = 0.35 + 0.3 * Math.sin(performance.now() / 500); requestAnimationFrame(pulse); }; pulse();
  }
  // the newest piece also stands in the garden: on a low Brion-style plinth in front of the two circles
  showInGarden(rec, empty = false, animate = false) { // empty: just the plinth, waiting for the piece you make
    rec = rec || this.list[0]; if (!empty && (!rec || this.ritual)) return; if (!empty) this.initGL();
    const piece = empty ? new THREE.Group() : (this.build(rec, true), this.pv.clone(true)); piece.traverse((o) => { if (o.isMesh || o.isLine || o.isPoints) { o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone(); if (o.isMesh) o.castShadow = o.receiveShadow = true; } });
    const S = this.M.scene; if (this.gardenPiece) { S.remove(this.gardenPiece); this.gardenPiece = null; }
    const G = new THREE.Group(); G.name = 'piece301'; const X = -24.2, Z = -60.15, Hp = 0.34;
    // fit the piece: long side across the circles, no wider than the plinth
    piece.updateMatrixWorld(true); let bb = empty ? new THREE.Box3(new V3(-0.65, 0, -0.45), new V3(0.65, 1, 0.45)) : new THREE.Box3().setFromObject(piece), sz = bb.getSize(new V3()); // no turning: the piece keeps the pavilion's orientation, its front elevation facing whoever walks up the axis
    const k = Math.min(1, 1.5 / Math.max(sz.x, sz.z)), c = bb.getCenter(new V3()); piece.scale.setScalar(k); piece.position.set(-c.x * k, Hp - bb.min.y * k, -c.z * k);
    const W = Math.max(1.3, Math.min(1.9, Math.max(sz.x, sz.z) * k + 0.3)), D = Math.max(1.1, sz.z * k + 0.35);
    const concB = new THREE.MeshStandardMaterial({ color: 0x9c958b, roughness: 0.82 }), concS = new THREE.MeshStandardMaterial({ color: 0x857e74, roughness: 0.85 }), brass = new THREE.MeshStandardMaterial({ color: 0xa97c44, metalness: 0.85, roughness: 0.35 });
    const blk = (w, h, d, y, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.y = y + h / 2; b.castShadow = b.receiveShadow = true; G.add(b); };
    blk(W + 0.3, 0.06, D + 0.3, 0, concS); blk(W, Hp - 0.06, D, 0.06, concB); // step, body
    for (const [w, d, x, z] of [[W + 0.02, 0.025, 0, D / 2], [W + 0.02, 0.025, 0, -D / 2], [0.025, D + 0.02, W / 2, 0], [0.025, D + 0.02, -W / 2, 0]]) { const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.018, d), brass); b.position.set(x, Hp - 0.009, z); G.add(b); } // a thin brass lip round the top
    G.add(piece); G.position.set(X, 0, Z); S.add(G); this.gardenPiece = G;
    if (this.enterSprite) this.enterSprite.position.y = empty ? 1.35 : 2.55;
    if (animate && !empty) { // the new piece is lowered onto its plinth
      const y1 = piece.position.y, y0 = y1 + 1.6, s1 = piece.scale.x, t0 = performance.now(); piece.position.y = y0; piece.scale.setScalar(s1 * 0.92);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.26, 64), new THREE.MeshBasicMaterial({ color: 0xffc778, transparent: true, opacity: 0, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = Hp + 0.01; G.add(ring);
      const step = () => { const u = Math.min(1, (performance.now() - t0) / 2600), e = 1 - Math.pow(1 - u, 3); piece.position.y = y0 + (y1 - y0) * e; piece.scale.setScalar(s1 * (0.92 + 0.08 * e));
        const r = Math.max(0, (u - 0.75) / 0.25); ring.scale.setScalar(1 + r * 4); ring.material.opacity = r > 0 ? 0.7 * (1 - r) : 0; if (u < 1 || r < 1) requestAnimationFrame(step); else G.remove(ring); };
      requestAnimationFrame(step); }
    // a small plaque at its foot
    if (empty) { S.add(G); return; } // no plaque until there is a piece
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160; const g = cv.getContext('2d'); g.fillStyle = '#f2ece2'; g.fillRect(0, 0, 512, 160); g.fillStyle = '#2a2622'; g.font = 'italic 46px Georgia, serif'; g.fillText(`The ${ord(300 + rec.no)} Piece`, 24, 66); g.font = '24px sans-serif'; g.fillStyle = '#6d655b'; g.fillText(`${TYPES[FORM.type][0]} · born ${new Date(rec.born).toLocaleDateString('en-GB')}`, 24, 112);
    const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.13), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(cv), roughness: 0.6 })); pl.rotation.x = -Math.PI / 5; pl.position.set(0.0, 0.1, D / 2 + 0.24); G.add(pl);
    if (this.active && this.shown !== (this.cur || this.list[0])) this.build(this.cur || this.list[0], true);
  }
  markDonors(rec) {
    this.donorRings.clear(); if (!rec) return; const mat = new THREE.MeshBasicMaterial({ color: 0xd9a441, transparent: true, opacity: 0.85, depthWrite: false });
    for (const d of rec.donors) { const ex = this.M.exhibits.get(d.id); if (!ex) continue; const r = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.7, 48), mat); r.rotation.x = -Math.PI / 2; r.position.set(ex.position.x, 0.06, ex.position.z); r.userData.id = d.id; this.donorRings.add(r); }
  }
  // ---------- the room ----------
  buildDom() {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const root = this.root = document.createElement('div'); root.id = 'pavRoom'; root.setAttribute('translate', 'no'); root.hidden = true;
    root.innerHTML = `<div class="pvStage"></div>
      <div class="pvTitle"><small>THE BAUHAUS GARDEN · 包豪斯花园</small><h1>The <i>301st</i> Piece <span>第 301 件</span></h1><p>Thirty-six seconds of your weather. Twelve pieces in the garden each give a fragment to a new one. 36 秒的天气，花园里的十二件家具各给出一块碎片，长成新的一件。</p></div>
      <button class="pvBack">← Back to the garden · 回到花园</button>
      <aside class="pvSide">
        <div class="pvTabs"><button data-t="rit" class="on">Ritual 仪式</button><button data-t="cert">Certificate 出生证明</button><button data-t="draw">Drawings 图纸</button><button data-t="arch">Archive 档案</button><button data-t="shape">Shape 调形</button></div>
        <section data-t="rit">
          <div class="pvBeats"></div>
          <div class="pvNow"><div class="pvClock"><svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="19" class="bg"/><circle cx="22" cy="22" r="19" class="fg"/></svg><b>—</b></div><div class="pvRead"></div></div>
          <div class="pvCand" hidden><h5>Searching the archive · 正在档案中检索</h5><div class="cq"></div><ol></ol></div>
          <div class="pvFace"><video playsinline muted></video><canvas></canvas><span class="pvFaceTag"></span><button class="pvFaceOff">📷 Camera off · click to start 点击打开摄像头</button></div>
          <div class="pvMood">${["smile", "frown", "surprise"].map((k) => `<div class="mr" data-k="${k}"><span>${{ smile: "Smile", frown: "Frown", surprise: "Surprise" }[k]}</span><i><b></b><u title="trigger 触发线"></u></i><em>0%</em></div>`).join("")}<div class="mc"><span class="mcTxt">—</span><i><b></b></i></div></div>
          <div class="pvHelp">Left hand 左手 · <b>✋</b> rain 雨 (hold = storm 暴雨) · <b>✊</b> sun 晴 · <b>✌</b> snow 雪 · <b>👋</b> sway = fog 雾<br>Face 表情 · smile 笑 = withering 枯萎 · frown 皱眉 = growth 生长 · surprise 惊讶 = surge 疯长<br>No camera? hold a chip below, or keys 1–4 / 7–9 · 没有摄像头：按住下面的按钮，或按键 1–4 / 7–9</div>
          <div class="pvChips w">${['rain', 'sun', 'snow', 'fog'].map((k) => `<button data-w="${k}">${WX[k][0]} ${WX[k][1]} ${WX[k][2]}</button>`).join('')}</div>
          <div class="pvChips f">${['smile', 'frown', 'surprise'].map((k) => `<button data-f="${k}">${FACE[k][0]} ${FACE[k][1]} ${FACE[k][2]}</button>`).join('')}</div>
          <div class="pvGo"><button class="pvStart">Begin the ritual · 开始仪式</button><button class="pvCam">Camera 摄像头</button></div>
          <div class="pvDonor"></div>
          <ol class="pvLog"></ol>
        </section>
        <section data-t="cert" hidden></section>
        <section data-t="draw" hidden></section>
        <section data-t="arch" hidden></section>
        <section data-t="shape" hidden></section>
      </aside>`;
    document.body.appendChild(root); const $ = (s) => root.querySelector(s); this.$ = $;
    $('.pvBack').onclick = () => this.exit();
    $('.pvStart').onclick = () => this.startRitual();
    $('.pvFaceOff').onclick = () => $('.pvCam').click();
    $('.pvCam').onclick = () => { document.querySelector('#bCam')?.click(); this.toast('Camera starting · 摄像头启动中'); };
    root.querySelectorAll('.pvTabs button').forEach((b) => (b.onclick = () => this.tab(b.dataset.t)));
    const hold = (sel, set) => root.querySelectorAll(sel).forEach((b) => { const on = () => { set(b.dataset.w || b.dataset.f); b.classList.add('on'); }, off = () => { set(null); b.classList.remove('on'); };
      b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); });
    hold('.pvChips.w button', (k) => (this.manualW = k)); hold('.pvChips.f button', (k) => (this.manualF = k));
    $('.pvBeats').innerHTML = Array.from({ length: BEATS }, (_, i) => `<i data-i="${i}"></i>`).join('');
    // keys while the room is open: they never reach the garden
    const KW = { 1: 'rain', 2: 'sun', 3: 'snow', 4: 'fog' }, KF = { 7: 'smile', 8: 'frown', 9: 'surprise' };
    addEventListener('keydown', (e) => { if (!this.active) return; e.stopImmediatePropagation(); if (e.key === 'Escape') return this.exit(); if (KW[e.key]) this.manualW = KW[e.key]; if (KF[e.key]) this.manualF = KF[e.key]; }, true);
    addEventListener('keyup', (e) => { if (!this.active) return; e.stopImmediatePropagation(); if (KW[e.key] && this.manualW === KW[e.key]) this.manualW = null; if (KF[e.key] && this.manualF === KF[e.key]) this.manualF = null; }, true);
    addEventListener('resize', () => this.resize());
  }
  tab(t) { this.root.querySelectorAll('.pvTabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === t)); this.root.querySelectorAll('.pvSide section').forEach((s) => (s.hidden = s.dataset.t !== t));
    if (t === 'cert') this.renderCert(); if (t === 'draw') this.renderDrawings(); if (t === 'arch') this.renderArchive(); if (t === 'shape') this.renderShape(); }
  initGL() {
    if (this.r) return; const host = this.$('.pvStage');
    const r = this.r = new THREE.WebGLRenderer({ antialias: true }); r.setPixelRatio(Math.min(2, devicePixelRatio)); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; host.appendChild(r.domElement);
    const S = this.scene = new THREE.Scene(); S.background = new THREE.Color(0x16191d); S.fog = new THREE.Fog(0x16191d, 7, 18);
    const cam = this.cam = new THREE.PerspectiveCamera(38, 1, 0.1, 100); cam.position.set(2.4, 1.5, 2.7);
    const c = this.ctl = new OrbitControls(cam, r.domElement); c.target.set(0, 0.45, 0); c.enableDamping = true; c.autoRotate = true; c.autoRotateSpeed = 0.5; c.minDistance = 0.9; c.maxDistance = 8; c.maxPolarAngle = Math.PI * 0.49;
    S.add(new THREE.HemisphereLight(0xdfe8f0, 0x2a2620, 0.9));
    const sun = new THREE.DirectionalLight(0xfff1dc, 2.2); sun.position.set(6, 9, 4); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -2.5, right: 2.5, top: 2.5, bottom: -2.5 }); sun.shadow.bias = -0.0004; S.add(sun);
    const rim = new THREE.DirectionalLight(0x9fb8d8, 0.6); rim.position.set(-6, 4, -5); S.add(rim);
    const fc = document.createElement('canvas'); fc.width = fc.height = 512; const g = fc.getContext('2d'); const gr = g.createRadialGradient(256, 256, 10, 256, 256, 256); gr.addColorStop(0, '#3a3e44'); gr.addColorStop(1, '#16191d'); g.fillStyle = gr; g.fillRect(0, 0, 512, 512);
    g.strokeStyle = 'rgba(255,255,255,0.05)'; for (let i = 0; i <= 512; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); }
    const floor = new THREE.Mesh(new THREE.CircleGeometry(18, 64), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(fc), roughness: 0.9 })); floor.rotation.x = -Math.PI / 2; floor.position.y = -0.1; floor.receiveShadow = true; S.add(floor);
    this.conc = new THREE.MeshStandardMaterial({ color: 0xdcd8d0, roughness: 0.7 }); this.concD = new THREE.MeshStandardMaterial({ color: 0xb5b0a7, roughness: 0.8 });
    this.bronze = new THREE.MeshStandardMaterial({ color: 0xa8763e, metalness: 0.85, roughness: 0.35 }); this.larch = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 0.8 });
    this.mosaic = new THREE.MeshStandardMaterial({ color: 0x2f5c8e, roughness: 0.4, metalness: 0.1 });
    this.pv = new THREE.Group(); S.add(this.pv); this.fly = [];
    const loop = () => { if (!this.active) return; requestAnimationFrame(loop); this.tick(performance.now()); c.update(); r.render(S, cam); }; this.loop = loop;
  }
  box(w, h, d, x, y, z, mat, parent) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; (parent || this.pv).add(m); return m; }
  resize() { if (!this.r || !this.active) return; const el = this.$('.pvStage'), w = el.clientWidth, h = el.clientHeight; this.r.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  enter() {
    this.active = true; this.root.hidden = false; this.initGL(); this.resize();
    this.gardenLoop = this.M.renderer; this.M.renderer.setAnimationLoop(null); // the garden rests while the room is open
    if (!this.ritual) { const rec = this.cur || this.list[0]; if (rec) this.build(rec, true); else this.build(null); }
    this.renderLog(); this.loop();
  }
  exit() { if (this.ritual) { this.ritual = null; this.toast('Ritual stopped · 仪式已中止'); this.build(this.cur || this.list[0] || null, true); }
    this.active = false; this.root.hidden = true; this.M.renderer.setAnimationLoop(() => this.M.frame()); this.markDonors(this.cur || this.list[0]); if (this._newPiece) try { this.showInGarden(this._newPiece, false, this._newPiece !== this._placed); this._placed = this._newPiece; } catch (e) { console.warn('garden piece', e); } } // only a piece made in this visit goes on the plinth
  // ---------- input from main.js (left hand, face) ----------
  handKind(kind, now) { if (kind === 'rain' && this.hand.kind === 'rain' && now - this.hand.since > 4000) kind = 'storm'; else if (kind === 'rain' && this.hand.kind === 'storm') kind = 'storm';
    if (kind !== this.hand.kind && !(kind === 'storm' && this.hand.kind === 'rain')) this.hand.since = now; this.hand.kind = kind; this.hand.t = now;
    const w = this.weatherNow(now); return w === 'none' ? '☁ give it weather · 给它下天气' : `${WX[w][0]} ${WX[w][1]} · ${WX[w][2]}`; }
  face(cats, now) { this.mood.push(cats, now); this.faceT = now; }
  weatherNow(now) { return this.manualW || (now - this.hand.t < 350 && this.hand.kind) || 'none'; }
  faceNow(now) { const f = this.manualF || (now - (this.faceT || 0) < 800 ? this.mood.cur : 'neutral'); return f === 'closed' ? 'neutral' : f; }
  // ---------- ageing of the garden ----------
  age(id) { const f = window.__ageScore; const st = window.__hw?.getW?.()?.state?.[id] || {}; return KEYS.map((k) => (f ? f(id, k) : st[k] || 0)); }
  london() { const sum = KEYS.map(() => 0); let n = 0; for (const id of this.M.exhibits.keys()) { const v = this.age(id); v.forEach((x, i) => (sum[i] += x)); n++; } return Object.fromEntries(KEYS.map((k, i) => [k, n ? sum[i] / n : 0])); }
  // ---------- the ritual ----------
  startRitual() {
    if (this.ritual) return; const now = performance.now(), seed = (Math.random() * 1e9) | 0;
    const ages = new Map(); let maxN = 0; for (const id of this.M.exhibits.keys()) { const v = this.age(id); ages.set(id, v); maxN = Math.max(maxN, Math.hypot(...v)); }
    this.ritual = { t0: now, beat: 0, acc: {}, faceAcc: {}, last: now, ages, maxN, rec: { id: `P${Date.now().toString(36)}`, no: (this.list.length ? Math.max(...this.list.map((p) => p.no || 0)) : 0) + 1, born: new Date().toISOString(), seed, donors: [], london: this.london(), beats: [] } };
    this.build(null); this.ctl.autoRotate = false; this.tab('rit'); this.$('.pvStart').disabled = true; this.$('.pvStart').textContent = 'Listening to your weather… · 正在读取你的天气'; this.$('.pvLog').innerHTML = ''; this.$('.pvDonor').innerHTML = '';
    this.toast('Twelve beats of three seconds · 12 拍，每拍 3 秒');
  }
  tick(now) {
    // fragments in flight
    for (const f of this.fly) { const u = Math.min(1, (now - f.t0) / f.dur), e = 1 - Math.pow(1 - u, 3); f.obj.position.copy(f.a).lerp(f.c, e).add(f.lift.clone().multiplyScalar(Math.sin(Math.PI * e))); f.obj.rotation.y = f.r0 + (1 - e) * 6; f.obj.scale.setScalar((f.sc || 1) * (0.4 + 0.6 * e)); if (u >= 1) { f.done?.(); f.dead = true; } }
    this.fly = this.fly.filter((f) => !f.dead);
    if (this.grow) { const u = (now - this.grow.t0) / 3400, cl = (x) => Math.max(0, Math.min(1, x)); let busy = false;
      for (const v of this.grow.vines) { const e = cl((u - v.userData.delay) * 1.3); v.userData.e = e; v.geometry.setDrawRange(0, Math.floor(v.geometry.userData.total * e / 6) * 6); if (e < 1) busy = true; }
      for (const l of this.grow.leaves) { const e = cl(((l.userData.vine.userData.e || 0) - l.userData.t) * 7); const k = 1 - Math.pow(1 - e, 3); l.scale.setScalar(Math.max(0.0001, l.userData.s * k)); if (e < 1) busy = true; }
      for (const o of this.grow.objs) { const e = cl(u * 1.4 - 0.6); o.scale.setScalar(Math.max(0.0001, e)); if (e < 1) busy = true; } if (!busy) this.grow = null; }
    if (this.morph) { const M = this.morph, u = Math.min(1, (now - M.t0) / 1100), e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2, P = { ...M.to }; NK.forEach((k) => (P[k] = M.from[k] + (M.to[k] - M.from[k]) * e));
      setForm(M.rec, P); this.drawFurniture(); if (u >= 1) { this.morph = null; this.setBase(); } }
    const R = this.ritual; this.renderNow(now); if (!R) return;
    const dt = now - R.last; R.last = now; const w = this.weatherNow(now), f = this.faceNow(now); R.acc[w] = (R.acc[w] || 0) + dt; R.faceAcc[f] = (R.faceAcc[f] || 0) + dt;
    if (now - R.t0 >= (R.beat + 1) * BEAT_MS) this.endBeat(now);
  }
  // the search: this beat's weather as a direction in the seven kinds of ageing, and every piece in the garden ranked against it
  search(acc, n = 5) {
    const R = this.ritual, rec = R.rec, tot = Object.values(acc).reduce((a, b) => a + b, 0) || 1, london = (acc.none || 0) / tot > 0.85;
    let T = KEYS.map(() => 0); for (const [k, ms] of Object.entries(acc)) { if (k === 'none') continue; const rt = RATE[k]; KEYS.forEach((kk, i) => (T[i] += Math.max(0, rt[kk] || 0) * ms / tot)); }
    const byLondon = london || Math.hypot(...T) < 1e-6; if (byLondon) T = KEYS.map((k) => rec.london[k]); // no hand: London's own weather searches
    const tn = Math.hypot(...T) || 1, picked = new Set(rec.donors.map((d) => d.id)), out = [];
    for (const [id, v] of R.ages) { if (picked.has(id)) continue; const vn = Math.hypot(...v); if (vn < 1e-4) continue; const cos = v.reduce((a, x, i) => a + x * T[i], 0) / (vn * tn); out.push({ id, v, s: cos * (0.35 + 0.65 * vn / (R.maxN || 1)) }); }
    out.sort((a, b) => b.s - a.s); const list = out.slice(0, n).map((c) => { let key = KEYS[0], kb = -1; KEYS.forEach((k, i) => { const x = c.v[i] * (T[i] / tn + 0.15); if (x > kb) { kb = x; key = k; } }); return { ...c, key }; });
    return { list, T: Object.fromEntries(KEYS.map((k, i) => [k, T[i] / (T.reduce((a, b) => a + b, 0) || 1)])), byLondon }; }
  renderSearch(now) { // live, a few times a second: what your weather is finding in the archive right now
    const R = this.ritual, box = this.$('.pvCand'); box.hidden = !R; this.root.classList.toggle('ritualOn', !!R); if (!R || now < (this._holdCand || 0) || now - (this._candT || 0) < 250) return; this._candT = now;
    const acc = { ...R.acc }, w = this.weatherNow(now); acc[w] = (acc[w] || 0) + 500; const { list, T, byLondon } = this.search(acc, 5);
    box.querySelector('.cq').innerHTML = (byLondon ? '☁ London searches 伦敦在检索 · ' : `${WX[w][0]} your ${WX[w][1]} searches 你的${WX[w][2]}在检索 · `) + top(T, 3).map((k) => `<span style="color:${KCOL[k]}">${k} ${KZH[k]} ${pct(T[k])}</span>`).join(' · ');
    const prev = this._cand || []; this._cand = list.map((c) => c.id);
    box.querySelector('ol').innerHTML = list.map((c, i) => { const it = this.byId.get(c.id) || {}, ph = this.photo(c.id), moved = prev.indexOf(c.id) === -1 ? 'new' : prev.indexOf(c.id) > i ? 'up' : '';
      return `<li class="${moved}">${ph ? `<img src="${ph}" alt="">` : '<i class="noimg"></i>'}<div><b>${esc(it.name)}</b><small>${esc(it.designer)} · ${esc(it.year)}</small><span class="bar"><em style="width:${Math.max(4, Math.round(c.s * 100))}%;background:${KCOL[c.key]}"></em></span></div><strong>${Math.round(c.s * 100)}%<small style="color:${KCOL[c.key]}">${c.key} ${KZH[c.key]}</small></strong></li>`; }).join(''); }
  endBeat(now) {
    const R = this.ritual, rec = R.rec;
    const wmain = top(R.acc, 1)[0] || 'none', fmain = top(R.faceAcc, 1)[0] || 'neutral';
    const found = this.search(R.acc, 5), win = found.list[0]; let best = win?.id, bs = win?.s ?? 0; const T = KEYS.map((k) => found.T[k]), tn = Math.hypot(...T) || 1;
    if (!best) best = [...R.ages.keys()].find((id) => !rec.donors.some((d) => d.id === id));
    { const ol = this.$('.pvCand ol'), first = ol?.firstElementChild; if (first && this._cand?.[0] === best) first.classList.add('won'); this._holdCand = now + 900; } // the winner is marked before the next search begins
    const v = R.ages.get(best); let key = KEYS[0], kb = -1; KEYS.forEach((k, i) => { const s = v[i] * (T[i] / tn + 0.15); if (s > kb) { kb = s; key = k; } });
    const frag = this.fragment(best, null, key, v[KEYS.indexOf(key)]); const d = { id: best, beat: R.beat, w: wmain, f: fmain, key, part: frag?.idx ?? 0, kind: frag?.part || 'body', match: Math.round(bs * 100), v: Object.fromEntries(KEYS.map((k, i) => [k, +v[i].toFixed(3)])) };
    rec.donors.push(d); rec.beats.push({ w: wmain, f: fmain });
    this.flyIn(frag, R.beat); this.addLog(d); this.showDonor(d); this.flashGarden(best);
    this.prog = (R.beat + 1) / BEATS; this.startMorph(rec); // the frame grows with the beats, and changes its form (even its kind) with what each beat brought
    R.beat++; R.acc = {}; R.faceAcc = {};
    if (R.beat >= BEATS) { this.ritual = null; setTimeout(() => this.finish(rec), 1900); }
  }
  finish(rec) {
    const f = {}; for (const b of rec.beats) f[b.f] = (f[b.f] || 0) + 1; rec.face = f;
    this.list.unshift(rec); this.save(); this.cur = rec; this._newPiece = rec; this.build(rec, false); this.markDonors(rec);
    this.$('.pvStart').disabled = false; this.$('.pvStart').textContent = 'Begin a new ritual · 开始新的仪式'; this.ctl.autoRotate = true;
    this.toast(`The ${ord(300 + rec.no)} piece is born · 第 ${300 + rec.no} 件诞生了`); setTimeout(() => this.tab('cert'), 2200);
  }
  flashGarden(id) { const ex = this.M.exhibits.get(id); if (!ex) return; const r = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.7, 48), new THREE.MeshBasicMaterial({ color: 0xd9a441, transparent: true, opacity: 0.85, depthWrite: false })); r.rotation.x = -Math.PI / 2; r.position.set(ex.position.x, 0.06, ex.position.z); this.donorRings.add(r); }
  // ---------- one fragment: the largest part of the piece's model, tinted by the ageing it was chosen for ----------
  fragment(id, idx, key, strength = 0.5) {
    const ex = this.M.exhibits.get(id), model = ex?.userData.model; if (!model) return null; model.updateMatrixWorld(true); const meshes = []; model.traverse((o) => { if (o.isMesh && o.geometry?.attributes?.position && !o.isInstancedMesh) meshes.push(o); }); if (!meshes.length) return null;
    if (idx == null || idx >= meshes.length) { let b = -1; meshes.forEach((m, i) => { m.geometry.computeBoundingSphere(); const s = m.geometry.boundingSphere.radius * m.matrixWorld.getMaxScaleOnAxis(); if (s > b) { b = s; idx = i; } }); }
    const src = meshes[idx], g = src.geometry.clone(); g.applyMatrix4(src.matrixWorld); g.computeBoundingBox(); const bb = g.boundingBox, c = bb.getCenter(new V3()), sz = bb.getSize(new V3()); g.translate(-c.x, -c.y, -c.z);
    const dims = [sz.x, sz.y, sz.z].sort((a, b) => b - a); const part = dims[0] / Math.max(dims[1], 1e-3) > 3 ? 'leg' : dims[2] / Math.max(dims[1], 1e-3) < 0.25 ? 'panel' : 'body';
    const s = 0.78 / Math.max(dims[0], 1e-3); g.scale(s, s, s); g.computeVertexNormals();
    const m0 = Array.isArray(src.material) ? src.material[0] : src.material; const col = m0?.color ? m0.color.clone() : new THREE.Color(0x999999); col.lerp(new THREE.Color(KCOL[key] || '#888'), 0.25 + 0.4 * Math.min(1, strength * 1.5));
    const mat = new THREE.MeshStandardMaterial({ color: col, map: m0?.map || null, roughness: Math.max(0.5, m0?.roughness ?? 0.7), metalness: Math.min(0.6, m0?.metalness ?? 0.1), side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(g, mat); mesh.castShadow = mesh.receiveShadow = true; return { mesh, idx, part };
  }
  socketPose(i) { const [si, s, v, side] = FORM.sk[i % 12], S = FORM.strips[si], f = sframe(S, s), out = f.N.clone().multiplyScalar(side);
    const p = f.p.clone().addScaledVector(f.X, (v - 0.5) * f.W).addScaledVector(f.N, bumpAt(S, s, v, f.W)).addScaledVector(out, halfT(S, v) + 0.012);
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f.T, f.X.clone().multiplyScalar(side), out)); const tw = (((i * 0.618) % 1) - 0.5) * 1.6, tilt = (((i * 0.37) % 1) - 0.5) * 0.6;
    q.multiply(new THREE.Quaternion().setFromAxisAngle(new V3(0, 0, 1), tw)).multiply(new THREE.Quaternion().setFromAxisAngle(new V3(1, 0, 0), tilt));
    return { p, out, q, sc: (0.7 + 0.45 * ((i * 0.43) % 1)) * 0.3 }; }
  flyIn(frag, i) {
    const { p, sc } = this.socketPose(i); const obj = frag ? frag.mesh : new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 0), this.concD); this.pv.add(obj);
    const a = new V3(Math.cos(i * 2.4) * 4, 3 + (i % 3) * 0.5, Math.sin(i * 2.4) * 4); obj.position.copy(a);
    this.fly.push({ obj, i, a, c: p, sc, lift: new V3(0, 1.2, 0), t0: performance.now(), dur: 1500, r0: 0, done: () => { const ps = this.socketPose(i); obj.rotation.set(0, 0, 0); obj.position.copy(ps.p); obj.quaternion.copy(ps.q); obj.scale.setScalar(sc); this.landed[i] = obj; if (this.rings?.[i]) this.rings[i].visible = false; } });
  }
  // the round plinth is sized by the form the WEATHER made; the Shape sliders never change it
  setBase() { const rr = this._rrW || FORM?.rr || 1; if (this.base && Math.abs(this.baseRR - rr) < 0.03) return; if (this.base) { this.scene.remove(this.base); this.base.traverse((o) => o.geometry?.dispose()); }
    this.baseRR = rr; const G = this.base = new THREE.Group(); this.scene.add(G);
    for (const [r0, y0, h, mat] of [[rr + 0.25, 0, 0.05, this.concD], [rr, 0.05, 0.05, this.conc]]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r0 + 0.02, h, 96), mat); m.position.y = y0 + h / 2 - 0.1; m.castShadow = m.receiveShadow = true; G.add(m); } }
  // the surfaces for the current form; during the ritual redrawn at every frame of a morph, and drawn along their length as the beats come
  drawFurniture() {
    const G = this.furn; G.traverse((o) => { if (o !== G && o.geometry && !o.userData.keep) o.geometry.dispose(); }); G.clear(); const prog = this.prog ?? 1;
    FORM.strips.forEach((S, si) => { const geo = flowGeo(S); if (prog < 1) geo.setDrawRange(0, geo.userData.perSlice * Math.max(2, Math.round(NSF * prog)));
      const m = new THREE.Mesh(geo, this.mats.strip(si)); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = this.mats.depth(si); G.add(m);
      if (!this.rec0) { const gg = new THREE.BufferGeometry(); gg.setAttribute('position', geo.getAttribute('position')); gg.setIndex(geo.getIndex()); G.add(new THREE.Mesh(gg, this.mats.ghost)); } });
    { const [si, s, v] = FORM.mark, S = FORM.strips[si], f = sframe(S, s), M = new THREE.Matrix4().makeBasis(f.T, f.X, f.N); const c = f.p.clone().addScaledVector(f.X, (v - 0.5) * f.W).addScaledVector(f.N, bumpAt(S, s, v, f.W) + S.t / 2 + 0.003); // Scarpa's two circles, inlaid
      for (const [dx, mat] of [[-0.03, this.mats.ringB], [0.03, this.mats.ringR]]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.006, 8, 40), mat); t.position.copy(c).addScaledVector(f.T, dx); t.quaternion.setFromRotationMatrix(M); G.add(t); } }
    this.rings?.forEach((rg, i) => { if (!rg) return; const ps = this.socketPose(i); rg.position.copy(ps.p); rg.quaternion.copy(ps.q); });
    for (const [i, o] of Object.entries(this.landed || {})) { const ps = this.socketPose(+i); o.position.copy(ps.p); o.quaternion.copy(ps.q); }
    for (const f of this.fly) f.c = this.socketPose(f.i).p; }
  reshape() { this.drawFurniture(); }
  startMorph(rec) { const from = FORM?.P || formFrom(null), to = formFrom(rec); this.morph = { from, to, rec, t0: performance.now() }; }
  // the strip materials made for one build (their canvas textures are freed before the next live rebuild)
  freeMats() { for (const m of this._matList || []) { m.alphaMap?.dispose(); m.dispose(); } this._matList = []; } // the painted surfaces are cached (this._paint) and kept
  makeMats(rec, ageK, g, dry) { const cache = new Map(), holes = this.holes || []; const keep = (m) => ((this._matList = this._matList || []).push(m), m);
    const strip = (si) => { if (!cache.has('s' + si)) { const S = FORM.strips[si], pk = `${rec?.id}|${FORM.type}|${si}|${ageK.toFixed(2)}|${g.toFixed(2)}|${dry}`, pc = (this._paint = this._paint || new Map()); if (!pc.has(pk)) { if (pc.size > 24) { for (const t of pc.values()) t.dispose(); pc.clear(); } pc.set(pk, paintStrip(rec, S, si, ageK, g, dry)); } const map = pc.get(pk), alpha = rec ? alphaStrip(S, si, holes) : null;
        cache.set('s' + si, keep(new THREE.MeshStandardMaterial({ map, alphaMap: alpha, alphaTest: alpha ? 0.5 : 0, roughness: 0.55, metalness: 0.02, side: THREE.DoubleSide })));
        cache.set('d' + si, keep(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, alphaMap: alpha, alphaTest: alpha ? 0.5 : 0, side: THREE.DoubleSide }))); } return cache.get('s' + si); };
    return { strip, depth: (si) => (strip(si), cache.get('d' + si)), ghost: new THREE.MeshBasicMaterial({ color: 0xd9a441, wireframe: true, transparent: true, opacity: 0.12, depthWrite: false }),
      ringB: new THREE.MeshStandardMaterial({ color: 0x3f6fae, metalness: 0.4, roughness: 0.4 }), ringR: new THREE.MeshStandardMaterial({ color: 0xc4574a, metalness: 0.4, roughness: 0.4 }) }; }
  // ---------- build the piece: null = the empty form (it is drawn as the beats come); instant = straight to its finished state ----------
  build(rec, instant) {
    this.pv.clear(); this.fly = []; this.grow = null; this.landed = {}; this.morph = null; this.rings = []; this.rec0 = rec; this.prog = rec ? 1 : 0.04;
    const days = rec ? (Date.now() - new Date(rec.born).getTime()) / 864e5 : 0, ageK = 1 + Math.min(2, days / 30);
    this._rrW = null; if (rec?.adj) { const a = rec.adj; delete rec.adj; this._rrW = setForm(rec).rr; rec.adj = a; } // the plinth follows the weather's version, not the hand-adjusted one
    this.holes = rec ? planOpenings(rec) : []; setForm(rec); this.setBase();
    const F = rec?.face || {}, g = rec ? Math.max(0, Math.min(1, ((F.frown || 0) + 1.6 * (F.surprise || 0) - 0.6 * (F.smile || 0)) / BEATS + 0.1 * ageK)) : 0, dry = !!rec && (F.smile || 0) > (F.frown || 0) + (F.surprise || 0);
    const A = adjOf(rec); this.mats = this.makeMats(rec, ageK, Math.min(1, g * A.moss + 0.25 * Math.max(0, A.moss - 1)), dry); this.furn = new THREE.Group(); this.pv.add(this.furn);
    if (!rec) { FORM.sk.forEach((_, i) => { const r = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.005, 8, 24), this.bronze); this.pv.add(r); this.rings[i] = r; }); this.drawFurniture(); this.shown = null; return; }
    rec.donors.forEach((d, i) => { const fr = this.fragment(d.id, d.part, d.key, d.v?.[d.key] ?? 0.5); if (!fr) return; const { p, q, sc } = this.socketPose(i); fr.mesh.position.copy(p); fr.mesh.quaternion.copy(q); fr.mesh.scale.setScalar(sc); this.pv.add(fr.mesh); this.landed[i] = fr.mesh; });
    this.drawFurniture();
    this._bp = { ageK, g, dry, F }; this.buildGrowth(rec, instant);
    this.shown = rec;
  }
  // the growth alone (vines, leaves, flowers, mushrooms): rebuilt on its own while a Shape slider is dragged
  buildGrowth(rec, instant) {
    for (const o of this._growObjs || []) { this.pv.remove(o); o.traverse((x) => { if (x.geometry && x.geometry !== LEAF) x.geometry.dispose(); }); }
    this._growObjs = []; const addG = (o) => { this.pv.add(o); this._growObjs.push(o); }; const { g, dry, F } = this._bp, A = adjOf(rec);
    // the growth (the visitor's face): fine vines that climb the surface from its feet and curl at the tip, leaves smaller towards it, slender mushrooms where it meets the floor
    const Rn = rng(rec.seed + 3), vines = [], leaves = [], objs = [];
    const pal = (dry ? [0x9b8256, 0xb39a6a, 0x86704c] : [0x587a3a, 0x6d8f45, 0x82a457, 0x4a6a33]).map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, side: THREE.DoubleSide }));
    const stemM = new THREE.MeshStandardMaterial({ color: dry ? 0x6b5a40 : 0x4d6b34, roughness: 0.9 }), bloom = new THREE.MeshStandardMaterial({ color: 0xf3ead8, roughness: 0.6 });
    for (let i = 0, nV = Math.round((2 + 7 * g) * A.vines); i < nV; i++) {
      const si = i % FORM.strips.length, S = FORM.strips[si], fromEnd = Rn() < 0.5, s0 = fromEnd ? 0.97 - Rn() * 0.1 : 0.03 + Rn() * 0.1, dir = fromEnd ? -1 : 1, ds = Math.min(0.85, (0.25 + Rn() * 0.35) * (0.6 + g) * 1.4 / Math.max(0.8, S.L)), side = Rn() < 0.5 ? 1 : -1, ph = Rn() * 6, N = 70, pts = [], ns = [];
      for (let k = 0; k <= N; k++) { const t = k / N, s = Math.min(0.99, Math.max(0.01, s0 + dir * ds * t)), v = 0.5 + 0.38 * Math.sin(t * 5 + ph) * (0.4 + 0.6 * t), f = sframe(S, s); pts.push(f.p.clone().addScaledVector(f.X, (v - 0.5) * f.W).addScaledVector(f.N, bumpAt(S, s, v, f.W) + side * (halfT(S, v) + 0.006))); ns.push(f.N.clone().multiplyScalar(side)); }
      { const a = pts[N], d = a.clone().sub(pts[N - 3]).normalize(), fN = ns[N], b = new V3().crossVectors(d, fN).normalize(); for (let k = 1; k <= 14; k++) { const ang = k * 0.45, rr = 0.025 * (1 - k / 16); pts.push(a.clone().addScaledVector(d, Math.sin(ang) * rr).addScaledVector(b, (1 - Math.cos(ang)) * rr).addScaledVector(fN, 0.0015 * k)); } }
      const geo = taperTube(pts, 0.006 + 0.003 * g); geo.userData.total = geo.index.count; const vm = new THREE.Mesh(geo, stemM); vm.castShadow = true; vm.userData.delay = i * 0.12; addG(vm); vines.push(vm);
      for (let k = 3; A.leaves > 0.04 && k < N; k += Math.max(1, Math.round((dry ? 7 : 3) / A.leaves))) { const t = k / N, p = pts[k], d = pts[k + 1].clone().sub(pts[k - 1]).normalize(), y = ns[k].clone(); const x = d.clone().applyAxisAngle(y, (k % 2 ? 1 : -1) * (0.8 + Rn() * 0.4)); x.addScaledVector(y, -x.dot(y)).normalize(); const z = new V3().crossVectors(x, y);
        const Lf = new THREE.Mesh(LEAF, pal[k % pal.length]); Lf.position.copy(p); Lf.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); Lf.rotateX((Rn() - 0.5) * 0.7); Lf.rotateZ(0.3 + Rn() * 0.3);
        Lf.userData = { s: (0.028 + 0.03 * (1 - t)) * (dry ? 0.6 : 1) * (0.8 + Rn() * 0.4), t, vine: vm }; Lf.castShadow = true; addG(Lf); leaves.push(Lf);
        if (!dry && Rn() < (0.12 * g + 0.04 * (F.surprise || 0)) * A.flowers) { const fl = new THREE.Group(); for (let q = 0; q < 5; q++) { const pe = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 6), bloom); pe.position.set(Math.cos(q * 1.256) * 0.007, 0, Math.sin(q * 1.256) * 0.007); pe.scale.y = 0.4; fl.add(pe); }
          fl.position.copy(p).addScaledVector(y, 0.008); fl.quaternion.setFromUnitVectors(UP, y); fl.userData = { s: 1, t: t + 0.05, vine: vm }; addG(fl); leaves.push(fl); } } }
    const capM = [0xe8dcc4, 0xd4b48a, 0xb98a5e].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 })), stemW = new THREE.MeshStandardMaterial({ color: 0xefe6d4, roughness: 0.8 });
    const feet = []; for (const S of FORM.strips) for (let k = 0; k <= 30; k++) { const q = sat(S, k / 30, Rn()); if (q.y < 0.06) feet.push(q); }
    for (let i = 0, nC = dry ? 0 : Math.min(14, Math.round((1 + 3 * g + 5 * (F.surprise || 0) / BEATS) * A.mush)); i < nC && feet.length; i++) { const f = feet[Math.floor(Rn() * feet.length)], cl = new THREE.Group(); cl.position.set(f.x + (Rn() - 0.5) * 0.14, 0, f.z + (Rn() - 0.5) * 0.14);
      for (let j = 0, n = 3 + Math.floor(Rn() * 4); j < n; j++) { const h = 0.025 + Rn() * 0.06, mu = new THREE.Group(); const st = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.005, h, 8), stemW); st.position.y = h / 2; mu.add(st);
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.012 + Rn() * 0.014, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), capM[j % 3]); cap.position.y = h; cap.scale.y = 0.55; mu.add(cap); mu.position.set((Rn() - 0.5) * 0.07, 0, (Rn() - 0.5) * 0.07); mu.rotation.set((Rn() - 0.5) * 0.4, Rn() * 6, (Rn() - 0.5) * 0.4); cl.add(mu); }
      cl.userData.s = 1; addG(cl); objs.push(cl); }
    if (instant) { for (const l of leaves) l.scale.setScalar(l.userData.s); }
    else { for (const v of vines) v.geometry.setDrawRange(0, 0); for (const l of leaves) l.scale.setScalar(0.0001); for (const o of objs) o.scale.setScalar(0.0001); this.grow = { t0: performance.now(), vines, leaves, objs }; }
  }
  // ---------- panels ----------
  renderMood(now) { // live strength of each expression (with the line where it counts), and how far a new expression is from being confirmed
    const box = this.$('.pvMood'), seen = now - (this.faceT || 0) < 800, lv = this.mood.level(); if (this.manualF) lv[this.manualF] = Math.max(lv[this.manualF] || 0, 1);
    box.classList.toggle('dim', !seen && !this.manualF);
    for (const el of box.querySelectorAll('.mr')) { const k = el.dataset.k, v = Math.min(1, lv[k] || 0), th = MOOD_TH[k]; el.querySelector('b').style.width = `${v * 100}%`; el.querySelector('u').style.left = `${th * 100}%`; el.classList.toggle('over', v >= th); el.classList.toggle('cur', this.faceNow(now) === k); el.querySelector('em').textContent = pct(v); }
    const m = this.mood, cur = this.faceNow(now), mc = box.querySelector('.mc'); let txt, p;
    if (this.manualF) { txt = `${FACE[cur][0]} ${FACE[cur][1]} ${FACE[cur][2]} · held by button 按钮`; p = 1; }
    else if (!seen) { txt = 'no face yet · 还没识别到脸'; p = 0; }
    else if (m.cand !== m.cur) { const c = m.cand === 'closed' ? 'neutral' : m.cand; txt = `${FACE[cur][0]} → ${FACE[c][0]} ${FACE[c][1]} ${FACE[c][2]} · confirming 确认中`; p = m.progress(now); }
    else { txt = `✓ ${FACE[cur][0]} ${FACE[cur][1]} ${FACE[cur][2]} · confirmed 已确认`; p = 1; }
    if (txt !== this._mc) { this._mc = txt; mc.querySelector('.mcTxt').textContent = txt; } mc.querySelector('b').style.width = `${p * 100}%`; mc.classList.toggle('done', p >= 1);
  }
  renderNow(now) {
    this.renderMood(now); this.renderSearch(now);
    { const src = document.querySelector('#video'), box = this.$('.pvFace'), v = box.querySelector('video'), live = !!(src?.srcObject && src.srcObject.active); // your own face, live, while the camera is on
      if (live && v.srcObject !== src.srcObject) { v.srcObject = src.srcObject; v.play().catch(() => {}); } box.classList.toggle('on', live);
      if (live) { const cv = box.querySelector('canvas'), ov = document.querySelector('#overlay'); if (cv.width !== cv.clientWidth) { cv.width = cv.clientWidth; cv.height = cv.clientHeight; } const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); if (ov?.width) g.drawImage(ov, 0, 0, cv.width, cv.height);
        const fc = now - (this.faceT || 0) < 800, w2 = this.weatherNow(now), f2 = this.faceNow(now), tag = fc ? `${FACE[f2][0]} ${FACE[f2][1]} ${FACE[f2][2]} · ${WX[w2][0]} ${WX[w2][2]}` : 'looking for your face… 正在寻找你的脸'; if (tag !== this._tag) { this._tag = tag; box.querySelector('.pvFaceTag').textContent = tag; } } }
    const R = this.ritual, w = this.weatherNow(now), f = this.faceNow(now);
    const key = w + f; if (key !== this._read) { this._read = key; this.$('.pvRead').innerHTML = `<b>${WX[w][0]} ${WX[w][1]} <small>${WX[w][2]}</small></b><b>${FACE[f][0]} ${FACE[f][1]} <small>${FACE[f][2]}</small></b>`; }
    const k = R ? ((now - R.t0) % BEAT_MS) / BEAT_MS : 0; this.$('.pvClock .fg').style.strokeDashoffset = String(119.4 * (1 - k)); this.$('.pvClock b').textContent = R ? `${R.beat + 1}/${BEATS}` : '—';
    this.root.querySelectorAll('.pvBeats i').forEach((el, i) => { const done = R ? i < R.beat : !!this.shown && i < (this.shown.donors?.length || 0); el.className = done ? 'done' : R && i === R.beat ? 'now' : ''; });
  }
  addLog(d) { const it = this.byId.get(d.id) || {}; const li = document.createElement('li'); li.innerHTML = `<b>${d.beat + 1}</b> ${WX[d.w][0]} ${FACE[d.f][0]} → <em>${esc(it.name)}</em> · <span style="color:${KCOL[d.key]}">${d.key} ${KZH[d.key]}</span>`; this.$('.pvLog').appendChild(li); }
  renderLog() { const rec = this.ritual?.rec || this.cur || this.list[0]; this.$('.pvLog').innerHTML = ''; if (rec) rec.donors.forEach((d) => this.addLog(d)); this.$('.pvStart').textContent = rec && !this.ritual ? 'Begin a new ritual · 开始新的仪式' : this.$('.pvStart').textContent; }
  photo(id) { const p = window.__photosUI?.data?.[id]; return p?.thumb ? `api/img?u=${encodeURIComponent(p.thumb)}` : ''; }
  showDonor(d) { const it = this.byId.get(d.id) || {}, ph = this.photo(d.id);
    this.$('.pvDonor').innerHTML = `${ph ? `<img src="${ph}" alt="">` : '<div class="noimg"></div>'}<div><small>beat ${d.beat + 1} · ${WX[d.w][1]} ${WX[d.w][2]} · match ${d.match}%</small><h3>${esc(it.name)}</h3><p>${esc(it.designer)} · ${esc(it.year)}</p>
      <p class="k"><span style="background:${KCOL[d.key]}"></span>${d.key} ${KZH[d.key]} ${pct(d.v[d.key])} · gives ${PART[d.kind][0]} 给出${PART[d.kind][1]}</p></div>`; }
  renderCert() {
    const rec = this.shown || this.cur || this.list[0], el = this.root.querySelector('section[data-t="cert"]'); if (!rec) { el.innerHTML = '<p class="pvEmpty">Nothing born yet. Begin the ritual first. 还没有新生的家具，请先开始仪式。</p>'; return; }
    const born = new Date(rec.born), days = Math.floor((Date.now() - born) / 864e5), cnt = {}; rec.donors.forEach((d) => (cnt[d.key] = (cnt[d.key] || 0) + 1)); const holes = planOpenings(rec); const hk = {}; holes.forEach((h) => (hk[h.kind] = (hk[h.kind] || 0) + 1));
    const HZ = { jagged: 'jagged 锯齿', round: 'round 圆润', window: 'large window 大窗', slit: 'slit 细缝' };
    el.innerHTML = `<div class="pvCert"><small>CERTIFICATE OF BIRTH · 出生证明</small><h2>The ${ord(300 + rec.no)} Piece · 第 ${300 + rec.no} 件</h2>
      <p>Born ${born.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })} of twelve pieces from the garden · aged ${days} day${days === 1 ? '' : 's'} since · 诞生后已经过 ${days} 天</p>
      <dl><dt>Kind 类型</dt><dd><b>${TYPES[FORM.type][0]} ${TYPES[FORM.type][1]}</b> · because of ${TYPES[FORM.type][2]}</dd><dt>Form 形态 · all three</dt><dd>${describeForm(FORM.P).join(' · ')}</dd><dt>Surface 表面 · London</dt><dd>${top(rec.london, 3).map((k) => `${k} ${KZH[k]} ${pct(rec.london[k])}`).join(' · ')}</dd>
      <dt>Openings 开口 · your hands</dt><dd>${Object.entries(hk).map(([k, n]) => `${n} ${HZ[k]}`).join(' · ')} <br><span class="dim">from ${Object.entries(cnt).map(([k, n]) => `${n}× ${k}`).join(', ')}</span></dd>
      <dt>Growth 生长 · your face</dt><dd>${Object.entries(rec.face || {}).map(([k, n]) => `${FACE[k]?.[0] || ''} ${n} beat${n > 1 ? 's' : ''}`).join(' · ')}</dd>
      <dt>Weather 天气</dt><dd class="seq">${rec.beats.map((b) => WX[b.w][0]).join(' ')}</dd>${this.adjLine(rec) ? `<dt>Hand-adjusted 手动调整</dt><dd>${this.adjLine(rec)}</dd>` : ''}</dl>
      <h4>The twelve donors · 十二位捐赠者 <span class="dim">(they stay in the garden, marked with a bronze ring · 原件留在花园，带铜环标记)</span></h4>
      <div class="pvDonors">${rec.donors.map((d, i) => { const it = this.byId.get(d.id) || {}, ph = this.photo(d.id); return `<figure>${ph ? `<img src="${ph}" alt="">` : '<div class="noimg"></div>'}<figcaption><b>${i + 1}</b> ${esc(it.name)}<br><span>${esc(it.designer)} · ${esc(it.year)}</span><br><span class="k" style="color:${KCOL[d.key]}">${d.key} ${KZH[d.key]}</span> · ${WX[d.w][0]} · ${PART[d.kind][1]}</figcaption></figure>`; }).join('')}</div></div>`;
  }
  renderDrawings() {
    const rec = this.shown || this.cur || this.list[0], el = this.root.querySelector('section[data-t="draw"]'); if (!rec) { el.innerHTML = '<p class="pvEmpty">Nothing born yet. 还没有新生的家具。</p>'; return; }
    const svg = this.drawings(rec); this._sheet = svg;
    el.innerHTML = `<div class="pvDraw" title="Open the full sheet">${svg}</div><button class="pvBig">⤢ Open the full sheet · 查看整张图纸</button><button class="pvDl">Download drawings (SVG) · 下载图纸</button>`;
    el.querySelector('.pvDraw').onclick = () => this.openSheet(); el.querySelector('.pvBig').onclick = () => this.openSheet();
    el.querySelector('.pvDl').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })); a.download = `piece-${300 + rec.no}-drawings.svg`; a.click(); };
  }
  // the sheet, large, over the whole room; click or Esc to close
  openSheet() { if (!this._sheet) this.renderDrawings(); this.closeSheet(); const d = document.createElement('div'); d.id = 'pvSheet';
    d.style.cssText = 'position:fixed;inset:0;z-index:9000;background:rgba(18,16,14,.86);display:grid;place-items:center;cursor:zoom-out;opacity:0;transition:opacity .45s';
    d.innerHTML = `<div style="width:min(94vw,calc(92vh*1190/842));box-shadow:0 20px 60px rgba(0,0,0,.45);border-radius:4px;overflow:hidden">${this._sheet}</div>`;
    d.onclick = () => this.closeSheet(); document.body.append(d); requestAnimationFrame(() => (d.style.opacity = 1));
    this._sheetKey = (e) => { if (e.key === 'Escape') this.closeSheet(); }; addEventListener('keydown', this._sheetKey); }
  closeSheet() { const d = document.getElementById('pvSheet'); if (d) { d.style.opacity = 0; setTimeout(() => d.remove(), 450); } if (this._sheetKey) removeEventListener('keydown', this._sheetKey); this._sheetKey = null; }
  drawings(rec) {
    // A working drawing sheet (A3 landscape, 1190 × 842 units): plan with section marks, two elevations, two true sections,
    // an exploded axonometric of the twelve fragments, and a title block with the donors, the openings and the weather score.
    const holes = planOpenings(rec), INK = '#1f1b17', MID = '#6d655b', SOFT = '#b9b0a3', PAPER = '#fbf9f5', RUST = '#a8502a';
    const f1 = (n) => (Math.round(n * 10) / 10).toString(), out = [], defs = [];
    const no = 300 + rec.no, T = TYPES[FORM.type], born = new Date(rec.born);
    // --- sample every strip once ---
    const NU = 72, NVv = 12, grids = FORM.strips.map((S) => Array.from({ length: NU + 1 }, (_, i) => Array.from({ length: NVv + 1 }, (_, j) => sat(S, i / NU, j / NVv))));
    const bb = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 };
    grids.forEach((G) => G.forEach((row) => row.forEach((p) => { bb.x0 = Math.min(bb.x0, p.x); bb.x1 = Math.max(bb.x1, p.x); bb.y0 = Math.min(bb.y0, p.y); bb.y1 = Math.max(bb.y1, p.y); bb.z0 = Math.min(bb.z0, p.z); bb.z1 = Math.max(bb.z1, p.z); })));
    const W = bb.x1 - bb.x0, Hh = bb.y1 - Math.min(0, bb.y0), Dp = bb.z1 - bb.z0, cx = (bb.x0 + bb.x1) / 2, cz = (bb.z0 + bb.z1) / 2;
    // --- a true scale: the sheet is A3 (420 mm across 1190 units) ---
    const mmPerUnit = 420 / 1190, fitK = 216 / Math.max(W, Hh, Dp, 0.3), raw = 1000 / (fitK * mmPerUnit);
    const SCALE = [5, 10, 15, 20, 25, 30, 40, 50, 75, 100].find((s) => s >= raw) || 100, k = 1000 / (SCALE * mmPerUnit); // units per metre
    const mm = (m) => `${Math.round((m * 1000) / 5) * 5}`;
    // --- helpers ---
    const txt = (x, y, s, cls = 'l', extra = '') => `<text x="${f1(x)}" y="${f1(y)}" class="${cls}" ${extra}>${s}</text>`;
    const line = (a, b, sw, col = INK, extra = '') => `<line x1="${f1(a[0])}" y1="${f1(a[1])}" x2="${f1(b[0])}" y2="${f1(b[1])}" stroke="${col}" stroke-width="${sw}" ${extra}/>`;
    const poly = (pts, close, sw, col = INK, fill = 'none', extra = '') => `<path d="M${pts.map((p) => `${f1(p[0])},${f1(p[1])}`).join('L')}${close ? 'Z' : ''}" fill="${fill}" stroke="${col}" stroke-width="${sw}" stroke-linejoin="round" ${extra}/>`;
    const dim = (a, b, off, label, vert) => { // a dimension line with extension lines, ticks and the figure in mm
      const o = vert ? [off, 0] : [0, off], A = [a[0] + o[0], a[1] + o[1]], B = [b[0] + o[0], b[1] + o[1]], g = [];
      g.push(line(a, [A[0] + Math.sign(o[0]) * 4, A[1] + Math.sign(o[1]) * 4], 0.35, MID), line(b, [B[0] + Math.sign(o[0]) * 4, B[1] + Math.sign(o[1]) * 4], 0.35, MID), line(A, B, 0.45, MID));
      for (const P of [A, B]) g.push(line([P[0] - 3, P[1] + 3], [P[0] + 3, P[1] - 3], 0.9, INK));
      const m = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2];
      g.push(vert ? txt(m[0] - 3, m[1], label, 'd', `transform="rotate(-90 ${f1(m[0] - 3)} ${f1(m[1])})" text-anchor="middle"`) : txt(m[0], m[1] - 3, label, 'd', 'text-anchor="middle"'));
      return g.join(''); };
    const ground = (x0, x1, y) => `${line([x0, y], [x1, y], 1.1)}<rect x="${f1(x0)}" y="${f1(y)}" width="${f1(x1 - x0)}" height="7" fill="url(#hatch)"/>`;
    const title = (x, y, n, name, sub) => `<circle cx="${f1(x + 9)}" cy="${f1(y - 4)}" r="9" fill="none" stroke="${INK}" stroke-width="0.8"/>${txt(x + 9, y - 0.5, n, 'nb', 'text-anchor="middle"')}${txt(x + 24, y - 6, name, 'h')}${txt(x + 24, y + 5, sub, 's')}${line([x + 24, y - 1.5], [x + 200, y - 1.5], 0.5)}`;
    // a view: filled strips, rulings, edges, openings (projection P maps a world point to the sheet)
    const holeInk = (P, si) => holes.filter((h) => h.strip === si).map((h) => poly(h.pts.map(([du, dw]) => { const [u, w] = toUV(FORM.strips[si], h.s, h.v, du, dw); return P(sat(FORM.strips[si], u, w)); }), true, 0.6, INK, INK, 'fill-opacity="0.86"')).join('');
    const surf = (P, weight = 1, rulings = true, col = INK) => FORM.strips.map((S, si) => { const G = grids[si], g = [];
      const e0 = G.map((r) => P(r[0])), e1 = G.map((r) => P(r[NVv]));
      g.push(poly([...e0, ...e1.slice().reverse()], true, 0, 'none', '#efe8dc', 'fill-opacity="0.6"'));
      if (rulings) for (let i = 0; i <= NU; i += 2) g.push(poly(G[i].map(P), false, 0.3, SOFT));
      if (rulings) for (let j = 3; j < NVv; j += 3) g.push(poly(G.map((r) => P(r[j])), false, 0.25, SOFT, 'none', 'stroke-dasharray="2 2"'));
      g.push(poly(e0, false, 1.1 * weight, col), poly(e1, false, 1.1 * weight, col), poly(G[0].map(P), false, 0.9 * weight, col), poly(G[NU].map(P), false, 0.9 * weight, col));
      g.push(holeInk(P, si)); return g.join(''); }).join('');
    // a true section: where the surface crosses the plane d(p) = 0 (marching squares on the strip grid)
    const cut = (P, d) => { const segs = [];
      grids.forEach((G) => { for (let i = 0; i < NU; i++) for (let j = 0; j < NVv; j++) {
        const c = [G[i][j], G[i + 1][j], G[i + 1][j + 1], G[i][j + 1]], v = c.map(d), pts = [];
        for (let e = 0; e < 4; e++) { const a = e, b = (e + 1) % 4; if ((v[a] < 0) !== (v[b] < 0)) { const t = v[a] / (v[a] - v[b]); pts.push(c[a].clone().lerp(c[b], t)); } }
        if (pts.length >= 2) segs.push([P(pts[0]), P(pts[1])]); if (pts.length === 4) segs.push([P(pts[2]), P(pts[3])]); } });
      return segs.map(([a, b]) => line(a, b, 3.2, INK, 'stroke-linecap="round"')).join(''); };
    // --- the frame ---
    defs.push(`<pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="6" stroke="${MID}" stroke-width="0.6"/></pattern>`);
    out.push(`<rect x="12" y="12" width="1166" height="818" fill="none" stroke="${INK}" stroke-width="1.6"/><rect x="18" y="18" width="1154" height="806" fill="none" stroke="${INK}" stroke-width="0.4"/>`);
    for (let i = 1; i < 8; i++) out.push(txt(18 + i * 114, 27, String.fromCharCode(64 + i), 'g', 'text-anchor="middle"'));
    for (let i = 1; i < 6; i++) out.push(txt(24, 18 + i * 134, String(i), 'g', 'text-anchor="middle"'));
    // cells: three across, two down, left of the title block (x 30–900)
    const cells = [[40, 50], [330, 50], [620, 50], [40, 440], [330, 440], [620, 440]], CW = 280, CH = 370;
    const baseY = (c) => Math.min(cells[c][1] + CH - 52, cells[c][1] + 34 + (CH - 34) / 2 + (Hh * k) / 2 + 6), at = (c, u, v) => [cells[c][0] + CW / 2 + u * k, baseY(c) - v * k]; // drawings sit in the middle of their cell // sheet position: u across, v up, base line 70 above the cell foot
    // 1 PLAN — from above, with the section marks
    { const P = (p) => [cells[0][0] + CW / 2 + (p.x - cx) * k, cells[0][1] + CH / 2 - 10 + (p.z - cz) * k];
      out.push(title(cells[0][0], cells[0][1] + 10, '1', 'PLAN', `seen from above · 1:${SCALE}`), surf(P));
      const xA = cells[0][0] + 14, xB = cells[0][0] + CW - 14, yz = P({ x: 0, y: 0, z: cz })[1], xx = P({ x: cx, y: 0, z: 0 })[0];
      out.push(line([xA, yz], [xB, yz], 0.6, RUST, 'stroke-dasharray="10 3 2 3"'), line([xx, cells[0][1] + 40], [xx, cells[0][1] + CH - 46], 0.6, RUST, 'stroke-dasharray="10 3 2 3"'));
      for (const [x, y, l, dx, dy] of [[xA, yz, 'A', 0, -1], [xB, yz, 'A', 0, -1], [xx, cells[0][1] + 40, 'B', 1, 0], [xx, cells[0][1] + CH - 46, 'B', 1, 0]])
        out.push(`<circle cx="${f1(x)}" cy="${f1(y)}" r="6.5" fill="${PAPER}" stroke="${RUST}" stroke-width="0.9"/>${txt(x, y + 3, l, 'm', `text-anchor="middle" fill="${RUST}"`)}<path d="M${f1(x + dx * 8 - dy * 0)},${f1(y + dy * 8)} l${dx ? 6 : -4},${dx ? 0 : -4} l${dx ? -6 : 8},${dx ? -4 : 0}" fill="${RUST}" opacity="0"/>`);
      const a = P({ x: bb.x0, y: 0, z: bb.z1 }), b = P({ x: bb.x1, y: 0, z: bb.z1 }), c2 = P({ x: bb.x1, y: 0, z: bb.z0 });
      out.push(dim(a, b, 22, `${mm(W)}`), dim(c2, b, 18, `${mm(Dp)}`, true));
      holes.forEach((h, i) => { const S = FORM.strips[h.strip], p = P(sat(S, h.s, h.v)); out.push(`<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="5.5" fill="${PAPER}" stroke="${INK}" stroke-width="0.5"/>${txt(p[0], p[1] + 2.3, `O${i + 1}`, 'o', 'text-anchor="middle"')}`); });
      // north point
      const nx = cells[0][0] + CW - 22, ny = cells[0][1] + CH - 40; out.push(`<circle cx="${nx}" cy="${ny}" r="9" fill="none" stroke="${INK}" stroke-width="0.6"/><path d="M${nx},${ny - 9} L${nx + 4},${ny + 5} L${nx},${ny + 2} L${nx - 4},${ny + 5} Z" fill="${INK}"/>${txt(nx, ny - 12, 'N', 'm', 'text-anchor="middle"')}`); }
    // 2 FRONT ELEVATION
    { const P = (p) => at(1, p.x - cx, p.y); out.push(title(cells[1][0], cells[1][1] + 10, '2', 'FRONT ELEVATION', `looking north · 1:${SCALE}`), ground(cells[1][0] + 16, cells[1][0] + CW - 16, at(1, 0, 0)[1]), surf(P));
      out.push(dim(P({ x: bb.x0, y: 0, z: 0 }), P({ x: bb.x1, y: 0, z: 0 }), 24, mm(W)), dim(P({ x: bb.x1, y: 0, z: 0 }), P({ x: bb.x1, y: bb.y1, z: 0 }), 22, mm(Hh), true));
      out.push(txt(cells[1][0] + 16, at(1, 0, 0)[1] - 3, '±0', 's'), txt(cells[1][0] + 16, P({ x: 0, y: bb.y1, z: 0 })[1] + 3, `+${mm(bb.y1)}`, 's'), line([cells[1][0] + 34, P({ x: 0, y: bb.y1, z: 0 })[1]], [P({ x: bb.x0, y: bb.y1, z: 0 })[0], P({ x: 0, y: bb.y1, z: 0 })[1]], 0.3, MID, 'stroke-dasharray="3 3"')); }
    // 3 SIDE ELEVATION
    { const P = (p) => at(2, p.z - cz, p.y); out.push(title(cells[2][0], cells[2][1] + 10, '3', 'SIDE ELEVATION', `looking west · 1:${SCALE}`), ground(cells[2][0] + 16, cells[2][0] + CW - 16, at(2, 0, 0)[1]), surf(P));
      out.push(dim(P({ x: 0, y: 0, z: bb.z0 }), P({ x: 0, y: 0, z: bb.z1 }), 24, mm(Dp)), dim(P({ x: 0, y: 0, z: bb.z1 }), P({ x: 0, y: bb.y1, z: bb.z1 }), 22, mm(Hh), true)); }
    // 4 SECTION A–A (the plane z = centre, looking north): what is beyond in light line, the cut in heavy poché
    { const P = (p) => at(3, p.x - cx, p.y); out.push(title(cells[3][0], cells[3][1] + 10, '4', 'SECTION A–A', `cut through the middle · 1:${SCALE}`), ground(cells[3][0] + 16, cells[3][0] + CW - 16, at(3, 0, 0)[1]));
      out.push(`<g opacity="0.6">${surf(P, 0.5, false, MID)}</g>`, cut(P, (p) => p.z - cz)); out.push(dim(P({ x: bb.x1, y: 0, z: 0 }), P({ x: bb.x1, y: bb.y1, z: 0 }), 22, mm(Hh), true)); }
    // 5 SECTION B–B (the plane x = centre, looking west)
    { const P = (p) => at(4, p.z - cz, p.y); out.push(title(cells[4][0], cells[4][1] + 10, '5', 'SECTION B–B', `cut across · 1:${SCALE}`), ground(cells[4][0] + 16, cells[4][0] + CW - 16, at(4, 0, 0)[1]));
      out.push(`<g opacity="0.6">${surf(P, 0.5, false, MID)}</g>`, cut(P, (p) => p.x - cx)); out.push(dim(P({ x: 0, y: 0, z: bb.z0 }), P({ x: 0, y: 0, z: bb.z1 }), 24, mm(Dp))); }
    // 6 EXPLODED AXONOMETRIC — the twelve fragments pulled out along their sockets
    { const ka = k * 0.78, P = (p) => [cells[5][0] + CW / 2 + ((p.x - cx) - (p.z - cz)) * 0.866 * ka, cells[5][1] + CH - 78 + ((p.x - cx) + (p.z - cz)) * 0.5 * ka - p.y * ka];
      out.push(title(cells[5][0], cells[5][1] + 10, '6', 'EXPLODED AXONOMETRIC', 'fragments 1–12 · not to scale'), surf(P, 0.8));
      FORM.sk.forEach((_, i) => { const ps = this.socketPose(i), a = P(ps.p), b = P(ps.p.clone().addScaledVector(ps.out, 0.32)), col = KCOL[rec.donors[i]?.key] || INK;
        out.push(line(a, b, 0.6, MID, 'stroke-dasharray="3 2"'), `<circle cx="${f1(a[0])}" cy="${f1(a[1])}" r="1.6" fill="${INK}"/><rect x="${f1(b[0] - 7.5)}" y="${f1(b[1] - 7.5)}" width="15" height="15" rx="2.5" fill="#fff" stroke="${col}" stroke-width="1.6"/>${txt(b[0], b[1] + 3.4, i + 1, 'nb', 'text-anchor="middle"')}`); }); }
    // --- the title block (x 910–1166) ---
    { const X = 910, Y = 18, Wd = 262, g = [], row = (y) => line([X, y], [X + Wd, y], 0.5);
      g.push(`<rect x="${X}" y="${Y}" width="${Wd}" height="806" fill="#f6f2ea" stroke="${INK}" stroke-width="0.8"/>`);
      let y = Y + 26; g.push(txt(X + 12, y, 'THE BAUHAUS GARDEN', 'k'), txt(X + 12, y + 13, "after Carlo Scarpa's Brion · aged by London weather", 's')); y += 26; g.push(row(y));
      y += 30; g.push(txt(X + 12, y, `The ${ord(no)} Piece`, 'big'), txt(X + 12, y + 16, `No. ${no} · ${T[0]}`, 'm')); y += 28; g.push(row(y));
      const kv = (a, b) => { y += 14; g.push(txt(X + 12, y, a, 's'), txt(X + 92, y, b, 'm')); };
      kv('Born', born.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })); kv('Authors', 'London weather · hands · face');
      kv('Overall', `${mm(W)} × ${mm(Dp)} × ${mm(Hh)} mm`); kv('Scale', `1:${SCALE} at A3`); kv('Sheet', `BG-${no}-D01 · rev ${rec.adj ? 'B (hand-adjusted)' : 'A'}`);
      y += 10; // scale bar: 0 – 1 m
      { const s0 = X + 12, L = k, yy = y + 6; for (let i = 0; i < 4; i++) g.push(`<rect x="${f1(s0 + (i * L) / 4)}" y="${yy}" width="${f1(L / 4)}" height="4" fill="${i % 2 ? PAPER : INK}" stroke="${INK}" stroke-width="0.5"/>`);
        g.push(txt(s0, yy + 15, '0', 's'), txt(s0 + L / 2, yy + 15, '0.5', 's', 'text-anchor="middle"'), txt(s0 + L, yy + 15, '1 m', 's', 'text-anchor="middle"')); y += 28; }
      g.push(row(y)); y += 16; g.push(txt(X + 12, y, 'DONORS — fragment · piece · weathering', 'h'));
      rec.donors.forEach((d, i) => { const it = this.byId.get(d.id) || {}; y += 13.5; const nm = String(it.name || d.id || '').slice(0, 24);
        g.push(`<rect x="${X + 12}" y="${y - 8.5}" width="11" height="11" rx="2" fill="#fff" stroke="${KCOL[d.key] || INK}" stroke-width="1.4"/>`, txt(X + 17.5, y, i + 1, 'o', 'text-anchor="middle"'), txt(X + 30, y, esc(nm), 'm'), txt(X + Wd - 12, y, `${d.key}`, 's', `text-anchor="end" fill="${KCOL[d.key] || MID}"`)); });
      y += 10; g.push(row(y)); y += 16; g.push(txt(X + 12, y, 'OPENINGS — made by your hands', 'h'));
      const HZ = { jagged: 'jagged', round: 'round', window: 'window', slit: 'slit' };
      holes.slice(0, 10).forEach((h, i) => { if (i % 2 === 0) y += 13; g.push(txt(X + 12 + (i % 2) * 125, y, `O${i + 1} · ${HZ[h.kind] || h.kind}`, 'm')); });
      if (holes.length > 10) { y += 13; g.push(txt(X + 12, y, `+ ${holes.length - 10} more`, 's')); }
      y += 10; g.push(row(y)); y += 16; g.push(txt(X + 12, y, 'WEATHER SCORE — 12 beats × 3 s', 'h')); y += 8;
      rec.beats.forEach((b, i) => { const x = X + 12 + i * 19.5, f = FACE[b.f]?.[1] || ''; g.push(`<rect x="${f1(x)}" y="${y}" width="17" height="22" rx="2" fill="#fff" stroke="${SOFT}" stroke-width="0.5"/>`, txt(x + 8.5, y + 10, (WX[b.w]?.[1] || '').slice(0, 4), 'o', 'text-anchor="middle"'), txt(x + 8.5, y + 19, f.slice(0, 4), 'o', `text-anchor="middle" fill="${MID}"`)); });
      y += 34; g.push(row(y)); y += 16; g.push(txt(X + 12, y, 'LEGEND', 'h'));
      for (const [w, l, extra] of [[3.2, 'cut surface', ''], [1.1, 'edge in view', ''], [0.3, 'surface ruling', `stroke="${SOFT}"`], [0.6, 'section line', `stroke="${RUST}" stroke-dasharray="10 3 2 3"`]]) { y += 14; g.push(`<line x1="${X + 12}" y1="${y - 3}" x2="${X + 44}" y2="${y - 3}" stroke="${INK}" stroke-width="${w}" ${extra}/>`, txt(X + 52, y, l, 'm')); }
      y += 14; g.push(`<rect x="${X + 12}" y="${y - 8}" width="32" height="8" fill="${INK}" fill-opacity="0.86"/>`, txt(X + 52, y, 'opening', 'm'));
      g.push(line([X, 824 - 30], [X + Wd, 824 - 30], 0.5), txt(X + 12, 824 - 12, 'Drawn by the garden · not for construction', 's'), txt(X + Wd - 12, 824 - 12, 'D01', 'k', 'text-anchor="end"'));
      out.push(g.join('')); }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1190 842" width="100%"><defs>${defs.join('')}</defs><style>
      .l{font:400 10px Inter,Helvetica,Arial,'PingFang SC','Hiragino Sans GB','Noto Sans CJK SC','Microsoft YaHei',sans-serif;fill:${INK}}.s{font:400 8px Inter,Helvetica,Arial,'PingFang SC','Hiragino Sans GB','Noto Sans CJK SC','Microsoft YaHei',sans-serif;fill:${MID}}.m{font:400 9px Inter,Helvetica,Arial,'PingFang SC','Hiragino Sans GB','Noto Sans CJK SC','Microsoft YaHei',sans-serif;fill:${INK}}
      .h{font:600 9px Inter,Helvetica,Arial,'PingFang SC','Hiragino Sans GB','Noto Sans CJK SC','Microsoft YaHei',sans-serif;fill:${INK};letter-spacing:.06em}.k{font:600 10px Inter,Helvetica,Arial,'PingFang SC','Hiragino Sans GB','Noto Sans CJK SC','Microsoft YaHei',sans-serif;fill:${INK};letter-spacing:.14em}
      .big{font:italic 400 22px Georgia,'Instrument Serif','Songti SC',serif;fill:${INK}}.d{font:400 8px 'IBM Plex Mono',Menlo,monospace;fill:${INK}}.g{font:400 8px Inter,Helvetica,'PingFang SC','Hiragino Sans GB','Noto Sans CJK SC','Microsoft YaHei',sans-serif;fill:${MID}}
      .n,.nb{font:600 9px Inter,Helvetica,'PingFang SC','Hiragino Sans GB','Noto Sans CJK SC','Microsoft YaHei',sans-serif;fill:${INK}}.o{font:600 7px Inter,Helvetica,'PingFang SC','Hiragino Sans GB','Noto Sans CJK SC','Microsoft YaHei',sans-serif;fill:${INK}}</style>
      <rect width="1190" height="842" fill="${PAPER}"/>${out.join('')}</svg>`;
  }
  // ---------- Shape 调形: the designer's hand after the weather ----------
  adjLine(rec) { const A = rec?.adj; if (!A) return ''; const L = Object.fromEntries(ADJ_UI.flatMap(([, r]) => r.map(([k, l]) => [k, l])));
    return Object.entries(A).filter(([k, v]) => Math.abs(v - ADJ0[k]) > 0.005).map(([k, v]) => `${L[k]} ${adjLabel(k, v)}`).join(' · '); }
  renderShape() {
    const el = this.root.querySelector('section[data-t="shape"]'), rec = this.cur || this.shown || this.list[0];
    if (!rec) { el.innerHTML = '<p class="pvEmpty">Nothing born yet. Begin the ritual first. 还没有新生的家具，请先开始仪式。</p>'; return; }
    if (this.ritual) { el.innerHTML = '<p class="pvEmpty">Wait until the ritual ends. 等仪式结束再调整。</p>'; return; }
    const A = adjOf(rec);
    el.innerHTML = `<div class="pvShape"><small>THE DESIGNER’S HAND · 设计师之手</small><h3>No. ${300 + rec.no} · adjust what the weather made</h3>
      <p class="dim">The weather is still the author: each slider starts where the weather left it (the small mark) and only bends it. The surface stays London's. 天气仍是作者：每个滑块从天气给的位置（小刻度）出发，只在它的基础上调整；表面仍由伦敦决定。</p>
      ${ADJ_UI.map(([gname, rows]) => `<h5>${gname}</h5>${rows.map(([k, lab, lo, hi]) => { const d = ADJ0[k], pos = ((d - lo) / (hi - lo)) * 100;
        return `<label class="sl"><span>${lab}</span><span class="tr"><input type="range" data-k="${k}" min="${lo}" max="${hi}" step="0.01" value="${A[k]}"><u style="left:${pos}%"></u></span><em data-v="${k}">${adjLabel(k, A[k])}</em></label>`; }).join('')}`).join('')}
      <div class="pvGo"><button class="pvReset">↺ Back to the weather's version · 回到天气的版本</button></div></div>`;
    const apply = (save, key) => { const out = {}; el.querySelectorAll('input[data-k]').forEach((i) => { const v = +i.value; if (Math.abs(v - ADJ0[i.dataset.k]) > 0.005) out[i.dataset.k] = v; });
      if (Object.keys(out).length) rec.adj = out; else delete rec.adj;
      if (save) { cancelAnimationFrame(this._adjRAF); this._adjRAF = 0; this.cur = rec; this.freeMats(); this.build(rec, true); this.save(); return; } // let go: the full piece, openings recut
      this._adjKey = key; if (!this._adjRAF) this._adjRAF = requestAnimationFrame(() => { this._adjRAF = 0; this.live(rec, this._adjKey); }); };
    el.querySelectorAll('input[data-k]').forEach((i) => { i.oninput = () => { el.querySelector(`em[data-v="${i.dataset.k}"]`).textContent = adjLabel(i.dataset.k, +i.value); apply(false, i.dataset.k); }; i.onchange = () => apply(true);
      i.ondblclick = () => { i.value = ADJ0[i.dataset.k]; i.oninput(); apply(true); }; });
    el.querySelector('.pvReset').onclick = () => { delete rec.adj; this.save(); this.build(rec, true); this.renderShape(); this.toast('Back to the weather’s version · 回到天气的版本'); };
  }
  live(rec, key) {
    if (this.shown !== rec) { this.freeMats(); this.build(rec, true); return; }
    if (['vines', 'leaves', 'flowers', 'mush'].includes(key)) { this.buildGrowth(rec, true); return; } // growth only
    if (['holeSize', 'holeCount', 'moss'].includes(key)) { const { ageK, g, dry } = this._bp, A = adjOf(rec); this.holes = planOpenings(rec); this.freeMats(); this.mats = this.makeMats(rec, ageK, Math.min(1, g * A.moss + 0.25 * Math.max(0, A.moss - 1)), dry); this.drawFurniture(); return; }
    setForm(rec); this.drawFurniture(); this.buildGrowth(rec, true); // the form: surfaces and growth follow at once; the openings are recut when the slider is let go
  }
  renderArchive() {
    const el = this.root.querySelector('section[data-t="arch"]'); if (!this.list.length) { el.innerHTML = '<p class="pvEmpty">The archive is empty. 档案还是空的。</p>'; return; }
    el.innerHTML = `<p class="dim">Every visitor's piece is kept, and keeps ageing. 每一件新生的家具都会保留下来，并继续老化。</p><ul class="pvArch">${this.list.map((p) => { const cnt = {}; p.donors.forEach((d) => (cnt[d.key] = (cnt[d.key] || 0) + 1)); const days = Math.floor((Date.now() - new Date(p.born)) / 864e5);
      return `<li data-id="${p.id}" class="${this.shown?.id === p.id ? 'on' : ''}"><b>No. ${300 + p.no}</b> ${TYPES[typeFrom(formFrom(p))][0]} <span>${new Date(p.born).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</span><br><span class="dim">${top(cnt, 3).map((k) => `<i style="background:${KCOL[k]}"></i>${k} ${KZH[k]}`).join(' ')} · ${p.beats.map((b) => WX[b.w][0]).join('')} · ${days} d${p.adj ? ' · <b class="adjB">✎ adjusted 已调整</b>' : ''}</span></li>`; }).join('')}</ul>`;
    el.querySelectorAll('li').forEach((li) => (li.onclick = () => { const p = this.list.find((x) => x.id === li.dataset.id); if (!p || this.ritual) return; this.cur = p; this.build(p, true); this.markDonors(p); this.renderLog(); this.renderArchive(); }));
  }
}

const CSS = `
#pavRoom{position:fixed;inset:0;z-index:9000;background:#16191d;color:#ece6da;font-family:Georgia,'Songti SC',serif}
#pavRoom .pvStage{position:absolute;inset:0 420px 0 0}
#pavRoom .pvStage canvas{display:block;width:100%;height:100%}
#pavRoom .pvTitle{position:absolute;left:28px;top:22px;max-width:520px;pointer-events:none}
#pavRoom .pvTitle small{font:600 11px/1 sans-serif;letter-spacing:.16em;color:#d9a441}
#pavRoom .pvTitle h1{margin:8px 0 6px;font-weight:400;font-size:34px}#pavRoom .pvTitle h1 i{color:#e0896a}#pavRoom .pvTitle h1 span{font-size:20px;color:#bdb3a3}
#pavRoom .pvTitle p{margin:0;font:13px/1.5 sans-serif;color:#bdb3a3}
#pavRoom .pvBack{position:absolute;left:24px;bottom:22px;background:#ece6da;color:#1c1a17;border:0;border-radius:999px;padding:10px 18px;font:600 13px sans-serif;cursor:pointer}
#pavRoom .pvSide{position:absolute;right:0;top:0;bottom:0;width:420px;background:#f4efe6;color:#26221d;overflow:auto;padding:16px 20px 28px;box-sizing:border-box;font-family:sans-serif}
#pavRoom .pvTabs{display:flex;gap:4px;margin-bottom:14px;flex-wrap:wrap}#pavRoom .pvTabs button{flex:1;border:1px solid #d6cdbf;background:#fff;border-radius:8px;padding:7px 4px;font:600 11.5px sans-serif;cursor:pointer;color:#4a4238}#pavRoom .pvTabs button.on{background:#26221d;color:#f4efe6;border-color:#26221d}
#pavRoom .pvBeats{display:grid;grid-template-columns:repeat(12,1fr);gap:4px;margin-bottom:12px}#pavRoom .pvBeats i{height:8px;border-radius:4px;background:#ddd4c6}#pavRoom .pvBeats i.done{background:#a8763e}#pavRoom .pvBeats i.now{background:#e0896a;animation:pvP 1s infinite alternate}
@keyframes pvP{to{opacity:.4}}
#pavRoom .pvNow{display:flex;gap:14px;align-items:center;margin-bottom:10px}#pavRoom .pvClock{position:relative;width:56px;height:56px}#pavRoom .pvClock svg{width:56px;height:56px;transform:rotate(-90deg)}#pavRoom .pvClock circle{fill:none;stroke-width:4}#pavRoom .pvClock .bg{stroke:#ddd4c6}#pavRoom .pvClock .fg{stroke:#a8763e;stroke-dasharray:119.4}
#pavRoom .pvClock b{position:absolute;inset:0;display:grid;place-items:center;font:600 12px sans-serif}
#pavRoom .pvRead{display:flex;flex-direction:column;gap:4px}#pavRoom .pvRead b{font:600 17px Georgia,serif}#pavRoom .pvRead small{font:12px sans-serif;color:#7a7064}
#pavRoom .pvFace{position:relative;aspect-ratio:4/3;border-radius:12px;overflow:hidden;background:#2a2622;margin-bottom:10px}#pavRoom .pvFace video,#pavRoom .pvFace canvas{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scaleX(-1);display:none}#pavRoom .pvFace.on video,#pavRoom .pvFace.on canvas{display:block}
#pavRoom .pvFaceTag{position:absolute;left:10px;bottom:10px;background:rgba(20,18,15,.72);color:#f4efe6;border-radius:999px;padding:5px 11px;font:600 12px sans-serif;display:none}#pavRoom .pvFace.on .pvFaceTag{display:block}
#pavRoom .pvFaceOff{position:absolute;inset:0;border:0;background:none;color:#d9cdb8;font:600 13px sans-serif;cursor:pointer}#pavRoom .pvFace.on .pvFaceOff{display:none}
#pavRoom .pvMood{margin:-2px 0 10px;font:11.5px sans-serif;color:#4a4238}#pavRoom .pvMood.dim{opacity:.45}
#pavRoom .pvMood .mr{display:grid;grid-template-columns:66px 1fr 38px;gap:8px;align-items:center;margin-bottom:5px}#pavRoom .pvMood .mr i{position:relative;height:9px;border-radius:5px;background:#e3dacd;overflow:visible}
#pavRoom .pvMood .mr b{position:absolute;left:0;top:0;bottom:0;border-radius:5px;background:#b9ae9e;transition:width .08s linear}#pavRoom .pvMood .mr.over b{background:#e0896a}#pavRoom .pvMood .mr.cur span{font-weight:700;color:#26221d}
#pavRoom .pvMood .mr u{position:absolute;top:-3px;bottom:-3px;width:2px;margin-left:-1px;background:#26221d;border-radius:1px}#pavRoom .pvMood .mr em{font-style:normal;text-align:right;font-variant-numeric:tabular-nums}
#pavRoom .pvMood .mc{margin-top:7px;padding:7px 9px;background:#fff;border:1px solid #e3dacd;border-radius:8px}#pavRoom .pvMood .mc i{display:block;height:5px;border-radius:3px;background:#e3dacd;margin-top:5px;overflow:hidden}#pavRoom .pvMood .mc b{display:block;height:100%;width:0;background:#a8763e}#pavRoom .pvMood .mc.done b{background:#6f8f4e}
#pavRoom .pvCand{margin:4px 0 12px;padding:10px 10px 6px;background:#fff;border:1px solid #e3dacd;border-radius:10px}#pavRoom .pvCand h5{margin:0 0 3px;font:700 11px sans-serif;letter-spacing:.08em;color:#a8763e;text-transform:uppercase}
#pavRoom .pvCand .cq{font:11.5px sans-serif;color:#4a4238;margin-bottom:6px}#pavRoom .pvCand ol{list-style:none;margin:0;padding:0}
#pavRoom .pvCand li{display:grid;grid-template-columns:40px 1fr 62px;gap:8px;align-items:center;padding:5px 4px;border-top:1px solid #f0e9de;border-radius:6px;transition:background .3s}#pavRoom .pvCand li:first-child{background:#faf4ea}
#pavRoom .pvCand li img,#pavRoom .pvCand li .noimg{width:40px;height:40px;object-fit:cover;border-radius:5px;display:block}#pavRoom .pvCand li b{display:block;font:600 12px Georgia,serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#pavRoom .pvCand li small{display:block;font:10.5px sans-serif;color:#8a8075}
#pavRoom .pvCand .bar{display:block;height:4px;background:#eee6da;border-radius:2px;margin-top:3px;overflow:hidden}#pavRoom .pvCand .bar em{display:block;height:100%;transition:width .25s}#pavRoom .pvCand strong{text-align:right;font:700 13px sans-serif;font-variant-numeric:tabular-nums}
#pavRoom .pvCand li.new{animation:pvIn .35s ease-out}#pavRoom .pvCand li.up{animation:pvUp .35s ease-out}@keyframes pvIn{from{opacity:0;transform:translateX(12px)}}@keyframes pvUp{from{transform:translateY(8px)}}
#pavRoom .pvCand li.won{background:#26221d;color:#f4efe6}#pavRoom .pvCand li.won small{color:#d9cdb8}
#pavRoom.ritualOn .pvHelp{display:none}
#pavRoom .pvHelp{font:11.5px/1.55 sans-serif;color:#6b6258;background:#ebe4d8;border-radius:8px;padding:8px 10px;margin-bottom:8px}
#pavRoom .pvChips{display:flex;gap:5px;margin-bottom:6px}#pavRoom .pvChips button{flex:1;border:1px solid #d6cdbf;background:#fff;border-radius:999px;padding:6px 2px;font:12px sans-serif;cursor:pointer;user-select:none;touch-action:none}#pavRoom .pvChips button.on{background:#e0896a;color:#fff;border-color:#e0896a}
#pavRoom .pvGo{display:flex;gap:6px;margin:10px 0 12px}#pavRoom .pvStart{flex:1;background:#26221d;color:#f4efe6;border:0;border-radius:10px;padding:12px;font:600 14px sans-serif;cursor:pointer}#pavRoom .pvStart:disabled{background:#a8763e;cursor:default}
#pavRoom .pvCam{border:1px solid #26221d;background:none;border-radius:10px;padding:0 12px;font:600 12px sans-serif;cursor:pointer}
#pavRoom .pvDonor{display:flex;gap:12px;align-items:flex-start;min-height:0}#pavRoom .pvDonor img,#pavRoom .noimg{width:92px;height:92px;object-fit:cover;border-radius:8px;background:#ddd4c6;flex:none}
#pavRoom .pvDonor h3{margin:3px 0;font:400 18px Georgia,serif}#pavRoom .pvDonor p{margin:0;font-size:12px;color:#6b6258}#pavRoom .pvDonor small{font-size:11px;color:#a8763e}#pavRoom .pvDonor .k span{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:5px}
#pavRoom .pvLog{margin:12px 0 0;padding:0;list-style:none;font-size:12px}#pavRoom .pvLog li{padding:4px 0;border-top:1px solid #e3dacd}#pavRoom .pvLog b{display:inline-block;width:20px;color:#a8763e}
#pavRoom .pvCert small{font:600 10px sans-serif;letter-spacing:.16em;color:#a8763e}#pavRoom .pvCert h2{margin:4px 0;font:400 24px Georgia,serif}#pavRoom .pvCert p{font-size:12px;color:#6b6258;margin:0 0 10px}
#pavRoom .pvCert dl{display:grid;grid-template-columns:118px 1fr;gap:6px 8px;font-size:12px;margin:0 0 12px}#pavRoom .pvCert dt{color:#7a7064}#pavRoom .pvCert dd{margin:0}#pavRoom .seq{letter-spacing:.15em}
#pavRoom .pvCert h4{font:600 12px sans-serif;margin:10px 0 8px}#pavRoom .dim{color:#8a8075;font-weight:400;font-size:11.5px}
#pavRoom .pvDonors{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}#pavRoom .pvDonors figure{margin:0;font-size:10.5px;line-height:1.35}#pavRoom .pvDonors img,#pavRoom .pvDonors .noimg{width:100%;height:auto;aspect-ratio:1;object-fit:cover;border-radius:6px}#pavRoom .pvDonors figcaption b{color:#a8763e}#pavRoom .pvDonors span{color:#7a7064}
#pavRoom .pvBig{margin-top:10px;width:100%;background:#fff;color:#26221d;border:1px solid #d8cfc2;border-radius:10px;padding:10px;font:600 13px Inter,sans-serif;cursor:pointer}#pavRoom .pvDraw{cursor:zoom-in;background:#fbf9f5;border:1px solid #e3dacd;border-radius:6px;overflow:hidden}#pavRoom .pvDl{margin-top:10px;width:100%;background:#26221d;color:#f4efe6;border:0;border-radius:10px;padding:10px;font:600 13px sans-serif;cursor:pointer}
#pavRoom .pvArch{list-style:none;margin:0;padding:0}#pavRoom .pvArch li{padding:10px;border:1px solid #e3dacd;border-radius:8px;margin-bottom:6px;cursor:pointer;font-size:12.5px;background:#fff}#pavRoom .pvArch li.on{border-color:#a8763e;box-shadow:0 0 0 2px #a8763e33}#pavRoom .pvArch i{display:inline-block;width:8px;height:8px;border-radius:50%;margin:0 3px 0 6px}
#pavRoom .pvEmpty{font-size:13px;color:#7a7064}
#bPav{background:#26221d;color:#f4efe6;border:0;border-radius:999px;padding:7px 14px;font:600 12px sans-serif;cursor:pointer;margin-right:6px}
#pavRoom .pvTabs{flex-wrap:wrap}#pavRoom .pvShape small{font:600 10px sans-serif;letter-spacing:.12em;color:#a8763e}#pavRoom .pvShape h3{font:400 20px Georgia,serif;margin:4px 0 6px}#pavRoom .pvShape h5{font:600 11px sans-serif;letter-spacing:.08em;color:#7a7063;margin:14px 0 4px;text-transform:uppercase}
#pavRoom .sl{display:grid;grid-template-columns:118px 1fr 48px;align-items:center;gap:8px;margin:5px 0;font-size:12.5px}#pavRoom .sl .tr{position:relative;display:block;height:18px}#pavRoom .sl input{width:100%;margin:0;accent-color:#a8763e;position:relative;z-index:1}#pavRoom .sl u{position:absolute;top:-1px;width:2px;height:20px;background:#26221d;opacity:.55;transform:translateX(-1px);pointer-events:none}#pavRoom .sl em{font:12px ui-monospace,monospace;color:#5d5246;text-align:right;font-style:normal}
#pavRoom .pvReset{flex:1;background:#fff;border:1px solid #d6cdbf;border-radius:10px;padding:10px;font:600 13px sans-serif;cursor:pointer}#pavRoom .adjB{color:#a8763e;font-weight:600}
@media (max-width:900px){#pavRoom .pvStage{inset:0 0 50% 0}#pavRoom .pvSide{top:50%;width:100%}}
`;
