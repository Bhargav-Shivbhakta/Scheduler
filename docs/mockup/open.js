// Work for people outside the team. The professor asks on the same page as all other work, Sam approves, and free ISAs take it from their own "Additional work" page.
const OPENW = 'Additional work', opened = () => db.openw || (db.openw = [{ c: 'CS 210', t: 'CS 210 lab reports', by: 'Mon, Feb 1', min: 180 }]);
const openReq = o => db.req.find(r => r.act && r.act.do === 'urgent' && r.act.t === o.t), openState = o => { const r = openReq(o), x = db.extra.find(q => q.t === o.t); return o.off ? 'off' : r && r.st === 'wait' ? 'wait' : r && r.st === 'no' ? 'no' : x ? 'open' : 'full'; };
const openLeft = o => (db.extra.find(q => q.t === o.t) || { min: 0 }).min;
function askOpen(c, t, iso, min) {
  const o = { c, t: `${c} ${t}`.slice(0, 50), by: label(iso), min }; if (opened().some(q => q.t === o.t && !['off', 'no'].includes(openState(q)))) return { keep: `${o.t} is already open to others.` };
  db.openw = [o, ...opened().filter(q => q.t !== o.t)]; ask('prof', `Open work: ${o.t}`, `${hm(min)}, needed by ${o.by}`, Math.round(min / 60 * db.policy.rate), { do: 'urgent', t: o.t, by: o.by, min }); return null;
}
function outWork(o) {
  const s = openState(o), left = openLeft(o), got = s === 'open' || s === 'full' ? o.min - left : 0, r = openReq(o), tag = { wait: 'With Sam', no: 'Not approved', off: 'Closed', open: got ? `${hm(got)} of ${hm(o.min)} taken` : 'Open, nobody yet', full: 'All taken' }[s];
  return { ...it('P14', o.t, `Open to others, needed by ${o.by}`, tag, s === 'full' ? 'good' : s === 'no' ? 'warn' : 'blue',
    ['no', 'off'].includes(s) ? N('info', s === 'no' ? 'Sam didn\'t approve this. Nobody was asked.' : 'You closed this. Nobody else can take it.') : S('How it goes', ['You asked for help', `${hm(o.min)}, needed by ${o.by}`, 1], ['Sam approves it', s === 'wait' ? 'Usually today' : 'Approved', s === 'wait' ? 0 : 1], ['ISAs take it', s === 'wait' ? 'Everyone who is free and not in this class is told' : got ? `${hm(got)} taken${left ? `, ${hm(left)} still open` : ''}` : 'They were told. Nobody took it yet', s === 'full' ? 1 : 0], ['You approve their time', 'It shows up under To approve', 0]),
    got ? F(['Who took it', `Alex R., ${hm(got)}`]) : null, s === 'wait' ? A(['Take my request back', 'ghost', () => { withdraw(r); o.off = 1; return 'Taken back. Nobody was asked.'; }]) : s === 'open' ? A(['Close it for others', 'ghost', () => { db.extra = db.extra.filter(q => q.t !== o.t); o.off = 1; if (got) { o.off = 0; o.min = got; } return 'Closed. Work already taken stays with that person.'; }]) : null), nc: 0 };
}
// ---- the professor: one page to create work, and one clear question: who does it?
const WHO3 = [['My team', 'They get it right away'], ['Someone outside my team', 'Sam approves, then free ISAs can take it'], ['I do it myself', 'Nobody else gets it']];
{ const f = createItem; createItem = function () {
  const z = v('cwz') ?? 0; if (z === 2) st.f.cwo = WHOZ[0]; else if (z === 1 || st.f.cwo === WHOZ[0]) delete st.f.cwo;
  const i = f(), k = i.b.findIndex(b => b && b.k === 'I' && b.r[0][0] === 'cwo'); if (k < 0) return i; const sel1 = i.b[k]; sel1.r[0] = ['cwo', 'Who in my team?', 'sel', sel1.r[0][3].filter(x => x !== WHOZ[0])];
  const w = draftWork(), h0 = w.list[0] ? Math.max(1, Math.round(needOf(w.list[0]) / 60)) : 3;
  i.b.splice(k, 1, P('cwz', 'Who does it?', ...WHO3), z === 0 ? sel1 : z === 1 ? I(['cwh', 'Hours of help you need', 'num', String(h0)]) : null); if (st.f.cwz == null) st.f.cwz = 0;
  if (z === 1) { i.b = i.b.filter(b => !(b && b.k === 'HTML' && /moreo|bpre/.test(b.f())) && !(b && b.k === 'N' && /team is full|free time was found/.test(b.t))); const a = i.b.filter(b => b && b.k === 'A').pop();
    a.r[0] = ['Ask Sam to open it', 'main', () => { const x = draftWork(), h = v('cwh') == null || v('cwh') === '' ? h0 : +v('cwh'); if (x.no) return { keep: x.no[0], at: x.no[1] }; if (!(h >= .5 && h <= 40)) return { keep: 'Enter 1 to 40 hours.', at: 'cwh' }; const q = x.list[0], by = x.by || x.first, no = askOpen(x.c, q.t, by, Math.round(h * 60)); if (no) return no; ['cwn', 'cwt', 'cwd', 'cwb', 'cwh', 'cwz'].forEach(n => delete st.f[n]); tree = PEOPLE.prof.f(); goItem('grading', WEEKT, `${x.c} ${q.t}`.slice(0, 50)); return { fill: 1 }; }]; }
  return i; }; }
{ const f = PEOPLE.prof.f; PEOPLE.prof.f = () => { const t = f(); t.pages.grading.tabs.forEach(q => { q[1] = q[1].filter(i => i.title !== 'Urgent help'); }); Object.keys(t.pages).filter(isCls).forEach(p => t.pages[p].tabs.forEach(q => { q[1] = q[1].filter(i => i.title !== 'Urgent help'); }));
  const l = opened().filter(o => !o.off).map(o => ({ o, i: { ...outWork(o), grp: 'Open to people outside your team' } })); t.pages.grading.tabs[0][1].unshift(...l.map(q => q.i)); l.forEach(q => { const p = t.pages[clsPage(q.o.c)]; if (p && p.tabs[1]) p.tabs[1][1].push({ ...q.i }); });
  // the team is full: one tap opens the rest to others
  t.pages.grading.tabs[0][1].forEach(i => { const x = i.wi && db.items.find(q => q.id === i.wi); if (x && x.short > 0 && x.ok) i.b.push(A(['Open it to people outside my team', 'ghost', () => { const no = askOpen(x.c, x.t, byOf(x), x.short); if (no) return no; return 'Sam was asked. You see it at the top of Work.'; }])); });
  return t; }; }
// ---- the student: open work has its own page, apart from the work they already have
{ const f = PEOPLE.isa.f; PEOPLE.isa.f = () => { const t = f(), T0 = t.pages.grading.tabs, h = T0[0][1].filter(i => i.id === 'G08' && !db.classes.some(q => i.title.startsWith(q[0]))); T0[0][1] = T0[0][1].filter(i => i.id !== 'G08');
  h.forEach(i => { const o = opened().find(q => q.t === i.title); i.sub = `Prof. Chen, needed by ${o ? o.by : 'Monday'}`; i.b = i.b.map(b => b && b.k === 'F' ? F(...b.r) : b && b.k === 'A' ? A([b.r[0][0], 'main', b.r[0][2]]) : b).filter(b => b && !(b.t && /^Approved/.test(b.t))); i.b.push(html(() => '<p class="cap">Prof. Chen\'s files open for you as soon as you take it.</p>')); });
  while (T0.length < 5) T0.push(['', []]); h.forEach(i => { i.grp = 'Free to take'; }); T0[5] = [OPENW, h]; const mine1 = db.items.filter(i => i.src === 'Extra work you took' && i.split[ME]).map(i => { const d = doneOn(i), n = i.split[ME]; return { ...it('G02', `${i.c} ${i.t}`, `Finish by ${label(byOf(i))}`, d >= n ? 'Done' : d ? `${hm(d)} of ${hm(n)}` : `${hm(n)}, not started`, d >= n ? 'good' : 'blue', S('How it goes', ['You took it', hm(n), 1], ['Grade with Prof. Chen\'s files', 'Papers, answer key and rubric', d ? 1 : 0], ['Log your time', d ? `${hm(d)} logged` : 'When you worked on it', d >= n ? 1 : 0], ['Prof. Chen approves it', 'Then it counts for payroll', 0]), A(['Log time', 'main', logOn(i)])), grp: 'Yours' }; }), names = mine1.map(i => i.title);
  T0[5][1].unshift(...mine1); T0[0][1] = T0[0][1].filter(i => !names.includes(i.title) && !db.alloc.some(a => (a.xid || /^ax/.test(a.id)) && i.title.startsWith(`${a.t}, `) && a.t !== 'CS 160 Section 1')); T0[0][1].forEach(i => { const c = /^([A-Z]{2,5} \d{2,3}(?: Section \d+)?)/.exec(i.title); i.grp = c && !/^CS 160 Section 1, rest/.test(i.sub || '') ? c[1] : 'Your plan'; }); return t; }; }
Object.assign(ABOUT, { [OPENW]: 'Extra work anyone free can take', Questions: 'Time entries that need your answer' });
// ---- extra work a student took
const extraMine = () => db.items.filter(i => i.src === 'Extra work you took' && i.split[ME]);
function saveExtra() {
  const x = extraMine(), i = x[v('lx') ?? (x.length === 1 ? 0 : -1)], note = (v('lnote') || '').trim().replace(/\s+/g, ' '), d = logDay(), m = logMin(), s = logStart();
  if (!i) return { keep: 'Choose which work it was.' }; if (!worded(note)) return { keep: 'Write what you did, in a few words.', at: 'lnote' }; if (hasStudents(note)) return { keep: 'Please take out student IDs or emails.', at: 'lnote' }; if (!whole(v('lm')) || !(m > 0 && m <= 600)) return { keep: 'Add how long you worked, up to 10 hours.', at: 'lm' };
  if (d === WEEKDAYS[0] && s + m > NOWMIN[db.moment]) return { keep: `It's ${NOW[db.moment]} now. Choose a time you already worked.`, at: 'lst' }; const hit = busyOn(d).find(([a, b]) => a < s + m && s < b); if (hit) return { keep: `You already have ${between(hit[0], hit[1])} that day.`, at: 'lst' };
  let a = db.alloc.find(q => q.xid === i.id && q.wk === 0); const p = db.alloc.find(q => q.t === i.c && q.wk === 1); if (!a) { a = { id: 'x0' + i.id, xid: i.id, t: i.c, prof: 'Prof. Chen', wk: 0, min: 0, log: 0 }; db.alloc.push(a); } a.min += m; if (p) p.min = Math.max(p.log, p.min - m);
  const r = logTime(a, d, hhmm(s), m, { t: i.t, k: i.id, note, n: 0 }); if (!/^(Logged|Recorded)/.test(r)) { a.min -= m; if (p) p.min += m; return { keep: r }; } ['lw', 'lx', 'lnote', 'lm', 'ld', 'lst'].forEach(q => delete st.f[q]); return `${hm(m)} logged for ${i.c} ${i.t}. Prof. Chen approves it.`;
}
Object.assign(SHORT, { [OPENW]: 'Additional', 'To do': 'Courses' });
