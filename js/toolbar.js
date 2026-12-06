// Bottom bar in three groups: see the changes · time · reset & tools.
// The buttons are the same elements as before (ids, handlers and keys unchanged); they are only moved into menus.
const GROUPS = [
  { id: 'gMore', label: '⋯ More', badge: '#chgN', items: ['#bChg', '#bOver', '#bScan', '#bArch'] }, // secondary views; mainline.js adds the plaques switch and the heat map
  { id: 'gTime', direct: '#bReplay' },
  { id: 'gTools', label: '⚙ Reset & tools', items: ['#bHelp', '#bResetAll', '#bClrGrow', '#bClrScan', '#bMusic'], keepOpen: ['#bResetAll', '#bClrGrow', '#bClrScan'] },
];

export function groupToolbar() {
  const bar = document.querySelector('#hint .right'); if (!bar) return;
  const nodes = [];
  for (const g of GROUPS) {
    if (g.direct) { const b = document.querySelector(g.direct); if (b) nodes.push(b); continue; }
    const items = g.items.map((s) => document.querySelector(s)).filter(Boolean); if (!items.length) continue;
    const wrap = document.createElement('div'); wrap.className = 'tbGroup'; wrap.id = g.id;
    const head = document.createElement('button'); head.className = 'tbHead'; head.innerHTML = `${g.label}${g.badge ? ' <b class="tbBadge"></b>' : ''} <i>▴</i>`;
    const menu = document.createElement('div'); menu.className = 'tbMenu'; menu.hidden = true;
    items.forEach((b) => menu.appendChild(b));
    wrap.append(menu, head); nodes.push(wrap);
    (g.keepOpen || []).forEach((s) => { const b = menu.querySelector(s); if (b) b.dataset.keepOpen = '1'; /* the menu is not in the page yet */ });
    head.onclick = (e) => { e.stopPropagation(); const open = menu.hidden; closeAll(); menu.hidden = !open; wrap.classList.toggle('open', open); };
    menu.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !b.dataset.keepOpen) setTimeout(closeAll, 0); e.stopPropagation(); });
    if (g.badge) { const sync = () => { const src = document.querySelector(g.badge), dst = head.querySelector('.tbBadge'); if (dst) dst.textContent = src?.textContent || ''; }; sync(); setInterval(sync, 1500); }
  }
  bar.replaceChildren(...nodes); /* #bScanExp (Site → Blender) is left out of every group and hidden in CSS */
  function closeAll() { bar.querySelectorAll('.tbMenu').forEach((m) => (m.hidden = true)); bar.querySelectorAll('.tbGroup').forEach((w) => w.classList.remove('open')); }
  document.addEventListener('click', closeAll);
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAll(); });
}
