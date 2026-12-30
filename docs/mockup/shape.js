// The professor's three work areas. Work: one week at a time. Courses: everything about a class in that class. Exams: one page for each exam.
const ANS = 'Needs your answer', WEEKT = 'Tracker', TOOLT = 'Plan and assign', MYC = 'My classes', SHT = 'Shared tools', EXT = 'All exams', TOFIN = 'To finish', NOPOST = 'Not posted yet';
const wkSel = () => st.f.wks === 'all' ? 'all' : Math.max(0, +(st.f.wks || 0));
const weekOn = () => planOn() && st.role === 'prof' && here().page === 'grading' && here().tab === 0 && st.show === 'normal';
const inWeek = i => !weekOn() || wkSel() === 'all' || (i.wkn == null ? wkSel() === 0 : i.wkn === wkSel());
const wkMax = () => Math.max(1, ...tree.pages.grading.tabs[0][1].map(i => i.wkn || 0));
function setWeek(w) { st.f.wks = w; st.sheet = null; const l = listOf('grading', 0).filter(inWeek); here().item = G0 && ['phone', 'cover'].includes(G0.mode) || !l.length ? null : l[0].key; st.list = false; draw(); }
function weekNav() {
  if (!weekOn() || onPage()) return ''; const w = wkSel(), all = w === 'all', k = all ? 0 : w, l = listOf('grading', 0).filter(inWeek), a = l.filter(i => i.grp === ANS && i.id !== 'APPR').length, b = l.filter(i => i.grp !== ANS).length;
  const arrow = (d, dis, lab, to) => `<button type="button" class="ib" aria-label="${lab}"${dis ? ' disabled' : ''} data-a="${act(() => setWeek(to))}">${svg(d, 20)}</button>`;
  return `<section class="wkn" aria-label="Week">${arrow('M15 5l-7 7 7 7', all || k === 0, 'Week before', k - 1)}<div role="status"><b>${all ? 'All weeks' : k === 0 ? 'This week' : k === 1 ? 'Next week' : wkLabel(k)}</b><span>${[!all && k < 2 && !a && wkLabel(k), a && `${a} to answer`, `${b} to finish`].filter(Boolean).join(', ')}</span></div>${arrow('M9 5l7 7-7 7', all || k >= wkMax(), 'Week after', k + 1)}<button type="button" class="tb" aria-pressed="${all}" data-a="${act(() => setWeek(all ? 0 : 'all'))}">All</button></section>`;
}
// ---- one page for each exam
const TEAMT = /^(Add my TA|Message team|Change staffing|Remove someone)/, stageOf = e => st.f['xs' + e.id] || (e.id === 'e1' && db.moment !== 'am' ? 'Check-in' : 'Team');
const stageBar = e => html(() => `<div class="segm wide xst" role="group" aria-label="Parts of this exam">${['Team', 'Check-in', 'Details'].map(s => `<button type="button" aria-pressed="${stageOf(e) === s}" data-a="${act(() => { st.f['xs' + e.id] = s; st.sheet = null; draw(); })}">${s}</button>`).join('')}</div>`);
const joinTools = l => { const r = [], seen = new Set(); l.flatMap(b => b.r).forEach(x => { if (x && !seen.has(x[0])) { seen.add(x[0]); r.push(x); } }); return r.length ? { ...l[0], r } : null; };
function examPage(i, e, C) {
  const B = i.b.filter(Boolean), H = B.filter(b => b.k === 'HTML'), T = B.find(b => b.k === 'TOOLS'), tools1 = f => T && T.r.some(f) ? { ...T, r: T.r.filter(f) } : null, s = stageOf(e), own = e.id === 'e1' && C.length;
  const others = B.filter(b => !['HTML', 'TOOLS', 'S', 'N'].includes(b.k) && !(b.k === 'A' && b.r.every(r => /check-in|end codes/i.test(r[0])))), notes = B.filter(b => b.k === 'N');
  const part = s === 'Team' ? [...H.slice(1), ...B.filter(b => b.k === 'S'), ...others, tools1(r => TEAMT.test(r[0]))]
    : s === 'Check-in' ? own ? (() => { const all = C.flatMap(q => [q.id === 'H09' ? html(() => '<h3 class="xrun">Run the exam</h3>') : q.id === 'H12' ? html(() => '<h3 class="xrun">Saved without a connection</h3>') : null, ...q.b.filter(Boolean).filter(b => b.k !== 'TOOLS' && !(q.id === 'H09' && b.k === 'HTML'))]), t = C.flatMap(q => q.b.filter(b => b && b.k === 'TOOLS')); return [...all, joinTools(t)]; })() : [N('info', `Check-in opens ${db.policy.ciOpen} minutes before the exam, on ${label(isoOf(e))} at ${clk(span(e)[0] - db.policy.ciOpen)}. The codes show up here by themselves.`)]
    : [F(['When', when(e)], ['Room', e.room], ['Students', String(e.st)], ['Workers', `${e.seats.length - open(e)} of ${e.seats.length}`], ['Run by', e.lead || 'You']), tools1(r => !TEAMT.test(r[0]))];
  const late = b => /can't be moved|can't be changed/.test(b.t || ''); i.alt = T ? T.r.map(x => x[0]).join(' ') : ''; i.b = [stageBar(e), ...(s === 'Team' ? [...notes.filter(b => !late(b)), H[0]] : s === 'Details' ? notes.filter(late) : []), ...part]; return i;
}
function planPage(i) {                              // an exam with a date that workers can't see yet
  const k = 'ue' + i.id, n = i.n - seatsOf(i), had = postedOf(i).length, mt = meetOn(i.c, i.due), st0 = mt ? hhm(mt.a) : '13:00', len = v(k + 'l') || (mt ? String(Math.min(mt.b - mt.a, 180)) : i.kind === 'Exam' ? '120' : '60'), room = v(k + 'r') || roomFor(n, i.due, toMin(v(k + 's') || st0), +len || 60, i.c);
  const PQ = () => ({ course: i.c, name: had ? `${i.t}, group ${had + 1}` : i.t, day: i.due, start: v(k + 's') || st0, len: String(len), room, students: String(n), from: i.id });
  return { ...it('H05', `${i.c} ${i.t}${had ? `, group ${had + 1}` : ''}`, `${label(i.due)}, ${had ? `${n} students left` : `${n} students`}`, 'Post it', 'blue', N('info', 'Workers can\'t see this exam yet. Post it and we look for people right away.'), F(['Day', label(i.due)], ['Students', String(n)], ['Workers', String(need(n))]), I([k + 's', meetOn(i.c, i.due) ? 'Start time, from your class times' : 'Start time', 'time', st0], [k + 'l', 'Minutes', 'num', len], [k + 'r', 'Room', 'text', room]), teamPick(k, () => PQ()),
    A(['Post this exam', 'main', () => { const m = postTeam(PQ(), k); if (m.keep) return m; if (!m.startsWith('Posted')) return { keep: m }; ['s', 'l', 'r'].forEach(x => delete st.f[k + x]); return m; }], ['Change the date or who grades', 'ghost', () => { goItem('grading', WEEKT, `${i.c} ${i.t}`); return { fill: 1 }; }])), grp: NOPOST, nc: 1 };
}
// ---- one place for each class
const ownKeys = ['sylc', 'cpc', 'howc', 'cwc', 'course'], bare = i => ({ ...i, dup: 1, b: i.b.map(b => b && b.k === 'I' ? (r => r.length ? { ...b, r } : null)(b.r.filter(x => !(Array.isArray(x) && ownKeys.includes(x[0])))) : b) });
const isCls = p => /^c\d+$/.test(p), clsAt = (p = here().page) => ['prof', 'coord'].includes(st.role) && isCls(p) ? classList()[+p.slice(1)] : null, clsPage = c => 'c' + clsNo(c), small1 = () => G0 && ['phone', 'cover'].includes(G0.mode);
// Opens a class: the item with that title, or one of its parts
function goClass(c, title, part = 0) {
  const p = clsPage(c); if (!tree.pages[p]) tree = PEOPLE[st.role].f(); if (title) for (const k of [part, 0, 1, 2, 3, 4]) { const x = listOf(p, k).find(i => i.title === title); if (x) return go(p, k, x.key); } go(p, part);
}
const clsKeys = c => { Object.assign(st.f, { sylc: c, cpc: c, howc: c, cwc: c, course: c, bac: c, pxc: c }); }, clsClear = () => ['sylc', 'cpc', 'howc', 'cwc', 'course', 'bac', 'pxc'].forEach(k => delete st.f[k]);
function shapeProf(t) {
  const P = t.pages, tabOf = (p, n) => (P[p].tabs.find(q => q[0] === n) || [0, []])[1];
  // Work
  const ans = [...tabOf('grading', 'To check'), ...tabOf('grading', 'Leftover hours')], as = tabOf('grading', 'Assign'), tool = as.filter(i => ['Do it fast', 'More'].includes(i.grp)), work = as.filter(i => !tool.includes(i));
  ans.forEach(i => { i.grp = ANS; i.wkn = 0; });
  work.forEach(i => { const d = db.items.find(q => q.ok && `${q.c} ${q.t}` === i.title); i.wkn = d && d.due ? Math.max(0, wkOf(byOf(d))) : 0; i.nc = 1; i.grp = i.wkn === 0 ? 'Finish this week' : i.wkn === 1 ? 'Finish next week' : `Finish ${wkLabel(i.wkn)}`; });
  work.sort((a, b) => a.wkn - b.wkn); P.grading.tabs = [[WEEKT, [...ans, ...work]], [TOOLT, tool], ['History', tabOf('grading', 'History')]];
  // Courses
  const my = tabOf('courses', 'My courses'), pl = tabOf('courses', 'Plan'), tm = tabOf('courses', 'Team'), cl = tabOf('courses', 'Close'), id = (l, x) => l.filter(i => i.id === x), g = (l, n) => l.filter(Boolean).map(i => ({ ...i, grp: n })), used = new Set();
  const pages = LIST.map(c => { const has = i => i.title.includes(c) || i.sub.includes(c), team = tm.filter(i => i.id === 'P09' && /^Helps with/.test(i.sub) && i.sub.includes(c)).map(i => { const d = used.has(i.title); used.add(i.title); return { ...i, dup: d, nc: 1 }; }), dates = pl.filter(i => i.grp === 'Dates to confirm' || / clear dates? in /.test(i.title)).filter(has);
    const too = l => l.filter(Boolean).map(i => ({ ...i, dup: 1 })), W = P.grading.tabs[0][1].filter(i => i.id !== 'APPR' && has(i)), tl = tool.filter(i => ['Create work', 'Assign many at once', 'Repeating tasks'].includes(i.title));
    return [c, dates, W, tl, team, tool.filter(i => ['P15', 'P12'].includes(i.id) && !tl.includes(i) && i.title !== 'Schedule' && has(i)), too, my.find(i => i.title.startsWith(c))]; });
  const inOne = new Set([...my, ...tm.filter(i => /^Helps with/.test(i.sub) && used.has(i.title)), ...pages.flatMap(q => q[1]), ...cl.filter(i => LIST.some(c => i.title === `Close ${c}`))].map(i => i.id + i.title)), rest = [...pl, ...tm, ...cl].filter(i => !inOne.has(i.id + i.title));
  const G1 = i => i.id === 'P05' ? 'Start a class' : ['P09', 'P10', 'P11'].includes(i.id) ? 'People' : 'For every class'; P.courses.tabs = [[MYC, []], [SHT, ['Start a class', 'For every class', 'People'].flatMap(n => g(rest.filter(i => G1(i) === n), n))]];
  // Exams
  const up = tabOf('exams', 'Coming up'), C = P.check.tabs[0][1], fin = P.check.tabs.slice(1).flatMap(q => q[1]);
  up.forEach(i => { const e = i.id === 'H07' && exOf(i.title); if (!e) return; examPage(i, e, C); i.grp = isoOf(e) === TODAY ? 'Today' : 'Coming up'; });
  fin.forEach(i => { i.grp = TOFIN; }); C.forEach(i => { i.dup = 0; });
  P.exams.tabs = [[EXT, [...(db.moment === 'am' ? [...fin, ...up] : [...up.filter(i => i.grp === 'Today'), ...fin, ...up.filter(i => i.grp !== 'Today')]), ...toPost().map(planPage)]], ...P.exams.tabs.filter(q => q[0] !== 'Coming up')];
  // Each class is a place of its own: everything for it, and nothing else
  const EX = P.exams.tabs[0][1], NEW = (P.exams.tabs.find(q => q[0] === 'New exam') || [0, []])[1];
  pages.forEach(([c, dates, W, tl, team, more, too, own], k) => { P['c' + k] = { t: c, tabs: [
    ['Overview', [...g([own], 'Steps').map(i => ({ ...i, nc: 1 })), ...g(dates.map(i => ({ ...i, cls: c, sub: i.sub.replace(`${c}. `, '') })), 'Dates to confirm')]],
    ['Work', [...too(W), ...too(g(tl, 'Plan and assign').map(bare)).map(i => ({ ...i, nc: 1 }))]],
    ['Exams', [...too(EX.filter(i => i.title.startsWith(c))).map(i => ({ ...i, nc: i.grp === TOFIN || i.grp === NOPOST ? 0 : 1 })), ...too(g(NEW.filter(i => ['Create an exam', 'Post exams'].includes(i.title)), 'Add an exam').map(bare)).map(i => ({ ...i, nc: 1 }))]],
    ['Team', [...g(team, 'Workers'), ...too(g(more, 'More')).map(i => ({ ...i, nc: 1 }))]],
    ['Setup', [...g([copySec(c), ...id(pl, 'P05').map(bare).map(i => ({ ...i, tag: i.title === 'Add a syllabus' ? db.courses[c].syl ? 'Added' : 'Start' : 'Fall 2026', tone: 'plain' })), ...id(pl, 'P07').map(bare)], 'Set up'), ...g(cl.filter(i => i.title === `Close ${c}`), 'End of semester')].map(i => ({ ...i, nc: 1 }))]] }; });
  return t;
}
const GORD = [TOFIN, 'Today', 'Coming up', NOPOST], gAt = g => g === 'Today' && db.moment !== 'am' ? -1 : GORD.indexOf(g);   // a running exam comes first
// Old links to the check-in page open the exam itself
function toExam(tab, item) {
  const l = listOf('exams', 0); if (tab > 0) { const w = P0fin().find(i => i.key === item), x = w ? l.find(i => i.title === w.title && i.grp === TOFIN) : l.find(i => i.grp === TOFIN); return x ? ['exams', 0, x.key] : ['exams', 0, null]; }
  const e = X('e1'), x = e && l.find(i => i.title === full(e)); if (!x) return null; st.f.xse1 = 'Check-in'; return ['exams', 0, x.key];
}
const P0fin = () => tree.pages.check.tabs.slice(1).flatMap((_, k) => listOf('check', k + 1));
{ const f = PEOPLE.prof.f; PEOPLE.prof.f = () => { const n = st.role === 'prof' && st.nav ? here() : null; const c = n && clsAt(n.page); if (c) clsKeys(c); return shapeProf(f()); }; }
{ const f = setMoment; setMoment = m => { Object.keys(st.f || {}).filter(k => /^xse/.test(k)).forEach(k => delete st.f[k]); return f(m); }; }
// ---- Courses: a card for every class, however many there are
function classCard1(c) {
  const l = classSteps(c), n = l.filter(q => q[2]).length, shut = (db.shut || {})[c], o = db.courses[c], k = clsPage(c), P = tree.pages[k], todo1 = P ? P.tabs.reduce((s, q) => s + q[1].filter(i => !i.nc && (i.grp !== 'Finish this week')).length, 0) : 0, e = db.ex.filter(x => x.c === c && isoOf(x) >= TODAY).sort((a, b) => isoOf(a) < isoOf(b) ? -1 : 1)[0], nx = l.findIndex((q, j) => !q[2] && j < l.length - 1);
  return `<button type="button" class="ccd ${shut ? 'shut' : ''}" data-a="${act(() => { goClass(c); draw(); })}"><span class="ccd-h ${tint(c)}"><span><b>${esc(c)}</b><span>${esc([clsMeet(c), `${o.st} students`].filter(Boolean).join(', '))}</span></span>${quartersH(shut ? 1 : n / l.length, 'cq')}</span><span class="ccd-b"><span><i>${svg(ICON.exams, 18)}</i>${e ? `${esc(e.n || full(e).replace(`${c} `, ''))}, ${isoOf(e) === TODAY ? 'today' : esc(label(isoOf(e)))}` : 'No exam posted'}</span><span><i>${svg(shut || nx < 0 ? 'M5 12.500l4.500 4.500L19 7.500' : 'M5 12h13M13 7l5 5-5 5', 18)}</i><span>${shut ? 'Closed' : nx < 0 ? 'Up to date' : nx === 0 && planOn() ? 'Add a syllabus' : `Next: ${esc(l[nx][0].toLowerCase())}`}</span>${todo1 && !shut ? `<em>${todo1} to do</em>` : ''}</span></span></button>`;
}
function classGrid(kind) {
  if (kind === 'b') return `<div class="mev" data-sc="cgb">${needCard()}</div>`; const on1 = LIST.filter(c => !(db.shut || {})[c]), off1 = LIST.filter(c => (db.shut || {})[c]);
  return `<div class="cgv" data-sc="cg"><div class="lhead">${title()}${tabsBar()}${pageBar()}</div>${onPage() ? pageHits() : st.show === 'empty' ? emptyList() : `<div class="cgr">${on1.map(classCard1).join('')}</div>${off1.length ? `<h2 class="grp">Closed</h2><div class="cgr">${off1.map(classCard1).join('')}</div>` : ''}<p class="cgn">Your classes come from your department. <button type="button" class="lnk" data-a="${act(() => { follow('dm:Sam Ortiz'); here().from = 'courses'; draw(); })}">Missing one? Message Sam</button></p>`}</div>`;
}
// The name of the open class is also the way to the next one
const clsTitle = c => `<div class="lt"><label class="clsw"><span class="sr">Class</span><select id="clsw">${classList().map(q => `<option${q === c ? ' selected' : ''}>${esc(q)}</option>`).join('')}</select><h1 aria-hidden="true">${esc(c)}${classList().length > 1 ? svg('M6 9.500l6 6 6-6', 20) : ''}</h1></label>${clsAdd()}</div>`;
const clsAdd = () => { if (st.role !== 'prof') return ''; const a = { 1: planOn() ? ['Create', 'Create work'] : ['New task', 'Repeating tasks'], 2: ['New exam', 'Create an exam'] }[here().tab], c = clsAt(); return a && !(db.shut || {})[c] ? `<button type="button" class="btn add" data-a="${act(() => { goClass(c, a[1]); draw(); })}">${svg('M12 5v14M5 12h14', 18)}${a[0]}</button>` : ''; };
document.addEventListener('change', e => { if (e.target.id === 'clsw') { const k = here().tab; goClass(e.target.value, null, k); draw(); } });
// On a small screen the steps are the first thing you see in a class
const clsSteps1 = () => { const c = clsAt(); if (!c || here().tab !== 0 || !small1() || st.show !== 'normal') return ''; const i = listOf(here().page, 0)[0], n = here(); return i ? `<div class="cov">${i.b.filter(Boolean).filter(b => b.k !== 'A' || !/^Next/.test(b.r[0][0]) || b.r.length > 1).map(b => block(b, { id: i.id, key: st.role + n.page + n.tab + i.key })).join('')}</div>` : ''; };
// My classes are the sections the university gave me. A new one gets its card by itself, and one I no longer teach leaves.
function syncMine() {
  fixSecs(db.sections, db.courses);
  const own = [...new Set(db.sections.filter(q => q.prof === 'Prof. Chen').map(q => q.course))], now = [...LIST.filter(c => own.includes(c)), ...['CS 160 Section 1', 'CS 160 Section 2', 'CS 210', 'CS 107'].filter(c => own.includes(c) && !LIST.includes(c)), ...own.filter(c => !LIST.includes(c) && !['CS 160 Section 1', 'CS 160 Section 2', 'CS 210', 'CS 107'].includes(c))];
  now.sort((a, b) => baseC(a) === baseC(b) ? a < b ? -1 : 1 : now.findIndex(q => baseC(q) === baseC(a)) - now.findIndex(q => baseC(q) === baseC(b)));
  if (now.length && now.join() !== LIST.join()) LIST.splice(0, LIST.length, ...now);
  LIST.forEach(c => { const l = db.sections.filter(q => q.course === c && q.prof === 'Prof. Chen'); if (!db.courses[c]) db.courses[c] = { st: l.reduce((n, q) => n + q.st, 0), syl: null }; if (!db.team[c]) db.team[c] = {}; });
}
{ const f = draw; draw = function () { syncMine(); if (st.role === 'prof' && isCls(here().page) && !LIST[+here().page.slice(1)]) go('courses'); return f(); }; }
{ const f = PEOPLE.prof.f; PEOPLE.prof.f = () => { syncMine(); return f(); }; }
clsSteps1.on = i => i.id === 'P03' && !!clsAt() && small1();
// ---- to see it full: a professor with eight classes
const MANY = { 'CS 260': [60, 1], 'CS 310': [90, 2], 'CS 320': [45, 1], 'CS 450': [70, 1], 'CS 530': [35, 1] };
{ const f = control; control = (c, x) => { if (c === 'show' && x === 'many') { f('reset'); Object.entries(MANY).forEach(([k, [n, sec]], j) => { for (let q = 1; q <= sec; q++) db.sections.push({ course: k, sec: String(q), prof: 'Prof. Chen', room: 'Hall 101', st: n / sec }); db.team[k] = { [['Cam L.', 'Fay K.', 'Gus N.'][j % 3]]: [180] }; }); syncMine(); st.role = 'prof'; tree = PEOPLE.prof.f(); go('courses'); return draw(); } return f(c, x); }; }
