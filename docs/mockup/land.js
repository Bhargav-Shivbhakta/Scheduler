// The landing page: what anyone sees before signing in. The picture plays the product, with made-up people.
const LROLE = [
  ['Student workers', 'Pick shifts that fit your week', ['See only times that fit around your classes', 'Check in with a code or the camera', 'Watch your hours add up, all jobs together']],
  ['Professors', 'Plan a class in minutes', ['Drop in a syllabus and get every date', 'Create, assign and schedule many at once', 'See who is coming before the exam starts']],
  ['Coordinators', 'Keep the whole department covered', ['Fill open shifts from one screen', 'Set the rules, the limits and the budget', 'Settle time before payroll closes']],
];
const LSTEP = [['Post', 'A professor posts an exam or course work.'], ['Fill', 'Workers who are free take a place.'], ['Check in', 'Each person checks in with their own code.'], ['Settle', 'The hours are approved and ready for payroll.']];
const LKEEP = [['Head counts only', 'We never store student names, IDs or grades.'], ['Your reasons stay yours', 'Professors see that you aren\'t free, never why.'], ['Your university sign-in', 'Quarters never sees your password.']];
const SEATS0 = ['Alex R.', 'Bo T.', 'Cam L.', 'Fay K.'];
const lrow = (k, a, b, x) => `<div class="lw-r" style="--k:${k}">${a}<span>${b}</span>${x}</div>`;
const lScene = r => [
  () => `<p class="lw-h"><b>Your week</b><span>Sample</span></p><div class="lw-w">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map((d, k) => `<div><span>${d}</span>${[[0], [1], [0], [1], []][k].length ? '<i class="c">Class</i>' : ''}${k === 2 ? '<i class="s" style="--k:2">Exam</i>' : k === 4 ? '<i class="s" style="--k:4">Quiz</i>' : ''}</div>`).join('')}</div>${lrow(6, `<i class="lw-ok">${svg('M5 12.500l4.500 4.500L19 7.500', 18)}</i>`, '<b>It\'s yours</b><span>Exam, Wednesday</span>', '')}`,
  () => `<p class="lw-h"><b>5 homeworks, one tap</b><span>Sample</span></p>${['Homework 4', 'Homework 5', 'Homework 6'].map((t, k) => lrow(k * 1.6, `<i class="day ${['t-sky', 't-mint', 't-lilac'][k]}"><span>Feb</span><b>${[10, 17, 24][k]}</b></i>`, `<b>${t}</b><span>${SEATS0[k]}</span>`, fc(SEATS0[k]))).join('')}`,
  () => `<p class="lw-h"><b>This week</b><span>Sample</span></p><div class="lw-q">${quartersH(1, 'land', '<span class="cd-m"><b>12 of 12</b><em>shifts filled</em></span>')}</div>${lrow(6, `<i class="lw-ok">${svg('M5 12.500l4.500 4.500L19 7.500', 18)}</i>`, '<b>Every exam is covered</b><span>2 backups ready</span>', '')}`,
][r]();
const lSign = () => { st.auth = 'S01'; st.err = ''; draw(); };
function landTop() {
  return `<section class="ld-hero">${HILLS}<div class="ld-t"><h1>Every exam covered.</h1><p>Quarters brings professors, student workers and coordinators onto one schedule, from the first quiz to the last hour.</p><div class="ld-b"><button type="button" class="btn main" data-a="${act(lSign)}">Sign in</button><button type="button" class="btn" data-a="${act(() => { const e = document.querySelector('.gcard.on .ld-steps,#device .ld-steps'); if (e) e.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); })}">See how it works</button></div></div>
    <div class="ld-card" aria-label="Example: an exam fills up" role="img"><div class="ld-e"><i class="day t-mint"><span>Feb</span><b>3</b></i><span><b>CS 160 Midterm</b><span>Wednesday, 10:00 AM</span></span></div><div class="ld-s">${SEATS0.map((n, k) => `<span style="--k:${k}"><i></i>${fc(n, 'l')}</span>`).join('')}</div><p class="ld-n"><span>Looking for 4 workers</span><b>${svg('M5 12.500l4.500 4.500L19 7.500', 18)}4 of 4, all set</b></p></div></section>`;
}
function landRest(part = 'all') {
  const r = +(st.f.lr || 0), R = LROLE[r];
  const A0 = `<section class="ld-roles"><h2>What you can do</h2><div class="subj" role="group" aria-label="Who are you?">${LROLE.map(([t], k) => tabB(t, r === k, () => { st.f.lr = k; st.landR = Date.now(); })).join('')}</div><div class="ld-two"><div><h3>${R[1]}</h3><ul>${R[2].map(t => `<li>${svg('M5 12.500l4.500 4.500L19 7.500', 18)}${t}</li>`).join('')}</ul></div><div class="ld-w" aria-hidden="true">${lScene(r)}</div></div></section>
    <section class="ld-steps"><h2>How it runs</h2><ol>${LSTEP.map(([t, s], k) => `<li>${quartersH((k + 1) / 4, 'st4', `<b>${k + 1}</b>`)}<span><b>${t}</b><span>${s}</span></span></li>`).join('')}</ol></section>
`, B0 = `<section class="ld-keep"><h2>Private by design</h2><div>${LKEEP.map(([t, s]) => `<div><b>${t}</b><span>${s}</span></div>`).join('')}</div></section>
    <section class="ld-end"><h2>Ready when you are</h2><button type="button" class="btn main" data-a="${act(lSign)}">Sign in with your university</button><button type="button" class="lnk" data-a="${act(() => { st.auth = 'S01'; st.f.uni = 1; draw(); })}">Find my university</button><p>Quarters mockup. Made-up people and data.</p></section>`; return part === 'one' ? A0 : part === 'two' ? B0 : A0 + B0;
}
const landBar = () => `<header class="ld-bar"><span class="logo">${LOGO}<span>Quarters</span></span><button type="button" class="btn sm" data-a="${act(lSign)}">Sign in</button></header>`;
const landing = n => Array.from({ length: n }, (_, k) => `<div class="land${n > 1 && k === 0 ? ' ld-first' : ''}" data-sc="land${k}" style="--from:${-(Date.now() - (st.landAt || (st.landAt = Date.now())))}ms;--fr:${-(Date.now() - (st.landR || st.landAt))}ms">${n === 1 ? landBar() + landTop() + landRest() : k === 0 ? landBar() + landTop() : landRest(n === 2 ? 'all' : k === 1 ? 'one' : 'two')}</div>`);
AUTH.L01 = ['Quarters', '', []];
{ const f = AUTH.S01[2]; AUTH.S01[2] = () => [...f(), A(['Back to the first page', 'ghost', () => { st.landAt = Date.now(); return { auth: 'L01' }; }])]; }
