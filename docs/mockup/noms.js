// A professor's choice: the coordinator approves it, then the person says yes or no. Nobody is ever put on a shift by a professor.
const NOMH = 24, nomBy = e => { const h = toGo(e) > 2880 ? NOMH : 2, m = mins(NOW[db.moment]) + h * 60; return h === NOMH ? `${label(addDays(TODAY, 1))}, ${clk(m % 1440)}` : `today, ${clk(m)}`; };
{ const f = freshDb; freshDb = () => Object.assign(f(), { noms: [], rem: [] }); Object.assign(db, { noms: db.noms || [], rem: db.rem || [] }); }
const freeHold = e => { const i = e ? e.seats.indexOf('On hold') : -1; if (i >= 0) e.seats[i] = null; }, nomGone = q => { db.noms = db.noms.filter(x => x !== q); };
function nomAsk(e, l, why) {                          // one request for each exam, so the coordinator decides once
  let r = db.req.find(z => z.st === 'wait' && z.act && z.act.do === 'nomw' && z.act.ex === e.id);
  if (r) r.act.l.push(...l.map(n => [n, why])); else { ask('prof', `People for ${full(e)}`, when(e), 0, { do: 'nomw', ex: e.id, l: l.map(n => [n, why]) }); r = db.req[0]; }
  l.forEach(n => { e.seats[e.seats.indexOf(null)] = 'On hold'; db.noms.push({ ex: e.id, n, why, st: 'sam', r: r.id, bk: pkBk(e, n) >= 0 }); });
}
function nomSeat(e, q) {
  const i = e.seats.indexOf('On hold'); if (i < 0) return false; e.seats[i] = q.n; if (q.src === 'coord') e.adm = [...(e.adm || []), q.n]; else if (!q.bk) e.got = [...(e.got || []), q.n]; e.bk = e.bk.filter(b => b.n !== q.n); e.int = e.int.filter(n => n !== q.n); if (!open(e)) e.stage = null; nomGone(q); return true;
}
const nomFits = (e, n) => early(e, () => candsNow(e)).some(c => c.n === n);
function nomAnswer(q, yes) {
  const e = X(q.ex), me = q.n === ME; if (!e) { nomGone(q); return 'That exam is no longer planned.'; }
  if (yes && !nomFits(e, q.n)) { const why = me ? early(e, () => blocked(e)) : ''; if (me) return { keep: why || 'It no longer fits your week.' }; yes = false; }
  if (yes && nomSeat(e, q)) { if (e.prof === 'Prof. Chen') tell('prof', `${q.n} said yes`, `${full(e)}, ${e.d}`, 'p:' + e.id); if (q.src === 'coord') tell('coord', 'A shift is filled', `${full(e)}, ${e.d}`, 'c:' + e.id); return `The shift is yours. ${e.prof} was told.`; }
  freeHold(e); nomGone(q); if (q.src === 'coord') tell('coord', 'A spot is open again', `${full(e)}, ${e.d}`, 'c:' + e.id); if (e.prof === 'Prof. Chen') tell('prof', `${full(e)}: a spot is open again`, `${q.n} can't take it. Student workers can claim it.`, 'p:' + e.id); return 'Thanks for telling us. Nothing changes for you.';
}
// Keeps held spots and choices in step when an exam is cancelled or somebody claims a spot themselves
function nomTidy() { if (db.noms.length) [...db.noms].forEach(q => { const e = X(q.ex); if (!e) return nomGone(q); if (e.seats.includes(q.n)) { nomGone(q); freeHold(e); } }); }
{ const f = carry; carry = (r, ok) => { const a = r.act, e = a && X(a.ex);
  if (a && a.do === 'nomw') { const l = db.noms.filter(q => q.r === r.id); if (!ok || !e) { l.forEach(q => { freeHold(e); nomGone(q); }); return ok ? 'That exam no longer exists.' : 'Declined. The spots are open to everyone, first come, first served.'; }
    const has = [], asked = [], not = []; l.forEach(q => { if (!nomFits(e, q.n)) { not.push(q.n); freeHold(e); nomGone(q); return; } if (e.bk.some(b => b.n === q.n && b.ok)) { nomSeat(e, q); has.push(q.n); if (q.n === ME) tell('isa', 'You have a new shift', `${full(e)}, ${e.d}`, `x:${e.id}:s`); return; } q.st = 'ask'; q.by = nomBy(e); asked.push(q.n); if (q.n === ME) tell('isa', 'You\'re invited to an exam', `${full(e)}. Answer by ${q.by}`, 'nom:' + e.id); });
    return ['Approved.', has.length && `${names(has)} ${has.length === 1 ? 'was a backup and has' : 'were backups and have'} the shift.`, asked.length && `${names(asked)} can say yes or no until ${asked.length && l.find(q => q.by).by}.`, not.length && `${names(not)} ${not.length === 1 ? 'isn\'t' : 'aren\'t'} free anymore.`].filter(Boolean).join(' '); }
  if (a && a.do === 'offq') { const q = db.rem.find(z => z.id === a.id); if (!q) return 'That record no longer exists.'; q.ask = ok ? 'yes' : 'no'; if (!ok) return 'Declined. The reason stays on record, and Alex was told.'; if (!e) return 'Approved. The exam is over or cancelled, so only the record changes.'; e.off = (e.off || []).filter(n => n !== q.n); if (!open(e) || !nomFits(e, q.n)) return `Approved. The record says it wasn't justified. ${open(e) ? 'The shift no longer fits' : 'The spot is taken'}, so it can't be given back.`; e.seats[e.seats.indexOf(null)] = q.n; return `Approved. ${q.n} has the shift again.`; }
  const had = e ? [...e.seats] : [], m = f(r, ok); if (a && a.do === 'addta' && ok && e) { const nw = e.seats.find(n => n && n !== 'On hold' && !had.includes(n)); if (nw) e.got = [...(e.got || []), nw]; } if (a && a.do === 'swap' && ok && / was released/.test(m || '')) offLog(e, a.who, r.why, 'Sam Ortiz'); return m; }; }
{ const f = withdraw; withdraw = r => { const a = r.act || {}, e = X(a.ex); if (a.do === 'nomw') db.noms.filter(q => q.r === r.id).forEach(q => { freeHold(e); nomGone(q); }); if (a.do === 'offq') { const q = db.rem.find(z => z.id === a.id); if (q) q.ask = ''; } return f(r); }; }
function nomBack(q) {                                 // the professor changes their mind before the answer
  const e = X(q.ex), r = db.req.find(z => z.id === q.r && z.st === 'wait'); freeHold(e); nomGone(q); if (r) { r.act.l = r.act.l.filter(x => x[0] !== q.n); if (!r.act.l.length) db.req = db.req.filter(z => z !== r); } if (q.n === ME && q.st === 'ask') { db.note.isa = db.note.isa.filter(z => z[2] !== 'nom:' + e.id); }
  return `${q.n} is no longer asked. The spot is open.`;
}
// ---- the team tiles
const heldOf = e => ['prof', 'coord'].includes(st.role) ? [...pkAll(e).map(q => ({ n: q.n, q, s: q.st === 'ask' ? `Answers by ${q.by.replace(/^\w+, /, '')}` : 'Waiting for Sam Ortiz' })), ...db.req.filter(r => r.st === 'wait' && r.act && r.act.do === 'addta' && r.act.ex === e.id).map(r => ({ n: r.act.name, r, s: 'New TA, waiting for Sam' }))] : [];
const heldTile = (h, ctx) => { const x = `${h.q ? fc(h.n) : `<span class="fc nob">${svg(IC.time, 18)}</span>`}<span><b>${esc(h.n)}</b><span>${esc(st.role === 'coord' ? h.s.replace('Waiting for Sam Ortiz', 'Waiting for you').replace('waiting for Sam', 'waiting for you') : h.s)}</span></span>`; return (h.q && h.q.src === 'coord' ? 'coord' : 'prof') === st.role ? `<button type="button" class="tg-h" aria-label="${esc(h.n)}, ${esc(h.s)}. Take back" data-a="${act(() => run(() => h.q ? nomBack(h.q) : withdraw(h.r), ctx.key))}">${x}<i class="tg-x" aria-hidden="true">${svg(IC.no, 16)}</i></button>` : `<div class="tg-h">${x}</div>`; };
// ---- taking someone off (P-39)
const RMT = 'Remove someone', RMW = ['Chosen by mistake', 'Conflict of interest', 'The exam needs a certain skill', 'I spoke with Sam Ortiz about it'];
function offLog(e, n, why, by) {
  e.off = [...(e.off || []), n]; e.got = (e.got || []).filter(x => x !== n); db.rem.unshift({ id: 'q' + Date.now() + db.rem.length, ex: e.id, x: full(e), d: e.d, n, why, by, ask: '' }); if (n === ME) { db.note.isa = db.note.isa.filter(z => z[0] !== 'You were released from a shift'); tell('isa', 'You were taken off a shift', `${full(e)}. It doesn't count against you`, 'off:' + db.rem[0].id); }
}
function removeSheet(e) {
  const l = teamOf(e), who = l[v('rw' + e.id)], late = toGo(e) < 2880, adm = (e.adm || []).includes(who), own1 = st.role === 'coord', sam = !own1 && (late || adm || !db.policy.rem), b = e.bk.find(q => q.ok);
  return sh('H05', RMT, P('rw' + e.id, 'Who?', ...l.map(n => [n, ''])), P('rwy', 'Why?', ...RMW.filter((w, j) => j < 3 || !own1).map(w => [w, ''])), N('info', `${own1 ? 'The spot opens again, or the first backup gets it.' : late ? 'It\'s less than 48 hours before the exam, so Sam Ortiz decides.' : adm ? 'The department placed this person, so Sam Ortiz decides.' : sam ? 'In your department, Sam Ortiz decides.' : b ? `${b.n} is the first backup and gets the spot.` : 'The spot opens again.'} It doesn't count against them, and they can ask ${own1 ? 'you' : 'Sam Ortiz'} to check it. Ratings can never be a reason.`),
    A([sam ? 'Ask Sam Ortiz' : 'Remove', 'danger', () => {
      const why = RMW[v('rwy')]; if (!who || !why) return { keep: 'Choose a person and a reason.' }; st.f['rw' + e.id] = null;
      if (sam) return db.req.some(r => r.st === 'wait' && r.act && r.act.do === 'swap' && r.act.ex === e.id && r.act.who === who) ? { keep: 'Sam Ortiz already has this request.' } : ask('prof', `Remove someone, ${full(e)}`, why, 0, { do: 'swap', ex: e.id, who });
      const had = [...e.seats], k = db.note.prof.length; release(e, who); offLog(e, who, why, own1 ? 'Sam Ortiz' : 'Prof. Chen'); db.note.prof.splice(0, db.note.prof.length - k); const nw = e.seats.find(n => n && !had.includes(n)); if (!own1) tell('coord', `Prof. Chen changed the team`, full(e), 'c:choice'); else if (e.prof === 'Prof. Chen') tell('prof', 'Sam Ortiz changed the team', full(e), 'p:' + e.id);
      return `${who} is off the team and was told why. ${nw ? `${nw} was the first backup and has the shift now.` : 'The spot is open. We\'re looking for someone.'}`;
    }]));
}
{ const f = outside; outside = (n, e) => (e.off || []).includes(n) ? `${n} was taken off this exam.` : f(n, e); }
{ const f = blocked; blocked = e => (e.off || []).includes(ME) ? 'You were taken off this exam, so you can\'t claim it again. It doesn\'t count against you.' : f(e); }
// A coordinator's placement needs the person's yes as well. Backups already said yes, and a TA's exam work is part of the contract.
{ const f = assign; assign = (e, who) => { if (st.role === 'coord' && who && !isTA(who) && !e.bk.some(b => b.n === who && b.ok) && open(e)) {
    const no = who === ME ? blocked(e) : outside(who, e); if (no) return f(e, who) || no; if (pkAll(e).some(q => q.n === who)) return `${who} is already asked.`;
    const q = { ex: e.id, n: who, st: 'ask', src: 'coord', by: nomBy(e) }; e.seats[e.seats.indexOf(null)] = 'On hold'; db.noms.push(q); if (who === ME) tell('isa', 'You\'re invited to an exam', `${full(e)}. Answer by ${q.by}`, 'nom:' + e.id); return `${who} was asked and can answer until ${q.by}. The shift is held.`; }
  const m = f(e, who); if (st.role === 'coord' && / has the shift/.test(m)) e.adm = [...(e.adm || []), who]; if (st.role === 'prof' && / has the shift/.test(m)) e.got = [...(e.got || []), who]; return m; }; }
// ---- what each person sees
{ const f = PEOPLE.isa.f; PEOPLE.isa.f = () => {
  nomTidy(); const t = f(), C = t.pages.shifts.tabs[0];
  C[1] = [...db.noms.filter(q => q.n === ME && q.st === 'ask').map(q => { const e = X(q.ex), no = early(e, () => blocked(e)); return EXI('NOM', e, 'Answer needed', 'warn', N(no ? 'warn' : 'info', no || `${q.src === 'coord' ? 'Sam Ortiz' : e.prof} would like you at this exam. It's your choice. If you say no, nothing changes for you.`), F(['Room', e.room], ['Answer by', q.by]), { k: 'WK', e }, A(...(no ? [] : [['Yes, I\'ll be there', 'main', () => nomAnswer(q, true)]]), ['No, thank you', 'ghost', () => nomAnswer(q, false)])); }),
    ...db.rem.filter(q => q.n === ME && !q.seen).map(q => ({ ...it('OFF', `Taken off ${q.x}`, q.d, q.ask === 'wait' ? 'Being checked' : q.ask ? 'Checked' : 'New', q.ask === 'yes' ? 'good' : 'plain', F(['Reason', q.why], ['By', q.by]), N('info', q.ask === 'wait' ? 'Sam Ortiz is checking it. You\'ll hear from us.' : q.ask === 'yes' ? 'Sam Ortiz agreed with you.' : q.ask === 'no' ? 'Sam Ortiz checked it, and the decision stays.' : 'It isn\'t a drop and doesn\'t count against you.'), A(...(q.ask ? [] : [['Ask Sam Ortiz to check', 'main', () => { q.ask = 'wait'; return ask('isa', `Check a removal, ${q.x}`, `Reason given: ${q.why}`, 0, { do: 'offq', ex: q.ex, id: q.id }); }]]), ...(q.ask === 'wait' ? [] : [['Got it', 'ghost', () => { q.seen = 1; return 'Okay.'; }]]))), rq: q.id })), ...C[1]]; return t; }; }
{ const f = PEOPLE.prof.f; PEOPLE.prof.f = () => { nomTidy(); return f(); }; }
const CHT = 'Choices and removals';
{ const f = PEOPLE.coord.f; PEOPLE.coord.f = () => {
  nomTidy(); const t = f(); Object.values(t.pages).forEach(p => p.tabs.forEach(q => q[1].forEach(i => { if (i.id !== 'D15') return; const r = db.req.find(z => z.t === i.title && z.st === 'wait'), a = r && r.act; if (!a) return;
    if (a.do === 'nomw') i.b.splice(1, 0, html(() => sec('Prof. Chen chose', `<div class="ppl">${a.l.map(([n, w]) => `<div>${fc(n)}<span><b>${esc(n)}</b><span>${esc(w)}</span></span></div>`).join('')}</div>`)), N('info', 'If you approve, each person can still say no.')); if (a.do === 'swap') i.b.splice(1, 0, html(() => sec('', `<div class="ppl"><div>${fc(a.who)}<span><b>${esc(a.who)}</b><span>${esc(r.why)}</span></span></div></div>`))); })));
  const T = t.pages.staff.tabs.find(q => q[0] === ETOOL); if (T) { const got = db.ex.flatMap(e => (e.got || []).map(n => [full(e), n, 'Has the shift'])), all = [...db.noms.filter(q => q.src !== 'coord').map(q => [X(q.ex) ? full(X(q.ex)) : '', q.n, q.st === 'ask' ? 'Asked' : 'Waiting for you']), ...got];
    T[1].push({ ...it('CHO', CHT, 'Who professors chose or removed', all.length + db.rem.length ? String(all.length + db.rem.length) : 'None yet', 'plain', all.length ? T_('Chosen by professors', ['Exam', 'Person', 'Now'], ...all) : N('info', 'No professor has chosen anyone yet.'), db.rem.length ? T_('Taken off an exam', ['Exam', 'Person', 'Reason'], ...db.rem.map(q => [q.x, q.n, q.why])) : null, N('info', 'Look here for patterns, such as the same person removed often. It\'s never used for hours, pay or hiring.')), nc: 1 }); } return t; }; }
function T_(...a) { return T(...a); }
{ const f = follow; follow = ref => { const s = String(ref); if (s.startsWith('nom:') || s.startsWith('off:')) { tree = PEOPLE.isa.f(); const q = s[0] === 'o' && db.rem.find(z => z.id === s.slice(4)), e = X(s.slice(4)); return goItem('shifts', 'Upcoming', q ? `Taken off ${q.x}` : e ? full(e) : ''); } if (s === 'c:choice') { tree = PEOPLE.coord.f(); return goItem('staff', ETOOL, CHT); } return f(ref); }; }
// In this preview nobody else can tap, so the others answer when you change profile or time. Alex answers himself.
{ const f = control; control = (c, x) => { if (['role', 'moment'].includes(c) && x !== st.role) db.noms.filter(q => q.st === 'ask' && q.n !== ME).forEach(q => nomAnswer(q, true)); return f(c, x); }; }
ALSO.push(['coord', CHT, 'professor chose nominated removed pattern favoritism']);
