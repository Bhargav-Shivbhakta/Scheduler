// One search with the same sort and filter for Upcoming, Past and the calendar of a student.
const onSh = () => { const n = here(); return ['isa', 'ta'].includes(st.role) && ['normal', 'offline'].includes(st.show) && (n.page === 'shifts' && n.tab < 2 || n.page === 'cal' && n.tab === 0); }, onCalS = () => onSh() && here().page === 'cal';
const SHS = [['Soonest first', 'Latest first', 'Longest first'], ['Latest first', 'Oldest first', 'Longest first']], shN = () => [st.f.sfs > 0 && !onCalS(), st.f.sfc, st.f.sfw > 0 && !onCalS(), st.f.sfk].filter(Boolean).length, shQ = () => String(v('sfq') || '').trim().toLowerCase();
const shIso = i => i.ex ? isoOf(i.ex) : isoOf({ d: (/(\w{3}, \w{3} \d+)/.exec(i.sub) || [])[1] || 'Today' }), shMin = i => i.ex && i.ex.min || (worked().find(w => w.t === i.title) || {}).min || 0, crsOf = t => (/^[A-Z]{2,5} \d{2,3}(?: Section \d+)?/.exec(t) || [''])[0];
const shWeek = [['Any time'], ['This week'], ['Next week'], ['Later']], shPast = [['Any time'], ['This week'], ['Earlier']];
function shPass(l) {
  const q = shQ(), past = here().tab === 1, w = st.f.sfw || 0, ok = i => { if (q && !`${i.title} ${i.sub} ${i.tag} ${i.ex ? `${i.ex.room} ${i.ex.prof}` : ''}`.toLowerCase().includes(q)) return false; if (st.f.sfc && !i.title.startsWith(st.f.sfc)) return false; if (!w) return true; const k = wkOf(shIso(i)); return past ? w === 1 ? k === 0 : k < 0 : w === 1 ? k === 0 : w === 2 ? k === 1 : k > 1; };
  const s = st.f.sfs || 0, by = s === 2 ? (a, b) => shMin(b) - shMin(a) : (a, b) => (shIso(a) < shIso(b) ? -1 : 1) * (past === (s === 0) ? -1 : 1); return l.filter(ok).sort(by);
}
{ const f = dirFind; dirFind = l => onSh() && !onCalS() ? shPass(l) : f(l); }
{ const f = seekable; seekable = () => !onSh() && f(); }
function shBar() {
  const n = shN(), what = onCalS() ? 'your calendar' : here().tab ? 'past shifts' : 'your shifts';
  return `<div class="finder shf"><label class="fq">${svg('M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l5 5', 19)}<span class="sr">Search ${what}</span><input id="f-sfq" data-f="sfq" type="search" autocomplete="off" placeholder="Search ${what}" value="${esc(v('sfq') || '')}"></label><button type="button" class="fbtn" aria-label="Sort and filter${n ? `, ${n} on` : ''}" data-a="${act(() => { st.over = 'sfil'; st.sheet = null; draw(); })}">${svg('M4 7h16M7 12h10M10 17h4', 21)}${n ? `<em>${n}</em>` : ''}</button></div>`;
}
{ const f = tabsBar; tabsBar = () => f() + (onSh() ? shBar() : ''); }
const segF = (h, key, l) => `<div class="fs"><h3>${h}</h3><div class="segm wide" role="group" aria-label="${h}">${l.map((x, i) => `<button type="button" aria-pressed="${(st.f[key] || 0) === i}" data-a="${act(() => { st.f[key] = i; draw(); })}">${x}</button>`).join('')}</div></div>`;
const chipF = (h, key, l) => l.length < 2 ? '' : `<div class="fs"><h3>${h}</h3><div class="chips">${[['', 'All'], ...l].map(([k, t]) => `<button type="button" class="chip" aria-pressed="${(st.f[key] || '') === k}" data-a="${act(() => { st.f[key] = k; draw(); })}">${esc(t)}</button>`).join('')}</div></div>`;
const shClear = () => ['sfq', 'sfs', 'sfc', 'sfw', 'sfk'].forEach(k => delete st.f[k]);
const veil = (title, html, foot) => `<div class="veil over"><section class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}" data-sc="over"><header class="filter"><h2>${esc(title)}</h2><button type="button" aria-label="Close" data-a="${act(() => { st.over = null; draw(); })}">${svg('M6 6l12 12M18 6L6 18')}</button></header>${html}<div class="acts">${foot}</div></section></div>`;
function shSheet() {
  const cal1 = onCalS(), past = here().tab === 1, all = cal1 ? [] : listOf('shifts', here().tab), cs = cal1 ? [...new Set(calAll().map(q => crsOf(q[1].t)).filter(Boolean))].sort() : [...new Set(all.map(i => crsOf(i.title)).filter(Boolean))].sort(), n = cal1 ? calHits().length : shPass(all).length;
  return veil('Sort and filter', `${cal1 ? chipF('Show', 'sfk', KEYS[st.role].map(q => [q[0], q[1]])) : segF('Sort', 'sfs', SHS[past ? 1 : 0]) + segF('When', 'sfw', (past ? shPast : shWeek).map(q => q[0]))}${chipF('Course', 'sfc', cs.map(c => [c, c]))}`,
    `<button type="button" class="btn main" data-a="${act(() => { st.over = null; draw(); })}">Show ${n}</button>${shN() || shQ() ? `<button type="button" class="btn" data-a="${act(() => { shClear(); draw(); })}">Clear</button>` : ''}`);
}
{ const f = overlay; overlay = function () { if (st.over !== 'sfil') return f(); if (!onSh() || st.auth) { st.over = null; return f(); } return shSheet(); }; }
// Leaving these pages clears the search, so nothing stays hidden
{ const f = draw; let last = ''; draw = function () { const k = `${st.role}${here().page}${here().tab}`; if (last !== k) { if (last) shClear(); last = k; } return f(); }; }
// ---- the calendar: the filter works on the days themselves, the search shows a list of days
const calPass = e => (!st.f.sfk || e.kind === st.f.sfk) && (!st.f.sfc || crsOf(e.t.replace(/^Finish /, '')) === st.f.sfc || e.t.includes(st.f.sfc));
{ const f = eventsOn; eventsOn = function (day) { const l = f(day); return onCalS() && !eventsOn.raw ? l.filter(calPass) : l; }; }
function calAll() { eventsOn.raw = 1; const out = []; try { for (let d = SEM.start; d <= SEM.finals[1]; d = addDays(d, 1)) eventsOn(d).forEach(e => out.push([d, e])); } finally { eventsOn.raw = 0; } return out; }
const calHits = () => { const q = shQ(); return calAll().filter(([d, e]) => calPass(e) && (!q || `${e.t} ${e.s || ''} ${label(d)}`.toLowerCase().includes(q))); };
{ const f = calView; calView = function (kind) { if (!onCalS() || !shQ() || kind === 'b') return f(kind); const l = calHits().sort((a, b) => (a[0] < TODAY) - (b[0] < TODAY) || (a[0] < b[0] ? -1 : 1)), top = l.slice(0, 40); let last = '';
  return `<div class="calv ${kind}" data-sc="calv"><div class="lhead">${title()}${tabsBar()}</div><p class="dirn" role="status">${l.length} found</p>${l.length ? `<div class="hits">${top.map(([d, e]) => `${d === last ? '' : (last = d, `<h2 class="grp">${d === TODAY ? 'Today' : label(d)}</h2>`)}${evB({ ...e, go: e.go || (() => { shClear(); setDay(d); draw(); }) }, '', 'flat')}`).join('')}</div>${l.length > 40 ? '<p class="cap">Showing the first 40. Add a word to narrow it down.</p>' : ''}` : `<div class="void"><h3>Nothing found</h3><p>Try a course, a room or a day.</p><button type="button" class="btn" data-a="${act(() => { shClear(); draw(); })}">Clear search</button></div>`}</div>`; }; }
{ const f = listPane; listPane = function (sel) { let h = f(sel); if (onSh() && (shQ() || shN()) && !shPass(listOf('shifts', here().tab)).length) h = h.replace(/<div class="void">[\s\S]*?<\/div>/, () => `<div class="void"><h3>No shift matches</h3><p>Change the search or clear the filters.</p><button type="button" class="btn" data-a="${act(() => { shClear(); draw(); })}">Clear all</button></div>`); return h; }; }
