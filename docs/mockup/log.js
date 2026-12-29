// Logging time: what you worked on, what you did, how long, and when. The professor reads the same words.
const WEEKDAYS = ['Fri, Jan 29', 'Thu, Jan 28', 'Wed, Jan 27', 'Tue, Jan 26', 'Mon, Jan 25'], clk = m => `${Math.floor(m / 60) % 12 || 12}:${String(m % 60).padStart(2, '0')} ${m % 1440 < 720 ? 'AM' : 'PM'}`, hhmm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const between = (a, b) => `${(a < 720) === (b < 720) ? clk(a).slice(0, -3) : clk(a)} to ${clk(b)}`;
const START = { Assignment: ['Graded questions ', 'Wrote feedback on ', 'Regraded ', 'Entered scores for '], 'Quiz or exam': ['Graded questions ', 'Regraded ', 'Entered scores for '], Project: ['Reviewed ', 'Wrote feedback on ', 'Entered scores for '], Lab: ['Checked ', 'Helped with '], Other: ['Answered questions about ', 'Updated the gradebook for ', 'Prepared ', 'Met about '] };
const logDay = () => v('ld') || WEEKDAYS[0], logMin = () => Math.round(+(v('lm') ?? 60)) || 0;
const busyOn = d => [...hist().filter(w => w.d === d && w.min), ...worked().filter(w => w.d === d).map(w => ({ at: `${clk(w.a)} to ${clk(w.b)}`, ex: w.t })), ...(d === WEEKDAYS[0] && db.chk.in[ME] && !db.chk.out[ME] ? [{ at: `${clk(examStart())} to ${clk(examEnd())}`, ex: 'CS 107 Quiz 3' }] : [])].map(w => { const [a, b] = span({ t: w.at }); return [a, b, w]; }).sort((x, y) => y[0] - x[0]);
// Everything Alex logged this semester. Exams aren't here: check-in records those, and they live under Shifts, Past.
const hist = () => [...db.work.filter(w => w.who === ME), ...db.old].sort((a, b) => +b.d.slice(9) - +a.d.slice(9) || span({ t: b.at })[0] - span({ t: a.at })[0]);
const byWho = w => w.t.startsWith('MATH') ? 'Prof. Duarte' : 'Prof. Chen';
const lateSay = w => `${w.after} ${w.after === 1 ? 'day' : 'days'} after the work`;
const histItems = () => hist().map(w => { const [c, ...x] = w.t.split(', ');
  return { ...it('HX', `${c} ${x.join(', ')}`, w.note || 'No description', hm(w.min), 'plain', w.note ? { k: 'SAID', who: 'You', t: w.note } : null, F(...(w.was ? [['Time', `${hm(w.min)}, was ${hm(w.was)}`]] : []), ...(w.n ? [['Papers finished', String(w.n)]] : []), ...(w.after ? [['Logged', lateSay(w)]] : []), ['Status', w.st === 'sent' ? `With ${byWho(w)}` : w.st === 'cut' ? w.kept ? 'Check-in counts this time' : `${w.rej ? 'Not approved' : 'Corrected'} by ${byWho(w)}` : `Approved by ${byWho(w)}`]), w.why ? N('warn', `Reason: ${w.why}`) : null,
    w.st === 'sent' ? A(['Change the description', 'main', { sheet: sh('HX', 'Change the description', { k: 'NOTE', key: 'hn', h: 'What did you do?', def: w.note || '', hint: 'For example: graded questions 1 to 3', tips: ['Graded questions ', 'Regraded ', 'Entered scores for '], after: `${byWho(w)} sees the new text.` }, A(['Save', 'main', () => { const x2 = (v('hn') ?? w.note ?? '').trim(); if (x2.length < 8) return { keep: 'Write what you did, in a few words.' }; if (hasStudents(x2)) return { keep: 'Please take out student IDs or emails.' }; w.note = x2; return 'Saved.'; }])) }]) : w.st === 'cut' && !w.acc ? A(['See what changed', 'main', { go: `g:cut:${w.id}` }]) : null), w, ex: { c: w.t.split(', ')[0], d: w.d, t: w.at }, day: [w.d.slice(5, 8), w.d.slice(9)], st0: w.st === 'sent' ? [`With ${byWho(w)}`, 'blue'] : w.st === 'cut' ? [w.rej ? 'Not approved' : `Corrected, was ${hm(w.was)}`, 'warn'] : null }; });
const onHist = () => { const n = here(); return st.role === 'isa' && n.page === 'grading' && n.tab === 4; };
const histPass = i => (!st.f.hc || i.title.startsWith(st.f.hc)) && (!(st.f.hq || '').trim() || `${i.title} ${i.sub}`.toLowerCase().includes(st.f.hq.trim().toLowerCase()));
function histBar() {
  if (!onHist() || st.show !== 'normal') return ''; const all = hist(), cs = [...new Set(all.map(w => w.t.split(', ')[0]))], tot = c => all.filter(w => !c || w.t.startsWith(c)).reduce((s, w) => s + w.min, 0);
  return `<div class="finder"><label class="fq">${svg('M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l5 5', 19)}<span class="sr">Search your history</span><input id="f-hq" data-f="hq" type="search" autocomplete="off" placeholder="What did you work on?" value="${esc(st.f.hq || '')}"></label><button type="button" class="fbtn" aria-label="Download my history" data-a="${act(() => { file('my-work-history.csv', [['Day', 'Time', 'Work', 'What I did', 'Hours', 'Status'], ...hist().map(w => [w.d, w.at, w.t, w.note || '', hm(w.min), { ok: 'Approved', cut: 'Corrected', sent: 'Waiting' }[w.st]])]); toast('Your history is downloaded.'); draw(); })}">${svg('M12 4v11M7 11l5 5 5-5M5 20h14', 21)}</button></div><div class="chips" role="group" aria-label="Course">${[['', 'All'], ...cs.map(c => [c, c])].map(([c, n]) => chipB(`${n}, ${hm(tot(c))}`, (st.f.hc || '') === c, () => { st.f.hc = c; })).join('')}</div>`;
}
function histRows(l, draw1) {
  const g = {}; l.filter(histPass).forEach(i => { const w = wkOf(isoOf({ d: i.w.d })); (g[w] = g[w] || []).push(i); });
  return Object.keys(g).sort((a, b) => b - a).map(w => `<h2 class="grp two-g"><span>${+w === 0 ? 'This week' : +w === -1 ? 'Last week' : wkLabel(+w)}</span><span>${hm(g[w].reduce((s, i) => s + i.w.min, 0))}</span></h2>${g[w].map(draw1).join('')}`).join('') || (!hist().length || st.show === 'empty' ? emptyList() : '') || '<div class="void"><h3>No match yet</h3><p>Try another word or course.</p></div>';
}
function logStart() {                              // a free slot that ends now, or at 5 PM on an earlier day
  if (v('lst')) return toMin(v('lst')); const d = logDay(), m = logMin(); let end = d === WEEKDAYS[0] ? NOWMIN[db.moment] : 1020;
  busyOn(d).forEach(([a, b]) => { if (end - m < b && a < end) end = a; }); return Math.max(0, end - m);
}
function logBlocks(a, pre) {
  const l = tasksOf(a), p = v('lk') ?? pre, k = l[p], off = p === l.length, kind = off ? 'Other' : k && (START[k.kind] ? k.kind : 'Other');
  const picks = P('lk', 'What did you work on?', ...l.map(q => [q.t, `Finish by ${q.due}`]), ['Something else', 'Prof. Chen looks at it first']);
  return [
    p == null ? picks : { k: 'PICKED', fix: pre != null, h: 'What did you work on?', t: off ? 'Something else' : k.t, s: off ? 'Prof. Chen looks at it first' : `Finish by ${k.due}` },
    ...(p == null ? [] : [
      off ? { k: 'C', key: 'lkk', h: 'What kind of work?', r: KINDS } : null,
      { k: 'NOTE', key: 'lnote', h: 'What did you do?', hint: off ? 'For example: met about the rubric for the midterm' : { Other: 'For example: answered 12 questions about loops' }[kind] || 'For example: graded questions 1 to 3 for section 2', tips: START[kind], after: 'Prof. Chen reads this. Leave out student names and grades.' },
      { k: 'STEP', key: 'lm', h: 'How long?', by: 15, def: 60, time: 1, quick: [30, 60, 120, 180], max: 600 },
      { k: 'C', key: 'ld', h: 'Which day?', r: WEEKDAYS, val: 1, show: d => d === WEEKDAYS[0] ? 'Today' : d.slice(0, 3), full: 1, def: WEEKDAYS[0] },
      I(['lst', 'Started at', 'time', hhmm(logStart())]),
      { k: 'LIVE', f: () => { const s = logStart(), m = logMin(); return !(m > 0) ? 'Add how long you worked.' : `${logDay() === WEEKDAYS[0] ? 'Today' : logDay()}, ${between(s, s + m)}.`; } }]),
  ];
}
function saveLog(a, pre) {
  const l = tasksOf(a), p = v('lk') ?? pre, off = p === l.length, note = (v('lnote') || '').trim().replace(/\s+/g, ' '), d = logDay(), m = logMin(), s = logStart();
  if (p == null) return { keep: 'Choose what you worked on.' }; if (off && v('lkk') == null) return { keep: 'Choose the kind of work.' };
  if (!worded(note) || (START[off ? 'Other' : l[p].kind] || START.Other).some(q => q.trim() === note)) return { keep: 'Write what you did, in a few words.', at: 'lnote' };
  if (hasStudents(note)) return { keep: 'Please take out student IDs or emails.', at: 'lnote' };
  if (!whole(v('lm'))) return { keep: 'Use whole minutes, like 90.', at: 'lm' }; if (!(m > 0 && m <= 600)) return { keep: 'Add how long you worked, up to 10 hours.', at: 'lm' }; if (d === WEEKDAYS[0] && s + m > NOWMIN[db.moment]) return { keep: `It's ${NOW[db.moment]} now. Choose a time you already worked.`, at: 'lst' }; if (s + m > 1440) return { keep: 'Split work after midnight into two entries.' };
  const hit = busyOn(d).find(([x, y]) => x < s + m && s < y); if (hit) return { keep: hit[2].ex ? `You were at ${hit[2].ex} from ${between(hit[0], hit[1])}. Check-in counts that.` : `You already logged ${between(hit[0], hit[1])} that day.`, at: 'lst' };
  const r = logTime(a, d, hhmm(s), m, off ? { t: KINDS[v('lkk')], note, off: true } : { t: l[p].t, k: l[p].id, note, n: Math.max(0, Math.round(+(v('lq') || 0))) });
  if (!/^(Logged|Recorded)/.test(r)) return { keep: r }; ['lk', 'lkk', 'lnote', 'lq', 'lm', 'ld', 'lst'].forEach(q => delete st.f[q]); if (st.f.ltm) { db.timer = null; delete st.f.ltm; } return off && !/past 20/.test(r) ? 'Recorded. Prof. Chen checks it, because it wasn\'t on the list.' : r;
}
let logSheet = (a, pre) => ({ sheet: sh(pre == null ? 'G03' : 'G03i', 'Log time', ...logBlocks(a, pre), A(['Save time', 'main', () => saveLog(a, pre)])) });
const entrySay = w => ({ ok: 'Approved', cut: 'Corrected', sent: 'With Prof. Chen' }[w.st] || '');
const entries = a => { const l = db.work.filter(w => w.who === ME && w.a === a.id); return l.length ? L('What you logged', ...l.map(w => [`${w.note || w.t.split(', ')[1]}`, `${w.t.split(', ').slice(1).join(', ')}. ${w.d}, ${w.at}, ${hm(w.min)}. ${entrySay(w)}`, 1])) : null; };

// ---- the blocks these forms use
const setF = (k, x) => { st.f[k] = x; st.err = ''; draw(); };
const cur = b => st.f[b.key] ?? b.def;
let logBlock = function (b) {
  if (b.k === 'PICKED') return `<div class="pkd"><span><b>${esc(b.t)}</b><span>${esc(b.s)}</span></span>${b.fix ? '' : `<button type="button" data-a="${act(() => { delete st.f.lk; delete st.f.lkk; draw(); })}">Change</button>`}</div>`;
  if (b.k === 'C') return `<div class="cho" role="radiogroup" aria-label="${esc(b.h)}"><h3>${esc(b.h)}</h3><div>${b.r.map((x, i) => { const val = b.val ? x : i; return `<button type="button" role="radio" class="chip" aria-checked="${cur(b) === val}"${b.full ? ` aria-label="${esc(x)}"` : ''} data-a="${act(() => setF(b.key, val))}">${esc(b.show ? b.show(x) : x)}</button>`; }).join('')}</div></div>`;
  if (b.k === 'NOTE') return `<div class="note-f"><label for="f-${b.key}">${esc(b.h)}</label><textarea id="f-${b.key}"${st.bad === b.key && st.err ? ' class="bad" aria-invalid="true"' : ''} data-f="${b.key}" rows="3" maxlength="300" placeholder="${esc(b.hint)}">${esc(st.f[b.key] ?? b.def ?? '')}</textarea><div class="tips" role="group" aria-label="Quick starts"${b.tips.length ? '' : ' hidden'}>${b.tips.map(t => `<button type="button" data-a="${act(() => { const o = (st.f[b.key] ?? b.def ?? '').trim(); st.f[b.key] = o ? `${o.replace(/[.,]$/, '')}. ${t}` : t; st.err = ''; draw(); const e = document.getElementById('f-' + b.key); e.focus(); e.setSelectionRange(999, 999); })}">${esc(t.trim())}</button>`).join('')}</div><p>${esc(b.after)}</p></div>`;
  const n = Math.max(0, Math.round(+(cur(b)) || 0)), step = d => () => setF(b.key, String(Math.min(b.max, Math.max(0, d > 0 ? Math.floor(n / b.by) * b.by + b.by : Math.ceil(n / b.by) * b.by - b.by))));
  return `<div class="stp${st.err && st.bad === b.key ? ' badn' : ''}"><div class="stp-r"><label for="f-${b.key}">${esc(b.h)}</label><button type="button" aria-label="Less" data-a="${act(step(-1))}">${svg('M6 12h12', 20)}</button><span class="stp-n"><input id="f-${b.key}" data-f="${b.key}" inputmode="numeric" maxlength="4" autocomplete="off"${st.err && st.bad === b.key ? ' aria-invalid="true"' : ''} value="${esc(cur(b))}"><small>${b.time ? 'min' : esc(b.say(n))}</small></span><button type="button" aria-label="More" data-a="${act(step(1))}">${svg('M12 6v12M6 12h12', 20)}</button></div>${b.quick ? `<div class="tips">${b.quick.map(q => `<button type="button" aria-pressed="${n === q}" data-a="${act(() => setF(b.key, String(q)))}">${hm(q)}</button>`).join('')}</div>` : ''}</div>`;
}
