// 表情 → 家具上的生长：读 MediaPipe 脸部的 52 个表情系数，判断“笑 / 皱眉 / 惊讶 / 闭眼 / 平静”
// 需要保持一小段时间才算数，避免眨眼、说话时乱跳。
export const MOOD = { // 表情只改变选中家具上的立体生长（藤蔓、苔藓、蘑菇）；表面老化归伦敦天气和左手
  smile: { icon: '☺', label: 'Smiling', aging: 'clear', effect: 'sun · growth withers back', say: 'the sun dries it — vines, moss and mushrooms shrink back' },
  frown: { icon: '☹', label: 'Frowning', aging: 'rain', effect: 'damp · vines, moss & mushrooms grow', say: 'damp creeps in — vines climb, moss swells, mushrooms appear' },
  surprise: { icon: '😮', label: 'Surprised', aging: 'thunder', effect: 'sudden soak · growth surges', say: 'a sudden soak — everything shoots up at once' },
  closed: { icon: '◡', label: 'Eyes closed', aging: null, effect: 'holding · no change', say: 'holding still — nothing grows or withers' },
  neutral: { icon: '·', label: 'Calm', aging: null, effect: 'only London’s real weather', say: 'calm — only the real London weather acts on it' },
};
export const TH = { smile: 0.45, frown: 0.26, surprise: 0.42, closed: 0.6 }; // frown: a lower line — a slight frown is enough
// tuned: hold long enough that a blink or a word doesn't count, short enough that a real expression lands within half a second
const HOLD = { smile: 400, frown: 280, surprise: 300, closed: 800, neutral: 900 };
const TAU = 0.12; // smoothing time (s) for the expression scores
const KEEP = 0.8; // hysteresis: once on, an expression stays until it falls below 80% of its threshold
const GRACE = 160; // ms a new reading must persist before it becomes the candidate (stops flicker resetting the hold)

export class MoodReader {
  constructor() { this.v = { smile: 0, frown: 0, surprise: 0, closed: 0 }; this.cur = 'neutral'; this.cand = 'neutral'; this.since = 0; this.curSince = 0; this.t = 0; this.pend = null; this.pendT = 0; this.back = 0; }
  // cats: faceBlendshapes[0].categories
  push(cats, now) {
    const b = {}; for (const c of cats) b[c.categoryName] = c.score;
    const avg = (a, z) => ((b[a] || 0) + (b[z] || 0)) / 2;
    const raw = {
      smile: avg('mouthSmileLeft', 'mouthSmileRight'),
      frown: Math.min(1, 1.6 * Math.max(avg('browDownLeft', 'browDownRight'), avg('mouthFrownLeft', 'mouthFrownRight') * 1.4, (b.mouthPressLeft + b.mouthPressRight || 0) * 0.35)) * (1 - avg('mouthSmileLeft', 'mouthSmileRight')), // amplified: the frown reads easily
      surprise: Math.min(1, (b.jawOpen || 0) * 1.3) * 0.55 + (b.browInnerUp || 0) * 0.45,
      closed: avg('eyeBlinkLeft', 'eyeBlinkRight'),
    };
    const dt = this.t ? Math.min(0.25, Math.max(0.005, (now - this.t) / 1000)) : 0.05; this.t = now; const a = 1 - Math.exp(-dt / TAU);
    for (const k in raw) this.v[k] += (raw[k] - this.v[k]) * a;
    let best = 'neutral', bs = 1; for (const k in TH) { const s = this.v[k] / (TH[k] * (k === this.cur || k === this.cand || k === this.pend ? KEEP : 1)); if (s > bs) { best = k; bs = s; } }
    // a new reading must win for GRACE ms to become the candidate; a dropout shorter than GRACE neither starts nor cancels a change
    if (best !== this.cand) { if (best !== this.pend) { this.pend = best; this.pendT = now; } this.back = 0; if (now - this.pendT > GRACE) { this.cand = best; this.since = this.pendT; this.pend = null; } }
    else if (this.pend) { if (!this.back) this.back = now; if (now - this.back > GRACE) { this.pend = null; this.back = 0; } }
    best = this.cand;
    if (best !== this.cur && now - this.since > HOLD[best]) { this.cur = best; this.curSince = now; return best; }
    return null;
  }
  // 0..1：当前候选表情还要保持多久才生效（给界面画进度）
  progress(now) { return this.cand === this.cur ? 0 : Math.min(1, (now - this.since) / HOLD[this.cand]); }
  level() { return { ...this.v }; }
}
