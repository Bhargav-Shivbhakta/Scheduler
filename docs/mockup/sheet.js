// Reading a sheet the way people have it: Excel or CSV, any column order, a title above the header, the list type found by itself.
// ---- Excel: an .xlsx file is a zip with XML inside. It is read on this device and never kept.
async function unzip(buf) {
  const d = new DataView(buf), u8 = new Uint8Array(buf), txt = new TextDecoder(), out = {}; let e = buf.byteLength - 22; while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw 0;
  let p = d.getUint32(e + 16, true); const n = d.getUint16(e + 10, true);
  for (let i = 0; i < n; i++) {
    const m = d.getUint16(p + 10, true), cs = d.getUint32(p + 20, true), us = d.getUint32(p + 24, true), nl = d.getUint16(p + 28, true), xl = d.getUint16(p + 30, true), cl = d.getUint16(p + 32, true), at = d.getUint32(p + 42, true), name = txt.decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + xl + cl;
    if (!/^xl\/(sharedStrings|workbook|worksheets\/sheet\d+)\.xml$/.test(name)) continue; if (us > 5e7) throw 0;
    const s = at + 30 + d.getUint16(at + 26, true) + d.getUint16(at + 28, true), raw = u8.subarray(s, s + cs); out[name] = m ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : txt.decode(raw);
  }
  return out;
}
async function xlsxSheets(buf) {
  const z = await unzip(buf), xml = s => new DOMParser().parseFromString(s, 'application/xml'), all = (n, t) => [...n.getElementsByTagNameNS('*', t)], say = n => all(n, 't').filter(t => t.parentNode.localName !== 'rPh').map(t => t.textContent).join('');
  const ss = z['xl/sharedStrings.xml'] ? all(xml(z['xl/sharedStrings.xml']), 'si').map(say) : [], col = r => [...r.replace(/\d/g, '')].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
  return Object.keys(z).filter(k => /sheet\d+\.xml$/.test(k)).sort((a, b) => a.match(/\d+/)[0] - b.match(/\d+/)[0]).map(k => all(xml(z[k]), 'row').slice(0, 20000).map(r => { const o = []; all(r, 'c').forEach((c, i) => { const v = all(c, 'v')[0], t = c.getAttribute('t'), a = c.getAttribute('r'); o[a ? col(a) : i] = (t === 's' ? ss[+(v || {}).textContent] || '' : t === 'inlineStr' ? say(c) : v ? v.textContent : '').trim(); }); return Array.from(o, x => x || ''); }).filter(r => r.some(Boolean)));
}
// ---- which column is what
const SHEETS = [
  { k: 1, t: 'Classes and enrollment', need: ['course', 'st'], more: ['sec', 'prof', 'room'], ex: [['Course', 'Section', 'Professor', 'Room', 'Students'], ['CS 160', '1', 'Prof. Chen', 'Hall 120', '72'], ['CS 210', '1', 'Prof. Chen', 'Hall 101', '150']] },
  { k: 2, t: 'Professors', need: ['name', 'email'], more: [], ex: [['Name', 'Email'], ['Prof. Nair', 'nair@demo.edu']] },
  { k: 0, t: 'Student workers', need: ['name', 'email', 'end'], more: [], ex: [['Name', 'Email', 'End date'], ['Ria S.', 'ria.s@demo.edu', '2027-05-14']] },
  { k: 3, t: 'Workers\' class times', need: ['name', 'course', 'days', 'from', 'to'], more: [], ex: [['Name', 'Course', 'Days', 'From', 'To'], ['Bo T.', 'CS 480', 'Wed', '11:00', '12:15']] },
], listOfKind = k => SHEETS.find(q => q.k === k);
const HEAD = { course: /^(course|class|subject)( code| name)?$/i, cat: /^(cat|catalog|cat\.?|number|course (no|number|#))\b/i, sec: /^sect?(ion)?\b/i, prof: /^(prof|instructor|faculty|teacher)/i, room: /^(room|location|facility|building)/i, st: /(enrol|enrl|students|head ?count|^size$|^count$|^total$)/i, name: /^(name|worker|person|full name|professor|instructor)/i, email: /e-?mail/i, end: /^(end|until|access)/i, days: /^(days?|weekdays?|pattern)/i, from: /^(start|from)/i, to: /^(end|to)\b/i };
const NAMES = { course: 'Course', sec: 'Section', prof: 'Professor', room: 'Room', st: 'Students', name: 'Name', email: 'Email', end: 'End date', days: 'Days', from: 'From', to: 'To' };
function findHead(rows, want) {
  const order = [...(want != null ? [listOfKind(want)] : []), ...[3, 4, 1, 0, 2].map(listOfKind).filter(Boolean)];
  for (const q of order) for (let r = 0; r < Math.min(20, rows.length); r++) { const at = {}, h = rows[r]; for (const k of [...q.need, ...q.more, ...(q.need.includes('course') ? ['cat'] : [])]) { const i = h.findIndex((x, j) => HEAD[k].test(x.trim()) && !(k === 'st' && /cap|max|limit|wait|avail/i.test(x)) && !Object.values(at).includes(j)); if (i >= 0) at[k] = i; } if (q.need.every(k => at[k] != null)) return { q, r, at, h }; }
  return null;
}
const tidyCourse = (a, b) => { const m = /^([A-Za-z]{2,5})[\s-]*0*(\d{2,3}[A-Za-z]?)\b/.exec(`${a} ${b || ''}`.trim()); return m ? `${m[1].toUpperCase()} ${m[2].toUpperCase()}` : a; };
const tidyProf = x => { if (!x || /^(staff|tba|tbd|n\/a|-)$/i.test(x)) return ''; const last = x.includes(',') ? x.split(',')[0].trim() : x.replace(/^(prof|dr)\.?\s+/i, '').trim().split(' ').pop(), old = [...new Set([...db.sections.map(s => s.prof), 'Prof. Chen', 'Prof. Reed', 'Prof. Nair'])].find(p => p && p.split(' ').pop().toLowerCase() === last.toLowerCase()); return old || (x.includes(',') ? `Prof. ${last}` : x); };
function takeSheets(sheets, name, want) {
  sheets = sheets.filter(r => r.length); if (!sheets.length) return 'That sheet is empty.';
  const flat0 = sheets.map(r => r.slice(0, 5000).map(x => x.join(' ')).join('\n')).join('\n'), bad = sheets.flatMap(r => r.slice(0, 20).flat()).find(x => x.length < 40 && BANNED.test(x));
  if (bad) return `We didn't read it. The column "${bad}" is something we never store. Delete that column and upload it again.`; if (hasStudents(flat0)) return 'We didn\'t read it. It holds student IDs or a list of student emails. We only need the number of students in each class.';
  let hit = null, rows = null; for (const r of sheets) { hit = findHead(r, want); if (hit) { rows = r; break; } }
  if (!hit) return 'We couldn\'t find the columns. The sheet needs at least a Course and a Students column.';
  const { q, at, h } = hit, cols = [...q.need, ...q.more], seen = {}, body = rows.slice(hit.r + 1).map(r => { const o = {}; cols.forEach(k => { o[k] = at[k] == null ? '' : (r[at[k]] || '').trim(); }); if (o.course != null) o.course = tidyCourse(o.course, at.cat == null ? '' : r[at.cat]);
    if (q.k === 1) { o.prof = tidyProf(o.prof); o.st = o.st.replace(/[,\s]/g, '').replace(/\.0+$/, ''); seen[o.course] = (seen[o.course] || 0) + 1; o.sec = at.sec == null ? String(seen[o.course]) : o.sec.replace(/^0+(?=\d)/, '').replace(/\.0+$/, ''); } return o; }).filter(o => q.need.every(k => o[k] !== '') && !/^(total|sum)/i.test(o[q.need[0]]));
  if (!body.length) return 'We found the columns, but no rows under them.';
  const m = importText(q.k, [cols.map(k => NAMES[k]), ...body.map(o => cols.map(k => o[k]))].map(r => r.map(cell).join(',')).join('\n')); if (db.imp) { db.imp.file = name; db.imp.kindT = q.t; db.imp.cols = cols.filter(k => at[k] != null).map(k => [NAMES[k], k === 'course' && at.cat != null ? `${h[at.course]} and ${h[at.cat]}` : h[at[k]]]); }
  return m;
}
async function readSheet(f) {
  const done = m => { if (db.imp) { delete st.f.rm; draw(); goItem('setup', 'Classes', 'Check before you apply'); } toast(m); draw(); };
  if (f.size > 5e6) return done('That file is bigger than 5 MB. Keep only the sheet with your classes.'); db.imp = null;
  try { const buf = await f.arrayBuffer(), z = new Uint8Array(buf.slice(0, 2)); if (z[0] === 0x50 && z[1] === 0x4b) return done(takeSheets(await xlsxSheets(buf), f.name)); if (z[0] === 0xd0) return done('That\'s the old Excel format. In Excel, choose Save As and pick .xlsx.'); if (!/\.(csv|txt|tsv)$/i.test(f.name)) return done('Use an Excel (.xlsx) or CSV file.'); done(takeSheets([csvRows(new TextDecoder().decode(buf))], f.name)); } catch { done('We couldn\'t open this file. Save it again as .xlsx or CSV.'); }
}
const pasted = () => { const t = v('pst') || ''; if (t.trim().length < 5) return { keep: 'Paste your cells first, with the column names on top.', at: 'pst' }; db.imp = null; const m = takeSheets([csvRows(t)], 'Pasted cells'); if (!db.imp) return { keep: m, at: 'pst' }; delete st.f.pst; setTimeout(() => { goItem('setup', 'Classes', 'Check before you apply'); draw(); }, 0); return m; };
function uploadItem() {
  const k = st.f.im ?? 1, q = listOfKind(k); return { ...it('D03', 'Upload your lists', 'Enrollment, professors or workers', 'Excel or CSV', 'blue', { k: 'FILE', t: 'Choose your sheet', hint: 'Excel (.xlsx) or CSV. On a computer you can also drop it here. We find the right list and columns, and you check everything before it counts.', accept: '.xlsx,.csv,.txt,.tsv,.xls', run: readSheet },
    html(() => `<section class="blk"><h3>What should be in the sheet?</h3><div class="crs lk" role="group" aria-label="Kind of list">${SHEETS.map(z => `<button type="button" aria-pressed="${z.k === k}" data-a="${act(() => { st.f.im = z.k; draw(); })}">${esc(z.t)}</button>`).join('')}</div><div class="xlt" tabindex="0" role="region" aria-label="Example sheet"><table><thead><tr>${q.ex[0].map(c => `<th>${c}</th>`).join('')}</tr></thead><tbody>${q.ex.slice(1).map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div><p class="cap">${k === 1 ? 'Course and Students are enough. The other columns are optional, in any order.' : 'All of these columns, in any order.'}</p></section>`),
    N('info', 'Leave out student names, IDs and grades. We only need how many students each class has.'), I(['pst', 'No file? Copy the cells in Excel or Google Sheets and paste them here', 'long', '']), A(['Read what I pasted', 'ghost', pasted], ['Try an example', 'ghost', () => { db.imp = null; const m = takeSheets([csvRows(EXAMPLE[k])], 'Our example', k); setTimeout(() => { goItem('setup', 'Classes', 'Check before you apply'); draw(); }, 0); return m; }], ['Download the example', 'ghost', () => file('example.csv', csvRows(EXAMPLE[k]))])), ic: 'records' };
}
// ---- amounts you can click and type
const typing = k => st.f['n_' + k] != null, numIn = (k, x, set, name, pre = '', post = '') => `<span class="nin">${x === '' && !typing(k) ? '' : pre}<input id="f-n_${k}" data-f="n_${k}" data-num="${act(t => { const n = +String(t).replace(/[^\d.]/g, ''); set(String(t).trim() === '' ? null : n); draw(); })}" inputmode="numeric" autocomplete="off" aria-label="${esc(name)}" placeholder="${x === '' ? 'No limit' : ''}" style="width:${Math.max(2, typing(k) ? String(st.f['n_' + k]).length : x === '' ? 7 : (+x).toLocaleString('en-US').length) + .6}ch" value="${esc(typing(k) ? st.f['n_' + k] : x === '' ? '' : (+x).toLocaleString('en-US'))}">${post}</span>`;
document.addEventListener('focusin', e => { if (e.target.dataset.num != null && !typing(e.target.id.slice(4))) setTimeout(() => { try { e.target.select(); } catch { } }, 0); });
document.addEventListener('focusout', e => { if (e.target.dataset.num == null) return; const k = e.target.id.slice(4); setTimeout(() => { if (document.activeElement && document.activeElement.id === 'f-n_' + k) return; delete st.f['n_' + k]; const i = document.getElementById('f-n_' + k), n = +String((i || {}).value || '').replace(/[^\d.]/g, ''); if (i && i.value.trim()) i.value = n.toLocaleString('en-US'); }, 0); });
document.addEventListener('dragover', e => { const f = e.target.closest && e.target.closest('.filer'); if (f) { e.preventDefault(); f.classList.add('on'); } });
document.addEventListener('dragleave', e => { const f = e.target.closest && e.target.closest('.filer'); if (f) f.classList.remove('on'); });
document.addEventListener('drop', e => { const f = e.target.closest && e.target.closest('.filer'), i = f && f.querySelector('[data-file]'); if (!i) return; e.preventDefault(); f.classList.remove('on'); const all = [...e.dataTransfer.files], x = all[0]; if (x) acts[+i.dataset.file](x, all); });
// ---- limits for each course, typed straight into the list
function limItem() {
  const d = st.f.ld || {}, cs = [...new Set([...db.lim.map(l => l[0]), ...coursesOf()])].sort(), now = c => (db.lim.find(l => l[0] === c) || [])[1] ?? '', used = c => (db.lim.find(l => l[0] === c) || [0, 0, 0])[2], val = c => c in d ? d[c] ?? '' : now(c), ch = cs.filter(c => c in d && (d[c] ?? '') !== now(c)), sum = cs.reduce((a, c) => a + (+val(c) || 0), 0);
  const save = () => { for (const c of ch) { const n = d[c]; if (n && n < used(c)) return { keep: `${c} has already used ${usd(used(c))}. Choose at least that.`, at: 'n_l' + c.replace(' ', '') }; if (n > TOT()) return { keep: `${c} can't get more than the whole budget, ${usd(TOT())}.`, at: 'n_l' + c.replace(' ', '') }; } ch.forEach(c => { const l = db.lim.find(q => q[0] === c), n = d[c]; if (!n) db.lim = db.lim.filter(q => q !== l); else if (l) l[1] = n; else db.lim.push([c, n, 0]); }); delete st.f.ld; return 'Saved. The new limits count now.'; };
  return { ...it('F04', 'By course', 'Click an amount to change it', `${db.lim.length} set`, 'plain', html(() => `<section class="blk"><h3>Limit for each course</h3><div class="ppl lim ed">${cs.map(c => { const n = +val(c) || 0, u = used(c), k = 'l' + c.replace(' ', ''); return `<div><i class="day ${tint(c)}"><b>${c.split(' ')[1]}</b></i><span><span class="lh"><b>${c}</b>${numIn(k, val(c), x => { const o = { ...(st.f.ld || {}), [c]: x || null }; if ((o[c] ?? '') === now(c)) delete o[c]; st.f.ld = o; }, `Limit for ${c} in dollars`, '$')}</span><span class="wkr" aria-hidden="true"><i class="${n && u > n ? 'o' : 'u'}" style="width:${n ? Math.min(100, u / n * 100) : 0}%"></i></span><span>${n ? n < u ? `${usd(u)} is already used` : `${usd(u)} used, ${usd(n - u)} left` : 'No limit'}</span></span></div>`; }).join('')}</div></section>`), N('info', `Together ${usd(sum)} of ${usd(TOT())}. Leave a field empty for no limit. Professors see hours, not amounts.`),
    A([ch.length ? `Save ${ch.length} ${ch.length === 1 ? 'change' : 'changes'}` : 'Click an amount to change it', ch.length ? 'main' : 'ghost', ch.length ? save : () => ({ keep: 'Click an amount above and type the new one.' })], ...(ch.length ? [['Undo changes', 'ghost', () => { delete st.f.ld; Object.keys(st.f).filter(k => k.startsWith('n_l')).forEach(k => delete st.f[k]); return { fill: 1 }; }]] : []))), ic: 'courses' in ICON ? 'courses' : 'records' };
}
// ---- in place
{ const f = PEOPLE.coord.f; PEOPLE.coord.f = () => { const t = f(), S = t.pages.setup.tabs.find(q => q[0] === 'Semester')[1], k = S.findIndex(i => i.id === 'D03'), c = S.find(i => i.id === 'D04' && db.imp), B = t.pages.money.tabs.find(q => q[0] === 'Budget')[1], l = B.findIndex(i => i.title === 'By course'); if (k >= 0) S[k] = uploadItem(); if (l >= 0) B[l] = limItem();
  if (c && db.imp.cols) { c.sub = `${db.imp.file}, ${db.imp.n} rows`; c.b.unshift(F(['We read it as', db.imp.kindT], ...db.imp.cols.filter(q => q[0].toLowerCase() !== q[1].toLowerCase()).map(q => [q[0], `from "${q[1]}"`]))); }
  return t; }; }
