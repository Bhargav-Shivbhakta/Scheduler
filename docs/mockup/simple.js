// The normal way: a student records what they worked, and the professor approves it. The detailed grading plan (syllabus, dates, assigning work) is an extra. Only the university admin turns it on.
// While it is off, everything that was planned waits in db.kept, so nothing is lost and no screen can show it.
const planKeep = i => i.sr || i.src === 'Extra work you took';
function planOff(d) { d.plan = 0; d.kept = { items: d.items.filter(i => !planKeep(i)), left: d.left, note: d.note.prof.filter(n => n[2] === 'p:l') }; d.items = d.items.filter(planKeep); d.left = []; d.note.prof = d.note.prof.filter(n => n[2] !== 'p:l'); }
function planBack(d) { const k = d.kept || { items: [], left: [], note: [] }; d.plan = 1; d.items = [...k.items, ...d.items]; d.left = [...k.left, ...d.left]; d.note.prof = [...d.note.prof, ...k.note]; d.kept = null; }
{ const f = freshDb; freshDb = () => { const d = f(); planOff(d); return d; }; db = freshDb(); }
function setPlan(on, d = CSD) {
  if (on === planOn(d)) return ''; const what = `Detailed grading plan is ${on ? 'on' : 'off'}`; if (d === CSD) { on ? planBack(db) : planOff(db); tell('prof', what, on ? 'You can add a syllabus and assign work' : 'ISAs record their time, and you approve it', 'grading.1'); tell('coord', what, 'Jordan Lee changed it for your department', 'n'); } else db.plans = { ...db.plans, [d]: on ? 1 : 0 };
  tree = PEOPLE[st.role].f(); return `${d}: the detailed grading plan is ${on ? 'on' : 'off'}.${on ? '' : ' Everything already planned is kept.'} The department was told.`;
}
// ---- university admin: one switch for each department, with what each way means
const planDepts = () => [CSD, 'Mathematics', ...db.depts.map(q => q[0])], planSheet = d => { const on = planOn(d); return sh('U06D', `Course work in ${d}`, F(['Now', on ? 'Detailed plan' : 'Simple']), N('info', on ? 'Professors no longer see the syllabus, dates and assigned work. Everything is kept, and recorded time stays.' : 'Professors can add a syllabus and assign work. Nobody has to use it.'), A([on ? 'Turn off the detailed plan' : 'Turn on the detailed plan', 'main', () => setPlan(!on, d)])); };
const planItem = () => { const l = planDepts(), n = l.filter(planOn1).length; return { ...it('U06D', 'Course work', 'You decide for each department', n ? `${n} with a detailed plan` : 'All simple', n ? 'blue' : 'good', { k: 'CARDS', h: 'Departments, tap one to change it', r: l.map(d => ({ t: d, s: planOn(d) ? 'Detailed plan' : 'Simple', sheet: planSheet(d) })) },
  T('What changes', ['', 'Simple', 'Detailed plan'], ['Professor', 'Approves the time', 'Adds a syllabus, assigns work, approves the time'], ['ISA', 'Records what they did', 'Records time on each assigned task'], ['Exams, shifts and check-in', 'The same', 'The same'], ['Repeating tasks and extra help', 'The same', 'The same']), N('info', 'A new department starts with Simple.')), ic: 'grading' }; }, planOn1 = d => planOn(d);
{ const f = PEOPLE.admin.f; PEOPLE.admin.f = () => { const t = f(), q = t.pages.rules.tabs.find(x => x[1].some(i => i.title === 'What departments can change')); q[1].splice(1, 0, planItem()); return t; }; }
// ---- professor: time in each class, and help from outside the team
const timeRows = c => [...db.work, ...db.oth].filter(w => w.t.startsWith(`${c}, `) && w.min && w.who !== TA && wkOf(isoOf({ d: w.d })) === 0), agreed = (c, p) => capOf(c, p, 0);
function timeItem(c) {
  const l = timeRows(c), ppl = peopleOf(c), all = l.reduce((n, w) => n + w.min, 0), wait = l.filter(w => w.st === 'sent').length, of = (p, s) => l.filter(w => w.who === p && (!s || w.st === s)).reduce((n, w) => n + w.min, 0);
  return { ...it('P12T', `${c}, time this week`, `${ppl.length} ${ppl.length === 1 ? 'person' : 'people'}, ${hm(all)} recorded`, wait ? `${wait} to approve` : 'Up to date', wait ? 'blue' : 'good', T('Who worked', ['Person', 'Recorded', 'Agreed'], ...ppl.map(p => [p, hm(of(p)), hm(agreed(c, p))])),
    l.length ? L('What they did', ...l.map(w => [`${w.who}, ${hm(w.min)}`, `${w.t.slice(c.length + 2)}. ${w.note || ''}${w.note ? '. ' : ''}${{ ok: 'Approved', cut: 'Corrected', sent: 'To approve' }[w.st] || ''}`, w.st !== 'sent'])) : N('info', 'Nobody recorded time this week yet.'), wait ? A(['Go to approvals', 'main', () => { goItem('grading', 'To approve'); return { fill: 1 }; }]) : null), nc: 1, grp: 'This week', wkn: 0, ic: 'grading' };
}
function helpItem() {
  const c = clsAt() || sel('hxc', LIST), read = () => { const t = (v('hxt') || '').trim().replace(/\s+/g, ' ').slice(0, 30), h = +(v('hxh') || 3), by = v('hxb') || addDays(TODAY, 7); return t.length < 3 ? { keep: 'Say what needs doing.', at: 'hxt' } : hasStudents(t) ? { keep: 'Please take out student IDs or emails.', at: 'hxt' } : !(h >= .5 && h <= 40) ? { keep: 'Enter 1 to 40 hours.', at: 'hxh' } : !isIso(by) || by <= TODAY || by > SEM.finals[1] ? { keep: 'Choose a day after today, in this semester.', at: 'hxb' } : { t, h, by }; };
  return { ...it('P12H', 'Ask for extra help', 'From ISAs outside your team', 'New', 'blue', I(...(clsAt() ? [] : [['hxc', 'Class', 'sel', LIST]]), ['hxt', 'What needs doing?', 'text', 'For example: Grade 70 lab reports'], ['hxh', 'Hours of help', 'num', '3'], ['hxb', 'Needed by', 'date', addDays(TODAY, 7)]), N('info', 'Sam approves it. Then ISAs who are free and not in this class can take the hours.'),
    A(['Send to Sam', 'main', () => { const x = read(); if (x.keep) return x; const no = askOpen(c, x.t, x.by, Math.round(x.h * 60)); if (no) return no; ['hxt', 'hxh', 'hxb'].forEach(k => delete st.f[k]); return 'Sent to Sam. You see the answer under Work.'; }])), ic: 'people', grp: 'Do it fast' };
}
const PLAN2 = 'Tasks and extra help';
{ const f = subName; subName = t => t === TOOLT && !planOn() ? PLAN2 : f(t); }
Object.defineProperty(SHORT, TOOLT, { get: () => planOn() ? undefined : PLAN2, enumerable: true });
const PLANT = /^(Create work|Assign many at once|Schedule|Who does what|Copy last semester|Copy from|Syllabus and schedule|Add a syllabus|How it gets graded|Workload|Post exams)/, goneP = i => PLANT.test(i.title) || i.id === 'P06' || i.id === 'P13';
{ const f = PEOPLE.prof.f; PEOPLE.prof.f = () => { const t = f(); if (planOn()) return t;
  Object.keys(t.pages).filter(p => ['grading', 'courses', 'exams'].includes(p) || isCls(p)).forEach(p => t.pages[p].tabs.forEach(q => { q[1] = q[1].filter(i => !goneP(i)); }));
  const G1 = t.pages.grading.tabs, W = G1.find(q => q[0] === WEEKT), P1 = G1.find(q => q[0] === TOOLT); W[1] = [...LIST.filter(c => !(db.shut || {})[c]).map(timeItem), ...W[1]]; P1[1].push(helpItem());
  LIST.forEach(c => { const p = t.pages[clsPage(c)], w = p && p.tabs.find(q => q[0] === 'Work'); if (!w) return; w[1] = [...w[1].filter(i => i.id === 'P18'), { ...timeItem(c), dup: 1 }, ...w[1].filter(i => i.id !== 'P18'), { ...helpItem(), dup: 1, nc: 1 }].map(i => i.id === 'P12' || i.id === 'P12H' ? { ...i, grp: PLAN2 } : i); });
  Object.keys(t.pages).forEach(p => t.pages[p].tabs.forEach(q => q[1].forEach(i => { if (i.id !== 'P18') return; i.b = i.b.map(b => b && b.k === 'N' && /wasn't planned/.test(b.t) ? null : b && b.k === 'F' ? { ...b, r: b.r.map(r => r[0] === 'Fits the plan' ? ['Within the agreed hours', r[1]] : r[0] === 'Planned this week' ? ['Agreed for this week', r[1]] : r[0] === 'Logged so far' ? ['Recorded so far', r[1]] : r) } : b); })));
  return t; }; }
// ---- coordinator: the plan of a professor isn't part of the steps
{ const f = PEOPLE.coord.f; PEOPLE.coord.f = () => { const t = f(); if (!planOn()) Object.keys(t.pages).filter(isCls).forEach(p => t.pages[p].tabs.forEach(q => { q[1] = q[1].filter(i => i.title !== 'Syllabus and dates'); })); return t; }; }
ALSO.push(['admin', 'Course work', 'grading plan syllabus assign detailed simple switch turn on off professor'], ['prof', 'Ask for extra help', 'additional grading outside team free isa hours urgent'], ['prof', 'time this week', 'hours recorded worked who team isa']);
