// "See how it works": one exam from start to finish in four short scenes. It plays by itself. Swipe, arrows and pause work too. Made-up people.
const DMS = 5200;
const tick = `<i class="dm-ok">${svg('M5 12.500l4.500 4.500L19 7.500', 16)}</i>`, dpop = (at, h, c = '') => `<span class="dm-p ${c}" style="--at:${at}ms">${h}</span>`;
const dExam = tag => `<div class="dm-e"><i class="day t-mint"><span>Feb</span><b>3</b></i><span><b>CS 160 Midterm</b><span>Wed, 10 AM to 12 PM</span></span>${tag}</div>`;
const drow = (n, at, end) => `<div class="dm-r">${fc(n)}<b>${n}</b>${dpop(at, end)}</div>`;
const dMain = (at, t) => `<div class="dm-b" style="--at:${at}ms">${t}</div>`, dNote = (at, t) => dpop(at, tick + t, 'dm-n'), dRow = (a, b, at, end) => `<div class="dm-r"><span class="dm-l"><b>${a}</b><span>${b}</span></span>${dpop(at, end)}</div>`, got = t => tick + t;
const sPost = () => `${dExam('')}<dl class="dm-f"><div><dt>Students</dt><dd>${dpop(700, '140')}</dd></div><div><dt>Room</dt><dd>${dpop(1300, 'Hall 201')}</dd></div><div><dt>People needed</dt><dd>${dpop(2000, '4', 'hot')}</dd></div></dl>${dMain(3100, 'Post exam')}${dNote(3700, 'Posted. Free workers were told.')}`;
const sTeam = () => `${dExam('')}<div class="dm-s">${SEATS0.map((n, k) => `<span><i></i>${dpop(700 + k * 750, fc(n, 'l'))}<em>${dpop(700 + k * 750, n)}</em></span>`).join('')}</div>${dNote(3700, '4 of 4. This exam is covered.')}`;
const sCode = l => `<div class="dm-c" aria-label="Example code">${'4821'.split('').map((d, k) => dpop(400 + k * 250, d)).join('')}</div>${l.map((n, k) => drow(n, 1700 + k * 500, got('Here'))).join('')}`;
// Each person sees the demo of their own work: [title, one line, picture]
const DEMOS = [
  [['Add the classes you take', 'No shift ever lands on them.', () => [['CS 460', 'Mon and Thu, 5:30 PM'], ['STAT 350', 'Tue, 4:00 PM'], ['MATH 254', 'Wed, 4:00 PM']].map(([a, b], k) => dRow(a, b, 700 + k * 700, got('Added'))).join('') + dNote(3300, 'Your week is safe.')],
    ['Pick a shift that fits', 'We check your classes and your hours.', () => `${dRow('CS 160 Midterm', 'Wed, 10:00 AM, 2 h', 600, got('Fits'))}${dRow('CS 460 Midterm', 'Thu, 5:30 PM', 1300, '<em>You take this class</em>')}${dMain(2500, 'Take CS 160 Midterm')}${dNote(3300, 'It\'s yours.')}`],
    ['Check in at the door', 'Show your code. That\'s all.', () => sCode(['Alex R.']) + dNote(2900, 'On time, 9:45 AM')],
    ['Help with a course', 'See the work, and log your time.', () => `${dRow('CS 160 Homework 2', '35 papers, finish by Sunday', 600, '3 h')}<div class="dm-pb"><i style="--at:1500ms"></i></div>${dMain(2600, 'Log 1 h 30 min')}${dNote(3400, 'Half done. 1 h 30 min left.')}`],
    ['Watch your hours add up', 'All your jobs together, up to 20 a week.', () => `${dRow('Exams', 'CS 160 Midterm', 600, '2 h')}${dRow('Course work', 'CS 160 Homework 2', 1200, '3 h')}${dRow('Still free', 'This week', 1900, '15 h')}${dNote(2900, '5 hours, ready for payroll.')}`]],
  [['Drop in your syllabus', 'Every date is found for you.', () => [['Homework 1', 'Wed, Jan 27'], ['Midterm', 'Wed, Feb 3'], ['Final', 'Tue, May 11']].map(([a, b], k) => dRow(a, b, 800 + k * 700, got('Found'))).join('') + dNote(3400, 'Check them once, and your class is set.')],
    ['Post an exam', 'Quarters works out how many people it needs.', sPost], ['See who is coming', 'Free workers take the places.', sTeam], ['Check in your team', 'Each person shows a code at the door.', () => sCode(SEATS0)],
    ['Approve the time', 'One tap, and payroll has it.', () => `${SEATS0.map((n, k) => drow(n, 400 + k * 350, '2 h')).join('')}${dMain(2300, 'Approve all')}${dNote(3000, '8 hours, ready for payroll.')}`]],
  [['See every class', 'The ones that need you come first.', () => `<div class="dm-k">${Array.from({ length: 54 }, (_, k) => `<i class="${k < 3 ? 'hot' : ''}" style="--at:${300 + k * 25}ms"></i>`).join('')}</div>${dNote(2300, '54 classes. 3 need you.')}`],
    ['Fill an open shift', 'The best people are listed for you.', () => `${dExam('')}${drow('Alex R.', 700, '12 h free')}${drow('Cam L.', 1100, '9 h free')}${dMain(2100, 'Ask Alex')}${dNote(3300, 'Alex said yes. The exam is covered.')}`],
    ['Decide in one tap', 'You see what each answer changes.', () => `${dRow('Move CS 160 Midterm', 'To Thursday, 10:00 AM', 600, got('4 of 4 free'))}${dRow('Extra help, CS 210', '3 h this week', 1200, got('In budget'))}${dMain(2300, 'Approve both')}${dNote(3100, 'Everyone was told.')}`],
    ['Close the week', 'Hours and money always match.', () => `${dRow('Hours approved', 'This week', 600, '212 of 212')}${dRow('Budget used', 'This semester', 1200, '41%')}${dMain(2300, 'Send to payroll')}${dNote(3100, 'Done, before the deadline.')}`]],
];
const DWHO = ['Student', 'Professor', 'Coordinator'], dList = () => DEMOS[st.dm.who] || DEMOS[0];
let dTimer = 0;
const dCalm = () => matchMedia('(prefers-reduced-motion:reduce)').matches, dGone = () => (st.dm.stop || Date.now()) - st.dm.at;
function dWait() { clearTimeout(dTimer); const d = st.dm; if (!d || d.stop || d.k > dList().length - 2 || dCalm()) return; const k = d.k; dTimer = setTimeout(() => { if (st.auth === 'L02' && st.dm === d && d.k === k && !d.stop) { dTo(k + 1); draw(); } }, Math.max(0, DMS - dGone())); }
function dTo(k, who = st.dm ? st.dm.who : 0) { st.dm = { ...st.dm, who, k: Math.max(0, Math.min((DEMOS[who] || DEMOS[0]).length - 1, k)), at: Date.now(), stop: 0 }; dWait(); }
const openDemo = (who, back = 'L01') => { st.auth = 'L02'; st.err = ''; st.dm = { back }; dTo(0, who); draw(); }, dClose = () => { clearTimeout(dTimer); st.auth = st.dm.back; st.landAt = Date.now(); };
function dPause() { const d = st.dm; if (d.stop) { d.at += Date.now() - d.stop; d.stop = 0; } else d.stop = Date.now(); dWait(); }
function demoView() {
  if (!st.dm) dTo(0); const { k, stop } = st.dm, list = dList(), end = k === list.length - 1, inApp = !st.dm.back, [t, s, pic] = list[k], ib = (label, d, fn, off) => `<button type="button" class="ib" aria-label="${label}" ${off ? 'disabled' : ''} data-a="${act(() => { fn(); draw(); })}">${svg(d, 20)}</button>`;
  return `<div class="dmo ${stop ? 'stop' : ''}" data-demo style="--from:${-dGone()}ms;--len:${DMS}ms">${HILLS}<div class="dm-t"><div class="dm-g" aria-hidden="true">${list.map((_, j) => `<i class="${j < k ? 'was' : j === k ? 'on' : ''}"></i>`).join('')}</div>${ib('Close the demo', 'M6 6l12 12M18 6L6 18', dClose)}</div>${inApp ? '' : `<div class="segm dm-q" role="group" aria-label="Whose demo">${DWHO.map((w, j) => `<button type="button" aria-pressed="${st.dm.who === j}" data-a="${act(() => { dTo(0, j); draw(); })}">${w}</button>`).join('')}</div>`}
    <div class="dm-m"><div class="dm-h" aria-live="polite"><h1>${t}</h1><p>${s}</p></div><div class="dm-w">${pic()}</div></div>
    <div class="dm-x">${ib('Back', 'M15 5l-7 7 7 7', () => dTo(k - 1), !k)}${end ? `<button type="button" class="btn main" data-a="${act(inApp ? () => { dClose(); draw(); } : lSign)}">${inApp ? 'Done' : 'Sign in'}</button>${ib('Watch again', 'M5 5v5h5M5.500 10a7.500 7.500 0 1 1-1 4', () => dTo(0))}` : `${dCalm() ? '' : ib(stop ? 'Play' : 'Pause', stop ? 'M8 5l11 7-11 7z' : 'M8 5v14M16 5v14', dPause)}${ib('Next', 'M9 5l7 7-7 7', () => dTo(k + 1))}`}</div></div>`;
}
AUTH.L02 = ['How it works', '', []];
{ const f = compose; compose = function (L) { if (st.auth !== 'L02' || st.wait && st.wait.k === 'open') return f(L); const at = L.mode === 'stack' ? L.segs.length - 1 : 0; return L.segs.map((_, j) => j === at ? demoView() : `<div class="cover-art">${HILLS}<h1>Quarters</h1></div>`); }; }
{ let x0 = null; document.addEventListener('pointerdown', e => { x0 = e.target.closest('[data-demo]') && !e.target.closest('button') ? e.clientX : null; }); document.addEventListener('pointerup', e => { if (x0 == null || st.auth !== 'L02') return; const d = e.clientX - x0; x0 = null; if (Math.abs(d) < 40) return; const k = st.dm.k + (d < 0 ? 1 : -1); if (k < 0 || k >= dList().length) return; dTo(k); draw(); }); }
// ---- a student sees the courses they are registered for and the ones they help with, together, on Home and in the profile
function myCourses() {
  const take = db.classes, help = [...new Set([...db.alloc.map(a => a.c), ...db.items.filter(i => i.split && i.split[ME]).map(i => i.c)])].filter(c => /^[A-Z]+ \d+/.test(c || '')), chips = l => l.map(c => `<i class="mc-c ${tint(c)}">${esc(c)}</i>`).join('');
  const r = (t, s, l, none, go1) => `<button type="button" class="mc-r" data-a="${act(() => { go1(); draw(); })}"><span><b>${t}</b><span>${l.length ? s : none}</span></span>${l.length ? `<span class="mc-l">${chips(l)}</span>` : ''}${svg('M9 6l6 6-6 6', 18)}</button>`;
  return `<section class="mc"><h2>My courses</h2><div>${r('I take', 'No shifts during these classes', take.map(q => q[0]), 'Add the classes you are registered for', () => goItem('cal', 'Free time', 'My classes'))}${r('I help with', 'Your course work', help, 'Your coordinator adds these', () => go('grading', 0))}</div></section>`;
}
{ const f = soon; soon = () => f() + (st.role === 'isa' && st.show === 'normal' ? myCourses() : ''); }
{ const f = meParts; meParts = function () { const m = f(), k = ['isa', 'prof', 'coord'].indexOf(st.role); if (st.role === 'isa' && st.show === 'normal') m.mine0 = myCourses() + m.mine0; if (k >= 0) m.out = `<section class="grpc"><div><button type="button" class="ln" data-a="${act(() => openDemo(k, ''))}"><b>See how it works</b></button></div></section>${m.out}`; return m; }; }
// ---- on the first day the demo is one tap away
{ const f = firstItem; firstItem = function () { const i = f(); i.b.splice(1, 0, A(['Watch the short demo', 'ghost', () => { openDemo(0, ''); return { fill: 1 }; }])); return i; }; }
