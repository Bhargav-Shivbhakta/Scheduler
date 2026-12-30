// Every section is a class of its own: "CS 160 Section 1" and "CS 160 Section 2" have their own students, times, team, work and exams.
// A course with one section keeps its short name. `course` on a section is the name of the class, `base` is the course.
const baseC = c => String(c || '').replace(/ Section \d+$/, ''), secId = s => `${baseC(s.base || s.course)} Section ${s.sec}`, CRX = '[A-Z]{2,5} \\d{2,3}[A-Z]?(?: Section \\d+)?';
function fixSecs(l, known = {}) {
  l.forEach(s => { s.base = baseC(s.base || s.course); }); const many = b => l.filter(s => s.base === b).length > 1;
  l.forEach(s => { s.course = (many(s.base) || String(s.sec) !== '1') && !(String(s.sec) === '1' && known[s.base]) ? `${s.base} Section ${s.sec}` : s.base; }); return l;
}
// The detailed grading plan is a switch the university admin sets for each department, off by default (simple.js)
const CSD = 'Computer Science', deptN = c => /^MATH/.test(c || '') ? 'Mathematics' : CSD, planOn = (d = CSD) => d === CSD ? !!db.plan : !!(db.plans || {})[d];
// The other sections of the same course that the same professor teaches
const sibsOf = c => LIST.filter(q => q !== c && baseC(q) === baseC(c));
// "CS 160-1", "CS 160-01" and "CS 160 section 1" in a file all mean the same class
const classOf = t => { const m = /^([A-Z]{2,5}) ?0*(\d{2,3}[A-Z]?)(?:\s*(?:-|,|section|sec\.?)\s*0*(\d+))?$/i.exec(String(t || '').trim()); if (!m) return ''; const b = `${m[1].toUpperCase()} ${m[2].toUpperCase()}`, l = db.sections.filter(s => s.base === b); if (m[3]) { const s = l.find(q => String(q.sec) === m[3]); return s ? s.course : `${b} Section ${m[3]}`; } return l.length > 1 ? '' : l.length ? l[0].course : b; };
// Setup of a class: bring the plan of another section here. Only what is missing comes, and the people stay the ones of this class
function copySec(c) {
  const from = sibsOf(c).find(q => db.items.some(i => i.c === q && i.ok)); if (!from) return null; const l = db.items.filter(i => i.c === from && i.ok && i.due >= TODAY && i.kind !== 'Other' && !db.items.some(q => q.c === c && q.t === i.t));
  return it('P05C', `Copy from ${from}`, 'Same work, your own people and dates', l.length ? `${l.length} new` : 'Nothing new', l.length ? 'blue' : 'plain', l.length ? T(`Not in ${c} yet`, ['Work', 'Date'], ...l.map(i => [i.t, label(i.due)])) : N('info', `${c} already has every planned piece of work of ${from}.`),
    l.length ? N('info', 'The dates stay the same until you change them. Exams are not posted yet.') : null, l.length ? A([`Copy ${l.length} ${l.length === 1 ? 'item' : 'items'}`, 'main', () => { const add = l.map(i => { const x = newItem(c, { kind: i.kind, t: i.t, due: i.due, turn: i.turn, per: i.per, ok: true, src: `Copied from ${from}` }); share(x); return x; }); db.items.push(...add); toldWork(add); return `${add.length} ${add.length === 1 ? 'item is' : 'items are'} planned for ${c}.`; }]) : null);
}
