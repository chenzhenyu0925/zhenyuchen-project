// The main line: an opening card, three chapter steps at the top of the screen, and a "More" drawer for everything secondary.
//   01 · London writes on the objects  → Replay June → today, or open ☂ Weather → change on a piece
//   02 · You become the weather        → camera on, a piece selected, the left hand gives it weather (the face makes it grow)
//   03 · The weather grows the 301st   → the room at the end of the Legacy garden
// Each step lights up when it has been done; clicking a step does it. Nothing here changes what the garden does.

const CH = [
  { n: 'I', en: 'The Weather Writes', zh: '天气在书写', sub: 'Since 1 June, London’s real rain, sun and frost have been rusting, fading and cracking 300 pieces of Bauhaus design.',
    hint: '▶ Replay June → today, or select a piece and open ☂ Weather → change', hzh: '回放 6 月到今天，或选中一件家具、打开「天气 → 变化」' },
  { n: 'II', en: 'You Become the Weather', zh: '你成为天气', sub: 'Your left hand chooses a piece and brings rain, sun, snow or fog; your face decides how it grows.',
    hint: 'Camera on · LEFT hand: point at a piece & hold, then ✋ rain · ✊ sun · ✌ snow · 👋 fog · your FACE changes its form', hzh: '打开摄像头 · 左手指着一件家具停住选中，再下雨、放晴、下雪、起雾 · 表情改变它的形体' },
  { n: 'III', en: 'The 301st Piece', zh: '第 301 件', sub: 'From everything the weather has left behind, a new piece is grown in the pavilion.',
    hint: 'Go to the two circles at the end of the Legacy garden — or click here — and hold a 36-second weather ritual', hzh: '走到遗产花园尽头的双圆，或点这里，进行 36 秒的天气仪式' },
];

export class MainLine {
  constructor({ M, toast, plaques }) {
    this.M = M; this.toast = toast || (() => {}); this.plaques = plaques; this.done = [false, false, false]; this.cur = 0;
    this.css(); this.intro(); this.strip(); this.more(); this.cardMore();
    setInterval(() => this.watch(), 400); const lay = () => { this.layout(); requestAnimationFrame(lay); }; requestAnimationFrame(lay);
  }
  // ---------- the opening card ----------
  /* the opening question card is removed: the garden opens straight away (the old card is kept below as introCard, unused) */
  intro() { this.introCard(); }
  introCard() {
    const el = document.createElement('section'); el.id = 'mlIntro'; el.setAttribute('translate', 'no');
    el.innerHTML = `<div class="box">
      <div class="k">THE BAUHAUS GARDEN · AFTER CARLO SCARPA’S BRION</div>
      <ol>${CH.map((c) => `<li><b>${c.n}</b><span>${c.en}</span><i>${c.sub}</i></li>`).join('')}</ol>
      <p class="s">Recreated in Carlo Scarpa’s Brion cemetery · 300 pieces · 1919–1970</p>
      <button id="mlGo">Enter the garden ›</button><small>Enter ↵</small></div>`;
    document.body.appendChild(el);
    const go = () => { if (el.classList.contains('out')) return; el.classList.add('out'); setTimeout(() => el.remove(), 700); removeEventListener('keydown', key, true); this.bar.classList.add('on'); };
    const key = (e) => { if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); go(); } };
    el.querySelector('#mlGo').onclick = go; addEventListener('keydown', key, true);
  }
  // ---------- the three steps at the top ----------
  strip() {
    const b = this.bar = document.createElement('nav'); b.id = 'mlBar'; b.setAttribute('translate', 'no');
    b.innerHTML = `<div class="steps">${CH.map((c, i) => `<button data-i="${i}"><b>${c.n}</b><span>${c.en}</span><em>✓</em></button>`).join('<i class="ar">›</i>')}</div><div class="hint"></div>`;
    document.body.appendChild(b);
    b.querySelectorAll('.steps button').forEach((x) => (x.onclick = () => this.act(+x.dataset.i)));
    b.querySelector('.hint').onclick = () => this.act(this.cur);
    this.render();
  }
  act(i) {
    const $ = (s) => document.querySelector(s);
    if (i === 0) { $('#bReplay')?.click(); }
    if (i === 1) { const cam = $('#bCam'); if (cam && !document.querySelector('#video')?.srcObject) cam.click(); if (!this.M.selected) this.toast('Select a piece first — click it, or point one finger at it and hold'); else this.toast('Now raise your LEFT hand over the camera: ✋ rain · ✊ sun · ✌ snow · 👋 fog'); }
    if (i === 2) { window.__pav?.enter(); }
  }
  watch() {
    const d = this.done, was = d.join();
    if (document.body.classList.contains('replaying') || document.querySelector('#trace:not([hidden])')) d[0] = true;
    const hw = window.__hw; if (hw?.kind && hw.k > 0.25) d[1] = true;
    if (window.__pav?.active) d[2] = true;
    this.bar.classList.toggle('away', document.body.classList.contains('replaying') || !!window.__pav?.active);
    this.layout();
    if (d.join() !== was) { const k = d.lastIndexOf(true); if (k >= 0 && k < 2 && !d[k + 1]) this.toast(`✓ ${CH[k].n} · ${CH[k].en} — next: ${CH[k + 1].n} · ${CH[k + 1].en}`); this.render(); }
  }
  // keep the panels from overlapping: the piece card sits between the left column and the right edge; while it is open,
  // the camera panel moves below it and gets compact, and the steps (without their hint line) sit under the card
  layout() {
    const card = document.querySelector('#card'), cam = document.querySelector('#cam'), brand = document.querySelector('#brand'), guide = document.querySelector('#guide');
    const open = !!card && !card.hidden && getComputedStyle(card).display !== 'none' && getComputedStyle(card).opacity !== '0';
    document.body.classList.toggle('cardOpen', open);
    if (card) { const L = Math.max(brand?.getBoundingClientRect().right || 0, guide?.getBoundingClientRect().right || 0) + 16; card.style.left = `${Math.round(L)}px`; card.style.right = '22px'; card.style.maxWidth = 'none'; card.style.width = 'auto'; }
    const r = open ? card.getBoundingClientRect() : null;
    document.documentElement.style.setProperty('--cardBottom', `${r ? Math.round(r.bottom + 12) : 18}px`);
    // the free area for the chosen piece: right of the left column, under the card, left of the camera panel, above the weather bar
    if (r) this.cardB = r.bottom; const vis = (el) => el && !el.hidden && getComputedStyle(el).display !== 'none' && getComputedStyle(el).opacity !== '0';
    const lc = Math.max(brand?.getBoundingClientRect().right || 0, guide && vis(guide) ? guide.getBoundingClientRect().right : 0) + 12;
    const cr = cam && vis(cam) ? cam.getBoundingClientRect().left - 12 : innerWidth - 22, wx = document.querySelector('#wx'), wb = wx && vis(wx) ? wx.getBoundingClientRect().top - 8 : innerHeight - 70;
    const S = { l: lc, r: Math.max(lc + 200, cr), t: (this.cardB || 205) + 10, b: Math.max((this.cardB || 205) + 160, wb) };
    this.M.safeGuess = S; this.M.setSafe?.(open && !this.M.overview && !document.body.classList.contains('replaying') ? S : null);
    this.bar.style.top = r ? `${Math.round(r.bottom + 10)}px` : '';
  }
  render() {
    this.cur = Math.max(0, this.done.indexOf(false)); if (this.done.every(Boolean)) this.cur = 2;
    this.bar.querySelectorAll('.steps button').forEach((x, i) => { x.classList.toggle('done', this.done[i]); x.classList.toggle('cur', i === this.cur); });
    const c = CH[this.cur]; this.bar.querySelector('.hint').innerHTML = `${c.hint}<i>${c.hzh}</i>`;
  }
  // ---------- secondary things go into "More" ----------
  more() {
    // in-world weather plaques: off by default, switched on from More
    const P = this.plaques; if (P && !P._mlWrapped) { P._mlWrapped = true; P.on = false; const up = P.update.bind(P); P.update = () => { if (!P.on) { P.pool.forEach((p) => (p.want = null)); return; } up(); }; }
    const menu = document.querySelector('#gMore .tbMenu'); if (!menu) return;
    const b = document.createElement('button'); b.id = 'bPlq'; const set = () => (b.textContent = `▤ Weather plaques: ${P?.on ? 'on' : 'off'}`); set();
    b.dataset.keepOpen = '1'; b.onclick = () => { if (P) P.on = !P.on; set(); b.classList.toggle('on', !!P?.on); };
    menu.appendChild(b);
    const heat = document.querySelector('#bHeat'); if (heat) menu.appendChild(heat); // the heat map moves from the weather panel into More
  }
  // in the piece card: the main line keeps ☂ Weather → change; moving, all states, the diary, restoring and models go under "More"
  cardMore() {
    const c2 = document.querySelector('#card .c2'); if (!c2) return;
    const d = document.createElement('details'); d.className = 'cMore'; d.innerHTML = '<summary>More · 更多</summary><div class="btns"></div>';
    const row = d.querySelector('.btns');
    for (const s of ['#bGrab', '#bReset', '#bStates']) { const x = document.querySelector(s); if (x) row.appendChild(x); }
    const glb = document.querySelector('#fGlb')?.closest('.btns'); if (glb) d.appendChild(glb);
    const firstRow = document.querySelector('#bTrace')?.closest('.btns') || c2.querySelector('.btns'); (firstRow || c2).after(d);
  }
  css() {
    const s = document.createElement('style'); s.textContent = `
#mlIntro{position:fixed;inset:0;z-index:80;display:grid;place-items:center;background:rgba(24,21,18,.72);backdrop-filter:blur(6px);transition:opacity .7s}
#mlIntro.out{opacity:0;pointer-events:none}
#mlIntro .box{width:min(860px,90vw);background:#f6f0e6;color:#231f1b;border-radius:22px;padding:34px 46px 30px;box-shadow:0 30px 80px rgba(0,0,0,.35)}
#mlIntro ol{list-style:none;margin:26px 0 26px;padding:0;display:grid;grid-template-columns:repeat(3,1fr);gap:28px}
#mlIntro li{border-top:1px solid #231f1b;padding-top:16px;display:flex;flex-direction:column;gap:8px;position:relative}
#mlIntro li::before{content:'';position:absolute;top:3px;left:0;right:0;border-top:1px solid rgba(35,31,27,.28)}
#mlIntro li b{font:italic 400 40px/1 'Instrument Serif',Georgia,serif;color:#b8664f;letter-spacing:.02em}
#mlIntro li span{font:400 23px/1.12 'Instrument Serif',Georgia,serif;font-style:italic}
#mlIntro li i{display:block;font-style:normal;font-size:13px;line-height:1.45;color:#6d6357}
#mlIntro .s{font:11px 'IBM Plex Mono',monospace;letter-spacing:.06em;color:#7a7063;margin:0 0 20px}
#mlIntro .k{font:11px 'IBM Plex Mono',monospace;letter-spacing:.14em;color:#7a7063}
#mlIntro h1{font:400 34px/1.12 'Instrument Serif',Georgia,serif;font-style:italic;margin:14px 0 6px}
#mlIntro .zh{margin:0 0 22px;font-size:15px;color:#5d5246}
#mlIntro button{background:#231f1b;color:#f6f0e6;border:0;border-radius:999px;padding:11px 22px;font:600 14px sans-serif;cursor:pointer}
#mlIntro small{margin-left:12px;font:11px 'IBM Plex Mono',monospace;color:#7a7063}
#mlBar{position:fixed;left:50%;top:16px;transform:translate(-50%,-90px);z-index:40;display:flex;flex-direction:column;align-items:center;gap:6px;transition:transform .5s,opacity .4s,top .35s;opacity:0;max-width:calc(100vw - 760px);min-width:520px}
#mlBar.on{transform:translate(-50%,0);opacity:1}#mlBar.away{opacity:0;pointer-events:none}
#mlBar .steps{display:flex;align-items:center;gap:4px;background:rgba(250,244,234,.86);border:1px solid rgba(60,45,30,.14);border-radius:999px;padding:4px;backdrop-filter:blur(14px)}
#mlBar .steps button{display:flex;align-items:center;gap:7px;border:0;background:none;border-radius:999px;padding:6px 12px;font:12px sans-serif;color:#7a7063;cursor:pointer;white-space:nowrap}
#mlBar .steps button b{font:italic 400 16px/1 'Instrument Serif',Georgia,serif;color:#b8664f}#mlBar .steps button span{font:italic 400 14px 'Instrument Serif',Georgia,serif}#mlBar .steps button em{display:none;font-style:normal;color:#56703a}
#mlBar .steps button.cur{background:#231f1b;color:#f6f0e6}#mlBar .steps button.cur b{color:#e0a27f}
#mlBar .steps button.done{color:#231f1b}#mlBar .steps button.done.cur{color:#f6f0e6}#mlBar .steps button.done em{display:inline}#mlBar .steps button.done.cur em{color:#9fd18a}
#mlBar .ar{font-style:normal;color:#b5a582}
#mlBar .hint{font:11.5px/1.35 sans-serif;color:#3a332b;background:rgba(250,244,234,.78);border-radius:12px;padding:6px 12px;text-align:center;cursor:pointer;max-width:620px}
#mlBar .hint i{display:block;font-style:normal;color:#7a7063;font-size:11px}
body.replaying #mlBar{opacity:0}
#brand{max-width:300px;box-sizing:border-box}#brand .kicker{white-space:normal;line-height:1.55;letter-spacing:.16em}
body.cardOpen #mlBar .hint{display:none}
body.cardOpen #cam{top:auto;bottom:64px;max-height:calc(100vh - var(--cardBottom) - 64px);overflow-y:auto}
body.cardOpen #mlBar{opacity:0;pointer-events:none}
body.cardOpen #moodTag .acc{display:none}body.cardOpen #cam .vwrap{aspect-ratio:16/8}
body.cardOpen #cam .vwrap{aspect-ratio:16/9}body.cardOpen #gstate,body.cardOpen #gstate2{display:none}
#card{transition:opacity .5s,transform .5s,left .3s}
#card details.cMore{margin-top:6px;border-top:1px solid rgba(60,45,30,.14);padding-top:6px}
#card details.cMore summary{cursor:pointer;font:11px 'IBM Plex Mono',monospace;color:#7a7063;list-style:none}
#card details.cMore summary::before{content:'▸ '}#card details.cMore[open] summary::before{content:'▾ '}
#card details.cMore .btns{margin-top:6px}`;
    document.head.appendChild(s);
  }
}
