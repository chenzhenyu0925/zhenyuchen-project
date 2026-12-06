// English only: the interface shows just its English. Chinese words in labels, hints and panels are taken out as the page draws them,
// and the separators left behind (" · ", empty brackets) are tidied. Turn Chinese back on with localStorage 'bg.zh' = '1'.
const CJK = /[⺀-⿟　-〿぀-ヿ㐀-䶿一-鿿豈-﫿＀-￯]+/g;
const HAS = /[㐀-䶿一-鿿]/;
function clean(s) {
  if (!HAS.test(s)) return s;
  // split on the separators; a part that is Chinese with no English letters in it goes as a whole ("第 301 件", "诞生后已经过 0 天")
  const parts = s.split(/(\s+[·|]\s+)/), out = [];
  for (let i = 0; i < parts.length; i += 2) { const raw = parts[i]; if (!HAS.test(raw)) { out.push(raw); continue; } const t = raw.replace(CJK, ' '); if (/[A-Za-z]/.test(t)) out.push(t); }
  let t = out.filter((x) => x.trim()).join(' · ');
  t = t.replace(/\(\s*\)|\[\s*\]/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')')
    .replace(/\s*[·|]\s*([›»→>])/g, ' $1').replace(/[ \t]{2,}/g, ' ')
    .replace(/^\s*[·|/,:;—–]\s*/, '').replace(/\s*[·|/,:;—–]\s*$/, '');
  if (!/[A-Za-z]/.test(t) && /^[\d\s·.,:;%()\-–—/|›»→+×#]*$/.test(t)) return '';
  return t.trim() ? (s.startsWith(' ') ? ' ' : '') + t.trim() + (s.endsWith(' ') ? ' ' : '') : '';
}
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'CODE']);
function walk(root) {
  if (root.nodeType === 3) { const p = root.parentNode; if (p && !SKIP.has(p.nodeName)) { const c = clean(root.nodeValue); if (c !== root.nodeValue) root.nodeValue = c; } return; }
  if (root.nodeType !== 1 || SKIP.has(root.nodeName)) return;
  for (const a of ['title', 'placeholder', 'aria-label', 'alt']) { const v = root.getAttribute?.(a); if (v && HAS.test(v)) root.setAttribute(a, clean(v)); }
  for (const n of root.childNodes) walk(n);
}
export function englishOnly() {
  try { if (localStorage.getItem('bg.zh') === '1') return; } catch {}
  document.documentElement.setAttribute('translate', 'no'); document.documentElement.classList.add('notranslate'); // and Chrome is not to translate it either
  if (!document.querySelector('meta[name="google"]')) { const m = document.createElement('meta'); m.name = 'google'; m.content = 'notranslate'; document.head.appendChild(m); }
  walk(document.body);
  let busy = false;
  new MutationObserver((list) => { if (busy) return; busy = true; try { for (const m of list) { if (m.type === 'characterData') walk(m.target); else m.addedNodes.forEach(walk); if (m.type === 'attributes') walk(m.target); } } finally { busy = false; } })
    .observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['title', 'placeholder'] });
  document.title = clean(document.title) || document.title;
}
