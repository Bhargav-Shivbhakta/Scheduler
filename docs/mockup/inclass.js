// Courses shows only your classes. Everything for a class is inside that class. What spans all classes (time to approve, the next exams) starts from Home and the calendar.
MORE.prof.courses = [WEEKT, EXT, 'To approve', TOOLT, 'New exam', 'History', SHT];
{ const f = moreRows; moreRows = function () { return st.role === 'prof' && !isCls(here().page) && (views().home === 'courses') ? '' : f(); }; }
{ const f = subName; subName = t => t === WEEKT ? 'Work in all classes' : t === EXT ? 'All exams' : t === 'To approve' ? 'Time to approve' : t === SHT ? 'People and jobs' : f(t); }
// One count for every place that shows it: Home, the card and the class page
const toDoOf = c => { const p = tree.pages[clsPage(c)], l = p ? p.tabs.flatMap(q => q[1]) : [], ap = wList(c).length, fin = l.filter(i => i.grp === TOFIN && i.tone === 'warn').length, w = `${ap} time ${ap === 1 ? 'entry' : 'entries'} to approve`, x = `${fin} ${fin === 1 ? 'exam' : 'exams'} to finish`; return { ap, fin, n: ap + fin, l: [...(fin ? [x] : []), ...(ap ? [w] : [])] }; };
// The entries of one class, also the ones about extra time
const inCls = (c, i) => { const w = i.wid && db.oth.find(q => q.id === i.wid); return !!w && w.t.startsWith(c); };
function classLog(c) {
  const l = [...db.old, ...db.work, ...db.oth].filter(w => ['ok', 'cut', 'no'].includes(w.st) && w.t.startsWith(c)).sort((a, b) => isoOf({ d: a.d }) < isoOf({ d: b.d }) ? 1 : -1); if (!l.length) return null;
  return { ...it('P17', 'Approved time', 'What you decided in this class', `${l.length} ${l.length === 1 ? 'entry' : 'entries'}`, 'plain', html(() => sec('', `<div class="ppl">${l.map(w => `<div>${fc(w.who)}<span><b>${esc(w.who)}, ${hm(w.min)}<em>${w.st === 'ok' ? 'Approved' : w.rej ? 'Rejected' : `Corrected, was ${hm(w.was)}`}</em></b><span>${esc(`${w.t.slice(c.length + 2)}, ${w.d}`)}</span></span></div>`).join('')}</div>`)), N('info', 'To change a decision, ask Sam Ortiz. Every version stays on record.'), A(['Ask Sam Ortiz', 'ghost', { sheet: askSheet('prof') }])), nc: 1, dup: 1, grp: 'This week' };
}
// "Will this class have exams?" is a question of the class. Once an exam is posted, the answer is known
function declItem(c) {
  const o = db.courses[c], has = db.ex.some(e => e.c === c), a = has ? 'Exams on campus' : o.decl;
  return { ...it('P04', 'Exams this semester', a || 'Tell us once, by Feb 5', a ? 'Answered' : 'Not answered', a ? 'good' : 'warn', has ? N('good', `${c} has exams on campus. We know it from the exams you posted.`) : P('dcl' + c, 'This class has', ['Exams on campus', 'We look for people'], ['Online exams only', 'No workers needed'], ['No exams', '']), has ? null : A(['Confirm', 'main', () => { const x = ['Exams on campus', 'Online exams only', 'No exams'][v('dcl' + c)]; if (!x) return { keep: 'Choose one.' }; o.decl = x; st.f['dcl' + c] = null; tell('coord', `${c}: ${x.toLowerCase()}`, 'Declared by Prof. Chen', 'n'); return `Recorded for ${c}.`; }])), nc: 1, grp: 'More' };
}
// A new exam starts with what the class already tells us: its students, its room and its time
function preOf(c) {
  const m = classT(c)[0], s = db.sections.find(q => q.course === c) || {}, len = m ? m.b - m.a : 0; return !db.courses[c] ? {} : { students: String(db.courses[c].st), ...(m ? { start: hhmm(m.a) } : {}), ...(len > 0 ? { len: String(len) } : {}), ...(ROOMS[s.room] ? { room: s.room } : {}) };
}
const preF = f => { const o = { ...f }; Object.entries(preOf(f.course || 'CS 210')).forEach(([k, x]) => { if (o[k] == null) o[k] = x; }); return o; };
const preExam = (c, i) => { const o = preOf(c); return { ...i, b: i.b.map(b => !b || b.k !== 'I' ? b : { ...b, r: b.r.map(r => !(r[0] in o) ? r : r[2] === 'sel' ? [r[0], r[1], r[2], r[3], o[r[0]]] : [r[0], r[1], r[2], o[r[0]]]) }) }; };
{ const f = draftEx; draftEx = (q, id) => f(preF(q), id); }
{ const f = postExam; postExam = q => { const n = db.ex.length, m = f(preF(q)); if (db.ex.length > n) ['name', 'students', 'day', 'from', 'start', 'len', 'room'].forEach(k => delete q[k]); return m; }; }
{ const f = PEOPLE.prof.f; PEOPLE.prof.f = () => { const t = f(), all = p => t.pages[p].tabs.flatMap(q => q[1]), sh1 = all('courses'), mv = all('grading').find(i => /^Alex R\. moves/.test(i.title)), appr = all('grading').filter(i => i.id === 'P18'), sev = all('exams').find(i => i.title === 'Several rooms or groups');
  Object.values(db.courses).forEach(o => { if (o.decl === undefined) o.decl = ''; }); const ppl = ['People you prefer', 'Post a job', 'Who may come back'].map(x => sh1.find(i => i.title === x)).filter(Boolean);
  t.pages.courses.tabs = t.pages.courses.tabs.filter(q => q[0] !== SHT); t.pages.courses.tabs.push([SHT, [...ppl.map(i => ({ ...i, grp: 'People' }))]]);
  t.pages.exams.tabs.forEach(q => { q[1] = q[1].map(i => i.id === 'H01' ? preExam(v('course') || 'CS 210', i) : i); });
  LIST.forEach(c => { const p = t.pages[clsPage(c)]; if (!p) return; const T1 = n => p.tabs.find(q => q[0] === n), W = T1('Work'), E = T1('Exams'), M = T1('Team');
    { const n0 = W[1].filter(i => i.id === 'P18').length; W[1].splice(n0, 0, ...appr.filter(i => inCls(c, i) && !W[1].some(q => q.title === i.title && q.wid === i.wid)).map(i => ({ ...i, dup: 1 }))); const a1 = approveAll(c); if (a1) W[1].unshift({ ...a1, dup: 1, grp: ANS }); } if (mv && c === 'CS 160 Section 1') W[1].splice(W[1].filter(i => i.id === 'P18' || i.id === 'APPR').length, 0, { ...mv, dup: 1, nc: 1, grp: ANS });
    W[1].splice(W[1].findIndex(i => i.id === 'P12T') + 1, 0, ...[classLog(c)].filter(Boolean));
    E[1] = [...E[1].map(i => i.id === 'H01' ? preExam(c, i) : i), ...(sev ? [{ ...sev, dup: 1, nc: 1, grp: 'Add an exam' }] : []), declItem(c)];
    M[1].push(...ppl.map(i => ({ ...i, dup: 1, nc: 1, grp: 'More people' }))); });
  return t; }; }
ALSO.push(['prof', 'Exams this semester', 'which exams will you give declare online none'], ['prof', 'Approved time', 'history decided corrected rejected']);
// A link to one of your exams opens it inside its class
{ const f = follow; follow = ref => { const m = st.role === 'prof' && /^p:(\w+)$/.exec(String(ref)), e = m && X(m[1]); if (e && !e.gone && LIST.includes(e.c)) { tree = PEOPLE.prof.f(); const p = clsPage(e.c), i = tree.pages[p] && listOf(p, 2).find(q => q.title === full(e)); if (i) return go(p, 2, i.key); } return f(ref); }; }
