// Course plan: everything a course hands out, from the syllabus or added by hand, and who grades it when.
// A task on a student's list is always a share of one of these items. Nothing is typed in twice.
const HOW = { Assignment: 3, Quiz: 1.5, Exam: 4, Project: 5, Lab: 2, Other: 0 };          // minutes per paper, until the professor changes them
const WHO_KINDS = ['Assignment', 'Quiz', 'Exam', 'Project', 'Lab'];
const byOf = i => i.due ? addDays(i.due, i.turn) : '', wOf = i => i.due ? wkOf(byOf(i)) : null;
const needOf = i => i.fixed || Math.ceil(i.n * i.per / 5) * 5;
function capOf(c, p, w, d = db) { if (w < 0) return 0; if (p === ME && c === 'CS 160 Section 1') { const a = d.alloc.find(q => q.wk === w); return a ? a.min : 360; } const l = (d.team[c] || {})[p]; return l ? l[Math.min(w, l.length - 1)] + ((d.plus || {})[[c, p, w].join()] || 0) : 0; }
const usedOf = (c, p, w, d = db, but) => d.items.filter(i => i.ok && i !== but && i.c === c && wOf(i) === w).reduce((s, i) => s + (i.split[p] || 0), 0);
const freeOf = (c, p, w, d = db, but) => Math.max(0, capOf(c, p, w, d) - usedOf(c, p, w, d, but));
const peopleOf = (c, d = db) => Object.keys(d.team[c] || {});
// Small pieces go to one person. Bigger ones are shared by who has room that week. Nobody is ever filled past their planned hours.
function share(i, d = db, but = i) {
  const w = wOf(i), need = needOf(i); i.split = {}; i.short = 0;
  if (!i.due || i.who === 'me' || i.who === 'none' || byOf(i) < TODAY || !need) return i;
  i.tight = 0; if (i.ppl && i.ppl.length) { i.ppl.forEach((p, k) => { const m = Math.floor(need / i.ppl.length / 5) * 5; i.split[p] = k ? m : need - m * (i.ppl.length - 1); }); return i; }
  const l = (i.who === 'team' ? peopleOf(i.c, d) : [i.who]).map(p => ({ p, free: freeOf(i.c, p, w, d, but) })).filter(q => q.free > 0).sort((a, b) => b.free - a.free), all = l.reduce((s, q) => s + q.free, 0);
  if (l[0] && need <= 120 && l[0].free >= need) i.split[l[0].p] = need;
  else { let left = Math.min(need, all); l.forEach((q, k) => { const m = k === l.length - 1 ? left : Math.min(left, q.free, Math.round(Math.min(need, all) * q.free / all / 15) * 15); if (m > 0) i.split[q.p] = m; left -= m; }); if (left > 0) l.forEach(q => { const m = Math.min(left, q.free - (i.split[q.p] || 0)); if (m > 0) { i.split[q.p] = (i.split[q.p] || 0) + m; left -= m; } }); }
  i.short = need - Object.values(i.split).reduce((s, m) => s + m, 0); const on = Object.keys(i.split).sort((a, b) => i.split[a] - i.split[b]); if (i.short > 0 && on.length) { i.tight = i.short; i.split[on[0]] += i.short; i.short = 0; } return i;      // the work has people: they finish it, however long it takes
}
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-');
function newItem(c, x, d = db) {
  const st0 = (d.courses[c] || {}).st || 0, how = d.how[c] || {}, kind = x.kind || 'Other', k = how[kind] || {};
  return { id: x.id || slug(`${c} ${x.t}`), c, kind, t: x.t, due: x.due || '', turn: x.turn ?? (d.policy || {}).turn ?? 7, n: x.n ?? (kind === 'Project' ? Math.ceil(st0 / 6) : kind === 'Other' ? 0 : st0), per: x.per ?? k.per ?? HOW[kind] ?? 0, fixed: x.fixed || 0, who: x.who || k.who || 'team', split: {}, short: 0, ok: !!x.ok, when: x.when || (x.due ? 'date' : 'none'), alts: x.alts || [], why: x.why || '', src: x.src || (x.line ? `Page ${x.page} of the syllabus: "${x.line}"` : 'Added by the professor'), exam: '', est: false, ask: '' };
}
function seedPlan(d) {
  d.items = []; for (let w = 0; w < 15; w++) if (w !== 9) d.items.push({ ...newItem('CS 160 Section 1', { id: `cs-160-section-1-week-${w}`, kind: 'Other', t: 'Questions and gradebook', due: addDays(wkStart(w), 6), turn: 0, fixed: 60, who: ME, ok: true, src: 'Prof. Chen, every week' }, d), split: { [ME]: 60 } });
  const seed = { 'Homework 2': { [ME]: 240, 'Bo T.': 90, 'Cam L.': 90 }, 'Quiz 3': { [ME]: 180, 'Cam L.': 30 } };
  parseSyllabus(SYL160).forEach(x => { const i = newItem('CS 160 Section 1', { ...x, ok: x.when === 'date' }, d); d.items.push(i); if (i.ok) { if (seed[i.t]) i.split = seed[i.t]; else share(i, d); } const e = d.ex.find(q => `${q.c} ${q.n}` === `CS 160 Section 1 ${i.t}`); if (e) i.exam = e.id; });
  // Section 2 uses the same syllabus. Its people, its times and its work are its own
  parseSyllabus(SYL160).filter(x => x.when === 'date').forEach(x => { const i = newItem('CS 160 Section 2', { ...x, ok: true }, d), e = d.ex.find(q => q.c === i.c && q.n === i.t); if (i.t === 'Midterm') Object.assign(i, { due: '2027-02-04', src: 'Prof. Chen moved it to the class time of Section 2' }); d.items.push(i); share(i, d); if (e) i.exam = e.id; });
  d.items.push({ ...newItem('CS 107', { id: 'cs-107-quiz-1', kind: 'Quiz', t: 'Quiz 1', due: '2027-01-20', ok: true }, d), split: { 'Cam L.': 180 } }, { ...newItem('CS 107', { id: 'gq2', kind: 'Quiz', t: 'Quiz 2', due: '2027-01-22', turn: 9, ok: true }, d), split: { 'Hugo R.': 180 } }, { ...newItem('CS 210', { id: 'gl2', kind: 'Lab', t: 'Lab 2', due: '2027-01-26', turn: 10, n: 120, ok: true }, d), split: { 'Hugo R.': 240, 'Fay K.': 120 } });
  return d;
}
const tasksOf = a => db.items.filter(i => i.ok && i.c === a.t && i.split[ME] && (wOf(i) === a.wk || a.wk === 0 && wOf(i) === 1 && i.due <= TODAY && i.kind !== 'Other')).sort((x, y) => byOf(x) < byOf(y) ? -1 : 1).map(i => { const all = Object.values(i.split).reduce((s, m) => s + m, 0); return { id: i.id, kind: { Quiz: 'Quiz or exam', Exam: 'Quiz or exam' }[i.kind] || i.kind, t: i.t, n: i.n ? Math.round(i.n * i.split[ME] / all) : 0, est: i.split[ME], due: label(byOf(i)), into: i.turn && i.n ? label(i.due) : '', src: i.src }; });
const doneOn = k => db.work.filter(w => w.k === k.id).reduce((s, w) => s + w.min, 0);
// Take unfinished minutes off Alex's list, latest deadline first. `to` gets them, or they wait for someone.
function takeWork(w, m, to) {
  const parts = [];
  for (const i of db.items.filter(q => q.ok && q.c === 'CS 160 Section 1' && wOf(q) === w && q.split[ME]).sort((a, b) => byOf(a) < byOf(b) ? 1 : -1)) {
    const x = Math.min(m, i.split[ME] - doneOn(i)); if (x <= 0) continue; i.split[ME] -= x; m -= x; parts.push([i.id, x]);
    if (to === 'later') db.items.push({ ...structuredClone(i), id: `${i.id}-later-${Date.now()}`, t: `${i.t}, moved part`, turn: i.turn + 7, fixed: x, split: { [ME]: x }, short: 0, n: i.n ? Math.max(1, Math.round(i.n * x / (Object.values(i.split).reduce((s, q) => s + q, 0) + x))) : 0, src: 'Moved from the week before, approved by Sam Ortiz' }); else if (to) i.split[to] = (i.split[to] || 0) + x; else i.short += x;
    if (!i.split[ME]) delete i.split[ME]; if (!m) break;
  }
  return parts;
}
const splitSay = i => i.who === 'me' ? 'You do it' : i.who === 'none' ? 'No grading' : !i.due ? 'Waiting for a date' : byOf(i) < TODAY ? 'Finished' : Object.keys(i.split).join(', ') || 'Nobody yet';
const papersIn = i => i.kind === 'Other' ? `Done by ${label(byOf(i))}${i.est ? ' (estimate)' : ''}` : `${i.kind === 'Exam' || i.kind === 'Quiz' ? 'On' : 'Handed in'} ${label(i.due)}${i.est ? ' (estimate)' : ''}. Graded by ${label(byOf(i))}`;

// ---- the syllabus arrives
function receive(c, text, name, copied) {
  if (hasStudents(text)) return 'We didn\'t read this file. It seems to hold student IDs or a list of students, and Quarters never stores those.';
  const found = parseSyllabus(text); if (copied) found.forEach(x => { x.src = `Copied from ${name}, same week and weekday: "${x.line}"`; }); if (!found.length) return 'We found no homework, quizzes, exams or projects in it. You can add them by hand below.';
  db.items = db.items.filter(i => i.c !== c || i.ok); let same = 0, changed = 0;
  found.forEach(x => {
    const old = db.items.find(i => i.c === c && i.t === x.t); if (!old) { const i = newItem(c, x), e = db.ex.find(q => `${q.c} ${q.n}` === `${c} ${x.t}`); if (e) { i.exam = e.id; if (isoOf(e) !== i.due && i.when === 'date') Object.assign(i, { when: 'unsure', alts: [i.due, isoOf(e)], due: '', why: `You already posted this exam for ${label(isoOf(e))}.` }); } db.items.push(i); return; }
    if (x.when === 'date' && x.due !== old.due) { changed++; db.items.push({ ...newItem(c, { ...x, id: old.id + '-new' }), when: 'unsure', due: '', alts: [old.due, x.due].filter(Boolean), why: `Your plan says ${label(old.due)}, and the new syllabus says ${label(x.due)}.`, over: old.id }); } else same++;
  });
  db.courses[c].syl = { name, at: 'Today' }; const l = db.items.filter(i => i.c === c && !i.ok), clear = l.filter(i => i.when === 'date').length;
  return `Found ${found.length} ${found.length === 1 ? 'item' : 'items'} in ${name}: ${clear} clear, ${l.length - clear} with a question${same ? `, ${same} you already have` : ''}${changed ? `, ${changed} changed` : ''}. Nothing is planned until you confirm.`;
}
const fallDates = c => { const m = {}; fallRaw(c).forEach(([t, d]) => { m[t] = d; }); return m; };
function fallRaw(c) { return c === 'CS 107' ? [['Homework 1', '2026-09-13'], ['Quiz 1', '2026-09-25'], ['Homework 2', '2026-09-27'], ['Midterm', '2026-10-14'], ['Homework 3', '2026-10-25'], ['Quiz 2', '2026-11-06'], ['Homework 4', '2026-11-15'], ['Final exam', '2026-12-10']] : [['Homework 1', '2026-09-06'], ['Homework 2', '2026-09-20'], ['Midterm', '2026-10-07'], ['Homework 3', '2026-10-18'], ['Project report', '2026-11-20'], ['Final exam', '2026-12-10']]; }
function lastFall(c) {                              // the same week and weekday, in the new semester's dates
  const off = d => SEM.off.some(q => q[1] === d);
  return fallRaw(c).map(([t, d]) => { const n = Math.round((utc(d) - utc('2026-08-24')) / 864e5); let q = addDays(SEM.start, n); if (q >= SEM.brk[0]) q = addDays(q, 7); while (off(q)) q = addDays(q, 1); return `${t} ${/exam|quiz|mid/i.test(t) ? 'on' : 'due'} ${/final/i.test(t) || q > SEM.lastClass ? 'finals week' : label(q)}`; }).join('\n');
}
function accept(i, due, est) {
  if (i.over) { const old = db.items.find(q => q.id === i.over); db.items = db.items.filter(q => q !== i); if (due !== old.due) { const had = old.split[ME]; old.due = due; old.src = i.src; share(old); if (had || old.split[ME]) tell('isa', `${old.c}, ${old.t} has a new date`, papersIn(old), 'g:a2'); } return old; }
  i.due = due; i.est = !!est; i.ok = true; i.when = 'date'; share(i); return i;
}
function acceptClear(c) {
  const l = db.items.filter(i => i.c === c && !i.ok && i.when === 'date').sort((a, b) => a.due < b.due ? -1 : 1); l.forEach(i => accept(i, i.due)); const my = l.filter(i => i.split[ME]).length, sh = l.reduce((s, i) => s + i.short, 0);
  if (my) tell('isa', `${my} new ${my === 1 ? 'task' : 'tasks'} from ${c}`, 'Prof. Chen confirmed the dates', 'g:later');
  return `${l.length} planned.${sh ? ' Some still need a person. See Work.' : ' Everything has people.'}`;
}

// ---- screens
const askTag = i => i.when === 'unsure' ? ['Which date?', 'warn'] : i.when === 'week' ? ['Only a week', 'warn'] : i.ask ? [`Asks again ${i.ask}`, 'plain'] : ['No date yet', 'warn'];
function openItem(i) {
  const k = 'q' + i.id, week = i.when === 'week', opts = i.alts.map(a => week ? [`Around ${label(a)}`, 'An estimate. You can change it later'] : [label(a), i.over ? (a === db.items.find(q => q.id === i.over).due ? 'As it is now' : 'From the new syllabus') : '']), n = opts.length, [tg, tone] = askTag(i);
  return it('P06', i.t, `${i.c}. ${i.why}`, tg, tone, N('warn', i.why), F(['Where we looked', i.src.replace(/:.*/s, '')]), i.src.includes('"') ? L(i.src.startsWith('Copied') ? 'From last fall' : 'The syllabus says', [i.src.slice(i.src.indexOf('"') + 1, -1), '', 0]) : null,
    P(k, i.kind === 'Exam' || i.kind === 'Quiz' ? 'When is it?' : 'When do students hand it in?', ...opts, ['Another date', ''], ['I don\'t know yet', 'It stays here, and nothing is planned'], ['It isn\'t happening', 'Remove it']),
    v(k) === n ? I([k + 'd', 'Date', 'date', '']) : null, v(k) === n + 1 ? I([k + 'r', 'Remind me on', 'date', '2027-02-12']) : null,
    A(['Save', 'main', () => {
      const p = v(k); if (p == null) return 'Choose one first.'; delete st.f[k];
      if (p === n + 2) { db.items = db.items.filter(q => q !== i); return `${i.t} is removed.`; }
      if (p === n + 1) { const r = v(k + 'r') || '2027-02-12'; if (!isIso(r) || r <= TODAY) { st.f[k] = p; return 'Choose a day after today.'; } i.ask = label(r).slice(5); i.when = i.when === 'unsure' ? 'unsure' : i.when; return `Kept without a date. We'll ask you on ${label(r)}. Students see that there's no date yet.`; }
      const d = p === n ? v(k + 'd') : i.alts[p]; if (!isIso(d)) { st.f[k] = p; return 'Choose the date.'; } if (d < SEM.start || d > SEM.finals[1]) { st.f[k] = p; return 'That day is outside the semester.'; }
      const q = accept(i, d, week && p < n); if (q.split[ME]) tell('isa', `New task: ${q.c}, ${q.t}`, papersIn(q), 'g:later'); return `${q.t}: ${papersIn(q)}. ${splitSay(q)}.${q.short ? ' It still needs a person.' : ''}`;
    }]));
}
// Hours somebody already worked stay with them. The rest of the share gives way.
function keepDone(i, d) { const x = doneOn(i) - (d.split[ME] || 0); if (x <= 0 || needOf(d) < doneOn(i)) return; let left = x; Object.keys(d.split).filter(p => p !== ME).sort((a, b) => d.split[b] - d.split[a]).forEach(p => { const m = Math.min(left, d.split[p]); d.split[p] -= m; left -= m; if (!d.split[p]) delete d.split[p]; }); d.split[ME] = (d.split[ME] || 0) + x - left; }
const postedOf = i => db.ex.filter(x => x.id === i.exam || x.item === i.id), seatsOf = i => { const p = postedOf(i); return [...p, ...db.ex.filter(x => !p.includes(x) && p.some(q => q.id === db.extraOf[x.id]))].reduce((s, x) => s + x.st, 0); };
function editItem(i) {
  const k = 'e' + i.id, ppl = peopleOf(i.c), whoL = ['team', ...ppl, 'me', 'none'], g = q => v(k + q), draft = () => { const d = g('d') ?? i.due, t = Math.round(+(g('t') ?? i.turn)), n = Math.round(+(g('n') ?? i.n)), per = +(g('p') ?? i.per); return { ...i, due: d, turn: t, n, per, fixed: g('n') == null && g('p') == null ? i.fixed : 0, who: g('w') == null ? i.who : whoL[g('w')], split: {} }; }, same = d => d.due === i.due && d.turn === i.turn && d.n === i.n && d.per === i.per && d.who === i.who, isEx = i.kind === 'Exam' || i.kind === 'Quiz', e = i.exam && X(i.exam);
  return it('P12', `${i.c} ${i.t}`, papersIn(i), i.short ? `${hm(i.short)} open` : i.who === 'team' || ppl.includes(i.who) ? 'Assigned' : splitSay(i), i.short ? 'warn' : 'plain', F(['Who', splitSay(i)], ['Work', needOf(i) ? hm(needOf(i)) : 'None'], ...((m => m ? [['Your choice', `${hm(m)} under Leftover hours`]] : [])(db.left.reduce((s, l) => s + l.parts.filter(q => q[0] === i.id).reduce((a, q) => a + q[1], 0), 0))), ...(isEx ? [['The exam itself', e ? `Posted, ${when(e)}${postedOf(i).length > 1 ? `, and ${postedOf(i).length - 1} more` : ''}${seatsOf(i) < i.n ? `, for ${seatsOf(i)} of ${i.n} students` : ''}` : i.due <= TODAY ? 'Already held' : 'Not posted yet']] : [])), N('info', i.src),
    I([k + 'd', isEx ? 'Exam day' : 'Students hand it in', 'date', i.due], [k + 't', 'Days to grade it', 'num', String(i.turn)], ...(i.fixed && !i.n ? [] : [[k + 'n', 'Papers', 'num', String(i.n)], [k + 'p', 'Minutes per paper', 'num', String(i.per)]])),
    { now: whoL.indexOf(i.who), ...P(k + 'w', 'Who grades it?', ['Share it across the team', ppl.join(', ')], ...ppl.map(p => [p, i.due ? `${hm(freeOf(i.c, p, wOf(i), db, i))} free that week` : '']), ['I do it myself', ''], ['No grading needed', '']) },
    { k: 'LIVE', f: () => { const d = draft(); if (!isIso(d.due) || !(d.turn >= 0) || !(d.n >= 0) || !(d.per >= 0)) return 'Fill in the date and the numbers.'; if (same(d)) return `${hm(needOf(i))} of work, graded by ${label(byOf(i))}. ${splitSay(i)}.${i.short ? ` ${hm(i.short)} still need a person.` : ''}`; share(d, db, i); keepDone(i, d); return `${hm(needOf(d))} of work, graded by ${label(byOf(d))}. ${splitSay(d)}.${d.short ? ` ${hm(d.short)} don't fit that week.` : ''}`; } },
    A(['Save', 'main', () => { const d = draft(); if (!isIso(d.due) || d.due < SEM.start || d.due > SEM.finals[1]) return 'Choose a day in the semester.'; if (!(d.turn >= 0 && d.turn <= 30)) return 'Choose 0 to 30 days.'; if (!(d.n >= 0 && d.n <= 2000 && d.per >= 0 && d.per <= 120)) return 'Check the papers and the minutes.'; if (e && d.due !== isoOf(e)) return 'This exam is posted. Move it under Exams, and the plan follows.'; const had = i.split[ME] || 0; if (same(d) && !i.short) return 'Nothing changed, so everything stays as it is.'; if (doneOn(i) && d.due !== i.due) return 'Alex has already logged time on this. Change the days to grade it instead.'; share(d, db, i); keepDone(i, d); if (doneOn(i) > (d.split[ME] || 0)) return `Alex has already logged ${hm(doneOn(i))} on this, so that share must stay.`; Object.assign(i, d, { est: false }); ['d', 't', 'n', 'p', 'w'].forEach(q => delete st.f[k + q]); if (had !== (i.split[ME] || 0) || had) tell('isa', `${i.c}, ${i.t} changed`, i.split[ME] ? `${papersIn(i)}. Yours: ${hm(i.split[ME])}` : 'It isn\'t on your list anymore', 'g:a2'); return `Saved. ${splitSay(i)}.${i.short ? ` ${hm(i.short)} still need a person.` : ''}`; }],
      ...(i.short ? [['Ask for more hours', 'ghost', () => ask('prof', `${hm(i.short)} more for ${i.c}, ${i.t}`, `Graded by ${label(byOf(i))}. The team is full that week.`, Math.ceil(i.short / 3), { do: 'hours', item: i.id, min: i.short })]] : []),
      ...(isEx && (!e || seatsOf(i) < i.n) && i.due > TODAY ? [[e ? `Post for the other ${i.n - seatsOf(i)}` : 'Post this exam', 'ghost', () => { Object.assign(st.f, { course: i.c, name: e ? `${i.t}, group ${postedOf(i).length + 1}` : i.t, day: i.due, students: String(e ? i.n - seatsOf(i) : (db.courses[i.c] || {}).st || ''), room: roomFor(e ? i.n - seatsOf(i) : (db.courses[i.c] || {}).st || 0, i.due), from: i.id }); openScreen('exams', 'H01'); return { fill: 1 }; }]] : []),
      ['Remove', 'danger', () => { if (doneOn(i)) return 'Alex has already logged time on this, so it stays.'; db.items = db.items.filter(q => q !== i); if (i.split[ME]) tell('isa', `${i.c}, ${i.t} was removed`, 'It isn\'t on your list anymore', 'n'); return `${i.t} is removed.`; }]));
}
// After reading, go straight to what needs an answer.
function afterRead(m) { if (m.startsWith('Found') && db.items.some(i => !i.ok)) { openScreen('courses', 'P06'); } return m; }
function readSoon(c, f) { toast(`Reading ${f.name}...`); draw(); textOf(f).then(t => receive(c, t, f.name)).catch(e => /load/.test(e.message) ? 'The reader didn\'t load. Paste the text instead.' : /password/i.test(e.message || e.name) ? 'This PDF has a password. Save a copy without it.' : e.message && e.message.length < 140 ? e.message : 'We couldn\'t read this file. Paste the text instead.').then(m => { toast(afterRead(m)); draw(); }); }
const weeksOf = c => { const t = {}; db.items.filter(i => i.ok && (!c || i.c === c) && i.who !== 'me' && i.who !== 'none' && i.due && byOf(i) >= TODAY).forEach(i => { t[wOf(i)] = (t[wOf(i)] || 0) + needOf(i); }); return Object.entries(t).map(([w, m]) => [+w, m]).sort((a, b) => a[0] - b[0]); };
// Open one screen of the current profile, wherever the menu puts it.
function openScreen(page, id) { tree = PEOPLE[st.role].f(); if (st.role === 'prof') { if (isCls(here().page) || page === 'courses') for (const p of [here().page, ...LIST.map(clsPage)].filter(isCls)) { if (p !== here().page && page !== 'courses') continue; for (let k = 0; k < 5; k++) { const x = listOf(p, k).find(q => q.id === id); if (x) return go(p, k, x.key); } } const T = tree.pages[page].tabs, o = [here().page === page ? here().tab : -1, ...T.keys()].filter(k => T[k]); for (const k of o) { const x = listOf(page, k).find(q => q.id === id); if (x) return go(page, k, x.key); } } tree.pages[page].tabs.forEach((t, i) => { const x = listOf(page, i).find(q => q.id === id); if (x) go(page, i, x.key); }); }
const LIST = ['CS 160 Section 1', 'CS 160 Section 2', 'CS 210', 'CS 107'];

function plan(role, raw) {
  Object.assign(SEM, db.sem);
  const tab = (page, name) => raw.pages[page].tabs.find(q => q[0] === name);
  if (role === 'prof') {
    const c = v('sylc') || 'CS 210', open = db.items.filter(i => !i.ok && i.when !== 'date'), clear = LIST.filter(q => db.items.some(i => i.c === q && !i.ok && i.when === 'date'));
    const pc = v('howc') || 'CS 160 Section 1', how = db.how[pc] || {}, wl = weeksOf(), top = [...wl].sort((a, b) => b[1] - a[1])[0];
    tab('courses', 'Plan')[1] = [
      ...clear.map(q => { const l = db.items.filter(i => i.c === q && !i.ok && i.when === 'date').sort((a, b) => a.due < b.due ? -1 : 1); return it('P06', `${l.length} clear dates in ${q}`, `From ${(db.courses[q].syl || {}).name || 'your list'}`, 'Confirm', 'blue', T(l.some(i => i.src.startsWith('Copied')) ? 'Same week and weekday as last fall' : 'Each of these has one clear date', ['Item', 'Date', 'Where'], ...l.map(i => [i.t, label(i.due), (i.src.match(/Page \d+/) || ['Fall 2026'])[0]])), N('info', 'Nothing is planned or sent to students until you confirm.'), A([`Confirm all ${l.length}`, 'main', () => acceptClear(q)], ['Throw them away', 'ghost', () => { db.items = db.items.filter(i => i.c !== q || i.ok); return 'Thrown away. Nothing was planned.'; }])); }),
      ...open.sort((a, b) => !!a.ask - !!b.ask).map(openItem),
      it('P05', 'Add a syllabus', 'Upload it or paste it', LIST.some(q => !db.courses[q].syl) ? 'Start' : 'Update', 'blue', I(['sylc', 'Course', 'sel', LIST, 'CS 210']), F(['Read so far', db.courses[c].syl ? `${db.courses[c].syl.name}, ${db.courses[c].syl.at}` : 'Nothing yet']),
        { k: 'FILE', t: 'Choose a file', hint: 'PDF, Word or text. It is read on this device. We keep the lines with dates, not the file.', accept: '.pdf,.docx,.txt,.md', run: f => readSoon(c, f) }, I(['sylt', 'Or paste the text', 'long', '']),
        A(['Read the text', 'main', () => { const t = v('sylt') || ''; if (!t.trim()) return 'Choose a file or paste the text first.'; const m = receive(c, t, 'pasted text'); if (m.startsWith('Found')) st.f.sylt = ''; return afterRead(m); }], ['Try our example', 'ghost', () => afterRead(receive(c, baseC(c) === 'CS 160' ? SYL160 : SYL210.replace('CS 210', c), 'example-syllabus.txt'))], ['Copy last semester', 'ghost', () => { st.f.cpc = c; goItem('courses', 'Plan', 'Copy last semester'); return { fill: 1 }; }]), N('info', 'No syllabus? Add each item under Work, Assign.')),
      it('P07', 'How it gets graded', 'Who does it, for each kind', 'Settings', 'plain', I(['howc', 'Course', 'sel', LIST, 'CS 160 Section 1']), { ...G('Give these to ISAs', ...WHO_KINDS.map(q => [q, '', (how[q] || {}).who !== 'me'])), key: 'hw' + pc }, N('info', 'Used for items you confirm from now on. Items already planned stay as they are.'),
        A(['Save', 'main', () => { const o = {}; for (const [n, q] of WHO_KINDS.entries()) { const m = +(v('h' + q) || (how[q] || {}).per || HOW[q]); if (!(m >= 0.5 && m <= 120)) return `Check the minutes for ${q.toLowerCase()}.`; o[q] = { per: m, who: st.g['hw' + pc + n] ?? (how[q] || {}).who !== 'me' ? 'team' : 'me' }; } db.how[pc] = o; db.items.filter(i => i.c === pc && !i.ok && o[i.kind]).forEach(i => { i.who = o[i.kind].who; i.per = o[i.kind].per; }); WHO_KINDS.forEach(q => delete st.f['h' + q]); return `Saved for ${pc}.`; }])),
      it('P08', 'Workload', 'All your courses, week by week', top ? `Busiest: ${wkLabel(top[0])}` : 'Nothing planned', 'plain', T('What has to be finished', ['Week', 'Work', 'No person yet'], ...wl.map(([w]) => (l => [wkLabel(w), l.map(i => `${i.c} ${i.t}`).join(', '), String(l.filter(i => i.short).length || '')])(db.items.filter(i => i.ok && i.kind !== 'Other' && i.who !== 'me' && i.who !== 'none' && i.due && wOf(i) === w)))), F(['Work without a date', String(open.length)]), null, A(['Download as a calendar', 'ghost', () => file('course-dates.ics', icsDays(db.items.filter(i => i.ok && i.due && i.kind !== 'Other')))])),
      ...tab('courses', 'Courses')[1].filter(i => i.id === 'P04')];
    const cs = tab('courses', 'Courses'); cs[1] = [...LIST.map(q => { const o = db.courses[q], l = db.items.filter(i => i.c === q); return it('P03', q, 'Spring 2027', o.syl ? 'Planned' : 'No syllabus yet', o.syl ? 'good' : 'warn', F(['Students', String(o.st)], ['Team', peopleOf(q).join(', ')], ['Weekly help the formula gives', `${helpOf(q)} h`], ['Exams and quizzes', String(l.filter(i => i.ok && (i.kind === 'Exam' || i.kind === 'Quiz')).length)], ['Other graded work', String(l.filter(i => i.ok && i.kind !== 'Exam' && i.kind !== 'Quiz' && i.kind !== 'Other').length)], ['Questions to answer', String(l.filter(i => !i.ok).length)]), A([o.syl ? 'Update the syllabus' : 'Add the syllabus', 'main', () => { st.f.sylc = q; openScreen('courses', 'P05'); return { fill: 1 }; }])); }), it('P02', 'All my courses', 'Spring 2027', `${LIST.length} courses`, 'plain', T('You teach', ['Course', 'Students'], ...LIST.map(q => [q, String(db.courses[q].st)])))];
    const live = db.items.filter(i => i.ok && i.due && byOf(i) >= TODAY && i.kind !== 'Other' || (i.ok && i.short)).sort((a, b) => !!b.short - !!a.short || (byOf(a) < byOf(b) ? -1 : 1)), as = tab('grading', 'Assign'), keep = as[1].filter(i => i.id === 'P14' || i.id === 'P15');
    as[1] = [...live.map(editItem), it('P12', 'Who does what, CS 160 Section 1', 'This week and the next two', '3 people', 'plain', T('Who has what', ['Person', ...[0, 1, 2].map(w => wkLabel(w))], ...peopleOf('CS 160 Section 1').map(p => [p, ...[0, 1, 2].map(w => db.items.filter(i => i.ok && i.c === 'CS 160 Section 1' && i.kind !== 'Other' && i.split[p] && wOf(i) === w).map(i => i.t).join(', ') || 'Free')])),
        A(['Give work to someone else', 'main', () => { goItem('grading', 'Assign', 'Assign many at once'); return { fill: 1 }; }])),
      it('P12', 'Add something', 'Not in the syllabus? Add it here', 'New', 'blue', I(['tc', 'Course', 'sel', LIST], ['tk', 'What is it?', 'text', 'For example: Homework 9']), P('tkk', 'Kind of work', ['Assignment', 'Homework, problem sets'], ['Quiz', ''], ['Exam', ''], ['Project', ''], ['Lab', ''], ['Other', 'Questions, gradebook, materials, meetings']), I(['td2', v('tkk') === 5 ? 'Done by' : 'Students hand it in', 'date', ''], ...(v('tkk') === 5 ? [['te', 'Minutes of work', 'num', '60']] : [['tn', 'Papers (empty means everyone)', 'num', '']])),
        A(['Add', 'main', () => { const c2 = v('tc') || 'CS 160 Section 1', n = (v('tk') || '').trim().slice(0, 40), kd = [...WHO_KINDS.slice(0, 5), 'Other'], kind = { 0: 'Assignment', 1: 'Quiz', 2: 'Exam', 3: 'Project', 4: 'Lab', 5: 'Other' }[v('tkk')], d = v('td2'); if (!n) return 'Name it.'; if (!kind) return 'Choose the kind of work.'; if (db.items.some(i => i.c === c2 && i.t.toLowerCase() === n.toLowerCase())) return `${c2} already has ${n}.`; if (d && (!isIso(d) || d < TODAY || d > SEM.finals[1])) return 'Choose a day from today to the end of the semester.'; const x = newItem(c2, { kind, t: n, due: d || '', when: d ? 'date' : 'none', why: 'You added it without a date.', ...(kind === 'Other' ? { fixed: Math.round(+(v('te') ?? 60)) || 60, turn: 0 } : +v('tn') > 0 ? { n: Math.round(+v('tn')) } : {}) }); db.items.push(x); st.f.tk = ''; st.f.td2 = ''; st.f.tn = ''; if (!d) return `${n} is added without a date. You'll find it under Courses, Plan.`; accept(x, d); if (x.split[ME]) tell('isa', `New task: ${c2}, ${n}`, papersIn(x), 'g:later'); return `${n}: ${papersIn(x)}. ${splitSay(x)}.${x.short ? ` ${hm(x.short)} still need a person.` : ''}`; }])), ...keep];
    if (open.length || clear.length) db.note.prof.some(n => n[2] === 'p:plan') || 0;
  }
  if (role === 'isa') {
    const later = db.items.filter(i => i.ok && i.split[ME] && wOf(i) > 1 && i.kind !== 'Other').sort((a, b) => byOf(a) < byOf(b) ? -1 : 1), none = db.items.filter(i => !i.ok && i.c === 'CS 160 Section 1' && i.who !== 'me' && !i.over);
    tab('grading', 'Tasks')[1].push(it('G02', 'Coming later', 'CS 160 Section 1, rest of the semester', `${later.length} tasks`, 'plain', T('Yours so far', ['Work', 'Handed in', 'Finish by'], ...later.map(i => [i.t + (i.est ? ' (estimate)' : ''), label(i.due).slice(5), label(byOf(i)).slice(5)])), none.length ? L('No date yet', ...none.map(i => [i.t, i.when === 'none' ? 'Prof. Chen hasn\'t set a date' : 'Prof. Chen is checking the date', 0])) : null, N('info', 'Prof. Chen confirms every date.'), A(['Add to my calendar', 'ghost', () => file('my-tasks.ics', icsDays(later.map(i => ({ ...i, due: byOf(i), t: `Finish ${i.t}` })))) ])));
  }
  return raw;
}

// Weekly help: every section is worked out on its own real count, then added up
const helpOf = c => helpHours(db.sections.filter(s => s.course === c).map(s => s.st));

// The smallest free room with enough seats, or the largest one
const roomFor = (n, day, at = 780, len = 60, c = '') => { const g = freeRooms(n, day, at, at + len, c); if (g.length) return g[0]; const l = Object.entries(ROOMS).sort((a, b) => a[1] - b[1]), ok = l.find(([r, c]) => c >= n && !db.ex.some(e => e.room.includes(r) && isoOf(e) === day)); return (ok || l[l.length - 1])[0]; };
