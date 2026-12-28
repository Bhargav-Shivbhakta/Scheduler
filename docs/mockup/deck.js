// Half open with a flat lower half, like a small laptop: the upper half shows, the lower half controls.
const CONTROL = ['P', 'G', 'I', 'LIVE', 'CODE', 'A', 'TOOLS', 'WHO'];
const QUICK = {
  isa: [['Log time', 'grading', '!G03'], ['Open exams', 'exams', 'exams.0.0'], ['Hours by week', 'hours', 'hours.0.0'], ['Ask Sam', 'req', 'inbox.2.0']],
  prof: [['New exam', 'exams', 'exams.1.0'], ['Check work', 'grading', 'p:g'], ['Announce', 'inbox', 'inbox.3.0'], ['Plan a course', 'courses', 'courses.1.0']],
  coord: [['Decide requests', 'req', 'c:req'], ['Budget', 'money', 'money.0.0'], ['Customize', 'tune', 'setup.0'], ['Announce', 'inbox', 'inbox.2.0']],
  admin: [['Review a rule', 'rules', 'u:rule'], ['Check accounts', 'access', 'u:two'], ['Customize', 'tune', 'rules.0'], ['Open cases', 'records', 'records.0.0']],
  owner: [['Run the job', 'jobs', 'o:job'], ['Support access', 'support', 'o:sup'], ['Add a university', 'unis', 'unis.0.1'], ['Release', 'release', 'release.0.0']],
};
const key = (cls, html, fn, more = '') => `<button type="button" class="key-b ${cls}" ${more} data-a="${act(fn)}">${html}</button>`;
const homeKeys = () => { const h = tree.hero; return `<div class="keys">${key('go-b', `<b>${esc(h.cta)}</b><span>${esc(h.t)}</span>`, () => { follow(h.go); draw(); })}${(st.role === 'prof' ? profTiles().slice(0, 4).map(([l, , ic, f]) => [l, ic, f]) : QUICK[st.role]).map(([l, ic, ref]) => key('', `${svg(ICON[ic], 24)}<b>${l}</b>`, () => { if (typeof ref === 'function') { ref(); here().from = 'home'; } else quickGo(ref); draw(); })).join('')}</div>`; };
function keypad(b, ctx) {                          // the check-in code gets real number keys
  const val = st.f[b.key] || '', put = v => { st.f[b.key] = v.slice(0, 6); draw(); };
  return `<div class="pad"><div class="pad-k">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(d => key('num', d, () => put(val + d))).join('')}${key('num', 'Clear', () => put(''), 'aria-label="Clear the code"')}${key('num', '0', () => put(val + '0'))}${key('num', svg('M9 6h11v12H9l-6-6zM12 10l4 4M16 10l-4 4', 22), () => put(val.slice(0, -1)), 'aria-label="Delete one digit"')}</div>
    <div class="pad-s"><label for="f-${b.key}">${b.key === 'cin' ? 'Check-in' : 'Check-out'} code</label><input id="f-${b.key}" data-f="${b.key}" inputmode="none" maxlength="6" autocomplete="off" placeholder="6 digits" value="${esc(val)}"><button type="button" class="btn main" data-a="${act(() => run(() => codeTry(b), ctx.key, false))}">${esc(b.btn)}</button>${st.err && st.bad === b.key ? `<p class="err" role="alert">${esc(st.err)}</p>` : ''}<button type="button" class="btn" data-a="${act(() => scanOpen(b, ctx.key))}">Scan instead</button></div></div>`;
}
// What you've entered so far, shown large on the upper half while you type below
function entered(i) {
  const r = i.b.filter(Boolean).flatMap(b => b.k === 'I' ? b.r.map(([k, l, type, extra, def]) => [l, () => { const v = st.f[k] ?? (type === 'sel' ? def ?? extra[0] : type === 'text' || type === 'area' ? '' : extra); return (type === 'time' && /^\d\d:\d\d$/.test(v) ? `${+v.slice(0, 2) % 12 || 12}:${v.slice(3)} ${+v.slice(0, 2) < 12 ? 'AM' : 'PM'}` : v) || 'Not filled in yet'; }]) : b.k === 'P' ? [[b.h, () => (b.r[st.f[b.key]] || ['Not chosen yet'])[0]]] : []);
  return r.length ? `<dl class="facts sofar">${r.map(([l, f]) => { lives.push(f); return `<div><dt>${esc(l)}</dt><dd data-live="${lives.length - 1}">${esc(f())}</dd></div>`; }).join('')}</dl>` : '';
}
function controlsFor(i) {
  if (!i || st.show === 'loading' || st.show === 'error') return ['', ''];
  const ctx = { id: i.id, key: st.role + here().page + here().tab + i.key, part: 'type' }, bs = i.b.filter(Boolean), acts0 = bs.filter(b => b.k === 'A');
  const mid = bs.filter(b => CONTROL.includes(b.k) && b.k !== 'A' || b.k === 'M').map(b => b.k === 'CODE' ? keypad(b, ctx) : block(b, ctx)).join('');
  return [mid, (st.done[ctx.key] ? acts0.slice(0, 1) : acts0).map(b => block(b, ctx)).join('')];
}
function stepper(i) {                              // move through the list without looking down
  const n = here(), l = st.show === 'empty' ? [] : listOf(n.page, n.tab), at = l.findIndex(q => i && q.key === i.key); if (at < 0) return '';
  const to = d => () => { n.item = l[at + d].key; st.sheet = null; draw(); };
  return `<div class="stepper">${key('', svg('M15 5l-7 7 7 7'), at > 0 ? to(-1) : () => {}, `aria-label="Previous"${at > 0 ? '' : ' disabled'}`)}<button type="button" class="mid" aria-expanded="${!!st.list}" data-a="${act(() => { st.list = !st.list; draw(); })}"><b>${esc(i.title)}</b><span>${st.list ? 'Close the list' : `${at + 1} of ${l.length}, show all`}</span></button>${key('', svg('M9 5l7 7-7 7'), at < l.length - 1 ? to(1) : () => {}, `aria-label="Next"${at < l.length - 1 ? '' : ' disabled'}`)}</div>`;
}
const week0 = () => ['isa', 'prof', 'coord'].includes(st.role) ? `<section class="soon wkc"><h2>This week</h2><div class="cal">${Array.from({ length: 7 }, (_, k) => addDays(monday(TODAY), k)).map(d => `<div><b>${DAY[dow(d)]} ${+d.slice(8)}</b>${eventsOn(d).map(e => evB(e, '', 'mini-e')).join('') || '<span class="none">Free</span>'}</div>`).join('')}</div></section>` : '';
// The next days as a list, for a tall and narrow panel
const nextDays = () => !['isa', 'prof', 'coord'].includes(st.role) || st.show === 'empty' ? '' : `<section class="nd"><h2>Next days</h2><div>${Array.from({ length: 6 }, (_, k) => addDays(TODAY, k)).map(d => { const l = eventsOn(d).filter(e => e.kind !== 'free'); return `<div class="nd-r"><b>${d === TODAY ? 'Today' : `${DAY[dow(d)]} ${+d.slice(8)}`}</b><div>${l.map(e => evB(e, '', 'line')).join('') || '<span class="none">Nothing planned</span>'}</div></div>`; }).join('')}</div></section>`;
const deckFind = () => { const f = findBar() + histBar() + pageBar(), n = here(), a = inSub() || n.page === 'grading' && n.tab === 0 ? '' : addBtn(n.page); return f || a ? `<div class="deck-f">${f}${a}</div>` : ''; };
function deckStack(L, i, S, P, O) {
  const H = here().page === 'home', big = L.segs[0].w >= 700, [mid, end] = H ? ['', ''] : controlsFor(i), three = L.segs.length === 3;
  const roomy = big && L.segs[0].h > 600, upper = `<div class="col ${roomy ? 'far' : ''}">${big ? '' : topbar(false)}${O}${H ? body('home', 'home', big ? `<div class="show">${hero()}${stats()}</div>${three ? '' : soon()}${roomy ? week0() : ''}` : hero() + todo() + smart() + stats()) : detail(i, 'show')}</div>`;
  let deck;
  if (big) deck = `<div class="across deck">${rail(false)}${H ? `<div class="deck-h">${homeKeys()}<div class="deck-t" data-sc="deckt">${todo()}</div></div>` : `<div class="deck-l">${listPane(i)}</div><div class="deck-c"><div class="deck-m" data-sc="deckm">${mid || (end ? '' : '<p class="quiet">Nothing to do here. The details are on the upper half.</p>')}</div>${end ? `<div class="deck-e ${mid ? '' : 'fill'}">${end}</div>` : ''}</div>`}</div>`;
  else deck = `<div class="col deck">${H ? homeKeys() : `<div class="deck-tabs">${tabsBar()}</div>${stepper(i)}${deckFind()}${(st.list || !(mid || end)) && i ? listPane(i).replace(/<div class="lhead">[\s\S]*?<div class="list"/, '<div class="list"') : `<div class="deck-m" data-sc="deckm">${mid || (end ? '' : `<p class="quiet">${i ? 'Nothing to do here. The details are on the upper half.' : 'Nothing here right now.'}</p>`)}</div>${end ? `<div class="deck-e ${mid ? '' : 'fill'}">${end}</div>` : ''}`}`}${dock()}</div>`;
  const side = `<div class="col">${body('home', 'side', H ? soon() + week0() : `<div class="two">${todo()}${stats()}</div>`)}</div>`;
  return three ? [upper, side, deck + S + P] : [upper, deck + S + P];
}
