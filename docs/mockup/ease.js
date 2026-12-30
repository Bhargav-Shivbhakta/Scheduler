// Ease of use: search, the labelled menu, text size, contrast, and keyboard and screen-reader support.
const TEXT = [['Standard', 1], ['Large', 1.15], ['Larger', 1.3], ['Largest', 1.5]];
const scale = () => TEXT[st.f['ez-text'] || 0][1];
const open2 = what => { st.over = what; st.sheet = null; st.f.q = ''; draw(); };
const icoBtn = (d, label, fn, more = '') => `<button type="button" aria-label="${label}" data-a="${act(fn)}">${d}${more}</button>`;
const topIcons = () => { const n = newN(st.role); return icoBtn(svg('M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l5 5'), 'Search', () => open2('find')) + icoBtn(svg('M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 21h4'), n ? `Inbox, ${n} new` : 'Inbox', () => { go('inbox'); draw(); }, n ? `<em>${n}</em>` : '') ; };

function results(q) {                              // every record and action this profile can open, nothing more
  q = q.trim().toLowerCase().replace(/-/g, ' '); const out = [];
  if (q) for (const page in tree.pages) tree.pages[page].tabs.forEach(([t], tab) => { if (page === 'me' || st.role === 'isa' && (page === 'grading' && tab === 3 || page === 'cal' && tab === 0)) return; const up = parentOf(page), where = [up ? tree.pages[up].t : tree.pages[page].t, subName(t)].filter((x, i, l) => l.indexOf(x) === i).join(', ');
    listOf(page, tab).forEach(i => { const does = i.b.filter(b => b && (b.k === 'A' || b.k === 'CODE')).flatMap(b => b.k === 'CODE' ? [b.h] : b.r.map(x => x[0])).join(' '), text = `${i.title} ${i.sub} ${i.tag} ${where} ${does} ${i.id === 'X05' ? 'check in' : ''} ${(e => e ? `${e.room} ${e.prof}` : '')(exOf(i.title))}`.toLowerCase().replace(/-/g, ' '); if (text.includes(q)) out.push([i.title, `${where}${i.sub ? `. ${i.sub}` : ''}`, () => go(page, tab, i.key), i.title.toLowerCase().includes(q) ? 0 : 1]); }); });
  if (q.length > 2 && 'calendar week month'.includes(q) && tree.pages.cal) out.unshift(['Calendar', tree.pages[parentOf('cal')].t, () => go('cal', 0), 0]);
  return out.sort((a, b) => a[3] - b[3]);
}
function overlay() {
  if (!st.over || st.auth) return ''; if (st.over === 'code') return X('e1') ? codeScreen() : ''; if (st.over === 'scan') return scanView();
  const p = PEOPLE[st.role], close = () => { st.over = null; draw(); }, row = (ic, a, b, fn) => `<button type="button" class="mrow" data-a="${act(() => { st.over = null; fn(); draw(); })}">${ic ? svg(ICON[ic]) : ''}<span><b>${esc(a)}</b>${b ? `<span>${esc(b)}</span>` : ''}</span></button>`;
  let title, html;
  if (st.over === 'filter') [title, html] = filterSheet(); else if (st.over === 'won') [title, html] = wonSheet();
  else if (st.over === 'menu') {
    title = p.name;
    html = `<p class="quiet">${p.role}, ${p.org}</p><div>${p.more.filter(m => m[0] !== 'set').map(([k, l]) => row(k, l, '', () => go(k))).join('')}${row('set', 'Text size and contrast', TEXT[st.f['ez-text'] || 0][0] + (st.g.ez0 ? ', high contrast' : ''), () => go('set', 1, 'Text size and contrast#1'))}${row('set', 'Settings', '', () => go('set'))}${row('support', 'Help and safety', '', () => go('set', 4))}</div>`;
  } else {
    title = 'Search'; const q = st.f.q || '', r = results(q);
    html = `<input id="f-q" data-f="q" type="search" aria-label="Search" autocomplete="off" placeholder="What do you want to do or find?" value="${esc(q)}"><p class="quiet" role="status">${q.trim() ? (r.length ? `${r.length} found${r.length > 12 && st.f.qa !== q ? ', showing 12' : ''}` : 'Nothing matches. Try another word, a name or a course number.') : 'Often used'}</p><div>${q.trim() ? r.slice(0, st.f.qa === q ? 99 : 12).map(([a, b, f]) => row('', a, b, f)).join('') + (r.length > 12 && st.f.qa !== q ? `<button type="button" class="btn" data-a="${act(() => { st.f.qa = q; draw(); })}">Show all ${r.length}</button>` : '') : QUICK[st.role].map(([l, ic, ref]) => row(ic, l, '', () => quickGo(ref))).join('')}</div>`;
  }
  return `<div class="veil over"><section class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}" data-sc="over"><header class="${st.over}"><h2>${esc(title)}</h2>${resetBtn()}<button type="button" aria-label="Close" data-a="${act(close)}">${svg('M6 6l12 12M18 6L6 18')}</button></header>${html}</section></div>`;
}
let quickGo = ref => { if (ref[0] === '!') { const was = st.show; jump(ref.slice(1)); if (was !== 'normal') { st.show = was; draw(); } } else follow(ref); };
const quickRow = () => st.role === 'prof' ? '' : `<section class="quick" aria-label="Shortcuts">${QUICK[st.role].filter(q => !['coord', 'admin'].includes(st.role) || !['Budget', 'Customize'].includes(q[0])).map(([l, ic, ref]) => `<button type="button" data-a="${act(() => { quickGo(ref); draw(); })}"><i>${svg(ICON[ic], 19)}</i>${esc({ 'Open exams': 'Exams', 'Hours by week': 'Hours' }[l] || l)}</button>`).join('')}</section>`;
// The one thing people come to a page to add
const ADD = { prof: { exams: ['New exam', () => goItem('exams', 'New exam', 'Create an exam')], get grading() { return planOn() ? ['Create', () => goItem('grading', 'Assign', 'Create work')] : ['New task', () => goItem('grading', 'Assign', 'Repeating tasks')]; } }, isa: { grading: ['Log time', () => quickGo('!G03')], inbox: ['', () => { const t = here().tab; if (t === 1) { const i = listOf('inbox', 1).find(x => x.id === 'M02') || listOf('inbox', 1)[0]; go('inbox', 1, i.key); draw(); run({ sheet: newMsg('isa', ME) }); } else { go('inbox', 2, 'Ask Sam for something#1'); draw(); run({ sheet: askSheet('isa') }); } }] }, };
const addBtn = page => { let a = (ADD[st.role] || {})[page]; if (a && page === 'inbox') a = [['', 'New', 'Ask Sam'][here().tab], a[1]]; return a && a[0] && !(st.role === 'prof' && here().tab === 1) ? `<button type="button" class="btn add" data-a="${act(() => { a[1](); if (!st.sheet) draw(); })}">${svg('M12 5v14M5 12h14', 18)}${a[0]}</button>` : ''; };
// After a decision, straight on to the next one
const QUEUE = ['To approve', 'To check', 'To decide', 'Exceptions', 'Leftover hours', 'Overlaps', 'Needs a look'];
function nextBtn() {
  const n = here(); if (n.page === 'home' || !QUEUE.includes((tree.pages[n.page].tabs[n.tab] || [])[0])) return '';
  const q = listOf(n.page, n.tab).find(i => i.key !== n.item && !st.done[st.role + n.page + n.tab + i.key]);
  return q ? `<button type="button" class="btn main next" data-a="${act(() => { go(n.page, n.tab, q.key); draw(); })}">Next: ${esc(q.title)}</button>` : '<p class="quiet">That was the last one.</p>';
}

// ---- keyboard and screen reader
const Ease = {
  mark(root) {                                     // remember where the reader is before a redraw
    const a = document.activeElement; if (!root.contains(a) || a === root) return null;
    return { name: Ease.name(a), role: a.getAttribute('role'), at: Ease.at(), over: Ease.over() };
  },
  name: e => (e.getAttribute('aria-label') || e.querySelector('b')?.textContent || e.textContent || '').trim().slice(0, 60),
  at: () => { const n = here(); return st.role + n.page + n.tab + n.item + st.auth; },
  over: () => st.over || (st.sheet && st.sheet.title) || '',
  spot: '', opener: null, said: '',
  settle(root, was, fid) {
    const dlg = [...root.querySelectorAll('[role=dialog]')].pop(), now = Ease.at(), over = Ease.over();
    root.querySelectorAll('.app > *').forEach(e => { const v = dlg && dlg.closest('.veil'); e.inert = !!(v && !e.contains(v)); }); if (dlg) { let v = dlg.closest('.veil'); while (v && !v.matches('.app')) { [...v.parentElement.children].forEach(s => { if (s !== v && !s.contains(dlg)) s.inert = true; }); v = v.parentElement; } }
    root.querySelectorAll('[role=tablist],[role=radiogroup]').forEach(g => { const l = [...g.querySelectorAll('[role=tab],[role=radio]')], on = l.find(e => (e.getAttribute('aria-selected') || e.getAttribute('aria-checked')) === 'true') || l[0]; l.forEach(e => { e.tabIndex = e === on ? 0 : -1; }); });
    root.querySelectorAll('.detail,.deck-m,.home,.scroll,.list').forEach(e => { if (e.scrollHeight > e.clientHeight + 4 && !e.querySelector('button,input,select,textarea')) e.tabIndex = 0; });
    const focus = e => { if (!e) return false; if (e.tabIndex < 0 && !e.matches('button,input')) e.tabIndex = -1; e.focus({ preventScroll: true }); return true; };
    const same = m => m && [...(dlg || root).querySelectorAll('button,[tabindex],input')].find(e => Ease.name(e) === m.name && e.getAttribute('role') === m.role && !e.classList.contains('go') && !e.disabled);
    if (over && over !== Ease.lastOver) { if (!Ease.lastOver) Ease.opener = was; focus(dlg && (dlg.querySelector('input[type=search]') || dlg.querySelector('h2'))); }
    else if (!over && Ease.lastOver && now === Ease.spot) focus(same(Ease.opener)) || focus(root.querySelector('.detail h2,h1'));
    else if (was && !fid) { const moved = now !== Ease.spot && was.role !== 'tab'; (!moved && focus(same(was))) || focus(dlg ? dlg.querySelector('[aria-invalid],textarea,h2') : root.querySelector(here().item && !st.auth ? '.detail h2' : 'h1') || root.querySelector('h1,h2')); }
    Ease.lastOver = over; Ease.spot = now;
    const text = st.err || st.toast || root.querySelector('.done span')?.textContent || ''; if (text !== Ease.said) { Ease.said = text; document.getElementById('say').textContent = text; }
  },
};
document.addEventListener('keydown', e => {
  const t = e.target; if (!t.closest || !t.closest('.dev')) return;
  if (e.key === 'Escape' && st.over) { e.stopImmediatePropagation(); st.over = null; return draw(); }
  if (e.key === 'Tab') { const d = t.closest('[role=dialog]'); if (!d) return; const l = [...d.querySelectorAll('button,input,select,textarea,[tabindex="0"]')].filter(q => q.tabIndex >= 0 && !q.disabled); if (!l.length) return; const first = l[0], last = l[l.length - 1]; if (e.shiftKey && (t === first || t.tabIndex < 0)) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && t === last) { e.preventDefault(); first.focus(); } return; }
  const dir = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, Home: -99, End: 99 }[e.key], g = t.closest('[role=tablist],[role=radiogroup]'); if (!dir || !g || !t.matches('[role=tab],[role=radio]')) return;
  e.preventDefault(); const l = [...g.querySelectorAll('[role=tab],[role=radio]')], i = l.indexOf(t), to = Math.abs(dir) > 9 ? (dir < 0 ? 0 : l.length - 1) : (i + dir + l.length) % l.length; l[to].focus(); if (!g.hasAttribute('data-stay')) l[to].click();
});
