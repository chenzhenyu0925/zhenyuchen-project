// Furniture diaries: each piece writes, in the first person, about the London weather it has lived through.
// buildFacts() turns the real data (daily weather log × this piece's exposure × its material) into facts;
// writeDiary() turns the facts into dated entries (EN / 中文). A local Ollama model can rewrite them (see main.js).
import { AGING_KEYS, dayDelta, addDelta, emptyState } from './aging.js';

const MONTH_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const PART = { 椅: ['seat', '座面'], 桌: ['top', '桌面'], 床: ['frame', '床架'], 柜架: ['doors', '柜门'], 门屏: ['panels', '屏板'], 灯: ['shade', '灯罩'], 其他: ['surface', '表面'] };
const AGE_EN = { moss: 'moss', fungus: 'little mushrooms', rust: 'rust', mould: 'mould', fade: 'fading', crack: 'cracks', yellow: 'yellowing' };
const AGE_ZH = { moss: '苔藓', fungus: '小蘑菇', rust: '锈', mould: '霉斑', fade: '褪色', crack: '裂纹', yellow: '发黄' };

function seeded(str) { let h = 11; for (const ch of str) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return () => ((h = (h * 1103515245 + 12345) >>> 0) / 4294967296); }
const pick = (R, arr) => arr[Math.floor(R() * arr.length)];
const dayOf = (iso) => +iso.slice(8, 10);
const inYear = (y) => (/^c\.?\s*/i.test(y) ? 'around ' + y.replace(/^c\.?\s*/i, '') : /s$/.test(y) ? 'in the ' + y : 'in ' + y);
const ord = (n) => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');

export function buildFacts({ item, exposure, log, start, now, state, mood, jar, moved, scan, hallTitle }) {
  const days = log.filter((d) => d.date >= start).sort((a, b) => (a.date < b.date ? -1 : 1));
  let st = emptyState(); const months = []; const firsts = {}; let cur = null;
  for (const d of days) {
    st = addDelta(st, dayDelta({ rainMM: d.rainMM, humid: d.humid, sunH: d.sunH, uvMax: 3.5, frostH: d.frostH, tmax: 14 }, exposure));
    const key = d.date.slice(0, 7);
    if (!cur || cur.key !== key) { cur = { key, year: +key.slice(0, 4), month: +key.slice(5, 7) - 1, rain: 0, reach: 0, sun: 0, frost: 0, days: 0, wettest: null, sunniest: null, firsts: [] }; months.push(cur); }
    cur.rain += d.rainMM; cur.reach += d.rainMM * exposure.wet; cur.sun += d.sunH; cur.frost += d.frostH; cur.days++;
    if (!cur.wettest || d.rainMM > cur.wettest.mm) cur.wettest = { date: d.date, mm: d.rainMM };
    if (!cur.sunniest || d.sunH > cur.sunniest.h) cur.sunniest = { date: d.date, h: d.sunH };
    for (const k of AGING_KEYS) if (!firsts[k] && st[k] > 0.06) { firsts[k] = d.date; cur.firsts.push({ k, date: d.date }); }
  }
  const top = AGING_KEYS.map((k) => [k, state[k] || 0]).sort((a, b) => b[1] - a[1]).filter(([, v]) => v > 0.03).slice(0, 3);
  const place = exposure.leak > 0.3 ? 'leak' : exposure.wet > 0.6 ? 'beds' : exposure.sun > 0.6 ? 'skylight' : exposure.cold > 0.6 ? 'glass' : 'aisle';
  return {
    id: item.id, name: item.name, designer: item.designer, year: item.year, material: item.material_en || '', origin: item.origin || '', highlight: item.highlight_en || '',
    category: item.category, hall: item.hall, hallTitle, start, now, place, exposure,
    months: months.map((m) => ({ ...m, rain: Math.round(m.rain), reach: Math.round(m.reach), sun: Math.round(m.sun), frost: Math.round(m.frost) })),
    totals: { days: days.length, rain: Math.round(days.reduce((s, d) => s + d.rainMM, 0)), reach: Math.round(days.reduce((s, d) => s + d.rainMM * exposure.wet, 0)), sun: Math.round(days.reduce((s, d) => s + d.sunH, 0)) },
    top, mood, jar, moved, scan,
  };
}

const PLACE_EN = { leak: 'right under a broken pane, where the rain gets in', beds: 'beside the planting beds, where the air is always damp', skylight: 'under the skylight, where the sun falls hardest', glass: 'close to the glass, where the cold comes through', aisle: 'in the middle of the aisle, the most sheltered spot in the house' };
const PLACE_ZH = { leak: '正好在一块破玻璃下面，雨会漏进来', beds: '紧挨着种植床，空气总是潮的', skylight: '在天窗下面，太阳最毒', glass: '靠着玻璃，冷气会透进来', aisle: '在过道中间，是整座温室最受保护的地方' };

export function writeDiary(f, lang = 'en') {
  const R = seeded(f.id + lang); const part = (PART[f.category] || PART.其他)[lang === 'zh' ? 1 : 0];
  const E = [];
  if (lang === 'zh') {
    const first = f.months[0];
    E.push({ date: '2026 年 6 月 1 日', text: `今天他们把我搬进了伦敦的玻璃温室，放在 ${f.hall} 展区（${f.hallTitle}），${PLACE_ZH[f.place]}。我是 ${f.name}，${f.designer} 设计于 ${f.year.replace(/s$/, ' 年代').replace(/^c\.?\s*/i, '约 ')}，用的是${f.material || '我自己的材料'}。我生来是为了“永久”和“标准”。${first ? `这个月伦敦下了 ${first.rain} 毫米雨。` : ''}` });
    for (const m of f.months.slice(1, 6)) {
      const parts = [];
      parts.push(pick(R, [`${m.month + 1} 月，伦敦下了 ${m.rain} 毫米雨，落到我身上的大约有 ${m.reach} 毫米。`, `这个月的雨一共 ${m.rain} 毫米，其中约 ${m.reach} 毫米找到了我。`]));
      if (m.wettest && m.wettest.mm > 8) parts.push(`最糟的是 ${dayOf(m.wettest.date)} 号，一天就下了 ${m.wettest.mm.toFixed(0)} 毫米。`);
      parts.push(m.sun > 150 ? `太阳出来了 ${m.sun} 个小时，我的${part}开始发烫。` : m.sun < 60 ? `只有 ${m.sun} 个小时的阳光，整个月都是灰的。` : `阳光 ${m.sun} 小时，不多也不少。`);
      if (m.frost > 0) parts.push(`有 ${m.frost} 个小时在结霜，玻璃上开出了冰花。`);
      for (const x of m.firsts) parts.push(`${dayOf(x.date)} 号，我第一次感觉到${part}上有了${AGE_ZH[x.k]}。`);
      E.push({ date: `2026 年 ${m.month + 1} 月`, text: parts.join('') });
    }
    const now = [];
    now.push(`从六月到今天，一共 ${f.totals.days} 天，伦敦落下 ${f.totals.rain} 毫米雨，其中约 ${f.totals.reach} 毫米落在我身上。`);
    now.push(f.top.length ? `现在的我：${f.top.map(([k, v]) => `${AGE_ZH[k]} ${Math.round(v * 100)}%`).join('，')}。` : '我几乎还是刚来时的样子。');
    if (f.mood && (f.mood.rainDays > 0.5 || f.mood.sunDays > 0.5)) now.push(`有人对着我做了表情——皱眉带来相当于 ${f.mood.rainDays.toFixed(0)} 天的雨，微笑带来 ${f.mood.sunDays.toFixed(0)} 天的太阳。我记得那张脸。`);
    if (f.moved) now.push('有人把我挪了位置，风和雨从此换了方向。');
    if (f.scan) now.push(`${f.scan} 那天，一道激光从我脚下爬到头顶，把我变成了成千上万个发光的点。`);
    now.push(f.jar ? '现在我在一个玻璃罩里。天气进不来了，时间好像也停了。' : pick(R, ['包豪斯说形式应该永恒。伦敦的天气不同意。', '我不再是那件标准的、可以复制的家具了。我是唯一的一件。', '明天还会下雨。我已经不害怕了。']));
    E.push({ date: '今天', text: now.join('') });
    return E;
  }
  const first = f.months[0];
  E.push({ date: '1 June 2026', text: `Today they carried me into the garden in London and set me down in Bay ${f.hall}, ${f.hallTitle}, ${PLACE_EN[f.place]}. I am the ${f.name}, designed by ${f.designer} ${inYear(f.year)}, made of ${(f.material || 'my own materials').toLowerCase()}. I was made to be permanent, standard, the same every time.${first ? ` This month London gave ${first.rain} mm of rain.` : ''}` });
  for (const m of f.months.slice(1, 6)) {
    const parts = [];
    parts.push(pick(R, [`${MONTH_EN[m.month]}: ${m.rain} mm of rain over London, and about ${m.reach} mm of it found its way to me.`, `The rain this month came to ${m.rain} mm. Roughly ${m.reach} mm reached my ${part}.`, `${m.rain} mm fell on the city in ${MONTH_EN[m.month]}; ${m.reach} mm of that was mine.`]));
    if (m.wettest && m.wettest.mm > 8) parts.push(`The worst was the ${ord(dayOf(m.wettest.date))}: ${m.wettest.mm.toFixed(0)} mm in a single day.`);
    parts.push(m.sun > 150 ? `${m.sun} hours of sun — my ${part} grew warm and began to pale.` : m.sun < 60 ? `Only ${m.sun} hours of sun. The whole month was grey.` : `${m.sun} hours of sun, enough to dry me out between showers.`);
    if (m.frost > 0) parts.push(`${m.frost} hours of frost; ice ferns on the glass above me.`);
    for (const x of m.firsts) parts.push(`On the ${ord(dayOf(x.date))} I felt the first ${AGE_EN[x.k]} on my ${part}.`);
    E.push({ date: `${MONTH_EN[m.month]} ${m.year}`, text: parts.join(' ') });
  }
  const now = [];
  now.push(`${f.totals.days} days since June. ${f.totals.rain} mm of London rain, about ${f.totals.reach} mm of it on me, and ${f.totals.sun} hours of sun.`);
  now.push(f.top.length ? `What I am now: ${f.top.map(([k, v]) => `${AGE_EN[k]} ${Math.round(v * 100)}%`).join(', ')}.` : 'I look almost as I did on the first day.');
  if (f.mood && (f.mood.rainDays > 0.5 || f.mood.sunDays > 0.5)) now.push(`Someone stood in front of me and made faces: their frowns were worth ${f.mood.rainDays.toFixed(0)} days of rain, their smiles ${f.mood.sunDays.toFixed(0)} days of sun. I remember that face.`);
  if (f.moved) now.push('Someone moved me; the rain comes from a different side now.');
  if (f.scan) now.push(`On ${f.scan} a line of laser light climbed me from foot to top and turned me into thousands of glowing points.`);
  now.push(f.jar ? 'Now I live under a glass dome. The weather cannot reach me, and time seems to have stopped.' : pick(R, ['The Bauhaus said form should last. London’s weather disagrees.', 'I am no longer the standard, repeatable piece. There is only one of me now.', 'It will rain again tomorrow. I am not afraid of it any more.']));
  E.push({ date: 'Today', text: now.join(' ') });
  return E;
}

// the prompt for a local model (Ollama): only the facts, so it cannot invent weather
export function diaryPrompt(f, lang) {
  const facts = { piece: `${f.name} by ${f.designer}, ${f.year}`, material: f.material, origin: f.origin, note: f.highlight, place_in_garden: PLACE_EN[f.place], bay: `${f.hall} · ${f.hallTitle}`,
    months: f.months.map((m) => ({ month: `${MONTH_EN[m.month]} ${m.year}`, city_rain_mm: m.rain, rain_on_me_mm: m.reach, sun_hours: m.sun, frost_hours: m.frost, wettest_day: m.wettest && `${m.wettest.date} (${m.wettest.mm.toFixed(0)} mm)`, first_signs: m.firsts.map((x) => `${AGE_EN[x.k]} on ${x.date}`) })),
    now: f.top.map(([k, v]) => `${AGE_EN[k]} ${Math.round(v * 100)}%`), visitor_mood: f.mood, moved_by_visitors: !!f.moved, laser_scanned_on: f.scan || null, under_glass_dome: !!f.jar };
  return `You are a piece of modernist furniture standing in a garden after Carlo Scarpa's Brion tomb, slowly weathered by the real London weather since 1 June 2026. Write your diary in the first person${lang === 'zh' ? ', in Chinese (简体中文)' : ', in English'}: 5–7 short dated entries (one per month plus "Today"), quiet and poetic but precise. Use ONLY these facts and numbers; do not invent weather or events. Mention the Bauhaus idea of permanence once. Output just the entries, each starting with its date on its own line.\n\nFACTS:\n${JSON.stringify(facts, null, 1)}`;
}
