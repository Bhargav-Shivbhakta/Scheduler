// Add anything: a syllabus, a schedule, an Excel sheet, a photo. Files are read on this device by what is inside them, not by their name. We keep the lines with dates, never the file.
const HAS_WORK = new RegExp(KIND_RE.source, 'i'), pics = {};                    // photos stay in memory, only so you can compare
const NEVER = /^\s*(red\s?id|student\s?(id|names?|emails?)|(first|last|given|family) name|gpa|birth.*|dob|ssn|visa.*|immigration.*|citizen.*)\b/i;
const MIN = q => clk(q), hhm = q => `${String(Math.floor(q / 60)).padStart(2, '0')}:${String(q % 60).padStart(2, '0')}`;
// ---- a table becomes sentences the reader understands
const xlDay = q => { const n = +q; return /^\d{5}(\.\d+)?$/.test(q) && n > 44000 && n < 48000 ? new Date(Date.UTC(1899, 11, 30) + Math.floor(n) * 864e5).toISOString().slice(0, 10) : ''; }, xlTime = q => /^0?\.\d+$/.test(q) ? MIN(Math.round(+q * 1440)) : /^\d{1,2}:\d\d(:\d\d)?$/.test(q) ? MIN(+q.split(':')[0] * 60 + +q.split(':')[1]) : q;
const dayText = q => { const x = xlDay(q); return x ? `${label(x)}, ${x.slice(0, 4)}` : q; };
let asRows = null;                                                              // the department's lists keep the cells: see dept.js
function tableText(rows) {
  if (asRows) { (asRows.raw = asRows.raw || []).push(rows); asRows.t.push(rows.map(r => Array.from(r, x => dayText(String(x ?? '').replace(/\s+/g, ' ').trim())))); return ''; }
  rows = rows.map(r => r.map(x => String(x ?? '').replace(/\s+/g, ' ').trim())).filter(r => r.some(Boolean)); if (!rows.length) return '';
  const h = rows.findIndex(r => r.filter(Boolean).length > 1 && r.every(x => x.length < 40 && !datesIn(x).length && !xlDay(x))), H = h < 0 ? [] : rows[h], body = rows.slice(h + 1), out = h > 0 ? rows.slice(0, h).map(r => r.filter(Boolean).join(' ')) : [];
  if (H.some(x => NEVER.test(x))) throw new Error(`We didn't read it. The column "${H.find(x => NEVER.test(x))}" is something we never store. Take that column out and add it again.`);
  const at = re => H.findIndex(x => re.test(x)), dy = at(/^(days?|weekdays?|pattern|meets)\b/i), fr = at(/^(start|from|begin)/i), to = at(/^(end|to|until)\b/i), rm = at(/^(room|location|place|building)/i), tm = at(/^(times?|hours)\b/i);
  if (dy >= 0 && (fr >= 0 && to >= 0 || tm >= 0) && !body.some(r => r.some(x => HAS_WORK.test(x)))) return body.map(r => `${r[dy]} ${tm >= 0 && fr < 0 ? r[tm] : `${xlTime(r[fr])} to ${xlTime(r[to])}`}${rm >= 0 && r[rm] ? `, ${r[rm]}` : ''}`).join('\n');
  const dcol = r => { const l = r.map((x, i) => [i, dayText(x)]).filter(([, x]) => datesIn(x).length && !HAS_WORK.test(x)); return l.find(([i]) => /due|deadline|hand/i.test(H[i] || '')) || l[0]; };
  body.forEach(r => { const d = dcol(r), work = r.map((x, i) => [i, dayText(x)]).filter(([i, x]) => HAS_WORK.test(x) && !/%/.test(x) && (!d || i !== d[0])); if (!work.length || !d) return out.push(r.map(dayText).filter(Boolean).join(' | '));
    const rowDay = !/due|deadline|hand|exam|quiz/i.test(H[d[0]] || '') && !/item|assignment|name|title|task|work|what/i.test(H[work[0][0]] || '');
    work.forEach(([, x]) => out.push(datesIn(x).length ? x : rowDay && !/quiz|exam|mid-?term|test/i.test(x) ? `${d[1]} | ${x}` : `${x} due ${d[1]}`)); });
  return out.join('\n');
}
// ---- zip based files: Excel, Word, PowerPoint, OpenDocument
async function unzipAll(buf, want) {
  const d = new DataView(buf), u8 = new Uint8Array(buf), txt = new TextDecoder(), out = {}; let e = buf.byteLength - 22; while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('This file is damaged. Save it again and try once more.');
  let p = d.getUint32(e + 16, true), n = d.getUint16(e + 10, true); const names = [];
  for (let i = 0; i < n; i++) { const m = d.getUint16(p + 10, true), cs = d.getUint32(p + 20, true), us = d.getUint32(p + 24, true), nl = d.getUint16(p + 28, true), at = d.getUint32(p + 42, true), name = txt.decode(u8.subarray(p + 46, p + 46 + nl)); p += 46 + nl + d.getUint16(p + 30, true) + d.getUint16(p + 32, true); names.push(name);
    if (!want.test(name) || us > 5e7) continue; const s = at + 30 + d.getUint16(at + 26, true) + d.getUint16(at + 28, true), raw = u8.subarray(s, s + cs); out[name] = m ? await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : txt.decode(raw); }
  return { names, out };
}
const xmlOf = s => new DOMParser().parseFromString(s, 'application/xml'), tagsOf = (n, t) => [...n.getElementsByTagNameNS('*', t)];
const htmlText = doc => { doc.querySelectorAll('script,style,head').forEach(x => x.remove()); const out = []; doc.querySelectorAll('table').forEach(t => { const x = tableText([...t.rows].map(r => [...r.cells].map(c => c.textContent))); t.replaceWith(Object.assign(doc.createElement('pre'), { textContent: '\n' + x + '\n' })); }); doc.querySelectorAll('br').forEach(b => b.replaceWith('\n')); doc.querySelectorAll('p,li,h1,h2,h3,h4,h5,h6,div,pre').forEach(b => b.append('\n')); out.push(doc.body ? doc.body.textContent : ''); return out.join('\n'); };
async function zipText(buf) {
  const { names, out } = await unzipAll(buf, /^(ppt\/slides\/slide\d+|content)\.xml$/), has = re => names.some(n => re.test(n));
  if (has(/^xl\/workbook\.bin$/)) return sheetText(buf);
  if (has(/^xl\//)) return (await xlsxSheets(buf)).map(tableText).join('\n');
  if (has(/^word\//)) { if (!window.mammoth) await load('lib/word.js'); return htmlText(new DOMParser().parseFromString((await mammoth.convertToHtml({ arrayBuffer: buf })).value, 'text/html')); }
  if (has(/^ppt\//)) return Object.keys(out).sort((a, b) => a.match(/\d+/)[0] - b.match(/\d+/)[0]).map(k => tagsOf(xmlOf(out[k]), 'p').map(p => tagsOf(p, 't').map(t => t.textContent).join('')).join('\n')).join('\n\f');
  if (out['content.xml']) { const x = xmlOf(out['content.xml']), tabs = tagsOf(x, 'table').map(t => tableText(tagsOf(t, 'table-row').map(r => tagsOf(r, 'table-cell').map(c => c.textContent)))), loose = tagsOf(x, 'p').filter(p => !(q => { while (q && q.localName !== 'table-cell') q = q.parentElement; return q; })(p)).map(p => p.textContent); return [...loose, ...tabs].join('\n'); }
  throw new Error('We can\'t open this kind of file. Save it as a PDF, or take a photo of it.');
}
// ---- older Office files, and Apple's Numbers and Pages
const oldLib = async () => { if (!window.XLSX) await load('lib/oldsheet.js'); };
async function sheetText(buf) { await oldLib(); const b = XLSX.read(new Uint8Array(buf), { cellDates: true }); return b.SheetNames.map(n => XLSX.utils.sheet_to_json(b.Sheets[n], { header: 1, raw: true, defval: '' }).map(r => r.map(x => x instanceof Date ? (d => d.getUTCFullYear() < 1950 ? MIN(Math.round((x - new Date(x.getFullYear(), x.getMonth(), x.getDate())) / 6e4)) : `${label(d.toISOString().slice(0, 10))}, ${d.getUTCFullYear()}`)(new Date(x.getTime() - x.getTimezoneOffset() * 6e4 + 3e4)) : x))).map(tableText).join('\n'); }
function docText(cfb) {
  const g = n => { const e = XLSX.CFB.find(cfb, n); return e && Uint8Array.from(e.content); }, w = g('/WordDocument'), v = new DataView(w.buffer); if (v.getUint16(10, true) & 256) throw new Error('This file has a password. Save a copy without it.');
  const tb = g(v.getUint16(10, true) & 512 ? '/1Table' : '/0Table'), q = new DataView(tb.buffer), left = v.getUint32(0x4c, true); let p = v.getUint32(0x1a2, true), out = ''; while (tb[p] === 1) p += 3 + q.getUint16(p + 1, true); const n = (q.getUint32(p + 1, true) - 4) / 12, a = p + 5;
  for (let i = 0; i < n; i++) { const len = q.getUint32(a + i * 4 + 4, true) - q.getUint32(a + i * 4, true), fc = q.getUint32(a + (n + 1) * 4 + i * 8 + 2, true), one = fc & 0x40000000, at = one ? (fc & 0x3fffffff) / 2 : fc; out += new TextDecoder(one ? 'windows-1252' : 'utf-16le').decode(w.subarray(at, at + len * (one ? 1 : 2))); }
  out = out.slice(0, left).replace(/\x13[^\x14\x15]*\x14?|\x15/g, ''); const res = []; let rows = []; const end = () => { if (rows.length) res.push(tableText(rows)); rows = []; };
  out.split(/\x07\x07/).forEach((c, i, l) => { if (i === l.length - 1) { end(); return res.push(c); } const k = c.split('\x07'), pre = k[0].split('\r'); if (pre.length > 1 && /\S/.test(pre.slice(0, -1).join(''))) { end(); res.push(pre.slice(0, -1).join('\n')); } k[0] = pre.pop(); rows.push(k); }); return res.join('\n').replace(/[\r\x0b\x0c]/g, '\n').replace(/[\0-\x08\x0e-\x1f]/g, '');
}
function pptText(cfb) { const u = Uint8Array.from(XLSX.CFB.find(cfb, '/PowerPoint Document').content), v = new DataView(u.buffer), out = [], walk = (p, e) => { while (p + 8 <= e) { const h = v.getUint16(p, true), t = v.getUint16(p + 2, true), n = v.getUint32(p + 4, true), a = p + 8; if ((h & 15) === 15) walk(a, Math.min(e, a + n)); else if (t === 0xfa0 || t === 0xfa8) out.push(new TextDecoder(t === 0xfa0 ? 'utf-16le' : 'windows-1252').decode(u.subarray(a, a + n))); p = a + n; } }; walk(0, u.length); return out.join('\n').replace(/[\r\x0b]/g, '\n'); }
async function oldText(buf) { await oldLib(); const c = XLSX.CFB.read(new Uint8Array(buf), { type: 'array' }), has = n => !!XLSX.CFB.find(c, n); if (has('/EncryptedPackage')) throw new Error('This file has a password. Save a copy without it.'); if (has('/WordDocument')) return docText(c); if (has('/PowerPoint Document')) return pptText(c); if (has('/Workbook') || has('/Book')) return sheetText(buf); throw new Error('We can\'t open this kind of file. Save it as a PDF, or take a photo of it.'); }
async function appleText(buf, name, say) { if (/numbers$/i.test(name)) return { text: await sheetText(buf) }; await oldLib(); const z = XLSX.CFB.read(new Uint8Array(buf), { type: 'array' }), k = z.FullPaths.findIndex(x => /preview\.jpg$/i.test(x)); if (k < 0) throw new Error('We can\'t open this Pages file. Save it as a PDF, or take a photo of it.'); return { ...await picText(new File([Uint8Array.from(z.FileIndex[k].content)], 'preview.jpg', { type: 'image/jpeg' }), say), how: 'scan' }; }
// ---- photos and scans: the words are read here, on this device
let ocrOn = null;
async function readPic(src, tell1) {
  if (!ocrOn) ocrOn = (async () => { await load('lib/ocr.js'); if (!window.OCR_ENG) await load('lib/ocr-eng.js'); const raw = Uint8Array.from(atob(OCR_ENG), c => c.charCodeAt(0)), u = p => new URL(p, document.baseURI).href;
    return Tesseract.createWorker([{ code: 'eng', data: raw }], 1, { workerPath: u('lib/ocr-worker.js'), corePath: u('lib/ocr-core.js'), workerBlobURL: false, cacheMethod: 'none', gzip: true, logger: m => { if (m.status === 'recognizing text' && ocrOn.say) ocrOn.say(m.progress); }, errorHandler: () => { } }); })();
  let w; try { w = await Promise.race([ocrOn, new Promise((_, no) => setTimeout(() => no(new Error('slow')), 45000))]); } catch { ocrOn = null; throw new Error('The photo reader didn\'t start here. Paste the text below, or add a PDF.'); }
  ocrOn.say = tell1; const big = Math.max(src.width, src.height), k = big > 2400 ? 2400 / big : big < 1500 ? Math.min(2.5, 1800 / big) : 1, c = document.createElement('canvas'); c.width = Math.round(src.width * k); c.height = Math.round(src.height * k); const g = c.getContext('2d'); g.filter = 'grayscale(1) contrast(1.25)'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(src, 0, 0, c.width, c.height);
  const c2 = asRows ? cleanTable(c) : c; await w.setParameters({ tessedit_pageseg_mode: asRows ? '6' : '3', preserve_interword_spaces: '0' }); const r = (await w.recognize(c2, asRows ? {} : { rotateAuto: true })).data, W = '(homework|quiz|assignment|lab|project|exam|midterm|week|test)';
  if (asRows) asRows.w.push((r.lines || []).flatMap((l, i) => l.words.map(q => ({ t: q.text, c: q.confidence, x: q.bbox.x0, x2: q.bbox.x1, y: i * 1000, h: Math.max(8, l.bbox.y1 - l.bbox.y0) * .8 }))));
  return { text: r.text.replace(new RegExp(`\\b${W}\\s+[lI|]\\b`, 'gi'), '$1 1').replace(new RegExp(`\\b${W}\\s+[oO]\\b`, 'gi'), '$1 0').replace(/\b([A-Z][a-z]{2})\s+([lI])(\d)\b/g, '$1 1$3').replace(/\b([A-Z][a-z]{2})\s+[oO](\d)\b/g, '$1 $2'), sure: r.confidence };
}
const smallPic = (src, n = 1100) => { const k = Math.min(1, n / Math.max(src.width, src.height)), c = document.createElement('canvas'); c.width = Math.round(src.width * k); c.height = Math.round(src.height * k); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .8); };
async function picText(f, say) {
  const open = x => createImageBitmap(x, { imageOrientation: 'from-image' }), hei = /^....ftyp(heic|heix|mif1|msf1)/.test(String.fromCharCode(...new Uint8Array(await f.slice(0, 12).arrayBuffer())));
  let b; try { b = await open(f).catch(async e => { if (!hei) throw e; if (!window.heic2any) await load('lib/heic.js'); const j = await heic2any({ blob: f, toType: 'image/jpeg', quality: .92 }); return open(Array.isArray(j) ? j[0] : j); }); } catch { throw new Error(hei ? 'We couldn\'t open this iPhone photo here. Take a screenshot of it and add that.' : 'We couldn\'t open this picture. Take a screenshot of it and add that.'); }
  const r = await readPic(b, say); return { text: r.text, pic: smallPic(b), sure: r.sure, how: 'photo' };
}
async function pdfText(f, say) {
  if (asRows) { if (!window.pdfjsLib) { await load('lib/pdf.js'); await load('lib/pdf-worker.js'); } const d = await pdfjsLib.getDocument({ data: new Uint8Array(await f.arrayBuffer()), isEvalSupported: false }).promise; for (let i = 1; i <= Math.min(d.numPages, 60); i++) { const l = (await (await d.getPage(i)).getTextContent()).items.filter(q => q.str.trim()); if (l.length) asRows.w.push(l.map(q => ({ t: q.str.trim(), x: q.transform[4], x2: q.transform[4] + q.width, y: -q.transform[5], h: Math.abs(q.transform[3]) || 10 }))); } }
  try { return { text: await textOf(new File([f], 'x.pdf')) }; } catch (e) { if (!/picture/.test(e.message)) throw e; }
  const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await f.arrayBuffer()), isEvalSupported: false }).promise, n = Math.min(doc.numPages, 8), out = []; let pic = '', sure = 100;
  for (let i = 1; i <= n; i++) { const p = await doc.getPage(i), v0 = p.getViewport({ scale: 1 }), vp = p.getViewport({ scale: Math.min(4, 2000 / Math.max(v0.width, v0.height)) }), c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; await p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; if (i === 1) pic = smallPic(c); const r = await readPic(c, q => say((i - 1 + q) / n)); out.push(r.text); sure = Math.min(sure, r.sure); }
  return { text: out.join('\n\f'), pic, sure, how: 'scan', cut: doc.numPages > n ? doc.numPages : 0 };
}
const icsText = t => t.replace(/\r?\n[ \t]/g, '').split('BEGIN:VEVENT').slice(1).map(e => { const g = k => (new RegExp(`^${k}[^:\\n]*:(.*)$`, 'm').exec(e) || [])[1] || '', d = g('DTSTART').trim(), s = g('SUMMARY').trim().replace(/\\([,;])/g, '$1'); return /^\d{8}/.test(d) ? `${s} on ${label(`${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`)}, ${d.slice(0, 4)}` : s; }).join('\n');
const rtfText = t => t.replace(/\{\\(?:fonttbl|colortbl|stylesheet|info|\*)[^{}]*(?:\{[^{}]*\}[^{}]*)*\}/g, '').replace(/\\par[d]?\b ?|\\line\b ?|\\row\b ?/g, '\n').replace(/\\(?:cell|tab)\b ?/g, ' | ').replace(/\\'([0-9a-f]{2})/gi, (_, x) => String.fromCharCode(parseInt(x, 16))).replace(/\\[a-z]+-?\d* ?/gi, '').replace(/[{}]/g, '');
async function anyText(f, say = () => { }) {
  if (!f.size) throw new Error('This file is empty.'); if (f.size > 2.5e7) throw new Error('This file is bigger than 25 MB. Take a photo of the page with the dates.');
  const z = new Uint8Array(await f.slice(0, 16).arrayBuffer()), sig = String.fromCharCode(...z);
  if (sig.startsWith('%PDF')) return pdfText(f, say);
  if (/^\x89PNG|^\xff\xd8\xff|^GIF8|^RIFF....WEBP|^BM|^....ftyp(heic|heix|mif1|avif)|^II\*|^MM\0/.test(sig) || f.type.startsWith('image/') && !/svg/.test(f.type)) return picText(f, say);
  if (sig.startsWith('PK') && /\.(numbers|pages|key)$/i.test(f.name)) return appleText(await f.arrayBuffer(), f.name, say);
  if (sig.startsWith('PK')) return { text: await zipText(await f.arrayBuffer()) };
  if (sig.startsWith('\xd0\xcf\x11\xe0')) return { text: await oldText(await f.arrayBuffer()) };
  const buf = await f.arrayBuffer(), u = new Uint8Array(buf), t = z[0] === 0xff && z[1] === 0xfe ? new TextDecoder('utf-16le').decode(buf) : new TextDecoder().decode(buf), odd = (t.slice(0, 4000).match(/[\0-\x08\x0e-\x1f\ufffd]/g) || []).length; if (odd > 20) throw new Error('There is no text in this kind of file. Add a PDF, a photo or a sheet with the dates.');
  if (sig.startsWith('{\\rtf')) return { text: rtfText(t) }; if (/BEGIN:VCALENDAR/.test(t)) return { text: icsText(t) }; if (/<(html|table|body|div|p)[\s>]/i.test(t.slice(0, 5000))) return { text: htmlText(new DOMParser().parseFromString(t, 'text/html')) };
  if (/\.(csv|tsv)$/i.test(f.name) || /^[^\n]*[,\t][^\n]*\n[^\n]*[,\t]/.test(t) && !/[.;:]\s/.test(t.split('\n')[0])) return { text: tableText(csvRows(t)) }; return { text: t };
}
// ---- when the class meets
const DAYN = { m: 1, t: 2, w: 3, r: 4, f: 5 };
function meetIn(text) {
  for (const l of text.split('\n')) { if (/office|tutor|exam|midterm|quiz|final|help hours/i.test(l)) continue; const m = /(\d{1,2})(?::(\d\d))?\s*([ap])?\.?m?\.?\s*(?:-|–|—|to|until)\s*(\d{1,2})(?::(\d\d))?\s*([ap])\.?m\b/i.exec(l); if (!m) continue; const pre = l.slice(0, m.index); let days = [...new Set([...pre.matchAll(/\b(mon|tue|wed|thu|fri)[a-z]*\b/gi)].map(x => ['mon', 'tue', 'wed', 'thu', 'fri'].indexOf(x[1].toLowerCase()) + 1))];
    if (!days.length) { const c = /\b(MWF|MW|WF|MF|TTh|TuTh|TR)\b/.exec(pre); if (c) days = c[1].replace(/Tu?Th|TR/, 'tr').toLowerCase().split('').map(x => DAYN[x]); } if (!days.length || datesIn(l).length) continue;
    const p2 = m[6].toLowerCase(), h = (a, b, p) => (+a % 12 + (p === 'p' ? 12 : 0)) * 60 + +(b || 0), b = h(m[4], m[5], p2); let a = h(m[1], m[2], (m[3] || p2).toLowerCase()); if (!m[3] && a > b) a = h(m[1], m[2], 'a'); if (!(b > a && b - a <= 300 && a >= 420)) continue; const r = /\b((?:hall|room|lab|building|bldg)\s*[\w-]*\d+\w*)\b/i.exec(l.slice(m.index + m[0].length)); return { days: days.sort(), a, b, room: r ? r[1] : '' }; }
  return null;
}
const meetSay = q => `${q.days.map(d => DAY[d]).join(', ')}, ${MIN(q.a)} to ${MIN(q.b)}${q.room ? `, ${q.room}` : ''}`;
// ---- everything added together, once
const filesOf = c => db.courses[c].files || [];
function takeAll(c, list) {                         // list: [{ name, text, how, pic, sure, err }]
  const good = [], log = []; list.forEach(x => { if (x.err) return log.push({ name: x.name, err: x.err }); if (hasStudents(x.text)) return log.push({ name: x.name, err: 'It holds student IDs or a list of students. We never store those, so we didn\'t read it.' }); const n = parseSyllabus(x.text).length, m = meetIn(x.text); if (!n && !m) return log.push({ name: x.name, err: x.sure != null && x.sure < 60 ? 'The photo is hard to read. Hold the phone straight above the page, in good light.' : 'We found no dates, homework or exams in it.' }); good.push({ ...x, n, m }); log.push({ name: x.name, n, m: !!m, how: x.how, hard: x.sure != null && x.sure < 72, cut: x.cut }); });
  const o = db.courses[c]; if (good.length) {
    const wait = db.items.filter(i => i.c === c && !i.ok), items = good.filter(x => x.n), m = good.map(x => x.m).find(Boolean);
    if (items.length) { receive(c, items.map(x => x.text).join('\n\f'), items.length === 1 ? items[0].name : `${items.length} files`); const now = db.items.filter(i => i.c === c && !i.ok);
      now.forEach(i => { i.file = (items.find(x => x.text.includes((/: "(.*?)(\.\.\.)?"$/.exec(i.src) || [])[1] || '\0')) || items[0]).name; const x = items.find(q => q.name === i.file); if (x && x.how) i.src = i.src.replace(/^Page \d+ of the syllabus/, x.how === 'photo' ? 'Your photo' : 'Your scan'); else i.src = i.src.replace(/^Page \d+ of the syllabus/, i.file); });
      wait.forEach(w => { const x = now.find(i => i.t === w.t); if (!x) return db.items.push(w); if (w.when === 'date' && x.when === 'date' && w.due !== x.due) Object.assign(x, { when: 'unsure', due: '', alts: [w.due, x.due], why: `${w.file || 'The first file'} says ${label(w.due)}, and ${x.file} says ${label(x.due)}.` }); else if (w.when === 'date' && x.when !== 'date') Object.assign(x, { when: w.when, due: w.due, alts: w.alts, why: w.why, src: w.src, file: w.file }); }); }
    if (m && !(o.meet && o.meet.ok && meetSay(o.meet) === meetSay(m))) o.meetNew = m;
    good.forEach(x => { o.files = [...filesOf(c).filter(q => q.name !== x.name), { name: x.name, at: 'Today', n: x.n, m: !!x.m }]; if (x.pic) (pics[c] = pics[c] || {})[x.name] = x.pic; }); }
  st.f['uplog' + c] = log; return log;
}
const uplog = c => st.f['uplog' + c] || [];
function addFiles(c, files) {
  files = [...files].slice(0, 10); if (!files.length) return; const w = st.wait = { k: 'read', at: Date.now(), name: files.length > 1 ? `${files.length} files` : files[0].name }; st.toast = ''; draw(); const list = [];
  (async () => { for (const [i, f] of files.entries()) { const say = p => { if (st.wait === w) { w.p = Math.round((i + p) / files.length * 100); const e = document.querySelector('[data-rp]'); if (e) e.textContent = `${w.p}% read`; } }; say(0); try { list.push({ name: f.name, ...await anyText(f, say) }); } catch (e) { list.push({ name: f.name, err: /load/.test(e.message) ? 'The reader didn\'t load. Paste the text instead.' : /password/i.test(`${e.message}${e.name}`) ? 'This PDF has a password. Save a copy without it.' : e.message && e.message.length < 170 && !/undefined|null|not a|cannot/i.test(e.message) ? e.message : 'We couldn\'t read this file. Paste the text, or take a photo of it.' }); } }
    const before = structuredClone(db), log = takeAll(c, list); if (st.wait === w) st.wait = null; const n = log.reduce((s, x) => s + (x.n || 0), 0), bad = log.filter(x => x.err).length;
    toast(n || log.some(x => x.m) ? `${n ? `Found ${n} ${n === 1 ? 'item' : 'items'}` : 'Found when your class meets'}.${bad ? ` ${bad} ${bad === 1 ? 'file' : 'files'} need another look.` : ' Check them, then confirm.'}` : log[0].err); if (JSON.stringify(before) !== JSON.stringify(db)) st.last = { db: before }; draw(); })();
}
// ---- the page in the class
const SYLT = 'Syllabus and schedule';
function sylItem(c, old) {
  const o = db.courses[c], fs = filesOf(c), log = uplog(c), pend = db.items.filter(i => i.c === c && !i.ok), clear = pend.filter(i => i.when === 'date'), ask1 = pend.length - clear.length, mt = o.meetNew, ph = Object.entries(pics[c] || {}).filter(([n]) => fs.some(f => f.name === n));
  const sel1 = old.b.find(b => b && b.k === 'I' && b.r.some(r => r[0] === 'sylc')), paste1 = old.b.find(b => b && b.k === 'I' && b.r.some(r => r[0] === 'sylt')), A0 = old.b.find(b => b && b.k === 'A');
  return { ...old, title: SYLT, sub: 'Any file, or a photo', tag: pend.length || mt ? `${pend.length + (mt ? 1 : 0)} to check` : o.syl || fs.length ? 'Added' : 'Start', tone: pend.length || mt ? 'blue' : 'plain', b: [sel1,
    { k: 'FILE', many: 1, t: 'Choose files', hint: 'PDF, Word, Excel, PowerPoint, photo, screenshot or calendar file. Up to 10 at once.', accept: '', run: (f, all) => addFiles(c, all || [f]) },
    log.length ? html(() => `<section class="blk upl" role="status"><h3>What we read</h3>${log.map(x => `<div class="${x.err ? 'no' : ''}"><i>${svg(x.err ? 'M12 7v6M12 17v.500' : 'M5 12.500l4.500 4.500L19 7.500', 18)}</i><span><b>${esc(x.name)}</b><span>${x.err ? esc(x.err) : `${x.n ? `${x.n} ${x.n === 1 ? 'item' : 'items'}` : ''}${x.n && x.m ? ' and ' : ''}${x.m ? 'your class times' : ''}${x.hard ? '. Hard to read, so check every date.' : ''}${x.cut ? `. The first 8 of ${x.cut} pages.` : ''}`}</span></span></div>`).join('')}</section>`) : null,
    mt ? html(() => `<section class="blk upm"><h3>Your class meets</h3><p>${esc(meetSay(mt))}</p></section>`) : o.meet ? F(['Class meets', meetSay(o.meet)]) : null, mt ? A(['That\'s right', 'main', () => { o.meet = { ...mt, ok: 1 }; delete o.meetNew; return `Saved. ${c} meets ${meetSay(o.meet)}.`; }], ['Not right', 'ghost', () => { delete o.meetNew; return 'Taken out.'; }]) : null,
    pend.length ? html(() => `<section class="blk upi"><h3>${pend.length} found in ${esc(c)}</h3>${[...clear, ...pend.filter(i => i.when !== 'date')].slice(0, 14).map(i => `<div><span><b>${esc(i.t)}</b><span>${esc(i.when === 'date' ? label(i.due) : i.why)}</span></span>${i.when === 'date' ? '' : tag('Which date?', 'warn')}</div>`).join('')}</section>`) : null,
    ph.length && pend.length ? html(() => `<details class="upp"><summary>Compare with your ${ph.length === 1 ? 'photo' : 'photos'}</summary>${ph.map(([n, u]) => `<img src="${u}" alt="${esc(n)}">`).join('')}</details>`) : null,
    fs.length ? { k: 'CARDS', h: 'Added so far', r: fs.map(f => ({ t: f.name, s: `${f.at}, ${f.n ? `${f.n} ${f.n === 1 ? 'item' : 'items'}` : 'class times'}`, x: '', sheet: sh('P05', `Take out ${f.name}?`, N('info', 'Items you haven\'t confirmed go away. Confirmed work stays in your plan.'), A(['Take it out', 'danger', () => { db.items = db.items.filter(i => !(i.c === c && !i.ok && i.file === f.name)); o.files = fs.filter(q => q.name !== f.name); if (pics[c]) delete pics[c][f.name]; if (!o.files.length && o.syl && f.n) o.syl = null; if (f.m) delete o.meetNew; st.f['uplog' + c] = []; return `${f.name} is taken out.`; }])) })) } : o.syl ? F(['Added before', `${o.syl.name}, ${o.syl.at}`]) : null,
    N('info', 'Files are read on this device. We keep the dates, not the file. Leave out anything with student names or grades.'), paste1, A0 ? { ...A0, r: A0.r.map(r => [r[0], 'ghost', r[2]]) } : null,
    clear.length || ask1 ? A(...(clear.length ? [[`Confirm ${clear.length} clear ${clear.length === 1 ? 'date' : 'dates'}`, 'main', () => { const m = acceptClear(c); st.f['uplog' + c] = []; return m; }]] : []), ...(ask1 ? [[`Answer ${ask1} ${ask1 === 1 ? 'question' : 'questions'}`, clear.length ? 'ghost' : 'main', () => { const x = pend.find(i => i.when !== 'date'); goClass(c, x.t); return { fill: 1 }; }]] : [])) : null] };
}
{ const f = PEOPLE.prof.f; PEOPLE.prof.f = () => { const t = f(), fix = (l, c) => l.forEach((i, k) => { if (i.id === 'P05' && i.title === 'Add a syllabus') l[k] = sylItem(c, i); }); LIST.forEach((c, k) => fix(t.pages['c' + k].tabs[4][1], c)); fix(t.pages.courses.tabs[1][1], sel('sylc', LIST)); return t; }; }
// One file box takes several files, dropped or pasted too
document.addEventListener('paste', e => { const f = [...(e.clipboardData || {}).files || []], i = f.length && document.querySelector('#device .filer [multiple][data-file]'); if (!i || !st || st.auth) return; e.preventDefault(); acts[+i.dataset.file](f[0], f); });
// ---- the class times are used: they fill in an exam, and stand in your calendar
const meetOn = (c, iso) => { const m = db.courses[c] && db.courses[c].meet; return m && m.days.includes(dow(iso)) && !inBreak(iso) && iso >= SEM.start && iso <= SEM.lastClass ? m : null; };
{ const f = eventsOn; eventsOn = day => { const l = f(day); if (st.role === 'prof') LIST.forEach((c, k) => { const m = meetOn(c, day); if (m) l.push({ t: `${c} class`, s: m.room, a: m.a, b: m.b, kind: 'class', go: () => { goClass(c); here().from = 'cal'; draw(); } }); }); return l; }; }
ALSO.push(['prof', SYLT, 'upload add file photo picture scan excel word pdf powerpoint calendar syllabus schedule import dates class times meet']);
