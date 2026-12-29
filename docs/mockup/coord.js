// The coordinator's side, tied together: the same hours and money everywhere, and what can't wait comes first.
const WEEKH = () => { const d = (db.counted[0] - 907) / 60, n = 95.5 + d; return [['Jan 11', 79, '', '79 h'], ['Jan 18', 91, '', '91 h'], ['Jan 25', n, 'now', hm(Math.round(n * 60))]]; };
const scenCost = (rate, grow) => Math.round((5700 - db.budget) * rate / 20 * (1 + grow / 100));
function stepsNow(e) {
  const ok = e.bk.filter(b => b.ok), no = e.bk.filter(b => !b.ok), why = [...new Set(no.map(b => b.why).filter(Boolean))].join(', '), it0 = e.stage === 'int', late = db.moment === 'during' || db.moment === 'end';
  return [[ok.length ? `${ok.length} ${ok.length === 1 ? 'backup is' : 'backups are'} ready` : no.length ? `${no.length} of ${no.length} backups can't take it` : 'No backups yet', ok.length ? 'You can assign them now' : why ? why[0].toUpperCase() + why.slice(1) : 'Nobody signed up as a backup', 1],
    it0 ? ['The interested list can claim first', `${e.int.length} ${e.int.length === 1 ? 'person' : 'people'}, until 9:15 AM`, !late] : ['The interested list went first', e.int.length ? `${e.int.length} ${e.int.length === 1 ? 'person is' : 'people are'} still interested` : 'Nobody is on it now', 1], ['Open to everyone', it0 && !late ? 'From 9:15 AM' : 'Now', !it0 || late]];
}
function lastWeek(l) {
  const h = db.flags.hand, bo = l.find(q => q[0] === 'Bo T.').at(-1), cam = l.find(q => q[0] === 'Cam L.').at(-1);
  if (!h) { bo[3] = 'Overlap to settle'; bo[5] = 70; } else { bo[3] = 'Settled by you'; bo[4] = h === 1 ? 50 : 120; if (h === 3) { cam[4] = 0; cam[3] = 'Not needed'; } }
  if (db.flags.gus) l.push(['Gus N.', ['CS 107 Quiz 2', 'Fri, Jan 22', '2:50 PM', 'Walk-in, confirmed', 70]]); return l;
}
// ---- a course with no exam is only a question if somebody teaches it
function noPlan() {
  const cs = [...new Set(db.sections.map(s => s.course))].filter(c => !db.ex.some(e => e.c === c && e.dept === 'CS') && !(db.decl && db.decl[c]) && !(c === 'CS 250')), who = c => (db.sections.find(s => s.course === c && s.prof) || {}).prof, asked = db.flags.askPlan || [], left = cs.filter(c => who(c) && !asked.includes(c)), none = cs.filter(c => !who(c));
  return it('D09', 'Courses without exams', cs.length ? cs.join(', ') : 'Every course has one', cs.length ? `${cs.length} ${cs.length === 1 ? 'course' : 'courses'}` : 'All set', cs.length ? 'warn' : 'good', cs.length ? T('Nothing posted or declared', ['Course', 'Professor', ''], ...cs.map(c => [c, who(c) || 'Nobody yet', !who(c) ? 'Choose one first' : asked.includes(c) ? 'Asked today' : 'Not asked'])) : N('good', 'Every course has an exam or said it has none.'),
    cs.length ? N('info', 'An exam can only be posted when a course has a professor.') : null, ...(left.length ? [A([`Ask ${left.length === 1 ? who(left[0]) : 'the professors'}`, 'main', () => { db.flags.askPlan = [...asked, ...left]; left.forEach(c => { if (who(c) === 'Prof. Chen') tell('prof', `Will ${c} have exams?`, 'Post them, or say there are none', 'p:plan'); }); return `Asked about ${left.join(', ')}.`; }])] : []), ...(none.length ? [A(['Choose a professor', left.length ? 'ghost' : 'main', () => { goItem('setup', 'Classes', 'Courses and sections'); return { fill: 1 }; }])] : []));
}
// ---- today, on Home
const todayBox = () => {
  if (st.role !== 'coord' || st.show === 'empty') return ''; const e = X('e1'); if (!e || e.gone) return ''; const m = db.moment, t = teamOf(e), on = t.filter(n => db.chk.in[n]), out = Object.keys(db.chk.out).length, miss = t.filter(n => !db.chk.in[n]);
  const say = m === 'am' ? `${t.length} of ${e.seats.length} confirmed. Check-in opens at ${opensAt()}` : m === 'end' ? `${out} of ${on.length} checked out` : `${on.length} of ${t.length} here${miss.length ? `. No check-in recorded for ${miss.join(', ')}` : ''}`, tag0 = { am: 'Ready', in: 'Check-in', during: 'Running', end: 'Ended' }[m];
  return `<section class="soon today"><h2>Today</h2><div><button type="button" class="row" data-a="${act(() => { const x = listOf('staff', 2).find(i => i.title === full(e)) || listOf('staff', 0).find(i => i.title === full(e)); go('staff', x && listOf('staff', 2).includes(x) ? 2 : 0, x && x.key); here().from = 'home'; draw(); })}"><i class="day ${tint(e.c)}"><span>Today</span><b>29</b></i><span class="rb"><span><b>${esc(full(e))}</b><span class="tag ${m !== 'am' && miss.length && m !== 'in' ? 'warn' : 'good'}">${tag0}</span></span><span>${esc(`${e.t}, ${e.room}`)}</span><span>${esc(say)}</span></span></button></div></section>`;
};
{ const f = PEOPLE.coord.f; PEOPLE.coord.f = () => {
  const t = f(), T1 = (p, n) => t.pages[p].tabs.find(q => q[0] === n)[1], m = db.moment, e = X('e1'), acts = i => i && i.b.find(b => b && (b.k === 'TOOLS' || b.k === 'A'));
  if (m !== 'am') {
    for (const n of ['Needs cover', 'Covered']) { const i = T1('staff', n).find(q => q.title === 'CS 107 Quiz 3'), a = acts(i); if (!a) continue; a.r = a.r.filter(r => /^Message/.test(r[0])); a.r.push(['Message Prof. Chen', '', { sheet: msgSheet('Prof. Chen', ['Prof. Chen']) }]); i.b.push(N('info', m === 'end' ? 'The exam is over. Prof. Chen closes it out.' : 'Check-in has started, so the time, room and team are fixed now.')); }
    const x = T1('staff', 'Exceptions'), k = x.findIndex(i => /^Late change/.test(i.title)); if (k >= 0 && !db.flags.room) x.splice(k, 1);
  }
  const C = T1('setup', 'Classes').find(i => i.title === 'Classes and students'); if (C) C.b.splice(-2, 0, N('info', `If every course used all its help, that is ${usd(coursesOf().reduce((s, c) => s + (calcOf(c).h || 0), 0) * db.policy.rate)} a week. You only pay for work that was planned and done.`));
  return t; }; }
{ const f = freshDb; freshDb = () => { const d = f(); d.note.coord.unshift(['Prof. Chen wants another room today', 'CS 107 Quiz 3, decide before 1:45 PM', 'c:room', 1]); return d; }; db = freshDb(); }
{ const f = setMoment; setMoment = m => { f(m); if (m !== 'am') db.note.coord = db.note.coord.filter(n => n[2] !== 'c:room'); }; }
for (const k of ['Allow', 'Keep as it is']) { const f = FX[`D17:${k}`]; FX[`D17:${k}`] = () => { f(); db.note.coord = db.note.coord.filter(n => n[2] !== 'c:room'); }; }
ALSO.push(['coord', 'Late change, CS 107', 'room change today move hall'], ['coord', 'Courses without exams', 'no exam plan missing course professor remind']);
