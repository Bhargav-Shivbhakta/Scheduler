// Dates, and reading a syllabus. Plain rules, no guessing: whatever isn't clear comes back as a question for the professor.
const TODAY = '2027-01-29', MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SEM = { name: 'Spring 2027', start: '2027-01-11', lastClass: '2027-05-07', brk: ['2027-03-29', '2027-04-02'], finals: ['2027-05-10', '2027-05-14'], count: '2027-01-22' };
const utc = iso => Date.parse(iso + 'T00:00:00Z'), addDays = (iso, n) => new Date(utc(iso) + n * 864e5).toISOString().slice(0, 10);
const dow = iso => new Date(utc(iso)).getUTCDay(), label = iso => iso ? `${DAY[dow(iso)]}, ${MON[+iso.slice(5, 7) - 1]} ${+iso.slice(8)}` : 'No date';
const isIso = s => /^\d{4}-\d\d-\d\d$/.test(s || '') && !Number.isNaN(utc(s)) && new Date(utc(s)).toISOString().slice(0, 10) === s;
const wkOf = iso => Math.floor((utc(iso) - utc('2027-01-25')) / 6048e5), wkStart = w => addDays('2027-01-25', w * 7);
const wkLabel = w => { const a = wkStart(w), b = addDays(a, 6); return `${MON[+a.slice(5, 7) - 1]} ${+a.slice(8)} to ${a.slice(5, 7) === b.slice(5, 7) ? '' : MON[+b.slice(5, 7) - 1] + ' '}${+b.slice(8)}`; };
const inBreak = iso => iso >= SEM.brk[0] && iso <= SEM.brk[1], semWeek = n => addDays(SEM.start, (n - 1) * 7);

const KIND_RE = /\b(no\s+)?(homeworks?|hw|assignments?|problem sets?|psets?|quiz(?:zes)?|mid-?terms?(?: exams?)?|final (?:project|paper|presentation|report|exam)|finals?(?! (?:grade|draft|week|score|mark))|lab (?:exams?|reports?)|labs?|(?:term |research |group |team )?projects?(?: (?:proposals?|reports?|presentations?|demos?|drafts?|milestones?|checkpoints?|parts?))?|(?:term |research )?papers?|essays?|exams?|tests?)\b\s*#?\s*(\d{1,2}\b(?!\s*(?:%|points|pts|minutes|hours|pages|\/|:\d|am\b|pm\b)))?/gi;
function kindOf(w) {
  w = w.toLowerCase().replace(/\s+/g, ' ');
  if (/^final (exam)?s?$|^finals?$/.test(w) || /mid-?term|exam|test/.test(w)) return ['Exam', /^final/.test(w) ? 'Final exam' : /mid/.test(w) ? 'Midterm' : /lab/.test(w) ? 'Lab exam' : /test/.test(w) ? 'Test' : 'Exam'];
  if (/quiz/.test(w)) return ['Quiz', 'Quiz'];
  if (/homework|^hw/.test(w)) return ['Assignment', 'Homework']; if (/assignment/.test(w)) return ['Assignment', 'Assignment']; if (/problem set|pset/.test(w)) return ['Assignment', 'Problem set'];
  if (/^lab/.test(w)) return ['Lab', /report/.test(w) ? 'Lab report' : 'Lab'];
  const s = w.replace(/s$/, ''); return ['Project', s[0].toUpperCase() + s.slice(1)];
}
// Every date in a line, with where it stands and anything odd about it
function datesIn(line) {
  const out = [], M = 'jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec', W = '(?:(sun|mon|tue|wed|thu|fri|sat)[a-z]*\\.?,?\\s+)?', mo = q => 1 + M.split('|').indexOf(q.slice(0, 3).toLowerCase()), add = (m, y, mo, d, wd, alt, altMo) => {
    const mk = (q, u = mo) => `${y || 2027}-${String(u).padStart(2, '0')}-${String(q).padStart(2, '0')}`, iso = mk(d); if (!isIso(iso)) { if (mo <= 12 && +d <= 31) out.push({ at: m.index, end: m.index + m[0].length, bad: m[0].trim() }); return; }
    out.push({ at: m.index, end: m.index + m[0].length, iso, year: y ? +y : 0, wd: wd ? wd.slice(0, 3).toLowerCase() : '', alt: alt && isIso(mk(alt, altMo || mo)) ? mk(alt, altMo || mo) : '' });
  };
  let m, re = new RegExp(`\\b${W}(${M})[a-z]*\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:\\s*(?:or|/|-|–|to|and)\\s*(?:(${M})[a-z]*\\.?\\s+)?(\\d{1,2})(?!\\d|:|\\s*(?:am|pm))\\b)?(?:,?\\s*(20\\d\\d))?`, 'gi');
  while ((m = re.exec(line))) add(m, m[6], mo(m[2]), m[3], m[1], m[5], m[4] && mo(m[4]));
  re = new RegExp(`\\b${W}(\\d{1,2})/(\\d{1,2})(?:/(\\d{2,4}))?\\b(?!\\s*(?:%|points|pts))`, 'gi');
  while ((m = re.exec(line))) if (+m[2] <= 12) add(m, m[4] && (m[4].length === 2 ? '20' + m[4] : m[4]), m[2], m[3], m[1]);
  re = /\b(20\d\d)-(\d\d)-(\d\d)\b/g; while ((m = re.exec(line))) add(m, m[1], m[2], m[3]);
  return out.sort((a, b) => a.at - b.at);
}
function judge(d) {                                 // is this date safe to use as it stands?
  if (d.bad) return { when: 'unsure', alts: [], why: `${d.bad} isn't a real date.` };
  const alts = [d.iso], good = iso => iso >= SEM.start && iso <= SEM.finals[1];
  if (d.alt) return { when: 'unsure', alts: [d.iso, d.alt], why: 'It names two days.' };
  if (d.year && d.year !== 2027) { const q = `2027${d.iso.slice(4)}`; return { when: 'unsure', alts: isIso(q) && good(q) ? [q] : [], why: `It says ${d.year}, not 2027. The syllabus may be from another semester.` }; }
  if (!good(d.iso)) return { when: 'unsure', alts: [], why: `${label(d.iso)} is outside the semester.` };
  if (d.wd && DAY[dow(d.iso)].toLowerCase() !== d.wd) { const want = DAY.findIndex(q => q.toLowerCase() === d.wd), near = [-3, -2, -1, 1, 2, 3].map(n => addDays(d.iso, n)).find(q => dow(q) === want); return { when: 'unsure', alts: [d.iso, near], why: `${MON[+d.iso.slice(5, 7) - 1]} ${+d.iso.slice(8)} is a ${['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][dow(d.iso)]}, so the day and the date don't match.` }; }
  if (inBreak(d.iso)) return { when: 'unsure', alts: [addDays(SEM.brk[0], -3), addDays(SEM.brk[1], 3)], why: `${label(d.iso)} is in spring break.` };
  return { when: 'date', due: d.iso, alts, why: '' };
}
const hasStudents = t => /\bred\s?id\b|student id( number)?s?\s*[:|,]/i.test(t) || (t.match(/\b8\d{8}\b/g) || []).length > 0 || new Set((t.match(/[\w.+-]+@[\w.-]+\.\w+/g) || [])).size > 5;
function parseSyllabus(text) {
  const got = [], hints = new Map(); let page = 1, last = null, n = 0;
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    n++; const parts = raw.split('\f'); page += parts.length - 1; const line = parts.join(' ').replace(/[ \t\u00a0]+/g, ' ').trim(); if (!line) continue;
    const ds = datesIn(line), ks = [...line.matchAll(KIND_RE)].filter(k => !k[1]), week = line.match(/\bweek\s*(\d{1,2})\b/i), tba = /\b(tba|tbd|to be (?:announced|decided|determined)|date later)\b/i.test(line), every = /\b(every|each|weekly)\b/i.test(line), pct = /\d\s*%/.test(line);
    if (!ks.length) { if (ds.length && line.length < 60) last = { d: ds[0], n }; continue; }
    ks.forEach((k, i) => {
      const [kind, name] = kindOf(k[2]), num = k[3], next = ks[i + 1] ? ks[i + 1].index : 1e9, src = { page, line: line.length > 140 ? line.slice(0, 137) + '...' : line };
      const own = ds.find(d => d.at > k.index && d.at < next) || ds.filter(d => d.at < k.index).pop(), title = num ? `${name} ${num}` : name;
      if (pct && !own) { if (!num) hints.set(name, { kind, src }); return; }
      if (!num && !own && !tba && !week && !every && kind !== 'Exam') return;
      if (!num && !own && !tba && !week && !every && !/finals? (week|schedule)|university|scheduled?|:/i.test(line)) return;
      const base = { kind, t: title, ...src };
      if (own) { const j = judge(own); got.push({ ...base, ...j, ...(j.due && own.at < k.index && /\||week \d/i.test(line) ? { when: 'unsure', due: '', why: 'That is the date of the whole row, so please check it.' } : {}) }); }
      else if (every && !num) { const w = DAY.findIndex(q => new RegExp(`\\b${q}[a-z]*\\b`, 'i').test(line)); got.push(w < 0 ? { ...base, when: 'none', alts: [], why: 'It says every week, but not which day.' , weekly: true } : { ...base, when: 'weekly', day: w, alts: [], why: '' }); }
      else if (week && +week[1] >= 1 && +week[1] <= 17) got.push({ ...base, when: 'week', week: +week[1], alts: [addDays(semWeek(+week[1]), 4)], why: `It only says week ${week[1]}.` });
      else if (title === 'Final exam') got.push({ ...base, when: 'week', alts: [SEM.finals[0]], why: 'It has no date. Finals are May 10 to 14, and the university sets the exact time.' });
      else if (last && n - last.n <= 2 && num) { const j = judge(last.d); got.push({ ...base, when: 'unsure', alts: j.due ? [j.due] : j.alts, why: 'The date is on the line above, so please check it.' }); }
      else got.push({ ...base, when: 'none', alts: [], why: tba ? 'It says the date comes later.' : 'We found no date for it.' });
    });
  }
  const by = new Map();
  for (const g of got) {
    const o = by.get(g.t); if (!o) { by.set(g.t, g); continue; }
    if (g.when === 'none' || (g.when === 'week' && o.when === 'date')) continue;
    if (o.when === 'none' || (o.when === 'week' && g.when === 'date')) { by.set(g.t, g); continue; }
    if (o.due && g.due && o.due === g.due) continue;
    const alts = [...new Set([...o.alts, ...g.alts])].filter(Boolean); if (alts.length > 1 && o.when !== 'weekly') Object.assign(o, { when: 'unsure', due: '', alts, why: `The syllabus gives ${alts.length} different dates for it.` });
  }
  const names = [...by.values()];
  hints.forEach((h, name) => { if (!names.some(x => x.kind === h.kind)) names.push({ kind: h.kind, t: name === 'Homework' ? 'Homework' : name, ...h.src, when: 'none', alts: [], why: 'It counts toward the grade, but the syllabus doesn\'t say when.' }); });
  return names.flatMap(x => x.when !== 'weekly' ? [x] : weekly(x)).sort((a, b) => (a.due || a.alts[0] || '9') < (b.due || b.alts[0] || '9') ? -1 : 1);
}
function weekly(x) {
  const l = []; let d = SEM.start; while (dow(d) !== x.day) d = addDays(d, 1);
  for (d = addDays(d, dow(SEM.start) === x.day ? 7 : 0); d <= addDays(SEM.lastClass, 2); d = addDays(d, 7)) if (!inBreak(d) && !(d > SEM.brk[1] && d <= addDays(SEM.brk[1], 2))) l.push({ ...x, when: 'date', due: d, t: `${x.t} ${l.length + 1}`, alts: [d] });
  return l;
}
// Read a file on this device. PDF and Word readers load only when they're needed.
const load = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('load')); document.head.append(s); });
async function textOf(f) {
  if (f.size > 1e7) throw new Error('That file is bigger than 10 MB.');
  const ext = f.name.split('.').pop().toLowerCase();
  if (['txt', 'md', 'csv', 'text'].includes(ext)) return f.text();
  if (ext === 'docx') { if (!window.mammoth) await load('lib/word.js'); return (await mammoth.extractRawText({ arrayBuffer: await f.arrayBuffer() })).value; }
  if (ext === 'pdf') {
    if (!window.pdfjsLib) { await load('lib/pdf.js'); await load('lib/pdf-worker.js'); }
    const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await f.arrayBuffer()), isEvalSupported: false }).promise, pages = [];
    for (let i = 1; i <= Math.min(doc.numPages, 60); i++) {
      const items = (await (await doc.getPage(i)).getTextContent()).items.filter(q => q.str.trim()), rows = [];
      items.forEach(q => { const y = q.transform[5], r = rows.find(z => Math.abs(z.y - y) < 3); if (r) r.l.push(q); else rows.push({ y, l: [q] }); });
      pages.push(rows.sort((a, b) => b.y - a.y).map(r => r.l.sort((a, b) => a.transform[4] - b.transform[4]).map(q => q.str).join(' ')).join('\n'));
    }
    if (pages.join('').replace(/\s/g, '').length < 40) throw new Error('This PDF is a picture, so there is no text to read. Paste the text, or add the items by hand.');
    return pages.join('\n\f');
  }
  throw new Error('Use a PDF, Word (.docx) or text file.');
}

const SYL160 = `CS 160, Introduction to Programming, Spring 2027
Prof. Maya Chen, maya.chen@demo.edu. Office hours: Tuesdays 2:00 to 3:00 PM
Grading: Homework 35%, Quizzes 15%, Midterm 20%, Project 10%, Final exam 20%
Late homework loses 10% a day.
\fSchedule
Homework 1 due Sun, Jan 17
Quiz 3 in class, Fri, Jan 22
Homework 2 due Sun, Jan 24
Project proposal due Fri, Jan 29
Homework 3 due Sun, Jan 31
Midterm: Wed, Feb 3, 10:00 AM
Quiz 4: Tue, Feb 9
Homework 4 due Sun, Feb 14
Homework 5 due Sun, Feb 28
\fQuiz 5: Mar 2 or 4
Homework 6 due Sun, Mar 14
Project report due Fri, Mar 18
Homework 7: week 13
Quiz 6: Thu, Apr 22
Homework 8 due Sun, May 2
Project demo: TBA
Final exam: see the university finals schedule`;
const SYL210 = `CS 210 Data Structures - Spring 2027
Instructor: Prof. Chen
Assessment: Assignments 40%, Labs 10%, Midterm 20%, Term paper 5%, Final 25%

Week 3 | Jan 25 | Lists and stacks | Lab report 1 due
Week 4 | Feb 1 | Trees | Assignment 1 due Sun, Feb 7
Week 4 | Midterm on Thu, Feb 4 in Hall 101
Week 6 | Feb 15 | Heaps | Assignment 2 due Sun, Feb 21
Week 8 | Hash tables | Assignment 3
Week 9 | Mar 8 | Graphs | Lab report 2 due Wed, Mar 11
Assignment 4 due 4/11
Term paper: date to be announced
There is no quiz in this course.
Final: finals week`;
