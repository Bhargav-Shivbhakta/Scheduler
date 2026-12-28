// The checks on the design. Runs here and in the page.
// One short code for each part of the design. Any change shows, right or wrong, until someone signs it again: node check.js sign
const code = t => { let h = 2166136261; for (const x of t) h = Math.imul(h ^ x.codePointAt(0), 16777619); return (h >>> 0).toString(36); };
function signature(M, pages) {
  const S = {}, put = (k, v) => { S[k] = code(JSON.stringify(v)); };
  Object.values(M.C).forEach(c => put('action ' + c.id, [c.who, c.calls, c.save, c.tell, c.people, c.how, c.note])); M.F.forEach(f => put('engine ' + f.id, [f.kind, f.owns])); Object.entries(M.VIEWS).forEach(([k, v]) => put('page ' + k, v));
  M.DECISIONS.forEach((d, i) => put('decision D' + String(i + 1).padStart(3, '0'), d)); M.ON.forEach(o => put('reaction ' + o.join(' > '), 1)); M.FLOWS.forEach(f => put('situation ' + f[0], f)); M.REQ.forEach(r => put('request ' + r[0], r)); put('page list', pages); put('kept only', M.LOG);
  for (const k of ['NEVER', 'MAY', 'NEVER_DO', 'ALONE', 'TOGETHER', 'AGREE', 'TELLS', 'DEADLINE', 'RECHECK']) put('rule ' + k, M[k]); return S;
}
// The design with some add-ons physically left out.
function without(M, off) {
  const D = { ...M, SIGNED: null, F: M.F.filter(f => !off.includes(f.id)).map(f => ({ ...f, owns: f.owns.filter(r => !(off.includes('feedback') && r === 'Claim hold')) })), C: Object.fromEntries(Object.entries(M.C).filter(([, c]) => !off.includes(c.calls[0]))) };
  D.ON = M.ON.filter(o => D.C[o[1]]); const told = new Set(Object.values(D.C).flatMap(c => c.tell)); D.ON = D.ON.filter(o => told.has(o[0])); D.LOG = M.LOG.filter(e => told.has(e)); D.REQ = M.REQ.filter(r => D.C[r[1]] && D.C[r[3]]);
  D.VIEWS = Object.fromEntries(Object.entries(M.VIEWS).map(([k, v]) => [k, v.split(' ').filter(e => !off.includes(e)).join(' ')])); D.DECISIONS = M.DECISIONS.map(d => [...d.slice(0, 4), d[4].filter(a => D.C[a])]); return D;
}
function checkAll(M, pages) {
  const { F, C, ON, LOG, FLOWS, WHO, VIEWS, NEVER, PACK, DECISIONS, STATUS, REQ, sizeOf, AUTO, MAY, NEVER_DO, ALONE, TOGETHER, AGREE, TELLS, MOST, DEADLINE, RECHECK, SIGNED } = M, bad = [], done = [], byId = Object.fromEntries(F.map(f => [f.id, f])), owner = {}, acts = Object.values(C); let n = 0;
  const need = (ok, m) => { n++; if (!ok) bad.push(m); }, group = (t, fn) => { const a = n, b = bad.length; fn(); done.push([t, n - a, bad.length - b]); };
  group('Each record has exactly one owner', () => F.forEach(f => f.owns.forEach(r => { need(!owner[r], `${r} has two owners`); owner[r] = f.id; })));
  group('No engine calls another engine', () => F.forEach(f => need(!f.uses || !f.uses.length, `${f.id} calls ${f.uses}`)));
  group('Engines use general words, the pack brings the school words', () => F.forEach(f => [f.name, f.why, ...f.owns].forEach(t => need(!/exam|class\b|classes|\bTA\b|ISA|professor|teach|syllabus|grad(e|ing)/i.test(t), `${f.id}: "${t}"`))));
  group('Every action calls engines that exist, and leads with one', () => acts.forEach(c => { c.calls.forEach(a => need(byId[a], `${c.id} calls ${a}`)); need(new Set(c.calls).size === c.calls.length, `${c.id} calls twice`); }));
  group('An action saves only records of engines it calls', () => acts.forEach(c => c.save.forEach(r => need(owner[r] && c.calls.includes(owner[r]), `${c.id} saves ${r} of ${owner[r]}`))));
  group('Every record can be created', () => Object.keys(owner).filter(r => r !== 'History entry').forEach(r => need(acts.some(c => c.save.includes(r)), `nobody saves ${r}`)));
  group('Time is never saved without the person\'s week', () => acts.forEach(c => c.save.filter(r => /^(Planned|Worked) time$/.test(r)).forEach(() => need(c.save.includes('Person week'), `${c.id} misses Person week`))));
  group('Whoever gets or loses a shift: time and cost change in the same save', () => acts.filter(c => c.save.includes('Shift') && c.save.includes('Planned time')).forEach(c => need(c.save.includes('Cost'), `${c.id} misses Cost`)));
  group('Before anyone gets a shift, their free time and hours are checked', () => acts.filter(c => c.tell.includes('Shift taken')).forEach(c => ['calendar', 'hours', 'people', 'events'].forEach(e => need(c.calls.includes(e), `${c.id} does not ask ${e}`))));
  group('No action is too big: 300 records for 40 people, one checked list, or pieces of 10', () => acts.forEach(c => { need(c.people >= 1, `${c.id} is for nobody`); need(sizeOf(c) <= MOST || c.how === 'list', `${c.id} saves ${sizeOf(c)} at once`); }));
  group('Work for many people always runs in small pieces', () => ['shifts.recheck', 'alerts.send', 'events.moveAll', 'people.end', 'money.estimate', 'timers.nightly', 'people.purge'].forEach(i => need(C[i] && C[i].how === 'pieces', `${i} is not in pieces`)));
  const told = new Set(acts.flatMap(c => c.tell)), heard = new Set([...ON.map(o => o[0]), ...LOG]);
  group('Every message is sent, and heard or kept', () => { heard.forEach(e => need(told.has(e), `nobody sends "${e}"`)); told.forEach(e => need(heard.has(e), `nobody hears "${e}"`)); });
  group('Every reaction is an action that may run by itself', () => ON.forEach(([e, c]) => need(C[c] && C[c].who.includes('system'), `${e} -> ${c}`)));
  group('Reactions always come to an end', () => { const next = c => ON.filter(o => C[c].tell.includes(o[0])).map(o => o[1]).filter(x => C[x]), ok = {}, go = (c, p) => { n++; if (p.includes(c)) return bad.push(`loop ${[...p, c].join(' > ')}`); if (ok[c]) return; next(c).forEach(x => go(x, [...p, c])); ok[c] = 1; }; Object.keys(C).forEach(c => go(c, [])); });
  group('Automatic actions are always started by something', () => acts.filter(c => c.who.every(w => w === 'system')).forEach(c => need(ON.some(o => o[1] === c.id) || REQ.some(r => r[3] === c.id), `${c.id} never starts`)));
  group('Every situation works, step by step', () => FLOWS.forEach(([t, by, steps, starts = {}]) => { const said = new Set(); steps.forEach(([c], i) => { const k = C[c], who = i === 0 ? by : starts[i]; need(k, `${t}: ${c}`); if (!k) return; const auto = ON.some(o => o[1] === c && said.has(o[0])), timer = k.who.includes('timer') && steps.slice(0, i).some(s => s[0] === 'timers.set'); need(who ? k.who.includes(who) : auto || timer, `${t}: step ${i + 1} ${c} is started by nothing`); k.tell.forEach(e => said.add(e)); }); }));
  group('Every action has a known starter', () => acts.forEach(c => need(c.who.length > 0 && c.who.every(w => WHO[w]), `${c.id} has an unknown starter`)));
  group('Add-ons can be left out: no other action needs them', () => acts.filter(c => byId[c.calls[0]] && byId[c.calls[0]].kind !== 'addon').forEach(c => c.calls.slice(1).forEach(e => need(byId[e] && byId[e].kind !== 'addon', `${c.id} needs ${e}`))));
  group('Every page asks one question, answered by known engines', () => Object.entries(VIEWS).forEach(([v, l]) => l.split(' ').filter(Boolean).forEach(e => need(byId[e], `${v} reads ${e}`))));
  group('No page asks for what its role may not see', () => Object.entries(VIEWS).forEach(([v, l]) => (NEVER[v.split('/')[0]] || []).forEach(e => need(!l.split(' ').includes(e), `${v} reads ${e}`))));
  group('The pack only renames records that exist', () => Object.keys(PACK).forEach(r => need(owner[r], `pack word for ${r}`)));
  group('Each decision has a status, and its actions exist', () => DECISIONS.forEach(([i, t, s, h, l]) => { need(STATUS[s] && t, `${i} ${t}`); if (s === 'new') need(h, `${i} replaced by nothing`); l.forEach(a => need(C[a], `${i}: ${a}`)); }));
  group('Hiring never sees a score', () => acts.filter(c => c.id.startsWith('hiring.')).forEach(c => need(!c.calls.includes('feedback'), c.id)));
  group('Only the right people can start a change to each record', () => acts.forEach(c => c.save.forEach(r => c.who.filter(w => !AUTO.includes(w)).forEach(w => need(MAY[r] && MAY[r].includes(w), `${WHO[w] || w} changes ${r} with ${c.id}`)))));
  group('Nobody can start what their role must never do', () => Object.entries(NEVER_DO).forEach(([w, l]) => l.forEach(i => need(C[i] && !C[i].who.includes(w), `${WHO[w]} starts ${i}`))));
  group('What Quarters does alone, no person can start', () => ALONE.filter(i => C[i] || i !== 'feedback.ask').forEach(i => need(C[i] && C[i].who.every(w => AUTO.includes(w)), `${i} can be started by a person`)));
  group('What belongs together is saved together', () => Object.entries(TOGETHER).forEach(([i, l]) => l.forEach(r => need(C[i] && C[i].save.includes(r), `${i} misses ${r}`))));
  group('Every offer, request and report has a deadline', () => DEADLINE.forEach(e => need(ON.some(o => o[0] === e && o[1] === 'timers.set'), `${e} has no timer`)));
  group('After every change that matters, shifts are checked again', () => RECHECK.forEach(e => need(ON.some(o => o[0] === e && o[1] === 'shifts.recheck'), `${e} starts no check`)));
  group('Every request has the right people, an action and an end', () => {
    REQ.forEach(([t, ask, yes, run, by]) => { need(C[ask] && C[ask].tell.includes('Request sent'), `${t} starts with ${ask}`); need(yes.length && new Set(yes).size === yes.length && yes.every(w => C['requests.decide'].who.includes(w)), `${t}: wrong people say yes`); need(C[run], `${t} runs ${run}`); need(by, `${t} never ends`); });
    acts.filter(c => c.tell.includes('Request sent')).forEach(c => need(REQ.some(r => r[1] === c.id), `${c.id} asks, but nobody decides`));
    Object.entries(AGREE).forEach(([t, l]) => { const r = REQ.find(x => x[0] === t); need(r && r[2].slice().sort().join() === l.slice().sort().join(), `${t}: needs exactly ${l}`); }); need(REQ.find(r => r[1] === 'shifts.askOver')[3] === 'shifts.makeRoom', 'above 20 hours must make room first');
  });
  group('Exceptions tell the same people as the normal way', () => Object.entries(TELLS).forEach(([i, l]) => l.forEach(e => need(C[i] && C[i].tell.includes(e), `${i} does not tell "${e}"`))));
  group('Nothing is written twice', () => { const once = (l, t) => { need(new Set(l).size === l.length, `${t}: twice`); }; once(ON.map(o => o.join(' > ')), 'reactions'); once(LOG, 'kept'); once(REQ.map(r => r[0]), 'requests'); once(FLOWS.map(f => f[0]), 'situations'); acts.forEach(c => ['who', 'save', 'tell', 'calls'].forEach(k => once(c[k], c.id))); });
  group('Every decision has its own number, none is missing', () => { need(DECISIONS.length === 283, `${DECISIONS.length} decisions, 283 expected`); const seen = new Set(); DECISIONS.forEach(d => { const k = d[0] + d[1]; need(!seen.has(k), `${k} twice`); seen.add(k); }); });
  group('The arithmetic is right', () => {
    const X = typeof roomNeeds === 'function' ? { roomNeeds, examNeeds, gapNeeded, stayOpen, allAgreed, makeRoom, worked, costOf } : require('./formulas.js'), no = (f, t) => { let y = 0; try { f(); } catch { y = 1; } need(y, `${t} is accepted`); }, eq = (a, b, t) => need(JSON.stringify(a) === JSON.stringify(b), `${t}: ${JSON.stringify(a)}`);
    [[0, 0], [49, 1], [50, 2], [84, 2], [85, 3], [119, 3], [120, 4], [154, 4], [155, 5], [190, 5], [191, 6], [500, 12]].forEach(([k, v]) => eq(X.roomNeeds(k), v, `${k} students`)); eq(X.examNeeds([250, 250], 500), 14, 'two rooms of 250'); eq(X.examNeeds(Array(25).fill(20), 500), 25, '25 rooms of 20');
    eq([X.gapNeeded({ sameBuilding: true }), X.gapNeeded()], [30, 45], 'gaps'); eq([24, 25, 36, 48, 49, 60, 72].map(h => [X.stayOpen(h), X.stayOpen(h, true)]), [[0, 0], [1, 0], [12, 0], [24, 0], [24, 1], [24, 12], [24, 24]], 'deadlines');
    no(() => X.gapNeeded({ after: -30 }), 'a negative time'); no(() => X.gapNeeded({ before: '15' }), 'a text as time'); no(() => X.stayOpen(undefined, true), 'a missing time'); no(() => X.roomNeeds(null), 'an unknown class size'); no(() => X.examNeeds([75, 75], 151), 'rooms that don\'t add up');
    const v = (role, person) => ({ role, person, version: 1, active: true }), l = ['student', 'prof', 'coord']; need(!X.allAgreed(l, [v('student', 1), v('student', 1), v('student', 1)], 1) && X.allAgreed(l, [v('student', 1), v('prof', 2), v('coord', 3)], 1), 'three people must agree');
    need(!X.makeRoom({ hoursToExam: 36, load: 1200, shift: 120, canMove: 600 }).ok && X.makeRoom({ hoursToExam: 36, load: 1200, shift: 120, notNeeded: 120 }).ok, 'above 20 hours'); eq(X.worked([['in', 0], ['out', 10], ['in', 20], ['out', 61]].map(([dir, at]) => ({ dir, at }))).minutes, 51, '61 minutes with a break'); eq(X.worked([{ dir: 'in', at: 0 }, { dir: 'x', at: 60 }]), { minutes: 0, look: true }, 'an unknown scan'); eq(X.costOf([{ from: 0, cents: 2000 }, { from: 30, cents: 2400 }], 0, 60), 2200, 'a raise after half an hour'); no(() => X.makeRoom({ hoursToExam: 60, load: 0, shift: 120, notNeeded: 100 }), 'grading that isn\'t there'); no(() => X.makeRoom({ hoursToExam: 60, load: 1200, shift: 90, limit: Infinity }), 'a higher limit');
  });
  if (SIGNED) group('Nothing differs from the signed copy', () => { const now = signature(M, pages); Object.keys({ ...now, ...SIGNED }).forEach(k => need(now[k] === SIGNED[k], `${k} ${!now[k] ? 'is gone' : !SIGNED[k] ? 'is new' : 'changed'}`)); });
  if (pages) group('Every page of the mockup has its question', () => [...pages, ...['isa', 'ta', 'prof', 'coord', 'admin', 'owner'].map(r => r + '/home'), 'reader/cases', 'former/case', 'lead/room'].forEach(p => need(p in VIEWS, `${p} has none`)));
  return { tests: n, groups: done, bad };
}
if (typeof module !== 'undefined') {
  const load = () => ({ ...require('./features.js'), ...require('./actions.js'), ...require('./rules.js'), ...require('./flows.js'), ...require('./decisions.js'), ...(require('fs').existsSync(__dirname + '/signed.js') ? require('./signed.js') : {}) });
  module.exports = { checkAll, signature, without, load };
  if (require.main === module) {
    const M = load(), { PAGES } = require('./pages.js');
    if (process.argv[2] === 'sign') { const r = checkAll({ ...M, SIGNED: null }, PAGES); if (r.bad.length) throw Error('Not signed, checks fail: ' + r.bad.join(' | ')); require('fs').writeFileSync(__dirname + '/signed.js', '// The signed copy. Written by: node check.js sign\nconst SIGNED = ' + JSON.stringify(signature(M, PAGES), null, 1).replace(/\n (?!$)/g, ' ').replace(/(.{150,190}?,) /g, '$1\n  ') + ";\nif (typeof module !== 'undefined') module.exports = { SIGNED };\n"); console.log('signed'); }
    const r = checkAll(load(), PAGES), S = ['feedback', 'hiring', 'plan'], sets = [...Array(8)].map((_, i) => S.filter((_, k) => i >> k & 1)); console.log(r.tests, 'checks,', M.F.length, 'engines,', Object.keys(M.C).length, 'actions,', new Set(Object.values(M.C).flatMap(c => c.tell)).size, 'messages,', Object.keys(M.VIEWS).length, 'pages', r.bad); const more = sets.flatMap(o => checkAll(without(M, o), PAGES).bad); console.log('add-ons, 8 combinations:', more); const plan = require('./plan.js').checkPlan(M.C, M.F, M.VIEWS); console.log('block plan:', plan); const P = require('./repo.js'), X = require('./files.js'), files = X.allFiles(M.C, M.F, M.VIEWS, P.ROLES, P.NAMES, require('./plan.js').PLAN, require('./panels.js').PANELS), fb = X.checkFiles(M.C, M.VIEWS, files); console.log('code files:', files.length, fb); const all = r.bad.length + more.length + plan.length + fb.length; console.log(all, 'problems'); process.exitCode = all ? 1 : 0;
  }
}
