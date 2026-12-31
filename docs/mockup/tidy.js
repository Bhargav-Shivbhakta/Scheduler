// A professor's screens, checked as a professor: nothing twice, nothing that contradicts itself, nothing without a use.
const dayOf = w => isoOf({ d: w.d }), rowsC = c => [...db.old, ...db.work, ...db.oth].filter(w => w.t.startsWith(c) && !['no', 'draft'].includes(w.st)), short1 = (c, s) => s.split(`${c}, `).join('');
// Who is in this class, what they do and how much this week. Only this class, never another job
function crewT(c) {
  const wk0 = rowsC(c).filter(w => wkOf(dayOf(w)) === 0), l = peopleOf(c), tas = taMine().filter(t => t.c === c).map(t => t.n), all = [...new Set([...tas, ...l])];
  return all.length ? T('Who does what', ['Name', 'Role', 'Exams ahead', 'Time this week'], ...all.map(n => [n, isTA(n) ? 'TA' : 'ISA', String(db.ex.filter(e => e.c === c && isoOf(e) >= TODAY && e.seats.includes(n)).length), hm(wk0.filter(w => w.who === n || n === ME && !w.who).reduce((s, w) => s + w.min, 0))])) : N('info', 'Nobody is on this class yet. Post a job, or ask Sam Ortiz.');
}
// A job post starts with the class you are in
function jobItem(c, i) {
  const k = 'jt' + c, n0 = `ISA, ${c}`; return { ...i, sub: n0, tag: 'New', tone: 'blue', b: [I([k, 'Job', 'text', n0], ['jh', 'Hours a week', 'num', '6']), P('jw', 'From', ['Now', 'Until the end of the semester'], ['Finals only', 'May 3 to 14']), A(['Send for approval', 'main', () => { const t = (v(k) || '').trim() || n0; delete st.f[k]; return ask('prof', 'Job post: ' + t, '', 0, { do: 'job', t, h: v('jh') || 6, end: ['May 14', 'May 14, from May 3'][v('jw') || 0] }); }])] };
}
// What waits in this class, beside its steps, so the first page of a class is never empty
function firstOf(c, p) {
  const all = p.tabs.flatMap(q => q[1]), wait = [...all.filter(i => i.grp === TOFIN && i.tone === 'warn'), ...(all.some(i => i.id === 'APPR') ? all.filter(i => i.id === 'APPR') : all.filter(i => i.id === 'P18').slice(0, 3))], ne = all.find(i => i.id === 'H07' && ['Today', 'Coming up'].includes(i.grp)), as1 = (i, grp) => ({ ...i, grp, dup: 1, nc: 1, ov: 1 });
  return [...wait.map(i => as1(i, 'Waiting for you')), ...(ne ? [as1(ne, 'Next exam')] : [])];
}
{ const f = PEOPLE.prof.f; PEOPLE.prof.f = () => { const t = f(), EX = t.pages.exams.tabs[0][1];
  EX.forEach(i => { if (i.title !== 'CS 210 Quiz 1' || db.flags.ran210) return; const a = i.b.find(b => b && b.k === 'A' && b.r[0][0] === 'Confirm'); if (!a) return; const g = a.r[0][2]; a.r = [['Confirm', 'main', () => ['Fay K.', 'Gus N.'].some((_, k) => st.g['r210' + k]) ? g() : { keep: 'Turn on everyone who was there, or choose Nobody was there.' }], ['Nobody was there', 'ghost', () => { delete st.g.r2100; delete st.g.r2101; return g(); }]]; });
  const done = i => i.grp === TOFIN && i.tone !== 'warn', late = l => [...l.filter(i => !done(i)), ...l.filter(done).map(i => ({ ...i, nc: 1, grp: 'Finished' }))]; t.pages.exams.tabs[0][1] = late(EX);
  LIST.forEach(c => { const p = t.pages[clsPage(c)]; if (!p) return; const T1 = n => p.tabs.find(q => q[0] === n), O = T1('Overview'), W = T1('Work'), E = T1('Exams'), M = T1('Team');
    E[1] = E[1].map(i => { const x = EX.find(q => q.title === i.title && q.id === i.id && q.grp === i.grp); return x ? { ...x, dup: 1, nc: x.grp === TOFIN && x.tone !== 'warn' ? 1 : i.nc } : i; });
    E[1] = late(E[1]); const any = E[1].some(i => i.id === 'H07' || i.id === 'H16'); E[1].forEach(i => { if (i.id === 'H01' && any) i.hid = 1; if (i.title === 'Several rooms or groups') { i.tag = 'New'; i.tone = 'blue'; i.sub = 'One exam in more than one room'; if (db.draft.c !== c) i.b = i.b.map(b => b && b.k === 'I' ? { ...b, r: b.r.map(r => r[0] === 'dst' ? [r[0], r[1], r[2], String(db.courses[c].st)] : r) } : b && b.k === 'A' ? { ...b, r: b.r.map(r => typeof r[2] !== 'function' ? r : [r[0], r[1], () => { if (st.f.dst == null) st.f.dst = String(db.courses[c].st); return r[2](); }]) } : b); } });
    W[1].forEach(i => { if (i.id === 'P18') i.title = short1(c, i.title); if (i.id === 'P12T') i.title = 'Time this week'; });
    M[1] = M[1].map(i => i.id === 'TAR' ? { ...i, sub: 'Who does what this week', b: [crewT(c), ...i.b.filter(b => b && b.k === 'T'), N('info', 'You see the time for this class only. TAs are paid by their contract, so you can add them to your exams yourself. ISAs claim shifts.')] } : i.title === 'Post a job' ? jobItem(c, i) : i);
    const d = M[1].findIndex(i => i.title === 'TA duties'); if (d >= 0) { const [x] = M[1].splice(d, 1), at = W[1].findIndex(i => i.title === 'Planned tasks'); W[1].splice(at + 1, 0, { ...x, title: 'TA hours', sub: 'Planned and recorded, Dana Whitfield', grp: W[1][at] ? W[1][at].grp : 'This week', nc: 1 }); }
    O[1].forEach(i => { if (i.id === 'P03') i.grp = 'This class'; }); O[1].push(...firstOf(c, p)); });
  return t; }; }
{ const f = clsSteps1.on; clsSteps1.on = i => f(i) || !!i.ov && !!clsAt() && small1(); }
// Everything about an exam opens inside its class, also on the day itself
{ const f = toExam; toExam = (tab, item) => { const x = f(tab, item), i = x && x[2] && listOf(x[0], x[1]).find(q => q.key === x[2]), c = i && LIST.find(q => i.title.startsWith(q)), y = c && tree.pages[clsPage(c)] && listOf(clsPage(c), 2).find(q => q.title === i.title); return y ? [clsPage(c), 2, y.key] : x; }; }
// The professor's calendar: exams that are over stay on it, and class times show, as they do for a student
const PASTX = [['2027-01-28', 'CS 210 Quiz 1', 900, 960], ['2027-01-22', 'CS 107 Quiz 2', 840, 960]];
{ const f = eventsOn; eventsOn = day => { const l = f(day); if (st.role !== 'prof' || st.show === 'empty') return l; const open1 = fn => () => { tree = PEOPLE.prof.f(); fn(); here().from = 'cal'; draw(); };
  l.forEach(e => { const x = db.ex.find(q => isoOf(q) === day && full(q) === e.t); if (x) e.go = open1(() => follow('p:' + x.id)); });
  PASTX.filter(q => q[0] === day).forEach(([, t, a, b]) => { const c = LIST.find(q => t.startsWith(q)), i = c && tree.pages[clsPage(c)] && listOf(clsPage(c), 2).find(q => q.title === t); if (i) l.push({ t, s: i.tag, a, b, kind: ['Answered', 'Sent', 'Done'].includes(i.tag) ? 'shift' : 'need', go: open1(() => goClass(c, t, 2)) }); });
  if (day >= SEM.start && day <= SEM.lastClass && !inBreak(day) && !holidayAt(day)) LIST.forEach(c => { if (meetOn(c, day) || (db.shut || {})[c]) return; classT(c).filter(q => q.d.includes(DAY[dow(day)]) && !l.some(e => e.t.startsWith(c) && e.a != null && e.a < q.b && q.a < e.b)).forEach(q => l.push({ t: c.replace(' Section ', ', Sec '), s: 'Class', a: q.a, b: q.b, kind: 'class', go: open1(() => goClass(c)) })); });
  return l; }; }
KEYS.prof.splice(0, KEYS.prof.length, ['shift', 'Exam, ready'], ['need', 'Exam, needs you or people'], ['class', 'Class']);
