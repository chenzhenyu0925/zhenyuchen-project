// Who changed a piece: London's real weather, the visitors' hands, the visitors' faces.
// The surface values (rust, mould, fading…) come from London plus the left hand (W.hand keeps what the hands added, + or −).
// The face only drives the 3D growth (W.grow: vines, moss cushions, mushrooms).
import { AGING_KEYS } from './aging.js';

export function sourcesOf(W, id, state) {
  const st = state || W.state?.[id] || {}, hand = W.hand?.[id] || {}, keys = {};
  let anyHand = false;
  for (const k of AGING_KEYS) {
    const total = st[k] || 0, h = Math.max(-1, Math.min(total, hand[k] || 0));
    if (Math.abs(h) > 0.005) anyHand = true;
    keys[k] = { total, london: Math.max(0, Math.min(1, total - h)), hand: h };
  }
  const growth = W.grow?.[id] || 0;
  return { keys, growth, anyHand, anyFace: growth > 0.005 };
}

// a bar background: London solid, the hands' share striped
export function stackedBg(col, s) {
  const lp = s.total > 0 ? Math.round((Math.min(s.london, s.total) / s.total) * 100) : 100;
  if (lp >= 100) return col;
  return `linear-gradient(90deg, ${col} 0 ${lp}%, transparent ${lp}%), repeating-linear-gradient(45deg, ${col} 0 2px, rgba(255,255,255,.7) 2px 4px)`;
}

export const pct = (v) => `${Math.round(v * 100)}%`;
export const sgn = (v) => `${v >= 0 ? '+' : '−'}${Math.round(Math.abs(v) * 100)}%`;
