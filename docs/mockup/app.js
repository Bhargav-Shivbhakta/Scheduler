// Draws the app for whatever screen it is given, then the controls around it.
const ICON = { home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z', exams: 'M6 3h9l4 4v14H6zM9 12h7M9 16h7M9 8h3', shifts: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', staff: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4', grading: 'M4 20l4-1L19 8l-3-3L5 16zM14 7l3 3', hours: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 8v4l3 2', check: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2z', people: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M2 21c0-4 3-6 7-6s7 2 7 6M17 4a4 4 0 0 1 0 7M19 15c2 1 3 3 3 6', money: 'M3 7h18v11H3zM3 11h18M7 15h3', req: 'M4 5h16v11H9l-5 4zM8 9h8M8 12h5', dept: 'M4 21V5l8-2v18M12 8l8 2v11M7 9h2M7 13h2M15 13h2M15 17h2M3 21h18', rules: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM9 12l2 2 4-4', records: 'M5 4h14v16H5zM8 8h8M8 12h8M8 16h5', inbox: 'M4 5h16v14H4zM4 14h5l1 2h4l1-2h5', set: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 5v4M6 15v4', courses: 'M4 5c3-1 6-1 8 1 2-2 5-2 8-1v13c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v13', reports: 'M5 20V10M12 20V4M19 20v-7M3 20h18', setup: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M12 3v3M12 18v3M3 12h3M18 12h3M6 6l2 2M16 16l2 2M18 6l-2 2M8 16l-2 2', links: 'M9 15l6-6M8 11l-2 2a4 4 0 0 0 5 5l2-2M16 13l2-2a4 4 0 0 0-5-5l-2 2', unis: 'M3 9l9-5 9 5zM5 9v9M10 9v9M14 9v9M19 9v9M3 20h18', jobs: 'M20 12a8 8 0 1 1-3-6M20 3v5h-5', support: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .8-1 1.7M12 17h.01', release: 'M12 3l8 4.500v9L12 21l-8-4.500v-9zM4 7.500l8 4.500 8-4.500M12 12v9' };
ICON.access = ICON.people; ICON.me = 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4 21c0-4 3.500-6 8-6s8 2 8 6'; ICON.cal = 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2'; ICON.shifts = 'M4 8h16v11H4zM9 8V5h6v3M4 13h16';
const esc = s => word(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }[c]));
const svg = (d, n = 22) => `<svg aria-hidden="true" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const LOGO = '<svg class="mark" aria-hidden="true" width="32" height="32" viewBox="0 0 512 512"><rect width="512" height="512" rx="112" fill="#2763df"/><path fill="#fff" d="M130 130H300A170 170 0 0 1 130 300Z"/><path fill="#cfe0ff" stroke="#2763df" stroke-width="16" stroke-linejoin="round" d="M382 382H212A170 170 0 0 1 382 212Z"/></svg>';   // P-45: two quarters, in Horizon blue

const st = { role: 'isa', nav: {}, f: {}, g: {}, done: {}, sheet: null, err: '', toast: '', auth: '', show: 'normal' };
const dev = { type: 'phone', size: 1, posture: 'flat', angle: 180, land: false, zoom: 'fit' };
let acts = [], lives = [], tree = null, toastTimer = 0;
const act = fn => acts.push(fn) - 1;
const here = () => st.nav[st.role] || (st.nav[st.role] = { page: 'home', tab: 0, item: null });
const go = (page, tab = 0, item = null) => { delete st.g.rv; if (st.g.rt) rtClear(); if (st.role === 'prof') { if (isCls(here().page) && !isCls(page)) clsClear(); if (isCls(page) && page !== here().page) clearPicks(); } if (page === 'check' && st.role === 'prof') { const x = toExam(tab, item); if (x) [page, tab, item] = x; } if (page === 'grading' && tab === 0 && item && st.role === 'prof' && wkSel() !== 'all') { const x = listOf('grading', 0).find(i => i.key === item); if (x) st.f.wks = x.wkn || 0; } if (st.f && st.f.pq && groupOf(page) !== groupOf(here().page)) delete st.f.pq; Object.assign(here(), { page, tab, item, from: null, back: null, ret: null }); st.toast = ''; st.last = null; st.sheet = null; st.over = null; st.list = false; st.err = ''; };
function keyed(list) { const n = {}; return list.map(i => { n[i.title] = (n[i.title] || 0) + 1; return { ...i, key: i.title + '#' + n[i.title] }; }); }
const listOf = (page, tab) => keyed((tree.pages[page].tabs[tab] || [0, []])[1]);
const toast = t => { if (st.last && !st.last.key) st.last = null; st.toast = t; clearTimeout(toastTimer); if (t) toastTimer = setTimeout(() => { st.toast = ''; if (st.last && !st.last.key) st.last = null; draw(); }, 7000); };

function follow(ref) {                             // 'x:e6:b' and friends, or 'page.tab.item'
  tree = PEOPLE[st.role].f(); const [a, b, c] = ref.split(':');
  const find = (page, title) => { for (let t = ref.startsWith('dm:') ? 1 : 0; t < tree.pages[page].tabs.length; t++) { const i = listOf(page, t).find(q => q.title === title); if (i) return go(page, t, i.key); } go(page); };
  const name = X(b) ? full(X(b)) : '';
  const at = { 'g:later': ['grading', 0, 2], 'h:job': ['hours', 3, 0], 'u:case': ['records', 0, 0], 'g:a1': ['grading', 0, 0], 'g:a2': ['grading', 0, 1], 'p:g': ['grading', 0, 0], 'p:chk': ['check', 0, 0], 'c:lim': ['people', 1, 0], 'c:apr': ['money', 1, 0], 'c:req': ['req', 0, 0], 'c:ovl': ['req', 1, 0], 'u:rule': ['rules', 0, 0], 'u:two': ['access', 0, 0], 'o:job': ['jobs', 0, 0], 'o:sup': ['support', 0, 0], n: ['inbox', 0], chat: ['inbox', 1, 0], req: ['inbox', 2, 0] }[ref];
  const own = { 'g:q': ['grading', 1, 'G06'], 'g:cut': ['grading', 1, 'G07'], 'g:x': ['grading', 5, 'G08'], 'c:exc': ['staff', 1, ''] }[ref]; if (own) { const i = listOf(own[0], own[1]).find(z => z.id === own[2]); return go(own[0], own[1], i ? i.key : null); }
  if (ref === 'pl:new') return goItem('grading', 'Assign', planOn() ? 'Create work' : 'Planned tasks'); if (ref === 'p:l') return openScreen('grading', 'P13'); if (ref === 'p:plan') return openScreen('courses', 'P06');
  if (ref === 'g:sch') return find('grading', 'My schedule'); if (ref === 'p:sch') return find('grading', 'Alex asks for another time');
  if (ref === 'c:hand') return find('staff', 'Handover overlaps logged time'); if (ref === 'c:room') return find('staff', 'Late change, CS 107 Quiz 3');
  if (ref.startsWith('dm:')) return find('inbox', ref.slice(3));
  if (ref.startsWith('g:cut:')) { const w = entryOf(ref.slice(6)), i = listOf('grading', 1).find(z => z.wid === ref.slice(6)); return i ? go('grading', 1, i.key) : w ? find('grading', w.t.replace(', ', ' ')) : go('grading', 1); }
  if (ref.startsWith('g:x:')) return find('grading', ref.slice(4));
  if (at) { const l = listOf(at[0], at[1]); return go(at[0], at[1], at[2] == null ? null : (l[at[2]] || {}).key || null); }
  if (a === 'al' || a === 's') return find(a === 's' ? 'shifts' : 'staff', ref.replace(/^(al|s:p):/, ''));
  if (ref === 'p:rep') return find('grading', 'Weekly report, Alex R.');
  if (a === 'x') {
    const [page, tab] = { o: ['exams', 0], b: ['exams', 2], i: ['exams', 1], s: ['shifts', 0], c: ['shifts', 0] }[c], hit = name && listOf(page, tab).find(i => i.title === name);
    if (hit) return go(page, tab, hit.key);
    return name && mine(X(b)) ? find('shifts', name) : find('exams', name);
  }
  if (a === 'p') return find('exams', name);
  if (a === 'c') return find('staff', name);
  const [page, tab, item] = ref.split('.'); go(page, +tab, item == null ? null : (listOf(page, +tab)[+item] || {}).key || null);
}

// No field named? Then it's the first choice or switch nobody has touched.
function markOpen() {
  const box = document.querySelector('.gcard.on .sheet,#device .sheet') || document.querySelector('.gcard.on .detail,#device .detail'); if (!box) return;
  const rg = [...box.querySelectorAll('[role=radiogroup]')].find(g => !g.querySelector('[aria-checked=true]')), ds = [...box.querySelectorAll('.dayset')].find(g => !g.querySelector('[aria-pressed=true]')), sw = [...box.querySelectorAll('[role=switch]')].find(g => g.getAttribute('aria-checked') === 'false'), e = rg || ds || sw; if (!e) return;
  e.classList.add('open-q'); if (!ds || rg) e.setAttribute('aria-invalid', 'true'); const f = e === sw ? sw : e.querySelector('button'); f.scrollIntoView({ block: 'center' }); f.focus({ preventScroll: true });
}
const codeTry = b => { if (st.role === 'isa' && db.loc === 0) return { keep: 'Turn on location first. It\'s under Profile, Location.', at: b.key }; const m = b.run(st.f[b.key]); return /^(You're checked in|Checked out)/.test(m) ? m : { keep: m, at: b.key }; };
function run(what, key, inSheet, name) { st.at = (here().item || '').replace(/#\d+$/, '');
  if (st.show === 'offline' && (typeof what === 'string' || typeof what === 'function')) { toast('You\'re offline. Nothing was sent, and what you typed is still here.'); return draw(); }
  if (typeof what === 'string' && /^Saved/.test(what)) { const s = what; what = () => s; }
  if (typeof what === 'string') { note(name); if (key) { const fx = FX[name], before = fx && structuredClone(db); if (fx) fx(); st.done[key] = what; st.last = { key, db: before || undefined }; } st.sheet = null; return draw(); }
  if (typeof what === 'function') {
    const before = structuredClone(db), r = what(), canUndo = !['check', 'shifts', 'set'].includes(here().page) || / is marked present/.test(r);   // attendance and dropped shifts can't be taken back with a tap
    if (r && r.fill) { st.err = ''; return draw(); }
    if (r && r.auth != null) { st.auth = r.auth; st.err = ''; if (!r.auth) { go('home'); openApp(); } return draw(); }
    if (r && r.keep) { st.err = r.keep; st.bad = r.at || ''; draw(); const e = r.at && document.getElementById('f-' + r.at); if (e) { e.scrollIntoView({ block: 'center' }); e.focus({ preventScroll: true }); } if (!r.at) markOpen(); return; }
    st.err = st.bad = ''; if (inSheet) st.sheet = null; if (r && JSON.stringify(before) !== JSON.stringify(db)) note(name);
    st.last = null; if (r && r.done) { st.toast = ''; st.done[key] = r.done; if (canUndo) st.last = { key, db: before }; } else { toast(r || ''); if (canUndo && r && JSON.stringify(before) !== JSON.stringify(db)) st.last = { db: before }; }
    return draw();
  }
  if (what.sheet) { if (gal.on && here().page !== 'home' && !here().item) { const i = current(true); if (i) here().item = i.key; } clear(what.sheet); st.sheet = { id: what.sheet.id, title: what.sheet.title }; st.err = ''; }
  if (what.go) { const n = here(), snap = { page: n.page, tab: n.tab, item: n.item || (current(true) || {}).key || null, from: n.from, back: n.back, ret: n.ret }; follow(what.go); const m = here(); if (snap.page !== m.page || snap.tab !== m.tab || snap.item !== m.item) { m.ret = snap; m.at0 = m.item; } }
  if (what.auth != null) { st.auth = what.auth; st.sheet = null; if (!what.auth) go('home'); }
  draw();
}
// The audit log: who did what, on which screen. Never what was written or anyone's hours.
const note = name => { const l = (name || '').split(':').slice(1), clean = s => s.replace(/,? ?\$?\d+ h( \d+)?|\$\d[\d,]*/g, '').replace(/ +/g, ' ').trim(); if (l.length) { db.log.unshift([PEOPLE[st.role].name, clean(l.join(':')) || 'Changed something', clean(st.at || 'Home')]); db.log.length = Math.min(db.log.length, 200); } };
function clear(s) { if (/^G03/.test(s.id)) ['ltm', 'lw', 'lx', 'own', 'owh', 'lk', 'lkk', 'lnote', 'lq', 'lm', 'ld', 'lst'].forEach(k => delete st.f[k]); s.b.filter(Boolean).forEach(b => { if (['P', 'WHO', 'C', 'NOTE', 'STEP', 'DAYS'].includes(b.k)) delete st.f[b.key]; if (b.k === 'I') b.r.forEach(q => delete st.f[q[0]]); if (b.k === 'G') b.r.forEach((_, i) => delete st.g[(b.key || s.id + b.h) + i]); }); }

// ---- blocks
const TONE = { blue: 'blue', good: 'good', warn: 'warn', plain: 'plain', info: 'blue' };
const tag = (t, tone) => `<span class="tag ${TONE[tone]}">${esc(t)}</span>`;
function qrPath() {
  const eye = (x, y) => [[0, 0], [14, 0], [0, 14]].map(([a, b]) => { const u = x - a, w = y - b; return u < -1 || w < -1 || u > 7 || w > 7 ? null : u < 0 || w < 0 || u > 6 || w > 6 ? 0 : u % 6 === 0 || w % 6 === 0 || (u > 1 && u < 5 && w > 1 && w < 5) ? 1 : 0; }).find(q => q !== null);
  let d = '', r = 7; for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) { r = (r * 1103515245 + 12345) % 2147483648; if (eye(x, y) ?? r > 1.05e9) d += `M${x} ${y}h1v1h-1z`; } return d;
}
function field(r) {
  const [key, label, type, extra, def] = r, id = 'f-' + key, cur = st.f[key];
  if (type === 'sel') return `<label for="${id}"${extra.some(o => String(o).length > 14) ? ' class="wide"' : ''}>${esc(label)}<select id="${id}" data-f="${key}">${extra.map(o => `<option${o === (cur ?? def ?? extra[0]) ? ' selected' : ''}>${esc(o)}</option>`).join('')}</select></label>`;
  if (type === 'area') return `<label for="${id}" class="wide">${esc(label)}<textarea id="${id}" data-f="${key}" rows="3" maxlength="400">${esc(cur ?? '')}</textarea></label>`;
  if (type === 'long') return `<label for="${id}" class="wide">${esc(label)}<textarea id="${id}" data-f="${key}" rows="5" maxlength="60000">${esc(cur ?? '')}</textarea></label>`;
  const text = type === 'text', wide = text || type === 'email', bad = st.err && st.bad === key ? ' class="bad" aria-invalid="true"' : '';
  return `<label for="${id}"${wide ? ' class="wide"' : ''}>${esc(label)}<input${bad} id="${id}" data-f="${key}" type="${type === 'num' ? 'text' : type}"${type === 'num' ? ' inputmode="numeric"' : ''} maxlength="80" autocomplete="off" value="${esc(cur ?? (text ? def ?? '' : extra))}"${text ? ` placeholder="${esc(extra)}"` : ''}></label>`;
}
function block(b, ctx) {
  if (!b) return '';
  const head = b.h ? `<h3>${esc(b.h)}</h3>` : '';
  if (b.k === 'HTML') return b.f(ctx); if (b.k === 'TOOLS') return b.r.length ? toolsBlock(b, ctx) : ''; if (b.k === 'WHO') return whoBlock(b);
  if (b.k === 'F') return `<dl class="facts">${b.r.map(([a, c]) => `<div><dt>${esc(a)}</dt><dd>${esc(c)}</dd></div>`).join('')}</dl>`;
  if (b.k === 'N' && b.tone === 'info') { const t = esc(b.t); return t.length > 105 ? `<details class="more"><summary>Good to know</summary><p>${t}</p></details>` : `<p class="tip">${t}</p>`; }
  if (b.k === 'N') return `<p class="note ${TONE[b.tone]}">${esc(b.t)}</p>`;
  if (b.k === 'LIVE') { lives.push(b.f); return `<p class="note blue" data-live="${lives.length - 1}" role="status">${esc(b.f())}</p>`; }
  if (b.k === 'S') return `<section>${head}<ol class="steps">${b.r.map(([a, c, on]) => `<li class="${on ? 'on' : ''}"><b>${esc(a)}</b>${c ? `<span>${esc(c)}</span>` : ''}<span class="sr">${on ? 'Done' : 'Not yet'}</span></li>`).join('')}</ol></section>`;
  if (b.k === 'L') return `<section>${head}<ul class="plain">${b.r.map(([a, c]) => `<li><b>${esc(a)}</b>${c ? `<span>${esc(c)}</span>` : ''}</li>`).join('')}</ul></section>`;
  if (b.k === 'P') return `<div class="rg" role="radiogroup"${b.key === 'lk' ? ' data-stay' : ''} aria-label="${esc(b.h)}">${head}${b.r.map(([a, c], i) => `<button type="button" role="radio" class="pick" aria-checked="${(st.f[b.key] ?? b.now) === i}" data-a="${act(() => { st.f[b.key] = i; st.err = ''; draw(); })}"><i></i><span><b>${esc(a)}</b>${c ? `<span>${esc(c)}</span>` : ''}</span></button>`).join('')}</div>`;
  if (b.k === 'G') return `<section>${head}${b.r.map(([a, c, on, lock], i) => { const k = (b.key || ctx.id + b.h) + i, v = st.g[k] ?? !!on; return `<button type="button" role="switch" class="sw" aria-checked="${!!v}"${lock ? ' disabled' : ''} data-a="${act(() => { st.g[k] = !v; st.err = ''; draw(); })}"><span><b>${esc(a)}</b>${c ? `<span>${esc(c)}</span>` : ''}</span><i></i></button>`; }).join('')}</section>`;
  if (b.k === 'B') return `<section><div class="bar" aria-hidden="true">${b.r.filter(r => r[1] > 0).map(([, n, c]) => `<i class="c-${c}" style="width:${Math.min(100, n / b.cap * 100)}%"></i>`).join('')}</div><div class="key">${b.r.filter(r => r[1] > 0 || r[0] === 'Left').map(([l, n, c]) => `<span><i class="c-${c}"></i>${esc(l)} <b>${b.cap === 1200 || b.cap === 480 || b.cap === 360 || b.mins || ctx.min ? hm(n) : b.cap === 200 || b.cap === 1000 ? '$' + n : hm(n * 60)}</b></span>`).join('')}</div></section>`;
  if (b.k === 'T') return `<section>${head}<div class="scroll"><table${b.head[0] === 'Day' ? ' class="tday"' : ''}><thead><tr>${b.head.map(h => `<th scope="col">${h ? esc(h) : '<span class="sr">Item</span>'}</th>`).join('')}</tr></thead><tbody>${b.r.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div></section>`;
  if (b.k === 'R') return `<div class="roster">${b.r.map(([i, a, c, tone]) => `<div><i class="${tone || 'plain'}">${esc(i)}</i><span><b>${esc(a)}</b><span>${esc(c)}</span></span></div>`).join('')}</div>`;
  if (b.k === 'I') return `<div class="form">${b.r.map(field).join('')}</div>`;
  if (['C', 'NOTE', 'STEP', 'PICKED', 'PICKED1'].includes(b.k)) return logBlock(b);
  if (STU.includes(b.k)) return stuBlock(b, ctx);
  if (b.k === 'SAID') return `<figure class="said"><figcaption>${esc(b.who)} wrote</figcaption><blockquote>${esc(b.t)}</blockquote></figure>`;
  if (b.k === 'IMG') return `<img class="photo" src="${esc(b.src)}" alt="${esc(b.alt)}">`;
  if (b.k === 'FILE' && b.many) return `<div class="filer many${b.slim ? ' slim' : ''}"><label class="btn">${svg('M12 16V5M7 9.500l5-5 5 5M5 19h14', 26)}<b>${esc(b.t)}</b><span class="fl-d">or drop them here, or paste a screenshot</span><input type="file" multiple class="sr" data-file="${act((f, all) => b.run(f, all))}"></label><label class="btn fl-c">${svg('M4 8h3l1.500-2h7L17 8h3v11H4zM12 16.500a3.200 3.200 0 1 0 0-6.400 3.200 3.200 0 0 0 0 6.400', 22)}<b>Take a photo</b><input type="file" accept="image/*" capture="environment" class="sr" data-file="${act((f, all) => b.run(f, all))}"></label><span>${esc(b.hint)}</span></div>`;
  if (b.k === 'FILE') return `<div class="filer"><label class="btn">${esc(b.t)}<input type="file" class="sr" accept="${b.accept}" data-file="${act(f => b.run(f))}"></label><span>${esc(b.hint)}</span></div>`;
  if (b.k === 'CAL') return `<div class="cal">${b.days.map(([d, l]) => `<div><b>${esc(d)}</b>${l.map(([t, c]) => `<span class="e-${c}">${esc(t)}</span>`).join('') || '<span class="none">Free</span>'}</div>`).join('')}</div>`;
  if (b.k === 'QR') return `<div class="qr"><svg role="img" aria-label="QR code" viewBox="-2 -2 25 25"><path d="${qrPath()}" fill="#19283e"/></svg><div><span>${esc(b.say)}</span><strong>${b.code.slice(0, 3)} ${b.code.slice(3)}</strong><span>Changes every minute</span></div></div>`;
  if (b.k === 'CODE') return `<div class="code"><label for="f-${b.key}">${esc(b.h)}</label><input id="f-${b.key}" data-f="${b.key}" inputmode="numeric" maxlength="9" autocomplete="off" placeholder="6 digits" value="${esc(st.f[b.key] || '')}"${st.err && st.bad === b.key ? ' class="bad" aria-invalid="true"' : ''}>${st.err && st.bad === b.key ? `<p class="err" role="alert">${esc(st.err)}</p>` : ''}<span>${esc(b.hint)}</span><button type="button" class="btn main" data-a="${act(() => run(() => codeTry(b), ctx.key, false))}">${esc(b.btn)}</button><button type="button" class="btn" data-a="${act(() => scanOpen(b, ctx.key))}">Scan the QR code</button></div>`;
  if (b.k === 'M') return `<div class="chat">${ctx.part === 'type' ? '' : `${db[b.list].map((m, i, all) => `<div class="${m.who === b.who ? 'me' : ''}"><span>${esc(m.who)}, ${esc(m.at)}</span><p>${esc(m.t)}</p>${b.sheets && m.mine && m.who === b.who && !m.gone && i === all.length - 1 ? `<button type="button" class="lnk" data-a="${act(() => run({ sheet: b.sheets[1] }))}">Edit or withdraw</button>` : ''}</div>`).join('')}`}${ctx.part === 'show' || b.closed ? '' : `<form data-form="${act(() => { const m = st.show === 'offline' ? 'You\'re offline. Your message is still here, so send it when you\'re back.' : say(b.who, b.list, st.f['m' + b.list], b.others); st.toast = ''; st.err = m || ''; st.bad = m ? 'm' + b.list : ''; if (!m) st.f['m' + b.list] = ''; draw(); if (m) { const e = document.getElementById('f-m' + b.list); if (e) e.focus(); } })}">${st.err && st.bad === 'm' + b.list ? `<p class="err" role="alert">${esc(st.err)}</p>` : ''}<input aria-label="Message" id="f-m${b.list}" data-f="m${b.list}" autocomplete="off" maxlength="400" placeholder="Write a message" value="${esc(st.f['m' + b.list] || '')}"><button class="btn main">Send</button></form>`}</div>`;
  if (b.k === 'A') {
    if (ctx.key && st.done[ctx.key]) return b.r[0][1] === 'fillin' ? '' : `<div class="done" role="status"><span>${esc(st.done[ctx.key])}</span>${st.last && st.last.key === ctx.key ? `<button type="button" data-a="${act(() => { if (st.last.db) db = st.last.db; st.last = null; delete st.done[ctx.key]; toast('Undone. Nothing was changed.'); draw(); })}">Undo</button>` : ''}</div>${nextBtn()}`;
    return `<div class="footr">${st.err && !b.quiet && (ctx.sheet || !st.sheet) && !/^(cin|cout|mchat|mdm:.*)$/.test(st.bad) && b.r.some(r => r[1] !== 'fillin') ? `<p class="err" role="alert">${esc(st.err)}</p>` : ''}<div class="acts">${b.r.map(([l, kind, what, sub]) => `<button type="button" class="btn ${kind}" data-a="${act(() => run(what, ctx.key, ctx.sheet, `${ctx.id}:${l}`))}">${sub ? `<b>${esc(l)}</b><span>${esc(sub)}</span>` : esc(l)}</button>`).join('')}</div></div>`;
  }
  return '';
}

// ---- panes
const skeleton = (n, H) => skelOf(n, H);
const failed = () => `<div class="void"><h3>We couldn't load this</h3><p>Your work is safe. Check your connection and try again.</p><button type="button" class="btn main" data-a="${act(() => { st.show = 'normal'; draw(); })}">Try again</button></div>`;
function rail(fullSize, words) {
  const p = PEOPLE[st.role], on = parentOf(here().page) || here().page, b = ([k, l]) => `<button type="button" class="nav" aria-label="${l}" title="${l}"${on === k ? ' aria-current="page"' : ''} data-a="${act(() => { go(k); draw(); })}">${svg(ICON[k])}${fullSize || words ? `<span>${l}</span>` : ''}${k === 'inbox' && newN(st.role) ? '<em></em>' : ''}</button>`;
  return `<nav class="rail ${fullSize ? 'full' : words ? 'words' : ''}" aria-label="Main"><div class="logo">${LOGO}${fullSize ? '<span>Quarters</span>' : ''}</div><button type="button" class="nav" aria-label="Search" title="Search" data-a="${act(() => open2('find'))}">${svg('M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l5 5')}${fullSize || words ? '<span>Search</span>' : ''}</button>${p.nav.filter(q => q[0] !== 'me').map(b).join('')}<hr>${p.more.map(b).join('')}<button type="button" class="nav who" aria-label="My profile, ${p.name}" title="My profile"${on === 'me' ? ' aria-current="page"' : ''} data-a="${act(() => { go('me'); draw(); })}">${face()}${fullSize ? `<span><b>My profile</b><span>${p.name}</span></span>` : words ? '<span>My profile</span>' : ''}</button></nav>`;
}
// Changing person clears everything half-written, so the next person never sees it. Text size is the device's.
const cleanDesk = () => { const keep = st.f['ez-text']; st.f = keep == null ? {} : { 'ez-text': keep }; };
const dock = () => `<nav class="dock" aria-label="Main">${PEOPLE[st.role].bar.map(([k, l]) => `<button type="button"${(parentOf(here().page) || here().page) === k ? ' aria-current="page"' : ''} data-a="${act(() => { go(k); draw(); })}"><i>${k === 'me' ? face() : svg(ICON[k])}</i>${l}</button>`).join('')}</nav>`;
function topbar(canBack) {
  const p = PEOPLE[st.role], n = here();
  const back = canBack || n.page !== 'home' && upTo();
  return `<header class="top">${back ? `<button type="button" class="back" data-a="${act(() => goUp())}">${svg('M15 5l-7 7 7 7', 20)}${esc(upName())}</button>` : `<span class="logo">${LOGO}<span>Quarters</span></span>`}<span>${topIcons()}</span></header>`;
}
// One step up: back to where you came from, then the list, then the page above
// The page a button took you away from. On a phone, an item you opened since then closes first.
const cameBy = () => { const n = here(); return n.ret && (n.item === n.at0 || !(G0 && ['phone', 'cover'].includes(G0.mode))) ? n.ret : null; };
const upTo = () => { const n = here(), r = cameBy(); return r ? [r.page, r.tab] : n.from === 'cal' ? (st.role === 'coord' ? ['staff', 3] : ['cal', 0]) : n.from ? [n.from, 0] : n.item && G0 && ['phone', 'cover'].includes(G0.mode) ? null : clsAt(n.page) ? ['courses', 0]: parentOf(n.page) === 'me' ? ['me', 0] : tree.pages[n.page].tabs[n.tab] && inSub() ? views().main[0] : null; };
const coverTop = () => G0 && G0.mode === 'cover' && !here().item && !upTo();
let subName = t => ({ 'To do': 'Work', 'Additional work': 'Additional', You: 'About you', 'Sign-in': 'Sign-in accounts', Weeks: 'Hours by week', Openings: 'Job openings' }[t] || t);
const upName = () => { const u = upTo(), r = cameBy(); if (r) return r.page === 'home' ? 'Home' : r.item ? word(r.item.replace(/#\d+$/, '')) : subName(tree.pages[r.page].tabs[r.tab][0]); if (coverTop()) return 'Home'; return !u && inSub() ? subName(tree.pages[here().page].tabs[here().tab][0]) : !u ? tree.pages[(joined(here().page) && parentOf(here().page)) || here().page].t : u[0] === 'home' ? 'Home' : here().from === 'cal' ? 'Calendar' : tree.pages[parentOf(u[0]) && joined(u[0]) ? parentOf(u[0]) : u[0]].t; };
let goUp = () => { const u = upTo(), n = here(), r = cameBy(); if (r) { go(r.page, r.tab, r.item); Object.assign(here(), { from: r.from, back: r.back, ret: r.ret, at0: r.item }); return draw(); } if (coverTop()) go('home'); else if (u) go(u[0], u[1]); else { n.item = null; n.from = n.back || null; n.back = null; st.sheet = null; } draw(); };
const HILLS = '<svg aria-hidden="true" class="hills" viewBox="0 0 600 160" preserveAspectRatio="none"><path d="M0 110 L90 70 L170 105 L280 48 L390 100 L480 62 L600 96 V160 H0Z" fill="#c4d9f1"/><path d="M0 138 L120 104 L230 134 L350 92 L470 130 L600 112 V160 H0Z" fill="#a8c9e7"/></svg>';
const hero = () => { const h = st.show === 'empty' ? { k: 'Welcome to Quarters', t: 'Everything starts here', s: 'What needs you shows up on this page.', cta: st.role === 'isa' ? 'See exams' : 'Look around', go: `${PEOPLE[st.role].nav[1][0]}.0` } : tree.hero; return `<section class="hero">${HILLS}<h1>${db.moment === 'am' ? 'Good morning' : 'Good afternoon'}, ${PEOPLE[st.role].hi}</h1>${cdPill()}<div><span>${esc(h.k)}</span><h2>${esc(h.t)}</h2><p>${esc(h.s)}</p><button type="button" class="btn main" data-a="${act(() => { follow(h.go); if (here().page !== 'home') here().from = 'home'; draw(); })}">${esc(h.cta)}</button></div></section>`; };
const calm = () => st.show === 'empty' || !db.note[st.role].length;      // nothing is waiting: one small line, so the next useful thing moves up
const todo = () => st.role === 'prof' && st.show !== 'empty' ? needCard() : calm() ? `<p class="calm">${svg('M5 12.500l4.500 4.500L19 7.500', 20)}You're all caught up</p>` : `<section class="card"><h2>Your next steps</h2><div>${(st.show === 'empty' ? [] : db.note[st.role]).slice(0, 4).map(nt => [...nt, nt]).map(([a, b, g, , nt]) => `<button type="button" data-a="${act(() => { nt[3] = 0; follow(g); if (here().page !== 'home') here().from = 'home'; draw(); })}"><span><b>${esc(a)}</b><span>${esc(b)}</span></span>${svg('M9 5l7 7-7 7', 18)}</button>`).join('') || '<p class="allc">Nothing is waiting for you.</p>'}</div></section>`;
const stats = () => st.role === 'prof' && st.show !== 'empty' ? classCard() : st.role === 'isa' ? weekCard() : st.role === 'prof' || st.role === 'coord' ? deskCard() : `<section class="nums"><h2>${tree.glance}</h2><div>${tree.stats.map(([a, b]) => `<div><strong>${esc(b)}</strong><span>${esc(a)}</span></div>`).join('')}</div></section>`;
const body = (cls, sc, html, n = 4) => `<div class="${cls}" data-sc="${sc}">${st.show === 'loading' ? skeleton(n, cls === 'home') : st.show === 'error' ? failed() : html}</div>`;
const offline = () => guideBar() + offline0(), offline0 = () => st.show === 'offline' ? '<div class="off" role="status">You\'re offline. This is what we saved at 8:58 AM.</div>' : '';
function current(pick) { const n = here(), l = n.page === 'home' ? [] : listOf(n.page, n.tab); return st.show === 'empty' ? null : l.find(i => i.key === n.item) || (pick ? l[0] : null) || null; }
const COUNTED = ['Open', 'Interested', 'Backup', 'Upcoming', 'Coming up', 'To do', 'Questions', 'To check', 'Leftover hours', 'Needs cover', 'Exceptions', 'To decide', 'Overlaps', 'Notices', 'Requests', 'Cases', 'Proposed', 'Needs a look', 'Openings', 'To approve', 'All exams'];
let tabsBar = () => { const n = here(), w = views(); if (inSub() || w.main.length < 2) return ''; return `<div role="tablist" class="tri${isCls(n.page) ? ' tri5' : ''}" aria-label="${esc(tree.pages[w.home].t)}">${w.main.map(([pg, i]) => { const [t, items] = tree.pages[pg].tabs[i]; return `<button type="button" role="tab" aria-selected="${pg === n.page && i === n.tab}" data-a="${act(() => { go(pg, i); draw(); })}"><span>${esc(SHORT[t] || t)}</span>${(COUNTED.includes(t) || isCls(pg)) && items.some(q => q.id !== 'M10' && !q.big && !q.soon && !q.hid && q.id !== 'LOAD' && !q.nc) && st.show !== 'empty' ? `<i>${items.filter(q => q.id !== 'M10' && !q.big && (!q.soon || st.role === 'isa') && !q.hid && q.id !== 'LOAD' && !q.nc).length}</i>` : ''}</button>`; }).join('')}</div>`; };
const EMPTY = { 'prof grading 0': ['Nothing to finish this week', 'Work shows up here in the week it must be done.', 'Create work', 'pl:new'], 'isa shifts 1': ['Your worked exams show up here', 'Each one with its time and pay.'], 'isa hours 0': ['Your weeks start here', 'Your hours add up as you work.'], 'isa hours 2': ['No hours yet', 'Your timesheet fills itself as you work.'], 'isa inbox 2': ['No requests yet', 'Tap Ask Sam when you need something.'], 'isa grading 0': ['No course work yet', 'Tasks show up here when your professor plans them.'], 'isa inbox 0': ['All read', 'News about your shifts and hours shows up here.'], 'isa inbox 1': ['No messages yet', 'Tap New to write to Sam or a professor.'], 'isa exams 0': ['No open exams', 'New exams show up here first.'], 'isa exams 1': ['Nothing yet', 'Tap "I\'m interested" on any exam and we\'ll tell you when it opens up.', 'See open exams', 'exams.0'], 'isa exams 2': ['No backup places', 'Be next in line when an exam is full.', 'See open exams', 'exams.0'], 'isa shifts 0': ['Your week is open', 'Pick an exam and it shows up here.', 'See open exams', 'exams.0'], 'isa grading 4': ['Your first entry shows up here', 'Log time when you finish some work.'], 'isa grading 1': ['No questions', 'If something about your time is unclear, it shows up here.'] };
const emptyList = () => { const n = here(), [t, s, b, to] = EMPTY[`${st.role} ${n.page} ${n.tab}`] || ['All clear', n.page === 'staff' ? 'Every exam has its team.' : 'You\'re all caught up.']; return `<div class="void">${GLYPH.replace('width="20" height="20"', 'width="44" height="44"')}<h3>${esc(t)}</h3><p>${esc(s)}</p>${b ? `<button type="button" class="btn" data-a="${act(() => { follow(to); draw(); })}">${b}</button>` : ''}</div>`; };
function listPane(sel) {
  const n = here(), l = st.show === 'empty' ? [] : dirFind(applyFind(listOf(n.page, n.tab))), u = upTo(), finding = canFind() && (st.f.xq || picked() || st.f.fd) || canDir() && (st.f.dq || st.f.df0);
  return `<div class="lp" data-sc="lp${n.page}${n.tab}">${canFind() || onHist() ? `<span class="sr" role="status">${(onHist() ? l.filter(histPass) : l).length} found</span>` : ''}<div class="lhead">${u ? `<button type="button" class="back wideb" data-a="${act(goUp)}">${svg('M15 5l-7 7 7 7', 18)}${esc(upName())}</button>` : ''}${title()}${tabsBar()}${findBar()}${dirBar()}${pageBar()}${weekNav()}${swipeTip()}${histBar()}${n.page === 'grading' ? timerBar() : ''}</div>${body('list', 'list' + n.page + n.tab, onPage() ? pageHits() : clsSteps1() + ((rowsOf(l.filter(i => !i.hid && inWeek(i) && !(clsSteps1.on && clsSteps1.on(i)) || i === sel), sel) && rowsOf(l.filter(i => !i.hid && inWeek(i) && !(clsSteps1.on && clsSteps1.on(i)) || i === sel), sel) + dirMore()) || (finding ? `<div class="void"><h3>No match yet</h3><p>Try fewer words or clear the filters.</p><button type="button" class="btn" data-a="${act(() => { clearFind(); clearDir(); draw(); })}">Clear all</button></div>` : emptyList())) + moreRows())}</div>`;
}
function detail(i, part, low) {
  const n = here(); if (!i) return `<article class="detail">${st.show === 'loading' ? skeleton(5) : st.show === 'error' ? failed() : '<div class="void"><p>Choose something from the list.</p></div>'}</article>`;
  const ctx = { id: i.id, key: st.role + n.page + n.tab + i.key, min: i.id === 'G02', part };
  const bs = i.b.filter(Boolean), talk = low && ['normal', 'offline'].includes(st.show) && bs.find(b => b.k === 'M' && !b.closed), end = low && st.show !== 'loading' && st.show !== 'error' && bs.length && bs[bs.length - 1].k === 'A' ? bs[bs.length - 1] : null;   // on a phone the buttons stay by your thumb
  const few = end && !st.done[ctx.key] && end.r.length > 1 && (G0.mode === 'short' || scale() >= 1.3), top0 = few ? end.r.find(x => x[1] === 'main') || end.r[0] : null, pin = few ? { ...end, r: [top0] } : end, rest = few ? { ...end, r: end.r.filter(x => x !== top0) } : null;
  return `<article class="detail" data-sc="d${ctx.key}">${st.show === 'loading' ? skeleton(5) : st.show === 'error' ? failed() : `${i.ex ? exHead(i) : `<header>${i.tag ? tag(i.tag, i.tone) : ''}<h2>${esc(i.title)}</h2>${i.id === 'M02' || i.id === 'M03' ? '' : `<p>${esc(i.sub)}</p>`}</header>`}${bs.filter(b => (b !== end || talk) && (!part || !CONTROL.includes(b.k))).map(b => block(b, b === talk ? { ...ctx, part: 'show' } : ctx)).join('')}${rest && !talk ? block(rest, ctx) : ''}${part ? entered(i) : ''}`}</article>${talk ? `<div class="low-b">${block(talk, { ...ctx, part: 'type' })}</div>` : ''}${end && !talk ? `<div class="low-b">${block(pin, ctx)}</div>` : ''}`;
}
function sheets(i) {
  if (!st.sheet || !i) return ''; let s = null;
  const look = bs => bs.filter(b => b && (b.k === 'A' || b.k === 'TOOLS' || b.k === 'CARDS' || b.k === 'M' && b.sheets || b.k === 'HTML' && b.sheets)).forEach(b => (b.r || b.sheets).forEach(r => { const q = b.k === 'CARDS' ? r.sheet : b.k === 'M' || b.k === 'HTML' ? r : r[2] && r[2].sheet; if (q && !s) { if (q.id === st.sheet.id && q.title === st.sheet.title) s = q; else look(q.b); } }));
  look(i.b); if (!s) return '';
  const ctx = { id: s.id, key: st.role + here().page + here().tab + i.key, sheet: true };
  return `<div class="veil"><section class="sheet" role="dialog" aria-modal="true" aria-label="${esc(s.title)}" data-sc="sheet"><header><h2>${esc(s.title)}</h2><button type="button" aria-label="Close" data-a="${act(() => { st.sheet = null; st.err = ''; draw(); })}">${svg('M6 6l12 12M18 6L6 18')}</button></header>${s.b.map(b => block(b, b && b.k === 'A' ? { ...ctx, key: null, sheet: true, back: ctx.key } : ctx)).join('')}</section></div>`;
}
const pop = () => (st.toast ? `<div class="toast"><span>${esc(st.toast)}</span>${st.last && !st.last.key && st.last.db ? `<button type="button" class="un" data-a="${act(() => { db = st.last.db; st.last = null; toast('Undone. Nothing was changed.'); draw(); })}">Undo</button>` : ''}<button type="button" aria-label="Close message" data-a="${act(() => { toast(''); draw(); })}">${svg('M6 6l12 12M18 6L6 18', 18)}</button></div>` : '') + overlay();
let soon = () => todayBox() + soon0();
const soon0 = () => { const page = st.role === 'isa' ? 'shifts' : PEOPLE[st.role].nav[1][0], l = st.show === 'empty' ? [] : listOf(page, 0).filter(i => !i.big).slice(0, 4); return l.length ? `<section class="soon"><h2>${{ ta: 'Your work', isa: 'Your shifts', prof: 'Your exams', coord: 'Exams to fill', admin: 'Departments', owner: 'Universities' }[st.role]}</h2><div>${l.map(i => row(i, null, () => { go(page, 0, i.key); here().from = 'home'; draw(); })).join('')}</div></section>` : ''; };
const onSwitch = (k, d = true) => st.g[k] ?? d;       // a switch someone set, on another screen or in another profile

const picked1 = () => st.show === 'empty' ? '' : smart();
const nextUp = () => calm() ? picked1() + todo() : todo() + picked1();
const home = more => body('home', 'home', `<div class="hm">${hero()}${st.role === 'prof' && small1() ? '' : stats()}</div>${timerBar()}${st.role === 'prof' ? '' : manage()}${more ? quickRow() : ''}<div class="hm2">${nextUp()}</div>${st.role === 'prof' ? (small1() ? stats() : '') + manage() : ''}${more ? '' : quickRow()}${soon()}${more && G0.mode !== 'short' ? week0() : ''}`);
let auth = () => { const [t, s, b] = AUTH[st.auth]; return `<div class="auth" data-sc="auth"><div>${LOGO}<h1>${esc(t)}</h1><p>${esc(s)}</p>${(typeof b === 'function' ? b() : b).map(q => block(q, { id: st.auth, key: 'auth' + st.auth })).join('').replace(/<(\/?)h3>/g, '<$1h2>')}</div></div>`; };

// How the app fills one screen, or several with a hinge between them
function modeFor(w, h) { return w <= 440 && h <= 440 ? 'cover' : h < 520 && w >= 480 ? 'short' : w < 700 ? 'phone' : w < 1100 ? 'medium' : 'wide'; }
function compose(L) {
  const n = here(), H = n.page === 'home', wide = L.mode !== 'phone' && L.mode !== 'cover', i = H ? null : current(wide), S = sheets(i), P = pop(), O = offline();
  if (st.wait && st.wait.k === 'open') return L.segs.map((_, k) => openView(k === (L.mode === 'stack' ? 0 : L.segs.length === 3 ? 1 : 0)));
  if (st.auth === 'L01') return landing(L.segs.length);
  if (st.auth) return L.segs.map((_, k) => k === (L.mode === 'stack' ? L.segs.length - 1 : 0) ? auth() : `<div class="cover-art">${HILLS}<h1>Quarters</h1></div>`);
  if (viewOf() && ['normal', 'empty', 'offline'].includes(st.show)) {
    if (L.mode === 'cover' || L.mode === 'phone') return [`<div class="col">${topbar(L.mode === 'cover')}${O}${view('phone')}${L.mode === 'phone' ? dock() : ''}</div>${P}`];
    if (['short', 'medium', 'wide'].includes(L.mode)) return [`<div class="across">${rail(L.mode === 'wide', L.segs[0].h > 760)}<div class="col">${O}${view('wide')}</div></div>${P}`];
    const big = L.segs[0].w >= 700, A = view(big && viewOf() === 'cal' ? 'wide' : 'a'), B = view('b');
    if (L.mode === 'stack') { const bot = big ? `<div class="across deck">${rail(false)}<div class="col">${B}</div></div>` : `<div class="col deck">${B}${dock()}</div>`; const list = [`<div class="col">${big ? '' : topbar(false)}${O}${A}</div>`, bot + P]; return L.segs.length === 3 ? [list[0], `<div class="col">${body('home', 'side', soon())}</div>`, list[1]] : list; }
    const one = `<div class="across">${rail(L.segs[0].w > 760, L.segs[0].h > 760)}<div class="col">${O}${A}</div></div>`;
    return L.segs.length === 3 ? [one, `<div class="col">${B}</div>${P}`, `<div class="col">${body('home', 'side', (viewOf() === 'me' ? soon() : stats()) + todo())}</div>`] : [one, `<div class="col">${B}</div>${P}`];
  }
  if (L.mode === 'cover') {
    if (H) { const h = tree.hero; return [`<div class="mini">${O}<div class="mtop"><b>${NOW[db.moment].split(' ')[0]}<span> ${NOW[db.moment].split(' ')[1]}</span></b>${PEOPLE[st.role].bar.slice(1, 5).map(([k, l]) => `<button type="button" aria-label="${l}" data-a="${act(() => { go(k); draw(); })}">${k === 'me' ? face() : svg(ICON[k])}</button>`).join('')}</div><span>${esc(h.k)}</span><h2>${esc(h.t)}</h2><p>${esc(h.s)}</p><button type="button" class="btn main" data-a="${act(() => { follow(h.go); if (here().page !== 'home') here().from = 'home'; draw(); })}">${esc(h.cta)}</button></div>${P}`]; }
    return [`<div class="col">${topbar(true)}${O}${i ? detail(i) : listPane(i)}</div>${S}${P}`];
  }
  if (L.mode === 'phone') return [`<div class="col">${topbar(!H && i)}${O}${H ? home() : i ? detail(i, '', true) : listPane(i)}${dock()}</div>${S}${P}`];
  if (L.mode === 'short' || L.mode === 'medium' || L.mode === 'wide') return [`<div class="across">${rail(L.mode === 'wide', L.segs[0].h > 760)}<div class="col">${O}${H ? home(L.mode !== 'short') : `<div class="split">${listPane(i)}<div class="dwrap">${detail(i, '', L.mode === 'short')}${S}</div></div>`}</div></div>${P}`];
  if (L.mode === 'stack') return deckStack(L, i, S, P, O);
  const first = `<div class="across">${rail(L.segs[0].w > 760, L.segs[0].h > 760)}<div class="col">${O}${H ? body('home', 'home', hero() + timerBar() + soon() + (L.segs.length === 3 ? quickRow() : nextDays()), 1) : listPane(i)}</div></div>`;
  const second = H ? `<div class="col">${body('home', 'todo', st.role === 'prof' ? nextUp() + manage() + (L.segs.length === 3 ? '' : stats()) : L.segs.length === 3 ? manage() + nextUp() : manage() + nextUp() + stats() + quickRow())}</div>` : `<div class="col">${detail(i)}</div>`;
  return L.segs.length === 3 ? [first, second + S + P, `<div class="col">${body('home', 'side', stats() + (H ? nextDays() : todo()))}</div>`] : [first, second + S + P];
}
