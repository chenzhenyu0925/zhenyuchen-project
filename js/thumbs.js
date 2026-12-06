// 展品缩略图：在一个小的离屏渲染器里把每件家具的 3D 模型拍成一张“证件照”，供左侧列表使用
import * as THREE from 'three';
import { buildFurniture } from './furniture3d.js';

const SIZE = 192;
let R = null, S = null, C = null;
const cache = new Map();   // id → dataURL
const waiting = new Map(); // id → [callbacks]
const queue = [];

function setup() {
  R = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  R.setPixelRatio(1); R.setSize(SIZE, SIZE); R.outputColorSpace = THREE.SRGBColorSpace; R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.05;
  S = new THREE.Scene();
  S.add(new THREE.HemisphereLight(0xfff6ea, 0x8d8172, 1.6));
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(3, 5, 4); S.add(key);
  const rim = new THREE.DirectionalLight(0xdfe8ff, 0.8); rim.position.set(-4, 2, -3); S.add(rim);
  C = new THREE.PerspectiveCamera(28, 1, 0.01, 100);
}

function shoot(item) {
  if (!R) setup();
  const obj = buildFurniture(item);
  S.add(obj);
  const box = new THREE.Box3().setFromObject(obj); const c = box.getCenter(new THREE.Vector3()); const s = box.getSize(new THREE.Vector3());
  const r = Math.max(0.15, s.length() / 2);
  const d = r / Math.sin(THREE.MathUtils.degToRad(C.fov / 2)) * 1.02;
  const dir = new THREE.Vector3(0.62, 0.42, 0.95).normalize(); // 四分之三侧前方、略俯视
  C.position.copy(c).addScaledVector(dir, d); C.near = d / 20; C.far = d * 4; C.updateProjectionMatrix(); C.lookAt(c);
  R.render(S, C);
  const url = R.domElement.toDataURL('image/png');
  S.remove(obj); obj.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); // 材质是共享缓存，不释放
  return url;
}

function pump() {
  const t0 = performance.now();
  while (queue.length && performance.now() - t0 < 12) {
    const item = queue.shift(); if (cache.has(item.id)) continue;
    let url = ''; try { url = shoot(item); } catch (e) { console.warn('thumb failed', item.id, e); }
    cache.set(item.id, url); (waiting.get(item.id) || []).forEach((cb) => cb(url)); waiting.delete(item.id);
  }
  if (queue.length) setTimeout(pump, 16);
}

// 请求一张缩略图：已拍过就立刻回调，否则排队
export function requestThumb(item, cb) {
  if (cache.has(item.id)) { cb(cache.get(item.id)); return; }
  if (!waiting.has(item.id)) { waiting.set(item.id, []); queue.push(item); if (queue.length === 1) setTimeout(pump, 0); }
  waiting.get(item.id).push(cb);
}
