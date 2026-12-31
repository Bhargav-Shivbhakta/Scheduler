// One person, one account, one or more jobs. Access goes by course: the course a person picks says which job the time belongs to, so nobody switches roles.
const JB2 = c => ({ who: 'Dana W.', role: 'ISA', c, h: 4, from: TODAY }), two = () => db.two, twoL = () => two() ? thisWk(tRows()).filter(w => w.t.startsWith(two().c)) : [];
const P2 = { 'CS 107': ['Quiz 2', '110 papers, shared with Hugo R.', '2027-01-31', 'Quiz or exam'], 'CS 160 Section 2': ['Quiz 3', '70 papers, shared with the team', '2027-01-31', 'Quiz or exam'] };
const twoItem = c => db.items.find(i => i.c === c && i.t === P2[c][0]);   // the professor sees the same share
function twoWork() {
  const j = two(), [t, info, by, kind] = P2[j.c], l = twoL(), keep = t1 => (d, s, m, n) => { putRow(db.oth, { who: j.who, t: `${j.c}, ${t1 || KINDS[v('lkk') ?? 4]}`, d, s, min: m, note: n }); tell('prof', 'Time to approve', `${j.who}, ${j.c}, ${hm(m)}`, 'p:g'); return 'Recorded.'; };
  const lines = [{ key: 'tj1', c: j.c, n: t, info, plan: j.h * 60, done: byKey(l, `${j.c}, ${t}`), by: label(by), kind, save: keep(t) }, { key: 'tj2', c: j.c, n: `Other work for ${j.c}`, plan: 0, done: 0, by: '', kind: 'Other', other: 1, save: keep('') }];
  return courseWork(j.c, 'Prof. Chen', l, j.h * 60, lines, busyR, L => START[L.kind], [N('info', `You are an ISA for ${j.c}. You see its papers and record your time here. Its exams and settings stay with Prof. Chen and the course team.`)]);
}
{ const f = PEOPLE.ta.f; PEOPLE.ta.f = () => { const t = f(), j = two(); if (!j) return t; const g = t.pages.grading.tabs[0], C = 'CS 210', a = sumR(thisWk(tRows()).filter(w => w.t.startsWith(C))), b = sumR(twoL()), W = twoWork(), cap = 960 + j.h * 60;
  const tag1 = (i, r) => ({ ...i, sub: `${r}, ${i.sub}` }); g[1] = g[1].flatMap(i => i.id === 'G21' && i.title === C ? [tag1(i, 'Teaching associate'), tag1(W, j.role)] : [i]);
  t.hero.k = 'CS 210 and ' + j.c; t.hero.s = `${hm(a + b)} of ${hm(cap)} recorded, both jobs together.`; t.stats = [['Teaching associate', hm(a)], ['ISA', hm(b)], ['Left', hm(Math.max(0, cap - a - b))]];
  t.pages.hours.tabs[0][1] = [weekBar(a + b, cap, [['Teaching associate, CS 210', `${hm(a)} of 16 h`], [`ISA, ${j.c}`, `${hm(b)} of ${j.h} h`], ['Limit, all jobs together', '20 h']])];
  const M = t.pages.hours.tabs[1][1]; M[0] = { ...M[0], title: 'January 2027, teaching associate' }; M.push({ ...monthItem({ rows: roleRows(() => tRows().filter(w => w.t.startsWith(j.c))) }), title: 'January 2027, ISA' }); return t; }; }
// The coordinator adds the second job to the same person. Never a second account
const twoSheet = () => sh('D07J', 'Add a second job', N('info', 'Dana keeps the same account and the same work email. The new course shows up under Work.'), P('tjc', 'ISA for which course?', ...Object.keys(P2).map(c => [c, `${P2[c][0]}, ${P2[c][1]}`])), F(['Teaching contract', '16 h a week'], ['Room for a second job', '4 h a week']), A(['Add job', 'main', () => { if (v('tjc') == null) return { keep: 'Choose the course.' }; twoOn(Object.keys(P2)[v('tjc')]); return `Added. Dana Whitfield is now also an ISA for ${two().c}.`; }]));
function twoOn(c) { db.two = JB2(c); { const i = twoItem(c); if (i) i.split[db.two.who] = db.two.h * 60; } db.note.ta.unshift(['You have a second job', `ISA for ${c}, up to 4 h a week`, 'wk', 1]); }
function twoOff() { const c = two().c; if (twoL().length) return { keep: 'Dana already recorded time for this job this week. Settle that time first.' }; { const i = twoItem(c); if (i) delete i.split[two().who]; } db.two = null; db.note.ta.unshift(['Your second job ended', `ISA for ${c}`, 'n', 1]); return `Ended. Dana keeps the teaching associate job.`; }
{ const f = PEOPLE.coord.f; PEOPLE.coord.f = () => { const t = f(), i = t.pages.people.tabs[0][1].find(q => q.title === 'Dana Whitfield'), j = two(); if (!i) return t; const k = i.b.findIndex(b => b && b.k === 'A'), at = k < 0 ? i.b.length : k;
  if (j) { i.sub = `Teaching associate and ISA, ${16 + j.h} h`; i.tag = `${16 + j.h} h`; }
  i.b.splice(at, 0, T('Jobs on this account', ['Job', 'Hours a week'], ['Teaching associate, CS 210', '16 h'], ...(j ? [[`ISA, ${j.c}`, `${j.h} h`]] : [])), A(j ? ['End the second job', 'ghost', twoOff] : ['Add a second job', 'ghost', { sheet: twoSheet() }])); return t; }; }
// ---- one student account. The jobs on it decide what the person sees, so there is no separate profile for each job
const STUR = ['isa', 'ta'], jobsOn = () => st.role === 'ta' ? { ta: 1, sw: two() ? 1 : 0 } : { sw: 1, ta: (db.assigned || []).some(q => q.role) ? 1 : 0 };
const JOBN = { sw: 'ISA', ta: 'Teaching associate' }, roleSay = () => { const o = jobsOn(); return o.sw && o.ta ? 'ISA and Teaching associate' : JOBN[o.ta ? 'ta' : 'sw']; };
const profileList = () => Object.entries(PEOPLE).filter(([k]) => !STUR.includes(k) || k === (STUR.includes(st.role) ? st.role : 'isa')).map(([k, p]) => [k, STUR.includes(k) ? 'Student account' : p.role]);
const jobsBar = () => STUR.includes(st.role) && !st.auth ? `<div class="cr"><span class="cl">Jobs</span><div class="seg-c" role="group" aria-label="Jobs on this account">${Object.keys(JOBN).map(k => `<button type="button" aria-pressed="${!!jobsOn()[k]}" data-c="job" data-v="${k}">${jobsOn()[k] ? svg('M5 12.500l4.500 4.500L19 7.500', 15) : ''}${JOBN[k]}</button>`).join('')}</div><span class="dim">Choose one or both. Example person: ${esc(PEOPLE[st.role].name)}</span></div>` : '';
// Alex keeps the same courses, and the teaching contract covers MATH 150 Section 3. A teaching contract alone is Dana
function setJobs(o) {
  const keep = here().page; cleanDesk(); if (o.sw) { st.role = 'isa'; db.assigned = (db.assigned || []).map(({ role, h, ...q }) => o.ta && q.c === 'MATH 150 Section 3' ? { ...q, role: 'Teaching associate', h: 5 } : q); }
  else { st.role = 'ta'; if (two()) { const i = twoItem(two().c); if (i) delete i.split[two().who]; db.two = null; } }
  tree = PEOPLE[st.role].f(); st.sheet = null; st.over = null; st.err = ''; go(tree.pages[keep] ? keep : 'home', 0);
}
{ const f = control; control = (c, x) => { if (c !== 'job') return f(c, x); const o = { ...jobsOn(), [x]: jobsOn()[x] ? 0 : 1 }; if (!o.sw && !o.ta) { toast('An account needs at least one job.'); return draw(); } setJobs(o); draw(); }; }
