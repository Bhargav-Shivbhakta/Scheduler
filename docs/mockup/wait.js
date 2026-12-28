// Waiting screens. One idea everywhere: the four quarters of a circle. They come together when the app opens, fill while a file is made, and empty until check-in.
const QARC = (r = 42) => 2 * Math.PI * r / 4;
// A ring in four quarters, filled from 0 to 1. Each quarter carries its own share, so half full is exactly two quarters.
const quartersH = (p, cls = '', mid = '') => { const L = QARC(), g = 7; return `<span class="qr4 ${cls}"><svg viewBox="0 0 100 100" aria-hidden="true">${[0, 1, 2, 3].map(k => { const f = Math.max(0, Math.min(1, p * 4 - k)); return `<g transform="rotate(${k * 90 - 90} 50 50)"><circle class="qt" cx="50" cy="50" r="42" stroke-dasharray="${L - g} 999" stroke-dashoffset="${-g / 2}"/><circle class="qf" data-q="${k}" style="--k:${k}" cx="50" cy="50" r="42" stroke-dasharray="${((L - g) * f).toFixed(2)} 999" stroke-dashoffset="${-g / 2}"${f ? '' : ' opacity="0"'}/></g>`; }).join('')}</svg>${mid}</span>`; };
const waitEnd = w => { if (st.wait !== w) return; st.wait = null; draw(); };
const since = w => `--from:${-Math.round(Date.now() - w.at)}ms`;
// ---- the app opens: the two quarters of the logo meet, then your Home is there
const OPENMS = 1500;
function openApp() { const w = st.wait = { k: 'open', at: Date.now() }; setTimeout(() => waitEnd(w), OPENMS); }
const openView = main => `<div class="opn" style="${since(st.wait)}"${main ? ` role="status" aria-label="Opening Quarters"` : ' aria-hidden="true"'}>${HILLS}${main ? `<div><svg class="opn-m" viewBox="0 0 512 512" aria-hidden="true"><rect class="o0" width="512" height="512" rx="112" fill="#2763df"/><path class="o1" fill="#fff" d="M130 130H300A170 170 0 0 1 130 300Z"/><path class="o2" fill="#cfe0ff" d="M382 382H212A170 170 0 0 1 382 212Z"/></svg><b>Quarters</b><span>${db.moment === 'am' ? 'Good morning' : 'Good afternoon'}, ${esc(PEOPLE[st.role].hi)}</span></div>` : ''}</div>`;
// ---- a page is loading: the shape of what comes, so nothing jumps when it arrives
const skelCard = '<div class="sk-c"><i class="sk-a"></i><span><i class="sk-l"></i><i class="sk-l s"></i></span><i class="sk-t"></i></div>';
const skelOf = (n, H) => `<div class="sk" role="status"><span class="sr">Loading</span>${H ? '<div class="sk-top"><div class="sk-h"><i class="sk-l s"></i><i class="sk-l big"></i><i class="sk-l"></i><i class="sk-b"></i></div><div class="sk-r"><i></i><span><i class="sk-l"></i><i class="sk-l"></i><i class="sk-l"></i></span></div></div><div class="sk-g"><i></i><i></i><i></i><i></i></div>' : ''}${n > 4 ? '<div class="sk-p"><i class="sk-l s"></i><i class="sk-l big"></i><i class="sk-l"></i></div><div class="sk-g"><i></i><i></i></div>' : ''}${skelCard.repeat(H ? 2 : 4)}</div>`;
// ---- a file: the quarters fill, then a check. The file itself is real and already in your downloads
const DOWNMS = 1100, sizeSay = n => n < 1024 ? `${n} bytes` : `${(n / 1024).toFixed(n < 10240 ? 1 : 0)} KB`;
{ const f = file; file = (name, what) => { const r = f(name, what), text = Array.isArray(what) ? what.map(l => l.map(cell).join(',')).join('\r\n') : String(what), w = st.wait = { k: 'down', at: Date.now(), name, size: new Blob([text]).size, rows: Array.isArray(what) ? what.length - 1 : 0, again: () => file(name, what) }; w.real = !!(window.claude && claude.use); const done1 = () => { if (st.wait !== w) return; if (w.real && !w.res) return setTimeout(done1, 250); w.ok = 1; draw(); setTimeout(() => waitEnd(w), w.res === 'no' ? 14000 : 6000); }; setTimeout(done1, DOWNMS); return r; }; }
// ---- a file you chose is being read
{ const f = readSoon; readSoon = (c, x) => { const w = st.wait = { k: 'read', at: Date.now(), name: x.name }; setTimeout(() => { if (st.wait === w) { w.slow = 1; draw(); } }, 6000); f(c, x); }; const t0 = afterRead; afterRead = m => { if (st.wait && st.wait.k === 'read') st.wait = null; return t0(m); }; }
function waitCard() {
  const w = st.wait; if (!w || !['down', 'read'].includes(w.k)) return ''; const off = () => { st.wait = null; draw(); };
  if (w.k === 'read') return `<section class="dlc" role="status" style="${since(w)}"><span class="rdp" aria-hidden="true"><i></i><i></i><i></i><i></i><em></em></span><span class="dl-t"><b>Reading ${esc(w.name)}</b><span data-rp>${w.p ? `${w.p}% read` : w.slow ? 'A long one. Almost there.' : 'Looking for dates and exams'}</span></span></section>`;
  return `<section class="dlc ${w.ok ? 'ok' : ''}" role="status" style="${since(w)}">${quartersH(1, w.ok ? w.res === 'no' ? 'nope' : 'full' : 'fill', `<i class="dl-i">${svg(w.ok ? w.res === 'no' ? 'M12 7v6M12 17v.500' : 'M5 12.500l4.500 4.500L19 7.500' : 'M12 5v11M7 11.500l5 5 5-5', 22)}</i>`)}<span class="dl-t"><b>${esc(!w.ok ? 'Making your file' : w.res === 'no' ? 'Not saved' : 'File saved')}</b><span>${w.ok && w.res === 'no' ? esc(w.say) : `${esc(w.name)}, ${sizeSay(w.size)}`}</span></span>${w.ok && w.res === 'no' ? `<button type="button" class="btn sm" data-a="${act(() => { const m = copy(w.text); st.wait = null; toast(m); draw(); })}">Copy</button>` : ''}${w.ok ? `<button type="button" class="btn sm" data-a="${act(() => { w.again(); st.toast = ''; draw(); })}">Again</button><button type="button" class="ib" aria-label="Close" data-a="${act(off)}">${svg('M6 6l12 12M18 6L6 18', 18)}</button>` : ''}</section>`;
}
// ---- until check-in opens
const cdSpan = () => { const o = examStart() - db.policy.ciOpen; return (o - 540) * 60; };
const cdLeft = () => Math.max(0, st.cdTo ? Math.ceil((st.cdTo - Date.now()) / 1000) : cdSpan() - Math.floor((Date.now() - (st.cd0 || (st.cd0 = Date.now()))) / 1000));
const cdSay = s => { const p = n => String(n).padStart(2, '0'), h = Math.floor(s / 3600); return h ? `${h}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${Math.floor(s / 60)}:${p(s % 60)}`; };
const cdOn = () => { const e = X('e1'); return db.moment === 'am' && !!e && !e.gone && (st.role === 'isa' ? mine(e) : st.role === 'prof') && st.show === 'normal'; };
const cdPart = () => { const s = cdLeft(); return st.cdTo ? s / 5 : Math.min(1, s / cdSpan()); };
const cdPill = () => cdOn() ? `<button type="button" class="cdp" aria-label="Countdown to check-in" data-a="${act(() => { st.over = 'count'; draw(); })}">${quartersH(cdPart(), 'cdr', `<span class="cd-m"><b data-cd>${cdSay(cdLeft())}</b><em>to check-in</em></span>`)}</button>` : '';
function countView() {
  const e = X('e1'), pr = st.role === 'prof', s = cdLeft(), end = () => { st.over = null; st.cdTo = 0; draw(); }, team = e.seats.filter(n => n && n !== 'On hold');
  return `<div class="cs cdv" role="dialog" aria-modal="true" aria-label="Countdown to check-in" data-sc="cdv">${HILLS}<header><span><b>${esc(full(e))}</b><span>${esc(myRoom(e))}, ${clk(examStart())}</span></span><button type="button" class="ib" aria-label="Close" data-a="${act(end)}">${svg('M6 6l12 12M18 6L6 18')}</button></header>
    <div class="cd-c">${quartersH(cdPart(), `cdr big ${s <= 10 ? 'last' : ''}`, `<span class="cd-m"><b data-cd role="timer">${cdSay(s)}</b><em>${st.cdTo ? 'Get ready' : `until ${opensAt()}`}</em></span>`)}<p>${pr ? `${team.length} workers are coming. The codes appear on their own.` : 'Bring your photo ID. The code is on the professor\'s screen.'}</p><div class="cd-f">${team.map(n => fc(n)).join('')}</div></div>
    <div class="acts"><button type="button" class="btn main" data-a="${act(() => { end(); follow(tree.hero.go); if (here().page !== 'home') here().from = 'home'; draw(); })}">${pr ? 'See the team' : 'See my shift'}</button></div></div>`;
}
function cdDone() { const inFull = st.over === 'count'; st.cdTo = 0; st.over = null; setMoment('in'); if (inFull && st.show === 'normal') { tree = PEOPLE[st.role].f(); follow(tree.hero.go); if (here().page !== 'home') here().from = 'home'; } toast('Check-in is open.'); draw(); }
setInterval(() => {
  if (!st.cdTo && !document.querySelector('[data-cd]')) return; const s = cdLeft(); if (s <= 0 && db.moment === 'am') return cdDone(); const p = cdPart(), L = QARC() - 7;
  document.querySelectorAll('[data-cd]').forEach(e => { const t = cdSay(s); if (e.textContent !== t) { e.textContent = t; if (s <= 10) { e.classList.remove('hit'); void e.offsetWidth; e.classList.add('hit'); } } });
  document.querySelectorAll('.cdr').forEach(r => { r.classList.toggle('last', s <= 10); r.querySelectorAll('.qf').forEach(c => { const f = Math.max(0, Math.min(1, p * 4 - c.dataset.q)); c.setAttribute('stroke-dasharray', `${(L * f).toFixed(2)} 999`); c.setAttribute('opacity', f ? 1 : 0); }); });
}, 250);
{ const f = overlay; overlay = () => st.over === 'count' && !st.auth ? cdOn() ? countView() : (st.over = null, '') : f(); }
{ const f = setMoment; setMoment = m => { st.cd0 = Date.now(); if (m !== 'am') st.cdTo = 0; f(m); }; }
// ---- the "Show" menu under the mockup plays each one
const PLAY = {
  landing: () => { st.auth = 'L01'; st.landAt = Date.now(); }, opening: () => { st.auth = ''; openApp(); }, download: () => { st.auth = ''; file('quarters-example.csv', [['Class', 'Work', 'Due'], ...db.items.filter(i => i.ok && i.due).map(i => [i.c, i.t, i.due])]); st.toast = ''; },
  count: () => { st.auth = ''; if (!['isa', 'prof'].includes(st.role)) st.role = 'prof'; const e = X('e1'); if (st.role === 'isa' && !(e && mine(e))) st.role = 'prof'; setMoment('am'); go('home'); st.over = 'count'; st.cdTo = Date.now() + 5000; },
};
{ const f = control; control = (c, x) => { if (c !== 'zoom' && c !== 'show') st.wait = null; if (c === 'reset' || c === 'role' || c === 'moment') st.cdTo = 0; if (c === 'reset') { st.cd0 = Date.now(); if (st.over === 'count') st.over = null; }
  if (c === 'show') { st.wait = null; st.cdTo = 0; if (st.over === 'count') st.over = null; if (PLAY[x]) { st.show = 'normal'; st.sheet = null; st.over = null; st.toast = ''; charting = false; PLAY[x](); return draw(); } st.auth = ''; } return f(c, x); }; }
// The small countdown steps aside when the text around it needs the room
function tidyPill(root) { root.querySelectorAll('.hero .cdp').forEach(p => { const a = p.getBoundingClientRect(); if (a.width && [...p.parentElement.querySelectorAll('.btn,h1,h2,p')].some(e => { const g = document.createRange(); g.selectNodeContents(e); const b = e.matches('.btn') ? e.getBoundingClientRect() : g.getBoundingClientRect(); return a.left < b.right + 3 && b.left < a.right + 3 && a.top < b.bottom - 1 && b.top < a.bottom - 1; })) p.style.display = 'none'; }); }
