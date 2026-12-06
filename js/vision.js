// 摄像头 + MediaPipe：单手（21 点）+ 脸（用来识别点头）
const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14';
const HAND_MODEL = 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const FACE_MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

let files = null, mod = null, stream = null;
async function fileset() { if (files) return files; mod = await import(MP); files = await mod.FilesetResolver.forVisionTasks(MP + '/wasm'); return files; }

export async function startCamera(video) {
  if (!stream) stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: 'user' }, audio: false });
  video.srcObject = stream; await video.play().catch(() => {});
  return stream;
}
export function stopCamera() { if (stream) { stream.getTracks().forEach((t) => t.stop()); stream = null; } }

export async function createDetectors() {
  const fs = await fileset();
  const hands = await mod.HandLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: HAND_MODEL, delegate: 'GPU' }, runningMode: 'VIDEO', numHands: 2 });
  const face = await mod.FaceLandmarker.createFromOptions(fs, { baseOptions: { modelAssetPath: FACE_MODEL, delegate: 'GPU' }, runningMode: 'VIDEO', numFaces: 1, outputFacialTransformationMatrixes: true, outputFaceBlendshapes: true });
  return { hands, face };
}

// ---------- 手势 ----------
const d2 = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export function classify(l) {
  const size = d2(l[0], l[9]) || 0.1;
  const ext = (tip, pip) => d2(l[tip], l[0]) > d2(l[pip], l[0]) * 1.12;
  const idx = ext(8, 6), mid = ext(12, 10), ring = ext(16, 14), pinky = ext(20, 18);
  // a pinch: thumb and index tips together, with the index reaching out (in a fist the index tip is curled in by the palm, which used to read as a pinch)
  const pinch = d2(l[4], l[8]) < size * 0.35 && d2(l[8], l[0]) > d2(l[5], l[0]) * 0.95;
  if (pinch) return 'pinch';
  if (!idx && !mid && !ring && !pinky) return 'fist';
  if (idx && mid && ring && pinky) return 'palm';
  if (idx && !mid && !ring) return 'point';
  return 'open';
}
// 光标（0..1，左右镜像）：捏合时取拇指与食指中点
export function cursorOf(l) { const p = { x: (l[4].x + l[8].x) / 2 * 0.5 + l[9].x * 0.5, y: (l[4].y + l[8].y) / 2 * 0.5 + l[9].y * 0.5 }; return { x: 1 - p.x, y: p.y }; }
// 手腕到中指根部的方向 → 手的转角（用来旋转家具）
export function rollOf(l) { return Math.atan2(l[9].x - l[0].x, -(l[9].y - l[0].y)); }

export class OneEuro {
  constructor(minCutoff = 1.0, beta = 0.03, dCutoff = 1.0) { Object.assign(this, { minCutoff, beta, dCutoff, x: null, dx: 0, t: null }); }
  alpha(c, dt) { const tau = 1 / (2 * Math.PI * c); return 1 / (1 + tau / dt); }
  filter(v, t) {
    if (this.x === null) { this.x = v; this.t = t; return v; }
    const dt = Math.max(1e-3, (t - this.t) / 1000); this.t = t;
    const dv = (v - this.x) / dt; this.dx += this.alpha(this.dCutoff, dt) * (dv - this.dx);
    this.x += this.alpha(this.minCutoff + this.beta * Math.abs(this.dx), dt) * (v - this.x); return this.x;
  }
  reset() { this.x = null; this.t = null; this.dx = 0; }
}

// ---------- 点头 ----------
// 用脸的变换矩阵算出俯仰角；慢速基线跟随正常姿态，
// "低下去超过阈值、并在一秒内抬回来"算一次点头。摇头（偏航变化大）不算。
export class NodDetector {
  constructor() { this.base = null; this.state = 'idle'; this.t0 = 0; this.peak = 0; this.yaw0 = 0; this.cool = 0; this.pitch = 0; }
  static angles(m) {
    const d = m.data; // 列主序 4x4
    return { pitch: Math.atan2(d[6], d[10]), yaw: Math.asin(Math.max(-1, Math.min(1, -d[2]))) };
  }
  // 没有矩阵时的后备：鼻尖在眼睛与下巴之间的相对高度
  static fromLandmarks(l) {
    const eyes = (l[33].y + l[263].y) / 2, chin = l[152].y, nose = l[1].y;
    return { pitch: ((nose - eyes) / Math.max(1e-3, chin - eyes) - 0.45) * 2.0, yaw: (l[1].x - (l[33].x + l[263].x) / 2) * 4 };
  }
  push(a, t) {
    this.pitch = a.pitch;
    if (this.base === null) { this.base = a.pitch; return false; }
    const dev = a.pitch - this.base;
    if (this.state === 'idle') this.base += (a.pitch - this.base) * 0.04;
    if (t < this.cool) return false;
    const TH = 0.16;
    if (this.state === 'idle' && Math.abs(dev) > TH) { this.state = 'down'; this.t0 = t; this.sign = Math.sign(dev); this.peak = Math.abs(dev); this.yaw0 = a.yaw; return false; }
    if (this.state === 'down') {
      this.peak = Math.max(this.peak, dev * this.sign);
      if (t - this.t0 > 1100 || Math.abs(a.yaw - this.yaw0) > 0.25) { this.state = 'idle'; return false; }
      if (dev * this.sign < TH * 0.35 && t - this.t0 > 120) { this.state = 'idle'; this.cool = t + 700; return true; }
    }
    return false;
  }
  progress() { return this.state === 'down' ? Math.min(1, this.peak / 0.3) : 0; }
}

// 摇头：头向左、右、再向左（或反过来）快速摆动三次，1.6 秒内完成，才算一次摇头
export class ShakeDetector {
  constructor() { this.base = null; this.sw = []; this.last = 0; this.cool = 0; }
  push(a, t) {
    if (this.base === null) { this.base = a.yaw; return false; }
    const d = a.yaw - this.base; this.base += (a.yaw - this.base) * 0.03; // the rest pose follows slowly
    if (t < this.cool) return false;
    const TH = 0.13, s = d > TH ? 1 : d < -TH ? -1 : 0;
    if (s && s !== this.last) { this.sw.push(t); this.last = s; }
    this.sw = this.sw.filter((x) => t - x < 1600);
    if (this.sw.length >= 3) { this.sw = []; this.last = 0; this.cool = t + 1500; return true; }
    return false;
  }
}
