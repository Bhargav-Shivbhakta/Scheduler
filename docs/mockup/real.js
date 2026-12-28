// Things that really happen: copying, files, calendar events, and what a simple button changes for the others.
const LINK = 'webcal://quarters.example/calendar/made-up-link.ics';
function copy(text) {
  const old = () => { const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { } t.remove(); return ok; };
  try { navigator.clipboard.writeText(text).catch(old); } catch { old(); } return 'Copied. Paste it where you need it.';
}
const cell = q => { q = String(q); if (/^[=+@\t\r-]/.test(q)) q = "'" + q; return /[",\n]/.test(q) ? '"' + q.replace(/"/g, '""') + '"' : q; };
// Inside Claude, a file is saved by the app itself, after the viewer agrees. Say what really happened.
let DL = null, dlAsk = window.claude && claude.use ? claude.use('downloads').then(d => { DL = d; return d; }).catch(() => null) : null;
function saveReal(name, text) {
  const w0 = () => st.wait && st.wait.k === 'down' && st.wait.name === name ? st.wait : null, end = (ok, say) => { const w = w0(); if (!w) return; w.res = ok ? 'yes' : 'no'; w.say = say; w.text = text; draw(); };
  const go1 = d => d ? d.save({ filename: name, data: text }).then(() => end(1), e => end(0, e && e.code === 'declined' ? 'You chose not to save it.' : e && e.code === 'rate_limited' ? 'Another file is still waiting. Try again in a moment.' : 'This app can\'t save files. Open the mockup in a browser, or copy the text.')) : end(0, 'Files can\'t be saved here. Copy the text instead.');
  setTimeout(() => DL ? go1(DL) : Promise.race([dlAsk, new Promise(r => setTimeout(() => r(null), 8000))]).then(go1), 0);
}
function file(name, what) {
  const text = Array.isArray(what) ? '\ufeff' + what.map(l => l.map(cell).join(',')).join('\r\n') : what;
  if (window.claude && claude.use) { saveReal(name, text); return `Your file is ready: ${name}`; }
  try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: name.endsWith('.ics') ? 'text/calendar' : 'text/csv' })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } catch { }
  return `Your file is ready: ${name}`;
}
const icsDays = l => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Quarters//Mockup//EN', ...l.flatMap(i => ['BEGIN:VEVENT', `UID:${i.id}@quarters.example`, 'DTSTAMP:20270129T170000Z', `DTSTART;VALUE=DATE:${i.due.replace(/-/g, '')}`, `SUMMARY:${i.c} ${i.t}`, 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n');
function icsAt(e) { const day = isoOf(e).replace(/-/g, ''), f = q => `${day}T${String(Math.floor(q / 60)).padStart(2, '0')}${String(q % 60).padStart(2, '0')}00`, [a, b] = span(e); return [f(a - 15), f(b)]; }
const ics = l => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Quarters//Mockup//EN', ...l.flatMap(e => { const [a, b] = icsAt(e); return ['BEGIN:VEVENT', `UID:${e.id}@quarters.example`, 'DTSTAMP:20270129T170000Z', `DTSTART;TZID=America/Los_Angeles:${a}`, `DTEND;TZID=America/Los_Angeles:${b}`, `SUMMARY:Work at ${full(e)}`, `LOCATION:${e.room}`, 'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${full(e)}`, 'TRIGGER:-PT60M', 'END:VALARM', 'END:VEVENT']; }), 'END:VCALENDAR'].join('\r\n');

// 'screen:button' -> what it changes. The person who has to know is told, and lists and totals follow.
const FX = {
  'D17:Allow': () => { db.flags.room = 1; const e = X('e1'); if (e) { e.room = 'Hall 120'; tell('isa', 'CS 107 Quiz 3 has a new room', 'Hall 120, same time', 'x:e1:s'); tell('prof', 'Your room change was allowed', 'CS 107 Quiz 3, Hall 120', 'p:e1'); } },
  'D17:Keep as it is': () => { db.flags.room = 2; tell('prof', 'The room stays Hall 405', 'CS 107 Quiz 3', 'p:e1'); },


  'D24:Start on Feb 8': () => tell('prof', 'Staffing rule changes on Feb 8', 'No spare students', 'n'),
  'H16:Confirm': () => tell('coord', 'Attendance confirmed', 'CS 210 Quiz 1, check-in wasn\'t run', 'n'),


  'M08:Try Cam again': () => { db.cam = 'Phone alert sent'; },
  'O06:Run again': () => { db.job = 'ok'; db.note.owner = db.note.owner.filter(n => n[2] !== 'o:job'); tell('admin', 'The HR list is up to date', 'Read again today', 'n'); },
  'O04:End access now': () => { db.flags.sup = 1; db.note.owner = db.note.owner.filter(n => n[2] !== 'o:sup'); tell('admin', 'Support access ended', 'Robin Vale can\'t see your settings anymore', 'n'); },
  'U02:Remind Lena': () => 0,
  'U11:Save': () => tell('coord', 'Privacy settings changed', 'See what\'s allowed under Policies', 'n'),
  'D09:Remind both': () => 0,
};
