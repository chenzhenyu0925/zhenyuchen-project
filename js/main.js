import * as THREE from 'three';
import { Museum, HALLS, CAT_EN } from './museum.js?v=24';
import { requestThumb } from './thumbs.js';
import { People } from './npcs.js?v=4';
import { Expedition, LEVELS } from './quest.js';
import { startCamera, createDetectors, classify, cursorOf, rollOf, OneEuro, NodDetector, ShakeDetector } from './vision.js?v=2';
import { fetchWeather, PRESETS, KIND_LABEL, daylight, hourOf } from './weather.js';
import { AGING_KEYS, AGING_LABEL, emptyState, dayDelta, addDelta } from './aging.js';
import { MoodReader, MOOD, TH as MOOD_TH } from './mood.js?v=7';
import { buildFacts, writeDiary, diaryPrompt } from './diary.js';
import { BrionStage } from './stage.js';
import { ChangeArchive } from './changes.js';
import { WeatherTrace } from './trace.js?v=2';
import { WeatherPlaques } from './plaques.js?v=2';
import { Replay } from './replay.js?v=2';
import { HandWeather } from './handweather.js?v=12';
import { groupToolbar } from './toolbar.js?v=7';
import { WeatherPavilion } from './pavilion.js?v=39';
import { sourcesOf, stackedBg, sgn } from './sources.js';
import { PiecePhotos } from './photos.js?v=6';
import { gateCharge, openGate, exhibitFloor } from './brion.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const toast = (msg) => { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('on'), 2200); };

const collection = await (await fetch('data/collection.json')).json();
let layout = {};
let hasServer = true;
try { const r = await fetch('api/layout'); if (!r.ok) throw 0; layout = await r.json(); } catch { hasServer = false; try { layout = JSON.parse(localStorage.getItem('museum-layout') || '{}'); } catch { layout = {}; } }

const M = new Museum($('#stage'), collection, layout);
window.MUSEUM = M;
if (hasServer) fetch('api/models').then((r) => r.json()).then((ids) => { ids.forEach((id) => { M.overrides.add(id); if (M.exhibits.has(id)) M.loadOverride(id, `models/${id}.glb`); }); }).catch(() => {});

let saveT;
function saveLayout() {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    if (hasServer) fetch('api/layout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(M.layout) }).catch(() => {});
    try { localStorage.setItem('museum-layout', JSON.stringify(M.layout)); } catch {}
  }, 300);
  renderList();
}

// ---------- 导览列表 ----------
const state = { hall: null, cat: 'all', q: '' };
$('#halls').innerHTML = Object.keys(HALLS).map((h) => `<button data-h="${h}" title="Go to Bay ${h}"><b>${h}</b><span>${HALLS[h].title}</span><em>${HALLS[h].sub}</em></button>`).join('');
$('#cats').innerHTML = ['all', '椅', '桌', '床', '柜架', '门屏', '灯', '其他'].map((c) => `<button data-c="${c}" class="${c === 'all' ? 'on' : ''}">${c === 'all' ? 'All' : CAT_EN[c]}</button>`).join('');
$('#halls').onclick = (e) => { const h = e.target.closest('button')?.dataset.h; if (!h) return; skipEntrance(); M.goHall(h); }; // the bay list is a map of the periods: click = walk there
$('#cats').onclick = (e) => { const c = e.target.dataset.c; if (!c) return; state.cat = c; renderList(); };
// search by ageing, the way G2 searches by emotion: what London (and visitors) have actually done to each piece, strongest first
const AGE_CHIPS = [['rust', 'Rust', '锈蚀'], ['moss', 'Moss', '青苔'], ['fungus', 'Fungi', '菌类'], ['mould', 'Mould', '霉斑'], ['fade', 'Fading', '褪色'], ['crack', 'Cracks', '开裂'], ['yellow', 'Yellowing', '泛黄'], ['hand', '▨ By hands', '▨ 手改过的'], ['face', '✿ By faces', '✿ 脸长出的']];
$('#ages').setAttribute('translate', 'no'); /* written in both languages here; page translation garbled these labels */
$('#ages').innerHTML = `<span class="lb">按老化 · by ageing</span>` + AGE_CHIPS.map(([k, en, zh]) => `<button data-a="${k}" title="${zh}">${en}</button>`).join('');
$('#ages').onclick = (e) => { const a = e.target.closest('button')?.dataset.a; if (!a) return; state.age = state.age === a ? null : a; renderList(); $('#list').scrollTop = 0; };
const kindsCache = new Map();
function ageScore(id, a) { // 0..1: how much of this the piece shows (its materials decide what can show), or what visitors did
  if (a === 'face') return W.grow?.[id] || 0;
  if (a === 'hand') { const h = W.hand?.[id]; return h ? Object.values(h).reduce((s, v) => s + Math.abs(v), 0) : 0; }
  const raw = M.stateOf(id)[a] || 0, tr = window.__trace; if (!tr) return raw;
  let K = kindsCache.get(id); if (!K) { K = tr.kinds(id); if (!K.length) return raw; kindsCache.set(id, K); } const K0 = tr.K; tr.K = K; const v = raw * tr.vis(a); tr.K = K0; return Math.min(1, v);
}
$('#q').oninput = (e) => { state.q = e.target.value.trim().toLowerCase(); renderList(); };
function renderList() {
  document.querySelectorAll('#halls button').forEach((b) => b.classList.toggle('on', b.dataset.h === state.hall));
  document.querySelectorAll('#cats button').forEach((b) => b.classList.toggle('on', b.dataset.c === state.cat));
  const keep = (i) => (!state.hall || i.hall === state.hall) && (state.cat === 'all' || i.category === state.cat);
  document.querySelectorAll('#ages button').forEach((b) => b.classList.toggle('on', b.dataset.a === state.age));
  let list = state.rank ? state.rank.map((r) => byId.get(r.id)).filter((i) => i && keep(i)) : collection.filter(keep); // a search shows its ranked matches; otherwise the whole collection
  const ageV = {}; if (state.age) { for (const i of list) ageV[i.id] = ageScore(i.id, state.age); list = list.filter((i) => ageV[i.id] > 0.01).sort((a, b) => ageV[b.id] - ageV[a.id]); }
  const why = Object.fromEntries((state.rank || []).map((r) => [r.id, r.why]));
  const chip = state.age && AGE_CHIPS.find(([k]) => k === state.age);
  $('#count').setAttribute('translate', state.age ? 'no' : 'yes');
  $('#count').textContent = state.age ? `${list.length} 件 · ${chip[2].replace(/^[▨✿] /, '')} 从多到少` : state.rank ? `${list.length} matches for “${state.query}”` : `${list.length} / ${collection.length} pieces`;
  const ageBar = (id) => { if (!state.age) return ''; const v = ageV[id], a = state.age; const col = a === 'hand' ? '#b8664f' : a === 'face' ? '#5f8a4f' : BARC[a];
    const bg = a === 'hand' || a === 'face' ? col : stackedBg(col, sourcesOf(W, id, M.stateOf(id)).keys[a]);
    return `<span class="agw"><span class="ag"><i style="width:${Math.round(Math.min(1, v) * 100)}%;background:${bg}"></i></span><b class="agv">${Math.round(Math.min(1, v) * 100)}%</b></span>`; };
  const sel = M.selected?.userData.item.id;
  $('#list').innerHTML = list.map((i) => `<li data-id="${i.id}" class="${i.id === sel ? 'on' : ''}"><img class="th" alt="" data-id="${i.id}"><span class="n">${esc(i.name)}</span><span class="d ${M.layout[i.id] ? 'moved' : ''}">${M.jars.has(i.id) ? '◇ ' : ''}${esc(i.designer)} · ${esc(i.year)}</span><span class="i">${i.id} · ${i.hall} · ${CAT_EN[i.category]}</span>${why[i.id] ? `<em class="why">${why[i.id]}</em>` : ''}${ageBar(i.id)}</li>`).join('') || `<li class="none">${state.age ? 'No piece shows this yet' : 'Nothing found'}</li>`;
  document.querySelectorAll('#list img.th').forEach((img) => thumbObs.observe(img));
}
// 列表缩略图：滚动到可见时才渲染那件家具的 3D 模型
const byId = new Map(collection.map((i) => [i.id, i]));
const thumbObs = new IntersectionObserver((entries) => {
  for (const en of entries) { if (!en.isIntersecting) continue; const img = en.target; thumbObs.unobserve(img); const it = byId.get(img.dataset.id); if (it) requestThumb(it, (url) => { if (url) { img.src = url; img.classList.add('ok'); } }); }
}, { root: document.querySelector('#list'), rootMargin: '200px 0px' });
$('#list').onclick = (e) => { const li = e.target.closest('li[data-id]'); if (li) { skipEntrance(); M.flyTo(li.dataset.id); } };
renderList();

// ---------- 展品卡片 ----------
M.onSelect = (it) => { if (it?.id) moodPin = it.id;
  $('#card').hidden = !it; renderList();
  if (!it) return;
  $('#cId').textContent = `${it.id} · BAY ${it.hall} · ${HALLS[it.hall].title}`;
  $('#cName').textContent = it.name; $('#cBy').textContent = `${it.designer} · ${it.year}`;
  $('#cMeta').innerHTML = `<dt>Type</dt><dd>${CAT_EN[it.category]}</dd><dt>Origin</dt><dd>${esc(it.origin)}</dd><dt>Material</dt><dd>${esc(it.material_en)}</dd><dt>Archetype</dt><dd>${esc(it.archetype)}</dd>`;
  $('#cHl').textContent = it.highlight_en;
  const glb = M.exhibits.get(it.id)?.userData.model.userData.glb;
  $('#cStatus').textContent = glb ? 'Showing your own 3D model (.glb).'
    : it.pd ? 'Public-domain design: a 3D model generated faithfully from the original structure.'
      : 'Design still under copyright: shown as an interpretation of its design language (same structural principle, different proportions and colours), not a replica. You can replace it with your own .glb.';
  $('#bRestore').hidden = !glb;
  renderAge(it.id);
  $('#bGrab').textContent = M.held ? 'Place (Space / pinch)' : 'Pick up & move';
};
$('#cardClose').onclick = () => M.select(null);
$('#bGrab').onclick = () => { if (M.held) { doPlace(); return; } const id = M.selected?.userData.item.id; if (id && M.grab(id)) { noteGrab(); holdSource = 'button'; toast('Move with mouse or hand; pinch, Space or click to place'); M.onSelect(M.selected.userData.item); } };
// one click: back to the exact spot and angle it was given in the garden (not just the nearest free space)
function homeAgain(id) { const ex = M.exhibits.get(id), home = M.slot[id]; if (!ex || !home || M.held === ex) return false; delete M.layout[id]; ex.position.set(home.x, exhibitFloor(home.x, home.z), home.z); ex.rotation.y = home.rot; return true; }
$('#bReset').onclick = () => { const id = M.selected?.userData.item.id; if (!id) return; if (M.held) { toast('Place it first, then reset'); return; } if (!M.layout[id]) { toast('Already in its own place'); return; } homeAgain(id); saveLayout(); renderList(); toast('↺ Back in its original place'); };
// reset every moved piece (two clicks), in the tools menu
{ const b = document.createElement('button'); b.id = 'bResetAll'; b.title = 'Put every moved piece back where it started'; b.textContent = '↺ Reset all positions'; $('#bClrGrow')?.before(b);
  b.onclick = () => { const moved = Object.keys(M.layout).filter((id) => M.exhibits.has(id)); if (!moved.length) { toast('Every piece is already in its own place'); return; }
    if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = `Click again: reset ${moved.length} moved piece${moved.length > 1 ? 's' : ''}`; setTimeout(() => { delete b.dataset.armed; b.textContent = '↺ Reset all positions'; }, 2500); return; }
    delete b.dataset.armed; b.textContent = '↺ Reset all positions'; if (M.held) { toast('Place the piece you are holding first'); return; }
    moved.forEach(homeAgain); for (const k of Object.keys(M.layout)) delete M.layout[k]; saveLayout(); renderList(); toast(`↺ ${moved.length} pieces back in their original places`); }; }
$('#fGlb').onchange = (e) => { const f = e.target.files[0]; if (f) useGlb(f); e.target.value = ''; };
$('#bRestore').onclick = async () => { const id = M.selected?.userData.item.id; if (!id) return; M.restoreModel(id); M.overrides.delete(id); if (hasServer) await fetch(`api/model?id=${id}`, { method: 'DELETE' }).catch(() => {}); M.onSelect(M.selected.userData.item); };
async function useGlb(file) {
  const id = M.selected?.userData.item.id; if (!id) { toast('Select a piece first'); return; }
  const buf = await file.arrayBuffer(); const url = URL.createObjectURL(new Blob([buf]));
  try { await M.loadOverride(id, url); } catch (err) { toast('Could not read this .glb'); console.warn(err); return; }
  M.overrides.add(id);
  if (hasServer) await fetch(`api/model?id=${id}`, { method: 'POST', body: buf }).catch(() => {});
  M.onSelect(M.selected.userData.item); toast(`${id} now uses your model`);
}
addEventListener('dragover', (e) => { e.preventDefault(); document.body.classList.add('drop'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('drop'); });
addEventListener('drop', (e) => { e.preventDefault(); document.body.classList.remove('drop'); const f = [...e.dataTransfer.files].find((x) => /\.glb$/i.test(x.name)); if (f) useGlb(f); });

function doPlace() { const wasHeld = !!M.held; const id = M.place(); if (wasHeld && !id) toast('No clear space here · returned to the previous spot'); holdSource = null; if (id) { if (undoMove && undoMove.id === id) undoMove.t = performance.now(); saveLayout(); M.refreshAging(id); toast(`Placed · ${collection.find((i) => i.id === id).name}`); M.onSelect(M.selected?.userData.item); } }
M.onPlace = () => {};
M.onProgress = (n, total) => { $('#loading .bar i').style.width = `${(n / total) * 100}%`; $('#loading span').textContent = `Arranging the garden… ${n} / ${total}`; if (n >= total) { $('#loading').style.opacity = 0; } };

// ---------- 鼠标 ----------
const canvas = M.renderer.domElement;
let down = null, dragging = false, holdSource = null, lastMouse = { x: 0, y: 0 }, dragOff = null;
// Shift + 拖动（或俯视模式）= 围绕注视点旋转；普通左键拖动 = 原地转头
canvas.addEventListener('pointerdown', (e) => { M.controls.enableRotate = M.overview || (e.button === 0 && e.shiftKey); }, { capture: true });
let lookFrom = null;
canvas.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  lookFrom = (!M.overview && !e.shiftKey) ? { x: e.clientX, y: e.clientY } : null;
  down = { x: e.clientX, y: e.clientY, id: M.pick(e.clientX, e.clientY) };
  // 按在已选中的展品上 → 直接拖着走
  if (down.id && M.selected && down.id === M.selected.userData.item.id && !M.held) { M.controls.enabled = false; dragging = true; M.grab(down.id); holdSource = 'mouse'; const f = M.floorAt(e.clientX, e.clientY); dragOff = f ? M.held.position.clone().sub(f).setY(0) : new THREE.Vector3(); }
});
addEventListener('pointermove', (e) => {
  lastMouse = { x: e.clientX, y: e.clientY };
  if (lookFrom && !dragging && !M.held) { M.look(e.clientX - lookFrom.x, e.clientY - lookFrom.y); lookFrom = { x: e.clientX, y: e.clientY }; canvas.style.cursor = 'grabbing'; }
  if (M.held && (holdSource === 'mouse' || holdSource === 'button')) { const f = M.floorAt(e.clientX, e.clientY); if (f) M.moveHeldTo(holdSource === 'mouse' && dragOff ? f.add(dragOff) : f); }
  if (!M.held && !down) canvas.style.cursor = M.pick(e.clientX, e.clientY) ? 'pointer' : 'grab';
});
addEventListener('pointerup', (e) => {
  lookFrom = null;
  if (!down) return;
  const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5;
  if (dragging) { dragging = false; M.controls.enabled = true; if (moved) doPlace(); else { M.cancelHold(); holdSource = null; } }
  else if (!moved && !M.held && !M.overview && talkTo(e.clientX, e.clientY)) { /* talked to someone */ }
  else if (!moved) { if (M.held && holdSource === 'button') doPlace(); else if (!M.held) { if (M.overview && !down.id) { const p = M.floorAt(e.clientX, e.clientY); if (p) { M.flyToPoint(p); $('#bOver').classList.remove('on'); } } else if (M.scanOn && down.id) scanThis(down.id); else M.select(down.id); } }
  down = null;
});
canvas.addEventListener('dblclick', (e) => { const id = M.pick(e.clientX, e.clientY); if (id) M.flyTo(id); else { const p = M.floorAt(e.clientX, e.clientY); if (p) M.flyToPoint(p); } });
// scroll = walk forward / back (pinch on a trackpad = zoom)
canvas.addEventListener('wheel', (e) => { e.preventDefault(); if (e.ctrlKey) M.dolly(1 + e.deltaY * 0.01); else M.walk(THREE.MathUtils.clamp(-e.deltaY * 0.03, -4.5, 4.5) * (M.overview ? 6 : 1)); /* scroll walks faster: about 3 m a notch */ }, { passive: false });
M.onLand = () => skipEntrance();
M.onOverview = (on) => {
  const button = $('#bOver');
  button.classList.toggle('on', on);
  button.setAttribute('aria-pressed', String(on));
  button.textContent = on ? 'Return to garden' : 'Overview';
  $('#cam').hidden = on;
  if (on) {
    dismissEntranceHint();
    cursorEl.style.display = 'none';
    cursorL.style.display = 'none';
  }
};
$('#bOver').onclick = () => {
  if (M.held) { toast('Place the piece before entering Overview'); return; }
  if (M.overview) skipEntrance();
  M.setOverview(!M.overview);
};
// The whole point-cloud scan system (scan view, scan this piece, nod to scan, Scan Archive, Scan Expedition, Blender export) is hidden.
// Set SCAN_UI = true to bring it back; nothing has been deleted.
const SCAN_UI = false;
if (!SCAN_UI) { document.body.classList.add('noScan'); const st = document.createElement('style'); st.textContent = 'body.noScan :is(#bScan,#bArch,#bScanOne,#bClrScan,#bScanExp,#quest,#scanTip,#scanHud,#archive,#qArrow){display:none!important}'; document.head.appendChild(st); }
function toggleScan() { if (!SCAN_UI) return;
  if (!M.scanCloud) toast('Scanning the garden…');
  setTimeout(() => {
    const on = !M.scanOn; M.setScan(on);
    $('#bScan').classList.toggle('on', on);
    document.body.classList.toggle('scan', on);
    $('#card').hidden = true;
    if (on) { M.setOverview?.(false); M.camera.position.set(0, 2.0, -1.2); M.controls.target.set(0, 1.6, -12); M.controls.update(); toast('Point-cloud view · drag to look · scroll to walk · P to exit'); }
  }, 30);
}
$('#bScan').onclick = toggleScan;
addEventListener('keydown', e => { if ((e.key === 'p' || e.key === 'P') && e.target.tagName !== 'INPUT') toggleScan(); });
addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if ((e.key === ' ' || e.key === 'Enter') && M.held) { e.preventDefault(); doPlace(); }
  if (e.key === 'Escape') { if (M.held) { M.cancelHold(); holdSource = null; } else M.select(null); }
  if (e.key.toLowerCase() === 'g' && !M.held && M.selected) $('#bGrab').click();
});

// 当前所在展厅
setInterval(() => { const h = M.hall; if (M.overview) { $('#where').textContent = 'Overview · Q to rise · E to descend'; return; } if (!HALLS[h]) return; $('#where').textContent = `Bay ${h} · ${HALLS[h].title} · ${HALLS[h].sub}`; document.querySelectorAll('#halls button').forEach((b) => b.classList.toggle('here', b.dataset.h === h)); }, 400);

// ---------- 摄像头：单手 + 点头 ----------
const video = $('#video'), overlay = $('#overlay'), cursorEl = $('#cursor');
const fx = new OneEuro(1.2, 0.05), fy = new OneEuro(1.2, 0.05);
const nod = new NodDetector(), shake = new ShakeDetector();
let undoMove = null; const UNDO_WINDOW = 15000;
function noteGrab() { const ex = M.held; if (!ex) return; const id = ex.userData.item.id; undoMove = { id, prev: M.layout[id] ? { ...M.layout[id] } : null, pos: ex.position.clone(), rot: ex.userData.grabRot ?? ex.rotation.y, t: 0 }; }
let justPlaced = null; // 刚用手势放下的展品：手移开之前不会再被捏起
// calmer hands: a pinch must be held, a place pauses the hand, pointing must dwell to lock a piece before a nod scans it
const PINCH_HOLD = 8, POINT_DWELL = 600, LOCK_KEEP = 20000, PLACE_PAUSE = 1800;
let handPause = 0, pauseNeedsOpen = false, pointId = null, pointT0 = 0, lockId = null, lockUntil = 0;
let det = null, camOn = false, pinchFrames = 0, releaseFrames = 0, hoverId = null, roll0 = 0, rot0 = 0;
$('#bCam').onclick = async () => {
  if (camOn) return;
  prepareLatchSound();
  $('#bCam').textContent = 'Loading models…';
  try { await startCamera(video); det = det || await createDetectors(); } catch (err) { $('#bCam').textContent = 'Camera failed: ' + (err.message || err); return; }
  camOn = true; document.body.classList.add('camon'); $('#bCam').textContent = 'Camera on'; $('#bCam').classList.remove('primary');
  if (!moodOn) setTimeout(() => { if (!moodOn) toggleMood(); }, 0); // the face works as soon as the camera is on
  let last = -1;
  const tick = () => {
    if (video.readyState >= 2 && video.currentTime !== last) { last = video.currentTime; const now = performance.now(); try { routeHands(det.hands.detectForVideo(video, now), now); if (++faceN & 1) onFaceFrame(det.face.detectForVideo(video, now), now); /* 放下改用第二次捏合，不再检测点头 */ } catch (err) { console.warn(err); } }
    requestAnimationFrame(tick);
  };
  tick();
};
const HAND_LINKS = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [0, 17], [17, 18], [18, 19], [19, 20]];
// two hands: the RIGHT hand handles the furniture (pick, carry, point-select, as before); the LEFT index finger talks to people.
// MediaPipe's handedness label already matches the visitor's own hands (tested: the labels were swapped before).
const RIGHT_LABEL = 'Right';
// The palm's apparent size measures travel from the visitor's own starting reach.
const gateUI = document.createElement('div');
gateUI.id = 'gateUI';
gateUI.innerHTML = '<div class="ring"><i></i><b>✋</b></div><p></p>';
document.body.appendChild(gateUI);
const gateHint = gateUI.querySelector('p');
let keyTime = 0;
let palm = null, keyPush = false, gateFinished = false, latchAudio = null;
let entranceHintVisible = true;
function dismissEntranceHint() {
  entranceHintVisible = false;
  gateUI.classList.remove('on');
  gateUI.hidden = true;
  $('#bayHint').hidden = true;
  keyPush = false;
  palm = null;
}
function skipEntrance() {
  dismissEntranceHint();
  if (M.gate && M.gate.open < 1 && !M.gate.opening) openGate(M);
}
function atEntrance() {
  const g = M.gate, p = M.camera.position;
  return g && !M.overview && !M.scanOn && !M.held && !window.__brion?.active &&
    p.y < 4 && p.x < g.x + .6 && Math.hypot(p.x - g.x, p.z - g.z) < 12;
}
function prepareLatchSound() {
  if (gateFinished || !window.AudioContext) return;
  try {
    latchAudio ??= new AudioContext();
    if (latchAudio.state === 'suspended') latchAudio.resume().catch(() => {});
  } catch {}
}
function playLatchSound() {
  const a = latchAudio;
  if (!a) return;
  if (a.state === 'running') {
    const osc = a.createOscillator(), gain = a.createGain(), t = a.currentTime;
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(125, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + .2);
    gain.gain.setValueAtTime(.001, t);
    gain.gain.exponentialRampToValueAtTime(.1, t + .016);
    gain.gain.exponentialRampToValueAtTime(.001, t + .25);
    osc.connect(gain); gain.connect(a.destination); osc.start(t); osc.stop(t + .26);
    osc.onended = () => a.close().catch(() => {});
  } else a.close().catch(() => {});
  latchAudio = null;
}
function moveGate(value) {
  gateCharge(M, value);
  if ((M.gate.target || 0) >= .80) { /* the charge, not the swing: g.open only moves once the gate is released */
    openGate(M);
    keyPush = false;
    palm = null;
  }
}
function palmAtGate(res, now) {
  const g = M.gate;
  if (gateFinished || !atEntrance() || g.opening || keyPush) { palm = null; return null; }
  const hands = res.landmarks || [];
  const labels = res.handednesses || res.handedness || [];
  if (palm && now - palm.seen > 650) palm = null;
  let best = -1, nearest = Infinity;
  for (let i = 0; i < hands.length; i++) {
    const hand = hands[i], label = labels[i]?.[0]?.categoryName;
    const sh = classify(hand); if ((sh !== 'palm' && sh !== 'open') || (palm?.label && label && label !== palm.label)) continue;
    const distance = palm ? Math.hypot(hand[0].x - palm.x, hand[0].y - palm.y) : i;
    if (distance < nearest && (!palm || distance < .26)) { nearest = distance; best = i; }
  }
  if (best < 0) return null; /* a missed frame keeps the palm; it is dropped after 650 ms */
  const hand = hands[best], aspect = video.videoWidth / video.videoHeight || 1;
  const span = (a, b) => Math.hypot((hand[a].x - hand[b].x) * aspect, hand[a].y - hand[b].y);
  const size = Math.sqrt(span(0, 9) * span(5, 17));
  if (!Number.isFinite(size) || size < .035) { palm = null; return null; }
  if (!palm) {
    palm = { label: labels[best]?.[0]?.categoryName, since: now, seen: now,
      base: size, filtered: size, start: g.target || 0, ready: false };
  }
  const dt = now - palm.seen;
  palm.x = hand[0].x; palm.y = hand[0].y; palm.seen = now;
  palm.filtered += (size - palm.filtered) * (1 - Math.exp(-dt / 85));
  if (!palm.ready) {
    if (now - palm.since >= 120) { palm.ready = true; palm.base = palm.filtered; }
  } else {
    const push = (palm.filtered / palm.base - 1) / .65;
    if (push > -.12) palm.hold = (palm.hold || 0) + dt / 1100; /* just holding the palm up opens it too (about 2.6 s); pushing forward is faster; drawing back pauses */
    const progress = palm.start + Math.max(-.5, push) * 1.5 + (palm.hold || 0); /* about 1 s holding; a push gets there sooner */
    if (Math.abs(progress - (g.target || 0)) > .018) moveGate(progress);
  }
  return hand;
}
addEventListener('keydown', (e) => {
  if (e.key.toLowerCase() !== 'o' || e.repeat || e.metaKey || e.ctrlKey || e.altKey ||
      e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) ||
      !atEntrance() || M.gate.opening) return;
  prepareLatchSound(); keyTime = performance.now(); keyPush = true; palm = null;
});
addEventListener('keyup', (e) => { if (e.key.toLowerCase() === 'o') keyPush = false; });
addEventListener('blur', () => { keyPush = false; palm = null; });
function updateGateUI() {
  const g = M.gate;
  if (!g || gateFinished) return;
  if (palm && performance.now() - palm.seen > 650) palm = null;
  if (entranceHintVisible && !atEntrance()) dismissEntranceHint();
  if (keyPush) {
    const now = performance.now();
    moveGate((g.target || 0) + Math.min(250, now - keyTime) / 1250);
    keyTime = now;
  }
  g.ready = !!palm?.ready || keyPush;
  gateUI.classList.toggle('on', entranceHintVisible && atEntrance());
  gateUI.style.setProperty('--p', g.opening ? 1 : Math.min(1, (g.target || 0) / .8));
  let msg = '张开一只手掌 · <i>show one open palm</i> · <kbd>O</kbd>';
  if (g.open >= 1) {
    gateFinished = true;
    playLatchSound();
    msg = '门已打开 · <i>welcome to the garden</i>';
    setTimeout(() => {
      const walkIn = entranceHintVisible && atEntrance();
      dismissEntranceHint();
      if (!walkIn) return;
      M.tween = { t0: performance.now(), dur: 5200, fromT: M.controls.target.clone(),
        fromC: M.camera.position.clone(), toT: new THREE.Vector3(-18, 1.4, 19), toC: new THREE.Vector3(-39.5, 1.7, 19) };
    }, 1250);
  } else if (g.opening) msg = '即将打开 · <i>the gate releases</i>';
  else if (keyPush) msg = '松键即停 · <i>release O to pause</i>';
  else if (palm?.ready) msg = '保持手掌 · 门会慢慢打开 · 往前推更快 · <i>hold your palm — push to open faster</i>';
  else if (palm) msg = '保持手掌张开 · <i>hold your palm steady</i>';
  else if ((g.target || 0) > 0) msg = '已暂停 · 再次张开手掌继续 · <i>show your palm to resume</i> · <kbd>O</kbd>';
  if (gateHint.dataset.msg !== msg) { gateHint.innerHTML = msg; gateHint.dataset.msg = msg; }
}

function routeHands(res, now) {
  if (M.overview) return;
  const gateHand = palmAtGate(res, now);
  if (gateHand) {
    onHand({ landmarks: [] }, now); onLeftHand(null, now);
    drawHand(gateHand, '#ffe6c4');
    return;
  }
  let R = null, Lh = null;
  // which hand is which. MediaPipe names hands as if the picture were mirrored, but the camera frame is not, so its "Right" is the visitor's LEFT hand.
  // With two hands in view the position decides (in the camera's own frame the visitor's left hand is on the right side); with one, the corrected label.
  { const hs = (res.landmarks || []).map((l, i) => ({ l, lab: (res.handednesses || res.handedness)?.[i]?.[0]?.categoryName }));
    const swap = window.__swapHands ? 1 : 0;
    if (hs.length >= 2) { hs.sort((a, b) => b.l[0].x - a.l[0].x); Lh = hs[swap].l; R = hs[1 - swap].l; }
    else if (hs.length === 1) { const isLeft = (hs[0].lab === RIGHT_LABEL) !== !!swap; if (isLeft) Lh = hs[0].l; else R = hs[0].l; } }
  onHand({ landmarks: R ? [R] : [] }, now);
  onLeftHand(Lh, now);
}
const cursorL = (() => { const c = $('#cursor').cloneNode(true); c.id = 'cursorL'; document.body.appendChild(c); return c; })();
const lfx = new OneEuro(1.2, 0.05), lfy = new OneEuro(1.2, 0.05);
let npcAim = null, npcT0 = 0, npcCool = 0; const NPC_DWELL = 700;
// LEFT hand = the furniture and its weather: point at a piece and hold to choose it, then ✋ rain · ✊ sun · ✌ snow · 👋 fog fall on it.
// (The left hand ignores people; talking to people is the right hand's job.)
let lAim = null, lT0 = 0, lSeen = 0;
function onLeftHand(l, now) {
  if (window.__brion?.active) { cursorL.style.display = 'none'; return; }
  if (!l) { cursorL.style.display = 'none'; lAim = null; lfx.reset(); lfy.reset(); window.__hw?.none(now); return; }
  drawHand(l, '#7fe9ff', true);
  const g = classify(l); const rect = canvas.getBoundingClientRect();
  const sx = rect.left + Math.max(0, Math.min(1, (lfx.filter(1 - l[8].x, now) - 0.15) / 0.7)) * rect.width; // follows the index fingertip
  const sy = rect.top + Math.max(0, Math.min(1, (lfy.filter(l[8].y, now) - 0.15) / 0.7)) * rect.height;
  cursorL.style.display = 'block'; cursorL.style.transform = `translate(${sx}px,${sy}px)`;
  const span = cursorL.querySelector('span'); cursorL.classList.add('left');
  if (window.__pav?.active) { const kind = window.__hw?.stableKind(l, now) || null; span.textContent = window.__pav.handKind(kind, now); return; } // in the 301st-piece room the left hand feeds the ritual
  if (g === 'point') { // choose a piece
    window.__hw?.none(now);
    const id = M.held ? null : M.pick(sx, sy); const it = id && byId.get(id); const cur = M.selected?.userData.item.id;
    if (id) { lSeen = now; if (lAim !== id) { lAim = id; lT0 = now; } }
    else if (now - lSeen > 220) lAim = null;
    if (lAim && lAim === cur) span.textContent = `✓ ${byId.get(cur).name} · now give it weather: ✋ rain · ✊ sun · ✌ snow · 👋 fog`;
    else if (lAim) { const k = (now - lT0) / POINT_DWELL; const a = byId.get(lAim); span.textContent = `☝ ${a.name} · hold… ${Math.min(99, Math.round(k * 100))}%`;
      if (k >= 1) { moodPin = lAim; M.select(lAim); toast(`☝ ${a.name} chosen — your left hand now gives it weather, your face makes it grow`); } }
    else span.textContent = '☝ point at a piece and hold to choose it';
    cursorL.classList.toggle('aim', !!lAim); return;
  }
  cursorL.classList.remove('aim'); lAim = null;
  const said = window.__hw?.input(l, now, sx, sy) || ''; window.__hw?.status(said);
  span.textContent = said || (M.selected ? '✋ rain · ✊ sun · ✌ snow · 👋 sway = fog' : '☝ first point at a piece and hold to choose it');
}
function drawHand(l, color, keep = false) {
  const c = overlay.getContext('2d'); if (!keep) { overlay.width = overlay.clientWidth; overlay.height = overlay.clientHeight; c.clearRect(0, 0, overlay.width, overlay.height); }
  if (!l) return; c.strokeStyle = color; c.lineWidth = 2;
  for (const [a, b] of HAND_LINKS) { c.beginPath(); c.moveTo(l[a].x * overlay.width, l[a].y * overlay.height); c.lineTo(l[b].x * overlay.width, l[b].y * overlay.height); c.stroke(); }
}
function onHand(res, now) {
  const l = res.landmarks?.[0];
  if (!l) { window.__brion?.handInput(null); pauseNeedsOpen = false; pointId = null; drawHand(null); cursorEl.style.display = 'none'; pinchFrames = 0; fx.reset(); fy.reset(); handG = null; return; }
  const g = classify(l); handG = g; drawHand(l, g === 'pinch' ? '#e07a4a' : '#ffe6c4');
  const cur = cursorOf(l); const rect = canvas.getBoundingClientRect();
  // 中间 70% 的画面对应整块屏幕，手不用伸到摄像头边缘
  const sx = rect.left + Math.max(0, Math.min(1, (fx.filter(cur.x, now) - 0.15) / 0.7)) * rect.width;
  const sy = rect.top + Math.max(0, Math.min(1, (fy.filter(cur.y, now) - 0.15) / 0.7)) * rect.height;
  cursorEl.style.display = 'block'; cursorEl.style.transform = `translate(${sx}px,${sy}px)`;
  cursorEl.classList.toggle('pinch', g === 'pinch'); cursorEl.classList.toggle('hold', !!M.held && holdSource === 'hand');
  if (window.__brion?.active) { // the Brion stage takes the right hand: open palm = rain, fist = sun, pinch = pick up / place, point & hold = all states
    cursorEl.querySelector('span').textContent = window.__brion.handInput(g, sx, sy, now) || ''; cursorEl.classList.remove('aim');
    $('#gstate').innerHTML = `Brion stage · <b>${({ pinch: 'pinch', palm: 'open palm', fist: 'fist', point: 'point', open: 'relaxed' })[g]}</b> · ✋ rain · ✊ sun · 🤏 pick up / place · ☝ hold = all states`; return;
  }
  // a pinch may drop out for up to 2 frames while it is building up; once it has fired, letting go resets it
  if (g === 'pinch') { pinchFrames++; onHand.miss = 0; } else if (pinchFrames > 0 && pinchFrames < PINCH_HOLD && (onHand.miss = (onHand.miss || 0) + 1) <= 2) {} else { pinchFrames = 0; onHand.miss = 0; }
  if (lockId && now > lockUntil) { lockId = null; }
  if (!M.held && (now < handPause || pauseNeedsOpen)) { // just placed: the hand rests until it opens (or leaves) and the pause runs out
    if (g !== 'pinch') pauseNeedsOpen = false;
    pinchFrames = 0; M.setHand(null); hoverId = null;
    cursorEl.querySelector('span').textContent = 'Placed ✓ · paused — relax your hand'; cursorEl.classList.remove('aim');
    $('#gstate').innerHTML = 'Placed ✓ — hand paused. Relax your hand. (Choose pieces with your <b>left</b> hand.)';
    return;
  }
  if (!M.held) {
    if (justPlaced && M.pick(sx, sy) !== justPlaced) justPlaced = null; // 手已经离开刚放下的那件
    hoverId = M.pick(sx, sy, justPlaced);
    const it = hoverId && collection.find((i) => i.id === hoverId);
    // point and hold still on a piece to lock it; the lock stays a few seconds so the nod can be slow
    // RIGHT hand: point at a person and hold = talk (again = next line). It no longer chooses furniture — that is the left hand's job.
    let n = null; if (g === 'point') { const rc = new THREE.Raycaster(); rc.setFromCamera(M.ndc(sx, sy), M.camera); n = pickIntroducedPerson(rc); }
    if (n) { onHand.ptSeen = now; if (npcAim !== n) { npcAim = n; npcT0 = now; } } else if (now - (onHand.ptSeen || 0) > 220) npcAim = null;
    if (npcAim && g === 'point' && now > npcCool) { const k = (now - npcT0) / NPC_DWELL, again = people.talking === npcAim;
      cursorEl.querySelector('span').textContent = `💬 ${npcAim.sp.name} · ${again ? 'hold for the next line' : 'hold to talk'}… ${Math.min(99, Math.round(k * 100))}%`;
      if (k >= 1) { npcCool = now + 1500; const who = npcAim; npcAim = null; if (again) $('#talkNext').click(); else if (!talkTo(sx, sy)) openTalk(who); } }
    else cursorEl.querySelector('span').textContent = g === 'point' ? '☝ point at a person and hold to talk' : it ? (g === 'pinch' ? `${it.name} · hold the pinch to pick up…` : it.name) : '';
    cursorEl.classList.toggle('aim', !!npcAim);
    if (pinchFrames === PINCH_HOLD) {
      const id = hoverId; // 只拿手下这件，不再回退到之前选中的展品
      if (id && M.grab(id)) { noteGrab(); holdSource = 'hand'; roll0 = rollOf(l); rot0 = M.held.rotation.y; toast('Picked up – move your hand to carry, turn your wrist to rotate, pinch again to place'); M.onSelect(M.held.userData.item); }
    }
    // 张开手掌放在画面边缘 = 转身 / 前后走（不碰鼠标也能逛）
    M.setHand(null);
  } else if (holdSource === 'hand') {
    cursorEl.querySelector('span').textContent = 'Pinch to place';
    M.moveHeldTo(M.floorAt(sx, sy));
    if (pinchFrames === PINCH_HOLD) { justPlaced = M.held.userData.item.id; doPlace(); handPause = now + PLACE_PAUSE; pauseNeedsOpen = true; lockId = null; pointId = null; toast('Placed ✓ — hand paused'); }
    M.rotateHeld(rot0 - (rollOf(l) - roll0) * 1.4);
  }
  $('#gstate').innerHTML = `Gesture: <b>${({ pinch: 'pinch', palm: 'open palm', fist: 'fist', point: 'point', open: 'relaxed' })[g]}</b> · ${M.held ? 'holding a piece – <b>pinch again to place</b>' : hoverId ? (g === 'point' ? '<b>point at a person and hold to talk</b>' : 'hold a pinch to pick up · ☝ point at a person to talk') : 'move your hand over a piece'}`;
}
// 脸：点头 = 扫描（单指指着的家具；没指着就扫当前选中 / 正在看的那件），同时把画面交给表情识别
let handG = null, nodQuiet = 0;
function onFaceFrame(res, now) {
  if (window.__pav?.active) { const c = res.faceBlendshapes?.[0]?.categories; if (c) window.__pav.face(c, now); return; }
  if (M.overview || window.__brion?.active) return;
  const m = res.facialTransformationMatrixes?.[0]; const l = res.faceLandmarks?.[0];
  if (m || l) {
    const a = m ? NodDetector.angles(m) : NodDetector.fromLandmarks(l);
    // while talking to someone: nod = next line, shake = end the conversation
    if (nod.push(a, now) && now >= nodQuiet) { nodQuiet = now + 700; if (people.talking) { $('#talkNext').click(); toast('Nod ✓ — next'); } else nodScan(); }
    if (shake.push(a, now) && people.talking) { nodQuiet = now + 1200; closeTalk(); toast('Shake — conversation ended'); }
  }
  if (moodOn) onMood(res, now, nod.state === 'down' || now < nodQuiet); // 点头的时候暂停表情判断，避免误判
}
function nodScan() { if (!SCAN_UI) return; // with scanning hidden, a nod only means "next line" in a conversation
  const now = performance.now(); const id = (lockId && now < lockUntil && lockId) || (M.scanOn && hudId) || null;
  if (!id) { toast('Nod noticed — first point one finger at a piece and hold until it says ✓ selected'); return; }
  lockId = null; pointId = null; nodQuiet = now + 2500; // one nod, one scan: a pause before the next
  if (M.held) { toast('Put the piece down first (pinch), then nod to scan'); return; }
  const it = byId.get(id); if (!M.scanOn) M.select(id); scanThis(id); toast(`Nod ✓ — scanning ${it ? it.name : id}`);
}

// ---------- Mood growth：表情不改变天气，只让家具上的苔藓、菌菇、霉、褪色生长 ----------
// 笑 = 褪色、发黄 · 皱眉 = 苔藓、菌菇、霉、锈 · 皱眉超过 3 秒 / 惊讶 = 猛长 · 闭眼、平静 = 不变
const mood = new MoodReader();
let moodOn = false, faceN = 0, moodPending = 0, moodPendingKind = null, moodKind = null, moodLast = 0, moodSaveT = 0, flashUntil = 0;
const MOOD_DAYS_PER_SEC = { rain: 0.8, thunder: 2, clear: 0.6 }; // 一秒表情 = 多少天的天气
const MOOD_FOCUS = 6; // 对着一件选中的家具做表情：老化速度是整座温室时的 6 倍
const MOOD_DAY = {
  rain: { rainMM: 12, humid: 97, sunH: 0.3, uvMax: 1, frostH: 0, tmax: 13 },
  thunder: { rainMM: 25, humid: 98, sunH: 0, uvMax: 1, frostH: 0, tmax: 17 },
  clear: { rainMM: 0, humid: 48, sunH: 11, uvMax: 6, frostH: 0, tmax: 24 },
};
function setWxMode(m) { mode = m; document.querySelectorAll('#wxModes button').forEach((b) => b.classList.toggle('on', b.dataset.m === m)); applyAtmosphere(); }
function moodChanged(k, now) {
  const m = MOOD[k]; if (k === 'surprise') { flashUntil = now + 2000; const t0 = moodTargetId(), ex0 = t0 && M.exhibits.get(t0); if (ex0) { W.form = W.form || {}; const F = W.form[t0] = W.form[t0] || {}; F.tilt = Math.min(1, (F.tilt || 0) + 0.12); M.refreshAging(t0); M.spores?.(ex0); } } // surprise: a sudden burst, and a leg gives
  const tid = moodTargetId(); if (!tid) { toast(`${m.icon} Select a piece first — your face only changes the piece you have chosen`); return; }
  toast(`${m.icon} ${m.label} — ${byId.get(tid).name}: ${m.say}`);
}
// 当前表情对应哪种“老化天气”（只作用在家具上，天空不变）
function moodAgingKind(now) {
  if (flashUntil) { if (now < flashUntil) return 'thunder'; flashUntil = 0; }
  if (mood.cur === 'frown' && now - mood.curSince > 3000) { if (!moodAgingKind.storm) { moodAgingKind.storm = true; toast('☹ Still frowning — the growth speeds up'); } return 'thunder'; }
  moodAgingKind.storm = false; return MOOD[mood.cur].aging;
}
function onMood(res, now, quiet = false) {
  const cats = res.faceBlendshapes?.[0]?.categories; if (!cats) { $('#moodTag').classList.add('lost'); return; }
  $('#moodTag').classList.remove('lost');
  const k = quiet ? null : mood.push(cats, now); if (k) moodChanged(k, now);
  // 表情带来的生长 / 老化累积到家具上（每 0.4 秒结算一次，玻璃罩里的不受影响）
  const dt = moodLast ? Math.min(0.2, (now - moodLast) / 1000) : 0; moodLast = now;
  const kind = moodAgingKind(now); moodKind = kind;
  if (kind && !M.preview) { if (kind !== moodPendingKind && moodPending > 0) { applyMoodAging(moodPending, moodPendingKind); moodPending = 0; } moodPendingKind = kind; moodPending += dt * MOOD_DAYS_PER_SEC[kind] * moodGain(kind) * (M.scanOn ? 2.5 : 1); }
  if (moodPending > 0 && now - (onMood.t || 0) > (M.scanOn ? 150 : 300)) { onMood.t = now; applyMoodAging(moodPending, moodPendingKind); moodPending = 0; }
  moodGrow(kind, dt, now); moodFx(); renderMood(now);
}
// the face drives the 3D growth of the chosen piece directly: frown = it grows (vines, moss, mushrooms), surprise = a sudden surge,
// smile = the sun dries it and the growth withers back, eyes closed / calm = it holds still
// The face changes the chosen piece's GROWTH and its FORM, exaggerated and kept (W.grow, W.wither, W.form):
//   frown    → it soaks: vines, moss cushions, ferns and mushrooms grow fast; it swells, the top sags, the legs bow
//   smile    → it dries: the growth withers brown and shrinks a little; it twists and a split opens
//   surprise → a burst: everything shoots up at once and a leg gives — the piece leans
//   eyes closed / calm → nothing changes
// The stronger the expression, the faster (moodPull). About 2–3 s shows, about 15 s reaches the most.
function moodPull(key) { const r = (mood.level()[key] || 0) / (MOOD_TH[key] || 0.3); return Math.max(0.6, Math.min(2.5, r * r)); }
function moodGrow(kind, dt, now) {
  const tid = moodTargetId(); if (!tid || !dt || mood.cur === 'closed') return;
  const cur = mood.cur, burst = flashUntil && now < flashUntil; if (cur === 'neutral' && !burst) return;
  W.grow = W.grow || {}; W.wither = W.wither || {}; W.form = W.form || {}; const F = W.form[tid] = W.form[tid] || {};
  const up = (o, k, v) => { o[k] = Math.max(0, Math.min(1, (o[k] || 0) + v)); }; const x = M.scanOn ? 1.5 : 1;
  if (burst) { const p = moodPull('surprise'); up(W.grow, tid, 0.4 * p * dt * x); up(F, 'tilt', 0.14 * p * dt); }
  else if (cur === 'frown') { const p = moodPull('frown'); up(W.grow, tid, 0.16 * p * dt * x); up(F, 'sag', 0.07 * p * dt); up(F, 'swell', 0.06 * p * dt); up(W.wither, tid, -0.12 * dt); }
  else if (cur === 'smile') { const p = moodPull('smile'); up(W.wither, tid, 0.12 * p * dt); up(W.grow, tid, -0.015 * dt); up(F, 'twist', 0.065 * p * dt); up(F, 'split', 0.05 * p * dt); }
  else return;
  M.refreshAging(tid);
  const ex = M.exhibits.get(tid); if (ex?.userData.growthDirty && now - (ex.userData.growT || 0) > 150) { ex.userData.growT = now; M.rebuildGrowth(ex); }
}
const MOOD_KEY = { rain: 'frown', clear: 'smile', thunder: 'surprise' };
function moodGain(kind) { const k = MOOD_KEY[kind]; if (!k) return 1; const r = (mood.level()[k] || 0) / (MOOD_TH[k] || 0.3); return Math.max(0.6, Math.min(4, r * r)); }
// live visual response on the targeted point cloud: it swells green, glows gold or bursts the moment the face changes
let moodFxId = null;
function moodFx() {
  const tid = moodOn ? moodTargetId() : null; const lv = mood.level(); const n = (k) => Math.max(0, Math.min(1.6, ((lv[k] || 0) / (MOOD_TH[k] || 0.3) - 0.35) * 1.1));
  const v = tid ? [n('frown'), n('smile'), n('surprise')] : [0, 0, 0];
  // solid mode: the face changes the SOLID piece only (no particles); point clouds react only in scan view or on a scan
  const set = (id, a) => { const ex = M.exhibits.get(id); if (!ex) return; for (const p of [M.scanOn ? ex.userData.pts : null, M.scans?.get(id)?.pts]) if (p?.material.uniforms.uMood) p.material.uniforms.uMood.value.set(a[0], a[1], a[2]); if (!M.scanOn && ex.userData.pts?.material.uniforms.uMood) ex.userData.pts.material.uniforms.uMood.value.set(0, 0, 0); };
  if (moodFxId && moodFxId !== tid) set(moodFxId, [0, 0, 0]);
  if (tid) { const ex = M.exhibits.get(tid); if (M.scanOn && ex && !ex.userData.pts) M.buildParticles(ex); set(tid, v); } moodFxId = tid; M.setMoodLive(tid, v);
}
function applyMoodAging(days, kind) {
  return; /* the face now drives only the 3D growth (moodGrow); the surface (rust, mould, fading…) belongs to London's weather and the left hand */
  const D = MOOD_DAY[kind]; if (!D) return;
  // 选中了某件家具：情绪只落在它身上（而且更强烈）；没选中：落在整座温室
  const tid = moodTargetId(); if (!tid) return; const targets = [byId.get(tid)]; days *= MOOD_FOCUS; // the face only changes the piece you have chosen
  for (const it of targets) {
    if (M.jars.has(it.id)) continue; const e = M.exposureOf(it.id);
    rememberWeatherOnly(it.id);
    if (tid) { W.moodBy = W.moodBy || {}; const b = W.moodBy[it.id] = W.moodBy[it.id] || { rainDays: 0, sunDays: 0 }; if (kind === 'clear') b.sunDays += days; else b.rainDays += days; }
    W.state[it.id] = addDelta(W.state[it.id] || emptyState(), dayDelta(D, e), days);
    const t = W.totals[it.id] = W.totals[it.id] || { rainMM: 0, sunH: 0, frostH: 0, days: 0 }; t.rainMM += D.rainMM * e.wet * days; t.sunH += D.sunH * e.sun * days;
  }
  if (tid && M.jars.has(tid)) return; W.mood = W.mood || { rainDays: 0, sunDays: 0 }; if (kind === 'clear') W.mood.sunDays += days; else W.mood.rainDays += days;
  M.refreshAllAging(); if (M.selected) renderAge(M.selected.userData.item.id);
  if (performance.now() - moodSaveT > 6000) { moodSaveT = performance.now(); saveWeathering(); }
}
// 情绪的目标：实体模式 = 选中的家具；Scan view = 正在查看的扫描件
// the piece your mood acts on is PINNED: chosen once (point & hold, click, or scan) it stays chosen after you lower your hand
let moodPin = null;
const moodTargetId = () => (moodPin && byId.has(moodPin) ? moodPin : (M.scanOn ? hudId || M.selected?.userData.item.id : M.selected?.userData.item.id)) || null;
function tgtLine() {
  const tid = moodTargetId(); const md = W.mood || { rainDays: 0, sunDays: 0 };
  if (!tid) return `<div class="acc"><span class="tg all">◎ Whole site</span> ${M.scanOn ? 'Click a piece to scan it — then your mood reaches only that point cloud.' : 'Click a piece to aim your mood at it alone.'}<br>Total so far: <b>${md.rainDays.toFixed(1)}</b> days of rain · <b>${md.sunDays.toFixed(1)}</b> days of sun</div>`;
  const it = byId.get(tid); const b = W.moodBy?.[tid] || { rainDays: 0, sunDays: 0 }; const st = M.stateOf(tid);
  const top = AGING_KEYS.map((k) => [k, st[k] || 0]).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k, v]) => `${AGING_LABEL[k]} ${Math.round(v * 100)}%`).join(' · ');
  return `<div class="acc"><span class="tg">◉ ${esc(it.id)} · ${esc(it.name)}</span>${M.jars.has(tid) ? 'Under a glass dome — your mood cannot reach it.' : `Your mood on this piece: <b>${b.rainDays.toFixed(1)}</b> days of rain · <b>${b.sunDays.toFixed(1)}</b> days of sun`}<br>${top}</div>`;
}
// 情绪面板：自己的脸（镜像小窗）+ 四种表情的百分比 + 最近几秒的起伏曲线
const MK = ['smile', 'frown', 'surprise', 'closed'];
const MCOL = { smile: '#f2c46b', frown: '#6fa8dc', surprise: '#e7809b', closed: '#9b8cf0' };
const mHist = Object.fromEntries(MK.map((k) => [k, []])); let mSkel = false;
function moodSkeleton() {
  if (!$('#moodSpark')) $('#cam .vwrap').insertAdjacentHTML('beforeend', '<canvas id="moodSpark" width="360" height="96"></canvas>'); // the expression curves sit on the camera picture
  $('#moodTag').innerHTML = `
    <div class="r1" id="mR1"></div>
    <div class="rows">${MK.map((k) => `<div class="mr" data-k="${k}"><span class="ic">${MOOD[k].icon}</span><span class="nm">${MOOD[k].label}</span><i style="--c:${MCOL[k]}"><b></b><u style="left:${Math.min(100, MOOD_TH[k] * 100)}%"></u></i><em>0%</em></div>`).join('')}</div>
    <div id="mAcc"></div>`;
  mSkel = true;
}
function drawSpark() {
  const cv = $('#moodSpark'); if (!cv) return; const c = cv.getContext('2d'), w = cv.width, h = cv.height;
  c.clearRect(0, 0, w, h); c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(0, 0, w, h);
  c.strokeStyle = 'rgba(255,255,255,.12)'; c.lineWidth = 1; for (const y of [0.25, 0.5, 0.75]) { c.beginPath(); c.moveTo(0, h * y); c.lineTo(w, h * y); c.stroke(); }
  for (const k of MK) {
    const a = mHist[k]; if (a.length < 2) continue; c.strokeStyle = MCOL[k]; c.lineWidth = k === mood.cur ? 3 : 1.6; c.globalAlpha = k === mood.cur || mood.cur === 'neutral' ? 1 : 0.55; c.beginPath();
    a.forEach((v, i) => { const x = w - (a.length - 1 - i) * (w / 119), y = h - 3 - Math.min(1, v) * (h - 6); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke();
  }
  c.globalAlpha = 1;
}
function renderMood(now) {
  if (!mSkel) moodSkeleton();
  const m = MOOD[mood.cur], lv = mood.level();
  for (const k of MK) { mHist[k].push(lv[k]); if (mHist[k].length > 120) mHist[k].shift(); }
  const cand = mood.cand !== mood.cur ? `<span class="nx">→ ${MOOD[mood.cand].icon} <i style="width:${Math.round(mood.progress(now) * 100)}%"></i></span>` : '';
  $('#mR1').innerHTML = `<b>${m.icon}</b><span>${m.label} · <em>${moodKind === 'thunder' ? 'growth surging' : m.effect}</em></span>${cand}`;
  for (const el of document.querySelectorAll('#moodTag .mr')) { const k = el.dataset.k, v = Math.min(1, lv[k]); el.querySelector('b').style.width = `${v * 100}%`; el.querySelector('em').textContent = `${Math.round(v * 100)}%`; el.classList.toggle('on', k === mood.cur); el.classList.toggle('over', v >= MOOD_TH[k]); }
  $('#mAcc').innerHTML = tgtLine(); drawSpark();
  const mv = $('#moodVid'); if (mv && !mv.srcObject && video.srcObject) { mv.srcObject = video.srcObject; mv.play().catch(() => {}); }
}
async function toggleMood() {
  if (!moodOn && !camOn) { await $('#bCam').onclick(); if (!camOn) return; }
  moodOn = !moodOn; if (!moodOn) setTimeout(moodFx, 0); $('#bMood').classList.toggle('on', moodOn); $('#bMood').textContent = moodOn ? '☺ Mood growth: on' : '☺ Mood growth: off';
  $('#moodTag').hidden = !moodOn; document.body.classList.toggle('mood', moodOn);
  if (moodOn) { mood.cur = 'neutral'; moodLast = 0; renderMood(performance.now()); toast('Camera on — LEFT hand: point at a piece and hold, then give it weather · your FACE: frown = it soaks, sags and grows · smile = it dries, twists and splits · surprise = a leg gives'); }
  else { if (moodPending > 0) applyMoodAging(moodPending, moodPendingKind); moodPending = 0; saveWeathering(); }
}
$('#bMood').onclick = toggleMood;

// ---------- 画质 / 音乐 ----------
if ($('#bQ')) $('#bQ').onclick = () => { const q = M.quality === 'high' ? 'low' : 'high'; M.setQuality(q); $('#bQ').textContent = `Quality: ${q === 'high' ? 'high' : 'smooth'}`; };
let audio = null;
$('#bMusic').onclick = () => {
  if (audio) { audio.close(); audio = null; $('#bMusic').textContent = '♪ Music'; return; }
  audio = new AudioContext(); $('#bMusic').textContent = '♪ Music off';
  // 明亮的大调音乐盒：I–V–vi–IV 和弦铺底 + 五声音阶的拨弦旋律
  const out = audio.createGain(); out.gain.value = 0.2; const lp = audio.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200;
  const dl = audio.createDelay(); dl.delayTime.value = 0.36; const fb = audio.createGain(); fb.gain.value = 0.22; const wet = audio.createGain(); wet.gain.value = 0.25;
  dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(out); lp.connect(out); lp.connect(dl); out.connect(audio.destination);
  const hz = (n) => 440 * 2 ** ((n - 69) / 12);
  const chords = [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]]; // C G Am F
  const scale = [72, 74, 76, 79, 81, 84, 86, 88]; // C 大调五声音阶
  const pluck = (n, t, v = 0.13, len = 1.4) => { // 音乐盒式：快起音、自然衰减
    for (const [mul, amp] of [[1, 1], [2, 0.25], [3, 0.08]]) { const o = audio.createOscillator(); o.type = 'sine'; o.frequency.value = hz(n) * mul; const g = audio.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * amp, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, t + len); o.connect(g); g.connect(lp); o.start(t); o.stop(t + len + 0.05); }
  };
  const pad = (n, t, len) => { const o = audio.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(n); const g = audio.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.035, t + 0.6); g.gain.linearRampToValueAtTime(0, t + len); o.connect(g); g.connect(lp); o.start(t); o.stop(t + len + 0.05); };
  let bar = 0, idx = 3; const beat = 0.42; // ~143 bpm 的八分音符，轻快
  const play = () => {
    if (!audio) return; const t = audio.currentTime + 0.05; const ch = chords[bar % chords.length];
    ch.forEach((n) => pad(n, t, beat * 8)); pluck(ch[0] - 12, t, 0.09, 2.2); pluck(ch[0] - 12, t + beat * 4, 0.07, 2.0);
    for (let i = 0; i < 8; i++) { if (Math.random() < 0.22 && i % 2) continue; idx = Math.max(0, Math.min(scale.length - 1, idx + [-2, -1, -1, 1, 1, 2, 0][Math.floor(Math.random() * 7)])); pluck(scale[idx], t + i * beat, i % 4 === 0 ? 0.13 : 0.09); }
    bar++; setTimeout(play, beat * 8 * 1000);
  };
  play();
};


// ================= 天气 =================
const WKEY = 'museum-weathering';
const START = '2026-06-01'; // 老化从这一天开始算
const SPACE = 'glasshouse-v2';
let W = { started: null, lastDay: null, state: {}, totals: {}, log: [] };
try { const r = hasServer ? await fetch('api/weathering') : null; const j = r && r.ok ? await r.json() : JSON.parse(localStorage.getItem(WKEY) || '{}'); if (j && j.state && j.space === SPACE) W = { ...W, ...j }; } catch {}
W.space = SPACE; // 换了空间（博物馆 → 温室）就从 6 月 1 日重新算
W.jars = []; // no glass domes any more: every piece is open to the weather
let legacyMood = Boolean(!W.moodBaselineVersion && (W.mood?.rainDays || W.mood?.sunDays || Object.keys(W.moodBy || {}).length));
function historicalBaseline(id) {
  const e = M.exposureOf(id), state = emptyState(), totals = emptyTotals();
  for (const day of W.log) {
    if (day.date >= (W.repairedOn?.[id] || START)) applyExposure(state, totals, {uvMax: 3, tmax: 12, ...day}, e);
  }
  return {state, totals};
}
function rememberWeatherOnly(id) {
  W.weatherOnly ??= {};
  W.weatherOnly[id] ??= legacyMood ? historicalBaseline(id) : { state: { ...(W.state[id] || emptyState()) }, totals: { ...(W.totals[id] || emptyTotals()) } };
  if (!legacyMood) W.moodBaselineVersion = 1;
}
const JAR_MAX = 5;
M.aging = W;
let saveWT;
function saveWeathering() {
  clearTimeout(saveWT);
  saveWT = setTimeout(() => {
    if (hasServer) fetch('api/weathering', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(W) }).catch(() => {});
    try { localStorage.setItem(WKEY, JSON.stringify(W)); } catch {}
  }, 400);
}
const ICON = { clear: '☀', cloudy: '⛅', overcast: '☁', fog: '〰', rain: '☂', snow: '❄', thunder: 'ϟ' };
let weather = null, mode = 'live';

// 把还没算过的“完整的日子”叠加到每件展品上（永久）
function emptyTotals() { return { rainMM: 0, sunH: 0, frostH: 0, days: 0 }; }
function applyExposure(state, totals, d, e) {
  addDelta(state, dayDelta(d, e));
  totals.rainMM += d.rainMM * e.wet;
  totals.sunH += d.sunH * e.sun;
  totals.frostH += d.frostH * e.cold;
  totals.days++;
}
function restorePiece(id) {
  const day = new Intl.DateTimeFormat('en-CA', {timeZone: 'Europe/London', year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  (W.repairedOn ??= {})[id] = day;
  W.state[id] = emptyState();
  W.totals[id] = emptyTotals();
  (W.weatherOnly ??= {})[id] = { state: emptyState(), totals: emptyTotals() };
  if (W.partial) delete W.partial[id];
  if (W.moodBy) delete W.moodBy[id];
  if (W.grow) delete W.grow[id]; if (W.form) delete W.form[id]; if (W.wither) delete W.wither[id]; if (W.mem) delete W.mem[id];
  if (M.preview) M.preview[id] = emptyState();
}
function accumulate() {
  if (weather?.source !== 'open-meteo') return 0;
  const today = weather.today.date;
  const known = new Set(W.log.map(d => d.date));
  const observed = weather.days.filter(d => d.date >= START && d.date < today && Number.isFinite(d.tmax) && Number.isFinite(d.tmin));
  const days = observed.filter(d => !known.has(d.date));
  let filled = false;
  for (const { id } of collection) {
    if (M.jars.has(id)) continue;
    const rebuild = !W.state[id] || (W.partial?.[id] && weather.archiveFrom);
    const exposure = M.exposureOf(id);
    if (rebuild) {
      W.state[id] = emptyState();
      W.totals[id] = emptyTotals();
      if (W.partial) delete W.partial[id];
      filled = true;
    }
    // Older saves may contain dates outside the recent forecast window.
    const history = rebuild ? [...new Map([...W.log, ...observed].map(d => [d.date, d])).values()].sort((a,b) => a.date.localeCompare(b.date)) : days;
    for (const d of history) {
      if (d.date < (W.repairedOn?.[id] || START)) continue;
      const sample = { uvMax: 3, tmax: 12, ...d };
      applyExposure(W.state[id], W.totals[id] ??= emptyTotals(), sample, exposure);
      const base = W.weatherOnly?.[id];
      if (base && !rebuild) applyExposure(base.state, base.totals, sample, exposure);
    }
  }
  for (const d of days) {
    W.log.push({ ...d, source: 'open-meteo' });
    if (!W.started || d.date < W.started) W.started = d.date;
    if (!W.lastDay || d.date > W.lastDay) W.lastDay = d.date;
  }
  W.log.sort((a, b) => (a.date < b.date ? -1 : 1));
  if (days.length || filled) saveWeathering();
  return days.length;
}

function applyAtmosphere() {
  if (!weather) return;
  const td = weather.today; const sr = hourOf(td.sunrise), ss = hourOf(td.sunset);
  let a, tr;
  if (mode === 'live') {
    const c = weather.current; const now = new Date(); let hour = hourOf(c.time); if (weather.source !== 'cached') try { const pr = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: weather.tz }).formatToParts(now); hour = +pr.find((x) => x.type === 'hour').value + +pr.find((x) => x.type === 'minute').value / 60; } catch {}
    a = { ...daylight(hour, sr, ss), cloud: c.cloud, kind: c.kind, az: (hour - 12) / 6 * 1.2 };
    tr = { wet: c.precip > 0 || c.kind === 'rain' || c.kind === 'thunder' ? 0.85 : c.humid > 92 ? 0.35 : 0, frost: c.temp < 0.5 ? 0.8 : 0 };
  } else {
    const p = PRESETS[mode]; a = { ...daylight(p.hour, sr, ss), cloud: p.cloud, kind: p.kind, az: (p.hour - 12) / 6 * 1.2 };
    tr = { wet: p.precip > 0 ? 0.9 : p.humid > 95 ? 0.4 : 0, frost: p.temp < 0.5 ? 0.85 : 0 };
  }
  M.setAtmosphere(a); M.transient = tr; M.refreshAllAging(); window.__brion?.setWeather(a);
  { const cw = mode === 'live' ? weather.current : PRESETS[mode]; const to = THREE.MathUtils.degToRad(((cw.windDir ?? 240) + 180) % 360); const k = THREE.MathUtils.clamp((cw.wind ?? 10) / 25, 0.15, 1.8);
    M.setWind(new THREE.Vector3(Math.sin(to) * k, 0, -Math.cos(to) * k), a.kind === 'rain' || a.kind === 'thunder' ? 1 : a.kind === 'snow' ? 0.5 : 0); }
  const c = mode === 'live' ? weather.current : { ...PRESETS[mode] };
  $('#wxIcon').textContent = a.day < 0.3 && c.kind === 'clear' ? '☾' : ICON[c.kind];
  $('#wxTxt').textContent = `${weather.city} · ${Math.round(c.temp)}° · ${KIND_LABEL[c.kind]}${a.day < 0.3 ? ' · night' : ''}${mode !== 'live' ? ' (simulated)' : weather.source === 'cached' ? ' · last observation' : weather.source === 'fallback' ? ' · offline preview' : ''}`;
  $('#wxSub').textContent = `Humidity ${Math.round(c.humid)}% · sunrise ${td.sunrise.slice(11)} · sunset ${td.sunset.slice(11)}${mode !== 'live' || weather.source === 'open-meteo' ? '' : weather.source === 'cached' ? ' · ' + weather.current.time.replace('T', ' ') + ' London' : ' · ageing paused'}`;
}
$('#wxModes').onclick = (e) => { const m = e.target.closest('button')?.dataset.m; if (!m) return; setWxMode(m); };
$('#wxMore').onclick = () => { const p = $('#wxMorePanel'); p.hidden = !p.hidden; $('#wxMore').classList.toggle('on', !p.hidden); placeCard(); };
// the piece card sits right under the weather panel and stops above the camera panel, whatever their sizes
function placeCard() { const c = $('#card'); if (!c) return; /* the piece card is a flat strip across the top, right of the left panel */ const g = $('#guide').getBoundingClientRect(); c.style.left = `${Math.round((g.width ? g.right : 0) + 16)}px`; c.style.top = '18px'; c.style.maxHeight = "176px"; }
addEventListener('resize', placeCard); new ResizeObserver(placeCard).observe($('#wx')); new ResizeObserver(placeCard).observe($('#cam')); placeCard();

// 快进预览：用最近 14 天的平均天气往后推 N 天（不保存）
$('#wxDays').oninput = (e) => {
  const n = +e.target.value; $('#wxDaysTxt').textContent = n ? `+${n} days` : 'Now';
  if (!n || !weather) { M.preview = null; M.refreshAllAging(); if (M.selected) renderAge(M.selected.userData.item.id); return; }
  const recent = weather.days.slice(-15, -1); const avg = {}; for (const k of ['rainMM', 'humid', 'sunH', 'uvMax', 'frostH', 'tmax']) avg[k] = recent.reduce((s2, d) => s2 + (d[k] || 0), 0) / recent.length;
  const pv = {};
  for (const it of collection) { const st = { ...(W.state[it.id] || emptyState()) }; if (M.jars.has(it.id)) { pv[it.id] = st; continue; } const d = dayDelta(avg, M.exposureOf(it.id)); for (let i = 0; i < n; i += 5) addDelta(st, d, Math.min(5, n - i)); pv[it.id] = st; }
  M.preview = pv; M.refreshAllAging(); if (M.selected) renderAge(M.selected.userData.item.id);
};

$('#bHeat').onclick = () => { M.setHeat(!M.showHeat); $('#bHeat').classList.toggle('on', M.showHeat); };
addEventListener('keydown', (e) => { if (e.target.tagName !== 'INPUT' && e.key.toLowerCase() === 'h') $('#bHeat').click(); });

const BARC = { moss: '#56703a', fungus: '#b8673f', rust: '#8a3d18', mould: '#4c5040', fade: '#b9ab94', crack: '#3a3028', yellow: '#d6a35a' };
// one line under the bars: what London did, what visitors' hands added or took away, what faces grew
function whoLine(src) {
  const hands = AGING_KEYS.filter((k) => Math.abs(src.keys[k].hand) > 0.005).sort((a, b) => Math.abs(src.keys[b].hand) - Math.abs(src.keys[a].hand)).slice(0, 3).map((k) => `${AGING_LABEL[k].toLowerCase()} ${sgn(src.keys[k].hand)}`);
  if (!hands.length && !src.anyFace) return '<b class="ldn">■</b> All of this is London’s real weather · 全部来自伦敦的真实天气';
  return `<b class="ldn">■</b> London’s weather · <b class="hnd">▨</b> visitors’ hands${hands.length ? `: ${hands.join(', ')}` : ': none'} · <b class="fce">✿</b> visitors’ faces: ${src.anyFace ? `growth ${Math.round(src.growth * 100)}% (vines, moss, mushrooms)` : 'no growth'}`;
}
window.__sources = (id) => sourcesOf(W, id, M.stateOf(id));
function renderAge(id) {
  const st = M.stateOf(id); const e = M.exposureOf(id); const t = W.totals[id]; const src = sourcesOf(W, id, st);
  const lvl = (v) => (v > 0.66 ? 'high' : v > 0.33 ? 'medium' : 'low');
  $('#cAge').innerHTML = `<div class="ex">This spot: damp ${lvl(e.wet)} · sun ${lvl(e.sun)} · cold ${lvl(e.cold)}${e.leak > 0.3 ? ' · broken pane above – rain leaks in' : ''}${M.preview ? ' · <span class="pv">fast-forward preview</span>' : ''}</div>
    <div class="bars">${AGING_KEYS.map((k) => `<span>${AGING_LABEL[k]}</span><span class="bar"><i style="width:${(st[k] * 100).toFixed(0)}%;background:${stackedBg(BARC[k], src.keys[k])}"></i></span><span class="v">${Math.round(st[k] * 100)}%</span>`).join('')}</div>
    <div class="who">${whoLine(src)}</div>
    ${window.__hw?.scoreLine?.(id) || ''}
    <div class="tot">${t ? `${t.days} days of weather: about ${t.rainMM.toFixed(0)} mm of rain · ${t.sunH.toFixed(0)} hours of sun · ${t.frostH.toFixed(0)} hours of frost` : 'No weather yet.'}</div>
    <details class="cMore"><summary>More · 更多</summary><div class="btns"><button id="bDiary" class="diary">📖 Read its diary</button><button id="bRepair">Restore this piece</button></div></details>
`;
  $('#bDiary').onclick = () => openDiary(id);
  // (the glass dome has been taken out of the project)
  $('#bRepair').onclick = () => { restorePiece(id); saveWeathering(); M.refreshAging(id); renderAge(id); toast('Restored as new'); };
}

async function loadWeather() {
  // 有展品的老化天数明显少于其他展品（新入藏 / 之前只补了最近 92 天）时，也要拉取 6 月以来的历史天气
  // 一次性修正：M301 之后的新展品之前只补到了最近 92 天，标记为需要重算
  if (!W.v2fill) { W.partial = W.partial || {}; for (const i of collection) if (+i.id.slice(1) >= 301 && !M.jars.has(i.id)) W.partial[i.id] = true; W.v2fill = true; }
  const short = collection.some((i) => !M.jars.has(i.id) && (!W.state[i.id] || W.partial?.[i.id]));
  const dates = new Set(W.log.map(d => d.date));
  const cursor = new Date(START + 'T00:00:00Z');
  while (dates.has(cursor.toISOString().slice(0, 10))) cursor.setUTCDate(cursor.getUTCDate() + 1);
  weather = await fetchWeather(undefined, short ? START : cursor.toISOString().slice(0, 10));
  const n = accumulate();
  M.refreshAllAging(); applyAtmosphere();
  $('#wxLog').textContent = W.lastDay ? `Ageing: ${W.started} → ${W.lastDay}${weather.archiveError ? ' (history unavailable)' : ''}` : '';
  if (n) toast(`${n} days of ${weather.city} weather have been applied to the collection`);
  if (M.selected) renderAge(M.selected.userData.item.id);
}
await loadWeather();
setInterval(loadWeather, 10 * 60 * 1000); // 每 10 分钟刷新；跨过午夜时把新的一天累积进去
setInterval(() => { if (mode === 'live') applyAtmosphere(); }, 60 * 1000);

// 卡片高度跟着右下角摄像头面板走，避免重叠
const fitCard = () => placeCard();
new ResizeObserver(fitCard).observe($('#cam')); addEventListener('resize', fitCard); fitCard();


// ---------- 玻璃罩 ----------
function toggleJar(id) {
  if (M.jars.has(id)) { M.setJar(id, false); toast('Dome removed – it will keep ageing from tomorrow'); }
  else if (M.jars.size >= JAR_MAX) { toast(`There are only ${JAR_MAX} glass domes – remove one from another piece first`); return; }
  else { M.setJar(id, true); toast('Covered: from now on the weather can no longer reach it'); }
  W.jars = [...M.jars]; saveWeathering(); renderAge(id); renderList(); updateJarCount();
}
function updateJarCount() { const el = $('#wxJar'); if (el) el.textContent = ''; }
// (J no longer puts a glass dome on a piece: the dome has been taken out of the project)
updateJarCount();

// ---------- 导出 ----------
async function doExport(id, fmt) {
  const it = collection.find((i) => i.id === id) || { name: 'Glasshouse' }; toast(fmt === 'scene' ? 'Scanning the whole Brion site…' : 'Exporting…'); await new Promise((r) => setTimeout(r, 40));
  let buf; try { buf = fmt === 'ply' ? M.exportPLYBinary(id) : fmt === 'scene' ? M.exportScenePLY() : await M.exportExhibit(id, fmt); } catch (err) { console.warn(err); toast('Export failed'); return; }
  const day = new Date().toISOString().slice(0, 10);
  if (fmt === 'scene') fmt = 'ply';
  const name = id === 'SCENE' ? `Brion_scan_${new Date().toISOString().slice(0, 10)}.ply` : `${id}_${it.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-')}_${day}.${fmt}`;
  let saved = false;
  if (hasServer) { try { const r = await fetch(`api/export?name=${encodeURIComponent(name)}`, { method: 'POST', body: buf }); saved = r.ok; } catch {} }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: fmt === 'glb' ? 'model/gltf-binary' : fmt === 'ply' ? 'text/plain' : 'model/stl' })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  toast(saved ? `Exported to the exports folder: ${name}` : `Exported: ${name}`);
}

$('#bScanExp').onclick = () => (mcp.ready ? sendToBlender('SCENE') : doExport('SCENE', 'scene'));

// ---------- Blender via MCP: the interface drives Blender directly (blender-mcp → execute_blender_code) ----------
const mcp = { ready: false };
async function pollBlender() {
  const b = $('#bScanExp'); if (!b) return; /* the Blender button is gone from the interface */ if (!hasServer) { b.dataset.mcp = 'none'; return; }
  try { const r = await fetch('api/blender/status'); if (!r.ok) throw 0; const j = await r.json(); mcp.ready = j.installed && j.connected; b.dataset.mcp = !j.installed ? 'none' : j.connected ? 'on' : 'off';
    b.title = mcp.ready ? 'Blender is connected through MCP — sends the whole Brion site point cloud' : j.installed ? 'Blender MCP: open Blender and start the MCP add-on (port ' + j.port + '). Until then this downloads a .ply' : 'blender-mcp is not installed — this downloads a .ply';
  } catch { b.dataset.mcp = 'old'; b.title = 'Restart the server (start.command) to enable Blender MCP'; }
}
setInterval(pollBlender, 4000); pollBlender();
const slug = (n) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-');
async function upload(name, buf) { const r = await fetch(`api/export?name=${encodeURIComponent(name)}`, { method: 'POST', body: buf }); if (!r.ok) throw new Error('could not save ' + name); }
async function sendToBlender(id) {
  if (!hasServer) { toast('Start the local server (start.command) to talk to Blender'); return; }
  const day = new Date().toISOString().slice(0, 10);
  try {
    toast(id === 'SCENE' ? 'Scanning the whole Brion site for Blender…' : 'Sending to Blender…'); await new Promise((r) => setTimeout(r, 40));
    let body;
    if (id === 'SCENE') { const name = `Brion_scan_${day}.ply`; await upload(name, M.exportScenePLY()); body = { kind: 'scene', ply: name }; }
    else {
      const it = byId.get(id); const base = `${id}_${slug(it.name)}_${day}`; const st = M.stateOf(id); const t = W.totals[id] || {};
      await upload(base + '_scan.ply', M.exportScanPLY(id)); await upload(base + '.glb', await M.exportExhibit(id, 'glb'));
      body = { kind: 'piece', id, ply: base + '_scan.ply', glb: base + '.glb', meta: { name: it.name, designer: it.designer, year: it.year, hall: it.hall, days: t.days || 0, rain: Math.round(t.rainMM || 0), aging: Object.fromEntries(AGING_KEYS.map((k) => [k, Math.round((st[k] || 0) * 100)])) } };
    }
    const r = await fetch('api/blender', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    if (r.status === 404) { toast('Restart the server (start.command) to enable Blender MCP — the files are saved in exports/'); return; }
    const j = await r.json();
    if (!j.ok) { toast('Blender: ' + j.error); return; }
    toast(id === 'SCENE' ? 'The garden point cloud is now in Blender' : `${byId.get(id).name} is now in Blender — weathered solid, scan and ageing bars`);
  } catch (e) { toast('Could not reach Blender: ' + (e.message || e)); }
}

// ---------- 使用说明 ----------
function showHelp(on) { $('#help').hidden = !on; try { localStorage.setItem('gh-help-seen', '1'); } catch (e) { /* 存储不可用时忽略 */ } }
$('#bHelp').onclick = () => showHelp($('#help').hidden);
$('#helpClose').onclick = () => showHelp(false);
$('#help').addEventListener('click', (e) => { if (e.target.id === 'help') showHelp(false); });
document.querySelectorAll('#help .htabs button[data-l]').forEach((b) => (b.onclick = () => {
  document.querySelectorAll('#help .htabs button[data-l]').forEach((x) => x.classList.toggle('on', x === b));
  document.querySelectorAll('#help .hlang').forEach((x) => (x.hidden = x.dataset.l !== b.dataset.l));
}));
addEventListener('keydown', (e) => { if (e.target.tagName === 'INPUT') return; if (e.key === '?') showHelp($('#help').hidden); else if (e.key === 'Escape' && !$('#help').hidden) showHelp(false); });
try { if (!localStorage.getItem('gh-help-seen')) showHelp(true); } catch (e) { /* 忽略 */ }

// 点击按钮后取消焦点：避免按空格放置展品时又触发了刚点过的按钮（如 Scan view / Music）
document.addEventListener('click', (e) => { const b = e.target.closest?.('button'); if (b) b.blur(); });
// 切换窗口时松开所有按键：避免 Q/E/WASD 卡住、镜头一直移动
addEventListener('blur', () => { for (const k in M.keys) M.keys[k] = false; });

// ---------- Furniture diaries: each piece writes about the London weather it has lived through ----------
const diary = { id: null, lang: 'en', model: null };
function factsFor(id) {
  const it = byId.get(id); const sc = archive.items?.[id];
  return buildFacts({ item: it, exposure: M.exposureOf(id), log: W.log || [], start: W.repairedOn?.[id] || START, state: M.stateOf(id), mood: W.moodBy?.[id] || null, jar: M.jars.has(id), moved: !!M.layout[id],
    scan: sc ? new Date(sc.last).toLocaleDateString(diary.lang === 'zh' ? 'zh-CN' : 'en-GB', { day: 'numeric', month: 'long' }) : null, hallTitle: HALLS[it.hall].title });
}
function showEntries(entries, by) {
  $('#dyBody').innerHTML = entries.map((e) => `<article><h4>${esc(e.date)}</h4><p>${esc(e.text)}</p></article>`).join('');
  $('#dyBy').textContent = by;
}
function openDiary(id) {
  diary.id = id; const it = byId.get(id);
  $('#dyName').textContent = it.name; $('#dyMeta').textContent = `${it.id} · ${it.designer} · ${it.year} · Bay ${it.hall}`;
  $('#diary').hidden = false; document.querySelectorAll('#dyLang button').forEach((b) => b.classList.toggle('on', b.dataset.l === diary.lang));
  showEntries(writeDiary(factsFor(id), diary.lang), diary.lang === 'zh' ? '由温室根据真实天气数据写成' : 'Written by the garden from the real weather data');
  findOllama();
}
// a local model in Ollama can rewrite the diary in its own words (only from the same facts)
async function findOllama() {
  const b = $('#dyAI');
  try {
    const ctl = new AbortController(); setTimeout(() => ctl.abort(), 900);
    const j = await (await fetch('http://localhost:11434/api/tags', { signal: ctl.signal })).json();
    const names = (j.models || []).map((m) => m.name); if (!names.length) throw new Error('no models');
    diary.model = names.find((n) => /qwen3|qwen2\.5|llama3|gemma|mistral|phi/i.test(n)) || names[0];
    b.hidden = false; b.disabled = false; b.textContent = `✦ Rewrite with local AI (${diary.model})`; b.title = 'Ollama is running on this computer';
  } catch { diary.model = null; b.hidden = false; b.disabled = true; b.textContent = '✦ Local AI: start Ollama to enable'; b.title = 'Open the Ollama app and pull a model (e.g. ollama pull qwen3:4b)'; }
}
async function aiDiary() {
  if (!diary.model || !diary.id) return; const b = $('#dyAI'); b.disabled = true; b.textContent = '✦ Writing…';
  const f = factsFor(diary.id); let text = '';
  $('#dyBody').innerHTML = '<article><p class="typing"></p></article>'; const out = $('#dyBody .typing');
  try {
    const r = await fetch('http://localhost:11434/api/generate', { method: 'POST', body: JSON.stringify({ model: diary.model, prompt: diaryPrompt(f, diary.lang), stream: true, think: false, options: { temperature: 0.8 } }) });
    const rd = r.body.getReader(); const dec = new TextDecoder(); let buf = '';
    for (;;) { const { done, value } = await rd.read(); if (done) break; buf += dec.decode(value, { stream: true }); let i;
      while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (!line.trim()) continue; const j = JSON.parse(line); text += j.response || ''; out.textContent = text.replace(/<think>[\s\S]*?(<\/think>|$)/g, '').trim(); } }
    const clean = text.replace(/<think>[\s\S]*?<\/think>/g, '').trim();
    const entries = clean.split(/\n\s*\n/).map((blk) => { const lines = blk.trim().split('\n'); return { date: lines[0].replace(/^[#*\s]+|[*:\s]+$/g, ''), text: lines.slice(1).join(' ').trim() }; }).filter((e) => e.date && e.text);
    if (entries.length) showEntries(entries, `${diary.lang === 'zh' ? '由本地 AI 改写' : 'Rewritten by a local AI'} · Ollama · ${diary.model}`); else $('#dyBy').textContent = `Ollama · ${diary.model}`;
  } catch (e) { toast('Local AI failed: ' + (e.message || e)); showEntries(writeDiary(f, diary.lang), 'Written by the garden from the real weather data'); }
  b.disabled = false; b.textContent = `✦ Rewrite with local AI (${diary.model})`;
}
$('#dyAI').onclick = aiDiary;
$('#dyClose').onclick = () => { $('#diary').hidden = true; };
$('#dyLang').onclick = (e) => { const l = e.target.closest('button')?.dataset.l; if (!l || !diary.id) return; diary.lang = l; openDiary(diary.id); };
$('#dyCopy').onclick = () => { const it = byId.get(diary.id); const txt = `${it.name} — ${it.designer}, ${it.year}\n\n` + [...document.querySelectorAll('#dyBody article')].map((a) => a.innerText).join('\n\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/plain' })); a.download = `${it.id}_diary_${diary.lang}.txt`; document.body.appendChild(a); a.click(); a.remove(); };
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#diary').hidden) $('#diary').hidden = true; });

// ---------- Semantic search: CLIP compares your words with every piece's catalogue text AND an image of its 3D model ----------
let clipReady = false;
async function clipStatus() {
  const st = $('#sqState'); if (!hasServer) { st.textContent = 'Keyword search'; return; }
  try {
    const r = await fetch('api/clip/status'); if (!r.ok) throw 0; const s = await r.json(); clipReady = s.phase === 'ready';
    st.textContent = clipReady ? `CLIP · ${s.img}/${s.total} images + ${s.text} texts · ${String(s.device).toUpperCase()}` : s.phase === 'error' ? 'CLIP unavailable — keyword search' : 'Loading CLIP…';
    if (s.phase === 'error') st.title = s.error || '';
    if (clipReady && s.missing_img.length && !clipStatus.busy) indexThumbs(s.missing_img);
    if (s.phase === 'loading') setTimeout(clipStatus, 3000);
  } catch { st.textContent = 'Keyword search · restart the server for CLIP'; }
}
// first run: render each piece's 3D model to an image and let CLIP embed it (cached on disk afterwards)
async function indexThumbs(ids) {
  clipStatus.busy = true; let batch = [], n = 0;
  const flush = async () => { if (!batch.length) return; const b = batch; batch = []; await fetch('api/clip/thumbs', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ items: b }) }).catch(() => {}); };
  for (const id of ids) { const it = byId.get(id); if (!it) continue; const url = await new Promise((res) => requestThumb(it, res)); n++; if (url) batch.push({ id, png: url }); if (batch.length >= 12) { await flush(); $('#sqState').textContent = `CLIP is looking at the collection… ${n}/${ids.length}`; } }
  await flush(); clipStatus.busy = false; clipStatus();
}
const AGE_WORDS = { moss: /moss|mossy|green|苔/i, fungus: /fung|mushroom|菌|蘑菇/i, rust: /rust|corrod|锈/i, mould: /mou?ld|霉/i, fade: /fade|bleach|sun.?bleach|褪/i, crack: /crack|裂/i, yellow: /yellow|发黄/i };
let sqT = 0;
$('#sq').oninput = (e) => { clearTimeout(sqT); sqT = setTimeout(() => runSearch(e.target.value.trim()), 280); };
$('#sq').onkeydown = (e) => { if (e.key === 'Enter') { const li = $('#list li[data-id]'); if (li) li.click(); } e.stopPropagation(); };
$('#sq').onkeyup = (e) => e.stopPropagation();
async function runSearch(q) {
  if (!q) { state.rank = null; renderList(); return; }
  let rows = [], how = 'keyword';
  if (clipReady) { try { const j = await (await fetch('api/clip/search?q=' + encodeURIComponent(q))).json(); rows = j.results || []; if (rows.length) how = 'clip'; } catch {} }
  if (!rows.length) { const t = q.toLowerCase(); rows = collection.filter((i) => `${i.name} ${i.designer} ${i.year} ${i.id} ${i.material_en} ${CAT_EN[i.category]} ${i.highlight_en}`.toLowerCase().includes(t)).slice(0, 24).map((i) => ({ id: i.id, score: 1 })); }
  // weathering words also look at what each piece is like *now*: "mossy" finds the pieces London has actually made mossy
  const ageK = Object.keys(AGE_WORDS).filter((k) => AGE_WORDS[k].test(q));
  if (ageK.length) rows.forEach((r) => { const st = M.stateOf(r.id); r.age = Math.max(...ageK.map((k) => st[k] || 0)); r.score += r.age * 2.0; });
  rows.sort((a, b) => b.score - a.score); rows = rows.slice(0, 40);
  state.query = q; state.rank = rows.map((r) => ({ id: r.id, why: (how === 'clip' ? `CLIP · image ${r.img == null ? '–' : r.img.toFixed(2)} · text ${r.txt.toFixed(2)}` : 'keyword') + (r.age != null ? ` · ${ageK.join('/')} ${Math.round(r.age * 100)}%` : '') }));
  renderList(); $('#list').scrollTop = 0;
}
$('#sqRes').onclick = (e) => { const li = e.target.closest('li[data-id]'); if (li) M.flyTo(li.dataset.id); };
clipStatus();

// ---------- 点云模式里扫描单件家具 ----------
let hudId = null;
function scanThis(id) {
  const it = collection.find((i) => i.id === id); if (!it) return;
  M.scanPiece(id); hudId = id; moodPin = id;
  $('#scanHud').hidden = false; $('#shName').textContent = `${it.id} · ${it.name}`; $('#shBy').textContent = `${it.designer} · ${it.year}`;
  const st = M.stateOf(id); const worst = AGING_KEYS.map((k) => [AGING_LABEL[k], st[k] || 0]).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([l, v]) => `${l} ${Math.round(v * 100)}%`).join(' · ');
  $('#shInfo').innerHTML = `<div><b>Bay</b> ${it.hall} · ${CAT_EN[it.category]}</div><div><b>Origin</b> ${esc(it.origin || '—')}</div><div><b>Material</b> ${esc(it.material_en || '')}</div><div><b>Ageing</b> ${worst}</div><p>${esc(it.highlight_en || '')}</p>${exp.level.targets.includes(id) && !exp.state.done[id] && exp.active ? '<div class="tgt">◎ Expedition target</div>' : ''}`;
  $('#shState').textContent = 'SCANNING'; $('#shBar i').style.width = '0%'; $('#shPts').textContent = '0 points'; $('#shActs').hidden = true; $('#shOnly').hidden = M.scanOn; $('#shOnly').textContent = 'Points only';
}
M.onScanProgress = (id, k, n) => { if (id !== hudId) return; $('#shBar i').style.width = `${Math.round(k * 100)}%`; $('#shPts').textContent = `${n.toLocaleString()} points · ${Math.round(k * 100)}%`; };
M.onScanDone = (id, n) => { const rec = recordScan(id, n); if (exp.active) { const msg = exp.scanned(id); if (msg) { toast(msg); renderQuest(); } }
  if (id !== hudId) return; $('#shBar i').style.width = '100%'; $('#shState').textContent = 'SCAN COMPLETE'; $('#shPts').textContent = `${n.toLocaleString()} points captured${rec ? ` · ${rec.isNew ? 'new card' : 'card updated'} in the Scan Archive (${rec.k}/${collection.length})` : ''}`; $('#shActs').hidden = false; };
$('#shBlender').onclick = () => { if (hudId) sendToBlender(hudId); };
$('#shExport').onclick = async () => {
  const id = hudId; if (!id) return; const it = collection.find((i) => i.id === id);
  const buf = M.exportScanPLY(id); const name = `${id}_${it.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-')}_scan_${new Date().toISOString().slice(0, 10)}.ply`;
  let saved = false; if (hasServer) { try { const r = await fetch(`api/export?name=${encodeURIComponent(name)}`, { method: 'POST', body: buf }); saved = r.ok; } catch {} }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/octet-stream' })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  toast(saved ? `Scan saved to the exports folder: ${name}` : `Scan exported: ${name}`);
};
$('#shRescan').onclick = () => { if (hudId) scanThis(hudId); };
$('#shClose').onclick = () => { const id = hudId; $('#scanHud').hidden = true; hudId = null; if (id && !M.scanOn) M.dropScan(id); }; // 实体模式下关闭面板 = 收起扫描点
M.onScanDropped = (id) => { if (id === hudId) { $('#scanHud').hidden = true; hudId = null; } };
$('#shOnly').onclick = () => { const ex = hudId && M.exhibits.get(hudId); if (!ex) return; ex.userData.scanOnly = !ex.userData.scanOnly; $('#shOnly').textContent = ex.userData.scanOnly ? 'Show solid' : 'Points only'; };
$('#bScanOne').onclick = () => { const id = M.selected?.userData.item.id; if (id) scanThis(id); };
addEventListener('keydown', (e) => { if (SCAN_UI && e.target.tagName !== 'INPUT' && e.key.toLowerCase() === 'c' && M.selected && !M.held) scanThis(M.selected.userData.item.id); });

// ---------- Scan Archive：每扫完一件，留下一张档案卡 ----------
const AKEY = 'museum-scan-archive';
let archive = { version: 1, items: {} };
try { const r = hasServer ? await fetch('api/scans') : null; const j = r && r.ok ? await r.json() : JSON.parse(localStorage.getItem(AKEY) || '{}'); if (j && j.items) archive = j; else { const l = JSON.parse(localStorage.getItem(AKEY) || '{}'); if (l && l.items) archive = l; } } catch {}
let archSort = 'new';
function saveArchive() {
  if (hasServer) fetch('api/scans', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(archive) }).catch(() => {});
  try { localStorage.setItem(AKEY, JSON.stringify(archive)); } catch {}
}
// 用扫描得到的点画一张“点云证件照”
function pointThumb(id) {
  const s = M.scans?.get(id); if (!s) return '';
  const g = s.pts.geometry, p = g.attributes.position, c = g.attributes.aColor, n = p.count; if (!n) return '';
  const W0 = 160, cv = document.createElement('canvas'); cv.width = cv.height = W0; const x = cv.getContext('2d');
  x.fillStyle = '#05070b'; x.fillRect(0, 0, W0, W0);
  const ya = 0.62, pa = 0.38, cy = Math.cos(ya), sy = Math.sin(ya), cp = Math.cos(pa), sp = Math.sin(pa);
  const step = Math.max(1, Math.floor(n / 14000)); const P = [];
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (let i = 0; i < n; i += step) {
    const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i);
    const rx = X * cy - Z * sy, rz = X * sy + Z * cy; const ry = Y * cp - rz * sp, d = Y * sp + rz * cp;
    P.push([rx, -ry, d, i]); x0 = Math.min(x0, rx); x1 = Math.max(x1, rx); y0 = Math.min(y0, -ry); y1 = Math.max(y1, -ry);
  }
  const sc = (W0 - 22) / Math.max(x1 - x0, y1 - y0, 1e-3), ox = (W0 - (x1 - x0) * sc) / 2, oy = (W0 - (y1 - y0) * sc) / 2;
  P.sort((a, b) => a[2] - b[2]); x.globalCompositeOperation = 'lighter';
  const sr = (v) => Math.round(255 * Math.min(1, Math.pow(Math.max(0, v), 1 / 2.2)));
  for (const [rx, ry, , i] of P) { x.fillStyle = c ? `rgba(${sr(c.getX(i))},${sr(c.getY(i))},${sr(c.getZ(i))},0.75)` : 'rgba(127,233,255,.7)'; x.fillRect(ox + (rx - x0) * sc, oy + (ry - y0) * sc, 1.3, 1.3); }
  return cv.toDataURL('image/jpeg', 0.72);
}
function recordScan(id, n) {
  const it = collection.find((i) => i.id === id); if (!it) return;
  const now = new Date().toISOString(); const old = archive.items[id]; const st = M.stateOf(id); const t = W.totals[id];
  archive.items[id] = {
    id, first: old?.first || now, last: now, count: (old?.count || 0) + 1, points: n,
    days: t?.days || 0, rain: Math.round(t?.rainMM || 0), sun: Math.round(t?.sunH || 0), frost: Math.round(t?.frostH || 0),
    aging: Object.fromEntries(AGING_KEYS.map((k) => [k, Math.round((st[k] || 0) * 100)])),
    thumb: pointThumb(id) || old?.thumb || '',
  };
  saveArchive(); updateArchBtn();
  const k = Object.keys(archive.items).length;
  toast(old ? `Scan Archive updated · ${it.name} (scan ×${archive.items[id].count})` : `New card in the Scan Archive · ${k} / ${collection.length}`);
  if (!$('#archive').hidden) renderArchive();
  return { k, isNew: !old };
}
function updateArchBtn() { $('#archN').textContent = Object.keys(archive.items).length; }
const fmtDate = (s) => new Date(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const worstOf = (a) => AGING_KEYS.map((k) => [k, a?.[k] || 0]).sort((x, y) => y[1] - x[1]);
function renderArchive() {
  const rows = Object.values(archive.items).filter((r) => byId.has(r.id));
  const sorters = { new: (a, b) => b.last.localeCompare(a.last), id: (a, b) => a.id.localeCompare(b.id), age: (a, b) => worstOf(b.aging)[0][1] - worstOf(a.aging)[0][1], pts: (a, b) => b.points - a.points };
  rows.sort(sorters[archSort]);
  const total = rows.reduce((s, r) => s + r.points, 0);
  const bays = Object.keys(HALLS).map((h) => { const all = collection.filter((i) => i.hall === h).length; const got = rows.filter((r) => byId.get(r.id).hall === h).length; return `<div class="bay"><span>Bay ${h}</span><i><b style="width:${all ? (got / all) * 100 : 0}%"></b></i><em>${got}/${all}</em></div>`; }).join('');
  $('#arStats').innerHTML = `<div class="big"><b>${rows.length}</b> / ${collection.length} pieces scanned · ${total.toLocaleString()} points</div><div class="bays">${bays}</div>`;
  $('#arGrid').innerHTML = rows.length ? rows.map((r) => {
    const it = byId.get(r.id); const w = worstOf(r.aging).filter(([, v]) => v > 0).slice(0, 2);
    return `<article class="ac" data-id="${r.id}">
      <div class="th">${r.thumb ? `<img src="${r.thumb}" alt="">` : ''}<span class="no">${esc(r.id)}</span>${r.count > 1 ? `<span class="ct">×${r.count}</span>` : ''}</div>
      <div class="nm">${esc(it.name)}</div><div class="by">${esc(it.designer)} · ${esc(it.year)}</div>
      <dl><dt>Bay</dt><dd>${it.hall} · ${CAT_EN[it.category] || ''}</dd><dt>Points</dt><dd>${r.points.toLocaleString()}</dd><dt>Scanned</dt><dd>${fmtDate(r.last)}${r.count > 1 ? ` <small>(first ${fmtDate(r.first)})</small>` : ''}</dd>
      <dt>Weather</dt><dd>${r.days ? `${r.days} days · ${r.rain} mm rain · ${r.sun} h sun` : 'not yet weathered'}</dd>
      <dt>Ageing</dt><dd>${w.length ? w.map(([k, v]) => `<span class="ag" style="--c:${BARC[k]}">${AGING_LABEL[k]} ${v}%</span>`).join(' ') : 'as new'}</dd></dl>
      <div class="acts"><button data-a="go">Locate</button><button data-a="del">Remove</button></div>
    </article>`; }).join('') : '<div class="empty">No scans yet. Open <b>Scan view</b>, click a piece of furniture and let the laser pass over it — every finished scan is filed here as a card.</div>';
}
async function savePly(id) {
  const it = byId.get(id); const buf = M.exportScanPLY(id);
  const name = `${id}_${it.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-')}_scan_${new Date().toISOString().slice(0, 10)}.ply`;
  let saved = false; if (hasServer) { try { const r = await fetch(`api/export?name=${encodeURIComponent(name)}`, { method: 'POST', body: buf }); saved = r.ok; } catch {} }
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([buf], { type: 'application/octet-stream' })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  toast(saved ? `Scan saved to the exports folder: ${name}` : `Scan exported: ${name}`);
}
function showArchive(on) { if (!SCAN_UI) on = false; $('#archive').hidden = !on; $('#bArch').classList.toggle('on', on); if (on) renderArchive(); }
$('#bArch').onclick = () => showArchive($('#archive').hidden);
$('#arClose').onclick = () => showArchive(false);
$('#arSort').onchange = (e) => { archSort = e.target.value; renderArchive(); };
$('#arGrid').onclick = (e) => {
  const b = e.target.closest('button'); const card = e.target.closest('.ac'); if (!b || !card) return; const id = card.dataset.id;
  if (b.dataset.a === 'go') { showArchive(false); M.flyTo(id); }
  else if (b.dataset.a === 'ply') savePly(id);
  else if (b.dataset.a === 'bl') sendToBlender(id);
  else if (b.dataset.a === 'del') { if (!b.dataset.armed) { b.dataset.armed = 1; b.textContent = 'Sure?'; setTimeout(() => { if (b.isConnected) { delete b.dataset.armed; b.textContent = 'Remove'; } }, 2500); return; } delete archive.items[id]; saveArchive(); updateArchBtn(); renderArchive(); toast('Card removed from the archive'); }
};
$('#arCsv').onclick = () => {
  const head = ['id', 'name', 'designer', 'year', 'bay', 'points', 'first_scan', 'last_scan', 'scans', 'weather_days', 'rain_mm', 'sun_h', 'frost_h', ...AGING_KEYS];
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = [head.join(',')].concat(Object.values(archive.items).filter((r) => byId.has(r.id)).sort((a, b) => a.id.localeCompare(b.id)).map((r) => { const it = byId.get(r.id); return [r.id, it.name, it.designer, it.year, it.hall, r.points, r.first, r.last, r.count, r.days, r.rain, r.sun, r.frost, ...AGING_KEYS.map((k) => r.aging?.[k] ?? 0)].map(q).join(','); }));
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' })); a.download = `Scan_Archive_${new Date().toISOString().slice(0, 10)}.csv`; document.body.appendChild(a); a.click(); a.remove();
};
addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#archive').hidden) showArchive(false); });
updateArchBtn();

// ---------- 温室里的人：点击对话 ----------
const people = new People(M); window.__people = people;
const exp = new Expedition(M, collection);
function canIntroduce(n) {
  if (window.__talkAll) return true; // the recording rig lets you talk to everyone, before the gate opens
  if (n.sp.id !== 'ada' && n.sp.id !== 'henrik') return true;
  return M.gate?.open === 1;
}
function pickIntroducedPerson(raycaster) {
  const n = people.pick(raycaster);
  return n && canIntroduce(n) ? n : null;
}
const tagBox = document.createElement('div'); tagBox.id = 'npcTags'; document.body.appendChild(tagBox);
for (const n of people.list) { const d = document.createElement('div'); d.className = 'npcTag'; d.style.display = 'none'; d.innerHTML = `<b>${n.sp.name}</b><span>${n.sp.role}</span>`; d.style.setProperty('--c', n.sp.colour); d.onclick = () => openTalk(n); tagBox.appendChild(d); n.tag = d; }
const ctx = {
  near(n = people.talking) { if (!n) return null; let best = null, bd = 1e9; for (const ex of M.exhibits.values()) { const d = ex.position.distanceTo(n.root.position); if (d < bd) { bd = d; best = ex; } } if (!best || bd > 7) return null; const it = best.userData.item; const st = M.stateOf(it.id); const worst = AGING_KEYS.map((k) => ({ k, v: st[k] || 0, label: AGING_LABEL[k] })).sort((a, b) => b.v - a.v)[0]; return { name: it.name, designer: it.designer, year: it.year, moss: st.moss || 0, worst }; },
  get jars() { return M.jars.size; },
  weatherLine(who) {
    if (!weather) return 'The weather station is still waking up.';
    const c = weather.current; const t = Math.round(c.temp); const k = c.kind;
    const wet = /rain|thunder|snow/.test(k), sunny = k === 'clear' || k === 'cloudy';
    const L = {
      ada: `It's ${t}° and ${KIND_LABEL[k].toLowerCase()} in London right now. The garden will remember today in every piece.`,
      tom: wet ? `${t}° and ${KIND_LABEL[k].toLowerCase()} — the leaks will be busy. More moss by tomorrow, mark my words.` : sunny ? `${t}° and bright. Good for the palms, bad for the varnish — the sunny side fades first.` : `${t}°, grey and damp. Perfect moss weather.`,
      walter: t < 8 ? `${t}°… my knees know it. So do the leather seats — they crack in the cold.` : `${t}° today. Not bad for London.`,
      sam: c.isDay ? `${KIND_LABEL[k]} light today. Soft shadows — I'll shoot the Dessau bay.` : 'It\'s dark out. The string lights make everything look like a stage set.',
    };
    return L[who] || L.ada;
  },
};
let typing = null;
function say(n) {
  const line = n.sp.lines[n.line % n.sp.lines.length]; let txt = ''; try { txt = line(ctx); } catch (e) { txt = '…'; }
  $('#talkName').textContent = n.sp.name; $('#talkRole').textContent = n.sp.role; $('#talk').style.setProperty('--c', n.sp.colour);
  $('#talkNext').textContent = (n.line + 1) % n.sp.lines.length === 0 ? 'Start over ↺' : 'Next ▸';
  clearInterval(typing); const el = $('#talkText'); el.textContent = ''; let i = 0; el.dataset.full = txt;
  typing = setInterval(() => { i += 2; el.textContent = txt.slice(0, i); if (i >= txt.length) clearInterval(typing); }, 22);
}
function openTalk(n) {
  if (!canIntroduce(n)) return;
  const first = people.talking !== n; people.talking = n; $('#talk').hidden = false;
  const tgt = exp.active && exp.current();
  $('#talkAsk').hidden = !tgt;
  if (M.scanOn && tgt) askWay(n); else say(n);
  if (first) people.nod(n);
}
function askWay(n) { const txt = exp.directions(n); if (!txt) { say(n); return; } $('#talkName').textContent = n.sp.name; $('#talkRole').textContent = n.sp.role; $('#talk').style.setProperty('--c', n.sp.colour); clearInterval(typing); const el = $('#talkText'); el.dataset.full = txt; let i = 0; el.textContent = ''; typing = setInterval(() => { i += 2; el.textContent = txt.slice(0, i); if (i >= txt.length) clearInterval(typing); }, 22); renderQuest(); }
function closeTalk() { clearInterval(typing); people.talking = null; $('#talk').hidden = true; }
function talkTo(x, y) { const rc = new THREE.Raycaster(); rc.setFromCamera(M.ndc(x, y), M.camera); const n = pickIntroducedPerson(rc); if (!n) return false; if (n.root.position.distanceTo(M.camera.position) > 14) { toast(`${n.sp.name} is too far away — walk closer.`); return true; } openTalk(n); return true; }
$('#talkNext').onclick = () => { const n = people.talking; if (!n) return; const el = $('#talkText'); if (el.textContent.length < (el.dataset.full || '').length) { clearInterval(typing); el.textContent = el.dataset.full; return; } n.line++; say(n); };
$('#talkBye').onclick = closeTalk;
$('#talkAsk').onclick = () => { if (people.talking) askWay(people.talking); };
addEventListener('keydown', (e) => { if (e.key === 'Escape' && people.talking) closeTalk(); });
const _v = new THREE.Vector3();
M.onTick = (dt) => {
  updateGateUI();
  const hide = PSH_scan() > 0.5; people.update(dt, M.camera.position, hide);
  const g = exp.update(dt, M.scanOn); updateCompass(g);
  if (people.talking && people.talking.root.position.distanceTo(M.camera.position) > 16) closeTalk();
  const r = M.renderer.domElement.getBoundingClientRect();
  for (const n of people.list) {
    const d = n.root.position.distanceTo(M.camera.position); _v.copy(n.root.position); _v.y += 2.05 * (n.sp.scale || 1) + (n.balloon ? 0.55 : 0); _v.project(M.camera);
    const show = canIntroduce(n) && !n.missing && !M.overview && d < (hide ? 30 : 18) && _v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1;
    n.tag.style.display = show ? 'block' : 'none';
    if (show) { n.tag.style.transform = `translate(${(_v.x + 1) / 2 * r.width + r.left}px, ${(1 - _v.y) / 2 * r.height + r.top}px) translate(-50%, -100%) scale(${Math.max(0.7, 1.15 - d / 20)})`; n.tag.classList.toggle('on', people.talking === n); }
  }
};
function PSH_scan() { return M.scanT || 0; }

// ---------- Scan Expedition (levels inside scan view) ----------
function renderQuest() {
  const q = $('#quest'); if (!M.scanOn) { q.hidden = true; return; } q.hidden = false;
  if (!exp.active) { q.innerHTML = `<div class="qk">SCAN EXPEDITION</div><h3>Explore the garden as a point cloud</h3><p>Five levels, one per bay. In each, find and laser-scan three pieces. Lost? Click a glowing visitor and ask the way.</p><div class="qa"><button id="qStart" class="primary">${exp.state.level || Object.keys(exp.state.done).length ? 'Continue expedition' : 'Start expedition'}</button></div>`; $('#qStart').onclick = () => { exp.active = true; renderQuest(); toast(`Level ${exp.state.level + 1}: Bay ${exp.level.bay} · ${exp.level.title}. Click a person to ask the way.`); }; return; }
  if (exp.state.finished) { q.innerHTML = `<div class="qk">SCAN EXPEDITION · COMPLETE</div><h3>All five bays scanned</h3><p>You found and scanned all 15 pieces.</p><div class="qa"><button id="qReset">Play again</button><button id="qHide">Close</button></div>`; $('#qReset').onclick = () => { exp.reset(); renderQuest(); }; $('#qHide').onclick = () => { exp.active = false; renderQuest(); }; return; }
  const lv = exp.level, cur = exp.current();
  const rows = lv.targets.map((id) => { const it = exp.item(id); const done = exp.state.done[id]; const known = exp.state.revealed[id]; return `<li class="${done ? 'done' : id === cur ? 'cur' : ''}"><i>${done ? '✓' : id === cur ? '◎' : '○'}</i><span>${esc(it.name)}<small>${done ? 'scanned' : known ? 'location known — follow the arrows' : 'location unknown'}</small></span></li>`; }).join('');
  const hint = cur && !exp.state.revealed[cur] ? '💬 Click a glowing visitor and ask where it is.' : cur ? '➜ Follow the cyan arrows, then click the piece to scan it.' : '';
  q.innerHTML = `<div class="qk">LEVEL ${exp.state.level + 1} / ${LEVELS.length} · BAY ${lv.bay}</div><h3>${lv.title}</h3><p>${lv.intro}</p><ol>${rows}</ol><div class="qh">${hint}</div><div class="qa"><button id="qGuide">${exp.showGuide ? 'Hide arrows' : 'Show arrows'}</button><button id="qWhere">Where am I?</button><button id="qQuit">Pause</button></div>`;
  $('#qGuide').onclick = () => { exp.showGuide = !exp.showGuide; renderQuest(); };
  $('#qWhere').onclick = () => { const h = M.hallAt(M.camera.position.z); toast(`You are in Bay ${h} · ${HALLS[h]?.title || ''}. ${cur ? `Your target is in Bay ${exp.item(cur).hall}.` : ''}`); };
  $('#qQuit').onclick = () => { exp.active = false; renderQuest(); };
}
// compass at the screen edge pointing to the target when it is off-screen
function updateCompass(g) {
  const el = $('#qArrow'); if (!g || !M.scanOn) { el.hidden = true; return; }
  const p = g.ex.position.clone(); p.y = 0.8; p.project(M.camera); const r = M.renderer.domElement.getBoundingClientRect();
  let x = p.x, y = p.y; if (p.z > 1) { x = -x; y = -y; }
  const inView = p.z < 1 && Math.abs(x) < 0.92 && Math.abs(y) < 0.88;
  const k = 0.86 / Math.max(Math.abs(x), Math.abs(y), 1e-3); const ex = inView ? x : x * Math.min(1, k), ey = inView ? y : y * Math.min(1, k);
  el.hidden = false; el.classList.toggle('in', inView);
  el.style.transform = `translate(${(ex + 1) / 2 * r.width + r.left}px, ${(1 - ey) / 2 * r.height + r.top - (inView ? 70 : 0)}px) translate(-50%, -50%)`;
  el.querySelector('i').style.transform = inView ? 'rotate(180deg)' : `rotate(${Math.atan2(-ey, ex) * 180 / Math.PI + 90}deg)`;
  el.querySelector('span').textContent = `${Math.round(g.dist)} m`;
}
// hover tooltip on pieces in scan view
addEventListener('pointermove', (e) => {
  const tip = $('#scanTip'); if (!M.scanOn || e.target !== canvas) { tip.hidden = true; return; }
  const id = M.pick(e.clientX, e.clientY); if (!id) { tip.hidden = true; return; } const it = collection.find((i) => i.id === id);
  tip.hidden = false; tip.style.transform = `translate(${e.clientX + 14}px, ${e.clientY + 14}px)`;
  tip.innerHTML = `<b>${esc(it.name)}</b><span>${esc(it.designer)} · ${esc(it.year)} · Bay ${it.hall}</span><em>${exp.active && exp.current() === id ? '◎ target — click to scan' : 'click to scan'}</em>`;
});
setInterval(() => { const want = M.scanOn; if (want !== renderQuest._on) { renderQuest._on = want; renderQuest(); if (!want) { $('#qArrow').hidden = true; $('#scanTip').hidden = true; } } }, 250);

// ---------- one-click clean-up (solid mode) ----------
$('#bClrScan').onclick = () => {
  const ids = [...(M.scans?.keys() || [])]; if (!ids.length) { toast('No scan effects to clear'); return; }
  for (const id of ids) M.dropScan(id);
  $('#scanHud').hidden = true; hudId = null; toast(`Cleared ${ids.length} scan effect${ids.length > 1 ? 's' : ''} · the Scan Archive is kept`);
};
$('#bClrGrow').onclick = (ev) => {
  const btn = ev.currentTarget; if (!btn.dataset.armed) { btn.dataset.armed = 1; const t0 = btn.textContent; btn.textContent = 'Click again to clear'; setTimeout(() => { delete btn.dataset.armed; btn.textContent = t0; }, 2500); return; } delete btn.dataset.armed; btn.textContent = '✕ Clear visitor changes';
  const had = Object.keys(W.hand || {}).length + Object.keys(W.moodBy || {}).length + Object.keys(W.grow || {}).length + Object.keys(W.form || {}).length + Object.keys(W.mem || {}).length + ((W.mood?.rainDays || 0) + (W.mood?.sunDays || 0) > 0 ? 1 : 0);
  if (!had) { toast('No visitor changes to clear'); return; }
  for (const { id } of collection) {
    const base = W.weatherOnly?.[id] || (legacyMood && historicalBaseline(id));
    if (base) { W.state[id] = { ...base.state }; W.totals[id] = { ...base.totals }; }
  }
  legacyMood = false;
  delete W.weatherOnly;
  W.moodBaselineVersion = 1; delete W.moodBy; delete W.mood; delete W.grow; delete W.hand; delete W.form; delete W.wither; delete W.mem; saveWeathering(); M.refreshAllAging(); for (const ex of M.exhibits.values()) if (ex.userData.growthDirty) M.rebuildGrowth(ex);
  if (M.selected) renderAge(M.selected.userData.item.id); if (typeof renderMood === 'function') try { renderMood(); } catch {}
  toast('Cleared every visitor change (hands and faces) · only London’s real weather remains');
};

// ---------- Part 2 · all states of one element: the selected piece fanned out from new to a hundred years, with NOW between (V) ----------
let brion = null;
function openStates(id) {
  if (M.held) { toast('Place the piece first'); return; } const it = byId.get(id); if (!it) return;
  brion = brion || new BrionStage(collection, { toast }); window.__brion = brion; brion.openFor(M, it, M.stateOf(id), M.exposureOf(id));
}
$('#bStates').onclick = () => { const id = M.selected?.userData.item.id; if (id) openStates(id); };
addEventListener('keydown', (e) => { if (e.target.tagName !== 'INPUT' && e.key.toLowerCase() === 'v' && !window.__brion?.active && M.selected) openStates(M.selected.userData.item.id); });
// Part 3 · examples of changed elements: an archive wall of what the weather has done
const changes = new ChangeArchive({ M, collection, byId, HALLS, CAT_EN, AGING_KEYS, AGING_LABEL, BARC, getTotals: () => W.totals, openStates, toast }); window.__changes = changes;
// Weather → change: how London's weather, this spot and its materials became what you see
const trace = new WeatherTrace({ M, byId, BARC, START, getW: () => W, getWeather: () => weather, toast }); window.__trace = trace;
const plaques = new WeatherPlaques({ M, byId, BARC, trace }); window.__plaques = plaques; // small weather plaques that light up beside the pieces you walk up to
// Replay: the whole garden from 1 June to today in under a minute, every piece ageing together under each day's weather
const replay = new Replay({ M, START, getW: () => W, toast }); window.__replay = replay;
// Left hand = the weather (the weather buttons are gone; keys 1–5 and 0 remain for recording)
const hw = new HandWeather({ M, getW: () => W, byId, setWxMode, remember: rememberWeatherOnly, save: saveWeathering, renderAge, toast }); window.__hw = hw; window.__ageScore = ageScore;
{ const st = $('#bTrace') || $('#bStates'); if (st) { const b = document.createElement('button'); b.id = 'bClrOne'; b.textContent = '✕ Clear visitor changes on this piece'; b.title = 'Keep what London’s weather did; remove what hands and faces added'; b.onclick = () => { const id = M.selected?.userData.item.id; if (!id) return; hw.clearPiece(id); toast('Visitor changes removed from this piece · London’s weather kept'); }; st.after(b); } }
// Bottom bar in three groups: see the changes · replay · reset & tools
groupToolbar();
// Photos of the real pieces: beside the selected piece in the garden, and in its card
window.__photosUI = new PiecePhotos({ M, byId });
// The Weather Pavilion: a room of its own, entered from the two circles at the end of the Legacy garden
window.__pav = new WeatherPavilion({ M, byId, toast });
// the main line: opening card, the three chapter steps, and the More drawer for secondary things
import('./mainline.js?v=11').then(({ MainLine }) => { window.__ml = new MainLine({ M, toast, plaques }); });
// English only (no Chrome translation), and THE ARCHIVE: the full-screen search of the 300 pieces
import('./english.js?v=2').then(({ englishOnly }) => englishOnly());
import('./archive.js?v=2').then(({ ArchiveSearch }) => { window.__arc = new ArchiveSearch({ M, byId, items: collection, toast }); });

