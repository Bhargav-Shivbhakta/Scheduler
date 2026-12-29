// Everything about you on one page. Settings live here too.
const PARENT = { cal: { isa: 'shifts', prof: 'exams' }, check: { prof: 'exams' }, hours: { isa: 'me' }, set: 'me', inbox: '', links: { admin: 'me' } };
const parentOf = page => { if (/^c\d+$/.test(page)) return 'courses'; const p = PARENT[page]; return typeof p === 'string' ? p : (p || {})[st.role] || ''; };
// Pages that share one tab bar
const JOIN = { isa: { shifts: [['shifts', 0], ['cal', 0], ['shifts', 1], ['cal', 1]], grading: [['grading', 0], ['grading', 5], ['grading', 4], ['grading', 1], ['grading', 3]] }, prof: { exams: [['exams', 0], ['cal', 0], ['exams', 1]] } };
const joined = page => /^c\d+$/.test(page) ? null : (JOIN[st.role] || {})[parentOf(page) || page] || null;
// Moving around: three views at most, always in full sight. The rest are named rows under the list. '*' means every part is its own page, opened from Profile.
const MORE = {
  isa: { shifts: ['Free time'], grading: ['Questions', 'TA duties'], inbox: ['Archive'], hours: '*' }, prof: { exams: ['New exam'], grading: ['History'], inbox: ['Announce', 'Archive'] },
  coord: { staff: ['Covered'], money: ['Ending soon'], inbox: ['Announce', 'Archive'], setup: ['Away'], people: ['Hiring'] }, admin: {}, owner: { unis: ['Their data'] },
};
const ABOUT = { Hiring: 'Open jobs and applications', 'Free time': 'Classes and time you keep free', 'TA duties': 'Labs and office hours', Archive: 'Older notices', 'Finish up': 'After the exam', History: 'What you approved', Reports: 'Send your week to your professor', Close: 'End of semester', Announce: 'Message your workers', Covered: 'Exams with a full team', 'Ending soon': 'Approvals about to end', Away: 'Who stands in for you', 'Their data': 'Export or delete' };
const SHORT = { 'My classes': 'Classes', 'My courses': 'Classes',  'Leftover hours': 'Leftover', 'Needs cover': 'To fill', Exceptions: 'To settle' };
function views(page = here().page) {
  const J = joined(page) || tree.pages[page].tabs.map((_, i) => [page, i]), g = joined(page) ? parentOf(page) || page : page, m = page === 'set' ? '*' : (MORE[st.role] || {})[g] || [], nm = ([p, i]) => tree.pages[p].tabs[i][0];
  return m === '*' ? { main: [], more: [], solo: true, home: null } : { main: J.filter(q => !m.includes(nm(q))), more: J.filter(q => m.includes(nm(q))), home: g, name: nm };
}
const inSub = () => { const n = here(), w = views(); return w.solo || w.more.some(q => q[0] === n.page && q[1] === n.tab); };
function moreRows() {
  const w = views(), l = w.more.filter(q => !['New exam', 'TA duties'].includes(w.name(q))); if (inSub() || !l.length) return '';
  return `<section class="also"><h2 class="grp">More in ${esc(tree.pages[w.home].t)}</h2><div>${l.map(q => { const t = w.name(q), n = tree.pages[q[0]].tabs[q[1]][1].length; return `<button type="button" class="ln" data-a="${act(() => { go(q[0], q[1]); draw(); })}"><span class="al"><b>${esc(t)}</b><span>${esc(ABOUT[t] || '')}</span></span><span>${n || ''}</span>${svg('M9 5l7 7-7 7', 17)}</button>`; }).join('')}</div></section>`;
}
const LINES = {
  isa: [['My work', ['hours', 0, 'Hours by week'], ['hours', 1, 'Timesheet'], ['hours', 2, 'My jobs'], ['hours', 3, 'Job openings'], ['grading', 4, 'Work history'], ['shifts', 1, 'Past shifts']]],
  prof: [['My work', ['courses', 0, 'My classes'], ['courses', 1, 'Workload and shared tools'], ['grading', 3, 'Approved work']]],
  coord: [['Department', ['money', 0, 'Budget'], ['money', 3, 'Payroll'], ['reports', 0, 'Reports'], ['setup', 0, 'Setup steps'], ['setup', 1, 'Classes and uploads'], ['setup', 2, 'Customize']]],
  admin: [['University', ['rules', 0, 'Rules'], ['links', 0, 'Connected systems'], ['dept', 1, 'Calendars']]],
  owner: [['Platform', ['release', 0, 'Releases'], ['release', 1, 'Health']]],
};
const PRIV = [['set', 'Privacy and policies', 'Privacy and policies']];
const SETS = [['set', 'Photo and contact', 'Photo and contact'], ['set', 'Notifications', 'Notifications'], ['set', 'Calendar link', 'Calendar link'], ['set', 'Text size and contrast', 'Text size and contrast'], ['set', 'Sign-in accounts', 'Sign-in accounts'], ['set', 'Devices', 'Devices'], ['set', 'Location', 'Location'], ['set', 'Report a concern', 'Report a concern']];
function openFrom(page, tab, key) { go(page, tab, key || null); here().from = 'me'; draw(); }
function findSet(t) { for (let i = 0; i < tree.pages.set.tabs.length; i++) { const x = listOf('set', i).find(q => q.title === t); if (x) return [i, x]; } return null; }
const line = (l, val, fn, tone) => `<button type="button" class="ln" data-a="${act(fn)}"><b>${esc(l)}</b><span class="${tone || ''}">${esc(val || '')}</span>${svg('M9 5l7 7-7 7', 17)}</button>`;
function meParts() {
  const p = PEOPLE[st.role], r = st.role, group = (h, html) => `<section class="grpc"><h2>${h}</h2><div>${html}</div></section>`;
  const sets = l => l.map(([, t, name]) => { const f = findSet(t); return f ? line(name, { 'Text size and contrast': TEXT[st.f['ez-text'] || 0][0], 'Privacy and policies': f[1].tag, 'Who sees my profile': f[1].tag, 'Devices': f[1].sub, Location: f[1].tag, 'Sign-in accounts': f[1].tag, 'Notifications': 'On' }[t] || '', () => openFrom('set', f[0], f[1].key), f[1].tone === 'blue' ? 'blue' : '') : ''; }).join('');
  const facts = { ta: [['Work email', 'dana.whitfield@demo.edu'], ['Coordinator', 'Sam Ortiz'], ['Course', 'CS 210, Prof. Chen'], ['Contract', '16 h a week, until May 14, 2027']], grader: [['Work email', 'hugo.reyes@demo.edu'], ['Coordinator', 'Sam Ortiz'], ['Courses', 'CS 107 and CS 210, Prof. Chen'], ['Weekly limit', '20 h, all campus jobs'], ['Access until', 'May 14, 2027']], isa: [['Coordinator', 'Sam Ortiz'], ['Can do', 'Exams and course work'], ['Access until', 'May 14, 2027']], prof: [['Coordinator', 'Sam Ortiz'], ['Teaching assistant', 'Dana Whitfield']], coord: [['University admin', 'Jordan Lee'], ['Approves up to', '$' + db.sam.max]], admin: [['Second admin', 'Pat Quinn']], owner: [['Universities', String(1 + db.unis.length)]] }[r];
  const id = `<h1 class="met">My profile</h1><section class="idc">${HILLS}<div class="pic">${db.photo[r] ? `<img src="${esc(db.photo[r])}" alt="Photo of ${p.name}">` : `<span aria-hidden="true">${p.init}</span>`}</div><h2>${p.name}</h2><p>${r === 'isa' || r === 'ta' ? roleSay() : p.role}</p><p>${p.org}</p></section><dl class="facts mef">${facts.map(([a, b]) => `<div><dt>${a}</dt><dd>${esc(b)}</dd></div>`).join('')}</dl>`;
  const none = st.show === 'empty', past = r === 'isa' && !none ? worked().length : 0, work = none ? 0 : hist().reduce((s, w) => s + w.min, 0);
  const nums = l => `<section class="nums"><h2>${r === 'isa' ? 'This semester' : tree.glance}</h2><div>${l.map(([a, b]) => `<div><strong>${esc(b)}</strong><span>${esc(a)}</span></div>`).join('')}</div></section>`;
  const mine0 = r === 'isa' ? weekCard() + nums([['Exams worked', past], ['Hours counted', hm(none ? 0 : db.last + db.counted[0]).replace(/ h.*/, ' h')], ['Course work logged', hm(work)]]) : nums(tree.stats);
  const work0 = LINES[r].map(([h, ...l]) => group(h, l.filter(([pg, t]) => tree.pages[pg] && tree.pages[pg].tabs[t]).map(([pg, t, name]) => { const q = listOf(pg, t); return line(name, { 'Hours by week': '', 'Past shifts': `${past} worked` }[name] ?? (none ? '' : q.length > 1 ? String(q.length) : q[0] ? q[0].tag : ''), () => openFrom(pg, t, q.length === 1 && G0 && ['phone', 'cover'].includes(G0.mode) ? q[0].key : null)); }).join(''))).join('');
  const sw = findSet('Switch or sign out'), out = `<section class="grpc"><div>${['isa', 'ta', 'grader'].includes(r) ? '' : line('Switch role', p.role, () => { openFrom('set', sw[0], sw[1].key); })}<button type="button" class="ln red" data-a="${act(() => { st.auth = 'L01'; st.landAt = Date.now(); draw(); })}"><b>Sign out</b></button></div></section>${r !== 'owner' && onSwitch('O03Trial0') ? '<p class="fine">Quarters early access, until May 14</p>' : ''}`;
  return { id, mine0, work0, priv: group('Privacy', sets(PRIV)), sets: group('Settings', sets(SETS)), out };
}
function meView(kind) {
  const m = meParts();
  if (kind === 'a') return `<div class="mev" data-sc="me">${m.id}${m.mine0}</div>`; if (kind === 'b') return `<div class="mev" data-sc="me2">${m.work0}${m.priv}${m.sets}${m.out}</div>`;
  if (kind === 'wide') return `<div class="mev wide" data-sc="me"><div>${m.id}${m.mine0}</div><div>${m.work0}${m.priv}</div><div>${m.sets}${m.out}</div></div>`;
  return `<div class="mev" data-sc="me">${m.id}${['coord', 'admin'].includes(st.role) ? m.work0 + m.mine0 : m.mine0 + m.work0}${m.sets}${m.priv}${m.out}</div>`;
}
let title = () => { if (clsAt()) return clsTitle(clsAt()); const n = here(), w = views(), sub = inSub(); return `<div class="lt"><h1>${esc(sub ? subName(tree.pages[n.page].tabs[n.tab][0]) : tree.pages[w.home].t)}</h1>${sub ? '' : addBtn(n.page)}</div>`; };
const view = kind => viewOf() === 'me' ? meView(kind) : viewOf() === 'cls' ? classGrid(kind) : calView(kind);
