// The shared made-up data. Every profile reads and changes this one object, so what one does shows up for the others.
const LIMIT = 20 * 60;
function freshDb() {
  const d = seedPlan({
    moment: 'am',
    policy: { taMore: 0, stars: 5, ratio: 35, tol: 15, ahead: 10, perWeek: 3, turn: 7, due: 'Sun, 11:59 PM', tolFrom: '', travel: 15, window: 30, places: 2, step: 50, bkHow: 0, bkRatio: 3, bkRisk: 95, cut: 6, ack: 30, nom: 0, rem: 1, perDay: 1, dropH: 24, gap: 15, ciOpen: 15, ciClose: 10, ciExt: 10, extMax: 30, extOk: 30, rnd: 10, gDiv: 15, gOff: 15, gRnd: 0, gPool: 0, review: 48, late1: 3, late2: 5, moveH: 48, moveAlt: 0, resv: 5, chat: 48, a72: 1, a48: 1, a24: 1, rate: 20, budWarn: 80, budOver: 0, budMove: 500, budLim: 1, budProf: 0, disp: 21, payH: 4 },
    lock: { taMore: 1, travel: 1, places: 1 }, vers: [{ n: 1, who: 'Sam Ortiz', from: '2027-01-11', why: 'More time for students to plan', ch: [['ahead', 10, 14], ['rem', 1, 0]], on: true }], look: 'horizon',
    ex: [
      { id: 'e1', c: 'CS 107', n: 'Quiz 3', d: 'Today', t: '2:00 to 3:00 PM', min: 60, wk: 0, room: 'Hall 405', prof: 'Prof. Chen', dept: 'CS', by: '1:45 PM', st: 110, seats: ['Alex R.', 'Bo T.', 'Cam L.'], bk: [], int: [] },
      { id: 'e2', c: 'CS 160 Section 1', n: 'Midterm', d: 'Wed, Feb 3', t: '10:00 AM to 12:00 PM', min: 120, wk: 1, room: 'Hall 120', prof: 'Prof. Chen', dept: 'CS', by: '9:45 AM', st: 140, seats: ['Alex R.', 'Bo T.', 'Cam L.', null], bk: [{ n: 'Dee R.', ok: false, why: 'no hours left' }, { n: 'Eli P.', ok: false, why: 'agreed to a shorter time' }], int: ['Fay K.', 'Gus N.', 'Hana W.', 'Ivy S.'], stage: 'int' },
      { id: 'e3', c: 'CS 210', n: 'Midterm', d: 'Thu, Feb 4', t: '10:00 AM to 12:00 PM', min: 120, wk: 1, room: 'Hall 101', prof: 'Prof. Chen', dept: 'CS', by: '9:45 AM', st: 150, seats: ['Fay K.', 'Gus N.', null, null], bk: [{ n: 'Hana W.', ok: true }], int: [] },
      { id: 'e4', c: 'PHYS 180', n: 'Quiz 2', d: 'Wed, Feb 3', t: '12:05 to 1:00 PM', min: 55, wk: 1, room: 'Science 120', prof: 'Prof. Okafor', dept: 'PHYS', by: '11:50 AM', st: 60, seats: ['Jo M.', null], bk: [], int: [] },
      { id: 'e5', c: 'MATH 151', n: 'Skills test', d: 'Fri, Feb 5', t: '3:00 to 5:00 PM', min: 120, wk: 1, room: 'Hall 310', prof: 'Prof. Duarte', dept: 'MATH', by: '2:45 PM', st: 70, seats: ['Kit O.', null], bk: [], int: [] },
      { id: 'e6', c: 'MATH 150 Section 3', n: 'Midterm', d: 'Mon, Feb 8', t: '10:00 AM to 1:00 PM', min: 180, wk: 2, room: 'Hall 101', prof: 'Prof. Duarte', dept: 'MATH', by: '9:45 AM', st: 75, seats: ['Kit O.', 'Lou B.'], bk: [{ n: 'Alex R.', ok: false, again: '10:00 to 11:00 AM', held: 60, why: 'agreed to a shorter time' }, { n: 'Mia F.', ok: true }], int: [] },
      { id: 'e7', c: 'CS 160 Section 2', n: 'Quiz 4', d: 'Tue, Feb 9', t: '1:00 to 2:00 PM', min: 60, wk: 2, room: 'Hall 120', prof: 'Prof. Chen', dept: 'CS', by: '12:45 PM', st: 70, seats: ['Bo T.', 'Cam L.'], bk: [{ n: 'Hana W.', ok: true }, { n: 'Alex R.', ok: true }], int: [] },
      { id: 'e8', c: 'CS 210', n: 'Lab exam', d: 'Sat, Feb 6', t: '9:00 to 11:00 AM', min: 120, wk: 1, room: 'Lab 2', prof: 'Prof. Chen', dept: 'CS', by: '8:45 AM', st: 40, seats: [null], bk: [], int: ['Alex R.', 'Ivy S.'], stage: 'int' },
      { id: 'e9', c: 'CS 107', n: 'Makeup exams', d: 'Thu, Feb 11', t: '12:00 to 5:00 PM', min: 300, wk: 2, room: 'Hall 405', prof: 'Prof. Chen', dept: 'CS', by: '11:45 AM', st: 45, seats: [null], bk: [], int: [] },
      { id: 'e10', iso: '2027-02-24', c: 'MATH 151', n: 'Quiz 2', d: 'Wed, Feb 24', t: '11:00 AM to 12:00 PM', min: 60, wk: 4, room: 'Hall 310', prof: 'Prof. Duarte', dept: 'MATH', by: '10:45 AM', st: 70, seats: [null, null], bk: [], int: [], opens: 'Sun, Feb 14', openIso: '2027-02-14' },
      { id: 'e11', c: 'MATH 151', n: 'Midterm', d: 'Thu, Feb 11', t: '3:00 to 5:00 PM', min: 120, wk: 2, room: 'Hall 310', prof: 'Prof. Duarte', dept: 'MATH', by: '2:45 PM', st: 70, seats: ['Kit O.', 'Lou B.'], bk: [], int: [] },
      { id: 'e12', c: 'PHYS 180', n: 'Lab exam', d: 'Fri, Feb 12', t: '1:00 to 3:00 PM', min: 120, wk: 2, room: 'Science 120', prof: 'Prof. Okafor', dept: 'PHYS', by: '12:45 PM', st: 60, seats: ['Jo M.', 'Nia J.'], bk: [{ n: 'Kit O.', ok: true }], int: [] },
      { id: 'e13', c: 'STAT 119', n: 'Midterm', d: 'Wed, Feb 10', t: '2:00 to 3:15 PM', min: 75, wk: 2, room: 'Arts 204', prof: 'Prof. Ellison', dept: 'STAT', by: '1:45 PM', st: 65, seats: [null, 'Rosa M.'], bk: [], int: [] },
    ],
    base: [0, 480, 480],                         // the campus library job, which counts too
    counted: [907, 0, 0],
    alloc: [
      { id: 'a1', t: 'CS 160 Section 1', prof: 'Prof. Chen', wk: 0, min: 480, log: 360, off: 0 },
      { id: 'a2', t: 'CS 160 Section 1', prof: 'Prof. Chen', wk: 1, min: 360, log: 0, off: 0 },
      { id: 'a3', t: 'CS 160 Section 1', prof: 'Prof. Chen', wk: 2, min: 360, log: 0, off: 0 },
    ],
    // Everything a course hands out is in `items` (plan.js). A student's task is a share of one of them.
    courses: { 'CS 107': { st: 110, syl: null }, 'CS 160 Section 1': { st: 140, syl: { name: 'cs160-syllabus.pdf', at: 'Jan 12' } }, 'CS 160 Section 2': { st: 70, syl: { name: 'cs160-syllabus.pdf', at: 'Jan 12' } }, 'CS 210': { st: 150, syl: null } }, how: {}, plus: {},
    team: { 'CS 160 Section 1': { 'Alex R.': [], 'Bo T.': [120, 180], 'Cam L.': [120, 180] }, 'CS 160 Section 2': { 'Hana W.': [240], 'Cam L.': [120] }, 'CS 210': { 'Fay K.': [360], 'Gus N.': [300], 'Hugo R.': [240] }, 'CS 107': { 'Cam L.': [240], 'Bo T.': [240], 'Hugo R.': [180] } },
    sections: fixSecs([['CS 107', '1', 'Prof. Chen', 'Hall 405', 110], ['CS 160', '1', 'Prof. Chen', 'Hall 120', 140], ['CS 160', '2', 'Prof. Chen', 'Hall 120', 70], ['CS 210', '1', 'Prof. Chen', 'Hall 101', 150], ['CS 250', '1', 'Prof. Reed', 'Lab 2', 38], ['CS 370', '2', '', 'Hall 310', 45]].map(q => ({ course: q[0], sec: q[1], prof: q[2], room: q[3], st: q[4] }))),
    roster: [['Alex Rivera', 'alex.rivera@demo.edu', '2027-05-14']], profs: [], ends: [['Jo M.', '2027-02-12'], ['Fay K.', '2027-02-26'], ['Gus N.', '2027-02-28']], apps: [['Dee R.', 'Graded CS 210 last fall', 0], ['Eli P.', 'Tutors data structures', 0], ['Hana W.', 'Passed CS 210', 0]], imp: null, adminq: [], log: [], notes: [], props: [], scen: [], lim: [['CS 160 Section 1', 2400, 1120], ['CS 160 Section 2', 1200, 0], ['CS 210', 1900, 640]], back: 0, lib: 8,
    lead: { on: 0, l: [] }, clash: [], cls: {}, impLast: null, next: [], fired: [], share: { n: 'Fay K.', ask: 'Lena Park', h: 4, st: 'wait', why: 'She passed MATH 150 Section 3 and could grade quizzes.' },
    bud: { total: 12000, fin: 390, lim: { e: 3800, w: 6500, t: 710 }, used: { w: 5600, t: 370 }, hist: [], ask: null },
    grant: { left: 60, back: 0, end: '2027-02-05' }, sam: { max: 500, until: '2027-05-31', wait: 0, end: 0 }, sync: 'Today, 2:04 AM', pay: [['2027-01-01', '2027-01-31', '2027-02-01'], ['2027-02-01', '2027-02-28', '2027-03-01'], ['2027-03-01', '2027-03-31', '2027-04-01']], sem: { brk: ['2027-03-29', '2027-04-02'], count: '2027-01-22', off: [['Cesar Chavez Day', '2027-03-31']] },
    hand: {}, away: null, raise: null, sent: [], fav: ['Alex R.', 'Cam L.', 'Fay K.'],
    oth: [{ id: 'g1', who: 'Hugo R.', t: 'CS 107, Quiz 2', d: 'Wed, Jan 27', at: '10:00 to 11:30 AM', min: 90, note: 'Graded questions 1 and 2', st: 'sent' }, { id: 'o1', who: 'Cam L.', t: 'CS 160 Section 1, Quiz 3', d: 'Tue, Jan 26', at: '9:00 to 11:00 AM', min: 120, note: 'Graded questions 5 and 6 for the whole class', st: 'sent' }, { id: 'o2', who: 'Bo T.', t: 'CS 160 Section 1, Homework 2', d: 'Wed, Jan 27', at: '3:30 to 5:00 PM', min: 90, note: 'Graded problems 4 to 6 for the first 70 papers', st: 'sent' }, { id: 'ox', who: 'Bo T.', t: 'CS 160 Section 1, Homework 2', d: 'Thu, Jan 28', at: '5:00 to 5:30 PM', min: 30, over: 30, note: 'Finished the last papers', st: 'sent' }, { id: 'o4', who: 'Cam L.', t: 'CS 107, Quiz 1', d: 'Mon, Jan 25', at: '2:00 to 4:45 PM', min: 165, was: 180, why: 'Wrong time', note: 'Graded questions 3 and 4', st: 'cut', vers: [['Mon, 5:10 PM', '3 h', 'Cam L.'], ['Tue, 9:02 AM', '2 h 30', 'You'], ['Tue, 1:15 PM', '2 h 45', 'Agreed']] }, { id: 'o3', who: 'Fay K.', t: 'CS 210, Lab 2', d: 'Wed, Jan 27', at: '1:00 to 4:00 PM', min: 180, over: 60, note: 'Checked 40 lab reports, some needed a second look', st: 'sent' }], photo: { ...FACES }, prof: {}, link: {}, read: {}, cal: { isa: 'k3f9q2', prof: 'p8d1x7', coord: 'c5m2t4', admin: 'a7v6b1', ta: 't4d9w3' }, devs: { isa: ['This phone', 'Alex\'s iPad'], prof: ['This phone', 'Office laptop'], coord: ['This phone'], admin: ['This phone'], ta: ['This phone', 'Office laptop'], grader: ['This phone'] },
    draft: { c: 'CS 210', n: 'Final exam', day: '2027-05-11', start: '08:00', len: 120, st: 150, rooms: ['Hall 214', 'Hall 310'], groups: 1, lead: 'Dana Whitfield', leads: ['Dana Whitfield'] },
    timer: null, blocks: [['Fri', '17:00', '21:00'], ['Sun', '00:00', '23:59']], classes: [['CS 460', '2027-05-10', 'Mon Thu', '17:30', '18:45', '19:00', '21:00'], ['CS 530', '2027-05-12', 'Tue', '18:00', '20:40', '18:00', '20:00'], ['STAT 350', '', 'Tue', '16:00', '17:15'], ['MATH 254', '2027-05-14', 'Wed', '16:00', '16:50', '08:00', '10:00']],
    extra: [{ id: 'x1', t: 'CS 210 lab reports', by: 'Mon, Feb 1', min: 180 }], jobs: [], cases: [], temps: [], unis: [], depts: [], duties: [['Lab', '2 h'], ['Office hour', '1 h']], taw: [{ k: 'lab', t: 'CS 210, Lab section', d: 'Tue, Jan 26', at: '1:00 to 3:00 PM', min: 120, st: 'sent', note: 'Ran lab 2 for section 1' }, { k: 'off', t: 'CS 210, Office hours', d: 'Wed, Jan 27', at: '2:00 to 3:00 PM', min: 60, st: 'sent', note: 'Helped with linked lists' }, { k: 'grd', t: 'CS 210, Grading', d: 'Fri, Jan 22', at: '9:00 AM to 3:00 PM', min: 360, st: 'ok', note: 'Graded lab 1 reports' }, { k: 'prp', t: 'CS 210, Preparation', d: 'Thu, Jan 21', at: '9:00 AM to 12:00 PM', min: 180, st: 'ok', note: 'Tested the lab 2 exercises' }, { k: 'lab', t: 'CS 210, Lab section', d: 'Thu, Jan 21', at: '1:00 to 3:00 PM', min: 120, st: 'ok', note: 'Ran practice lab, second group' }, { k: 'off', t: 'CS 210, Office hours', d: 'Wed, Jan 20', at: '2:00 to 4:00 PM', min: 120, st: 'ok', note: 'Answered questions about functions' }, { k: 'lab', t: 'CS 210, Lab section', d: 'Tue, Jan 19', at: '1:00 to 3:00 PM', min: 120, st: 'ok', note: 'Ran practice lab for section 1' }, { k: 'grd', t: 'CS 210, Grading', d: 'Fri, Jan 15', at: '9:00 AM to 1:00 PM', min: 240, st: 'ok', note: 'Graded lab reports of the first exercise' }, { k: 'prp', t: 'CS 210, Preparation', d: 'Thu, Jan 14', at: '9:00 AM to 12:00 PM', min: 180, st: 'ok', note: 'Prepared exercises for lab 2' }, { k: 'lab', t: 'CS 210, Lab section', d: 'Thu, Jan 14', at: '1:00 to 3:00 PM', min: 120, st: 'ok', note: 'Ran lab 1, second group' }, { k: 'off', t: 'CS 210, Office hours', d: 'Wed, Jan 13', at: '2:00 to 4:00 PM', min: 120, st: 'ok', note: 'Helped with setting up the tools' }, { k: 'lab', t: 'CS 210, Lab section', d: 'Tue, Jan 12', at: '1:00 to 3:00 PM', min: 120, st: 'ok', note: 'Ran lab 1 for section 1' }, { k: 'mtg', t: 'CS 210, Meeting with Prof. Chen', d: 'Mon, Jan 11', at: '9:00 to 10:00 AM', min: 60, st: 'ok', note: 'Planned labs 1 to 4' }], job: 'bad', cam: 'Email bounced', flags: {},
    move: { min: 60 },
    assigned: [{ c: 'MATH 150 Section 3', prof: 'Prof. Duarte', d: 'MATH', task: 'Quizzes' }],
    old: [
  { id: 'h8', t: 'MATH 150 Section 3, Quizzes', d: 'Wed, Jan 27', at: '11:00 AM to 12:00 PM', min: 0, held: 60, st: 'held', by: 'Wed, Jan 27, 5:30 PM', note: 'Checked the answer key for Quiz 1' },
  { id: 'h1', t: 'MATH 150 Section 3, Quizzes', d: 'Thu, Jan 28', at: '1:00 to 5:00 PM', min: 240, note: 'Graded Quiz 1 for the whole class', n: 62 }, { id: 'h2', t: 'MATH 150 Section 3, Quizzes', d: 'Tue, Jan 26', at: '10:00 AM to 12:00 PM', min: 60, was: 120, st: 'cut', why: 'Wrong time', note: 'Entered the practice quiz scores' },
  { id: 'h3', t: 'CS 160 Section 1, Homework 1', d: 'Fri, Jan 22', at: '8:30 AM to 12:30 PM', min: 180, was: 240, st: 'cut', why: 'Some time was for another course', note: 'Wrote feedback on problems 3 and 4' }, { id: 'h4', t: 'MATH 150 Section 3, Quizzes', d: 'Fri, Jan 22', at: '2:00 to 5:00 PM', min: 180, note: 'Prepared the Quiz 1 answer key and rubric' },
  { id: 'h5', t: 'CS 160 Section 1, Questions and gradebook', d: 'Thu, Jan 21', at: '10:00 AM to 1:00 PM', min: 180, note: 'Answered 18 questions about loops, updated the gradebook' }, { id: 'h6', t: 'MATH 150 Section 3, Quizzes', d: 'Wed, Jan 20', at: '9:00 AM to 1:00 PM', min: 240, note: 'Reviewed the quiz questions with Prof. Duarte' }, { id: 'h7', t: 'CS 160 Section 1, Homework 1', d: 'Tue, Jan 19', at: '10:00 AM to 2:00 PM', min: 240, note: 'Graded problems 1 and 2 for the whole class', n: 70 },
    ].map(w => ({ who: ME, st: 'ok', ...w })), fix: {}, more: [], gone: [], rep: null, miss: '', alerts: [], applied: {}, relief: 0, seen: {},
    work: [{ id: 'w1', who: 'Alex R.', t: 'CS 160 Section 1, Quiz 3', k: 'cs-160-section-1-quiz-3', n: 60, a: 'a1', d: 'Tue, Jan 26', at: '1:00 to 4:00 PM', min: 180, st: 'sent', note: 'Graded questions 1 to 4, entered the scores' }, { id: 'w0', who: 'Alex R.', t: 'CS 160 Section 1, Homework 2', k: 'cs-160-section-1-homework-2', n: 60, a: 'a1', d: 'Mon, Jan 25', at: '9:00 AM to 12:00 PM', min: 180, st: 'ok', note: 'Graded problems 1 to 3 for the last 70 papers' }],
    past: [['Tue 26', 'MATH 150 Section 3 quizzes', 60], ['Wed 27', 'CS 107 makeup quiz', 180], ['Thu 28', 'MATH 150 Section 3 quizzes', 240], ['Thu 28', 'MATH 150 Section 3 Quiz 1', 67]],
    left: [{ id: 'l1', w: 'h3', parts: [['cs-160-section-1-homework-1', 60]], who: 'Alex R.', t: 'CS 160 Section 1, Homework 1', min: 60, wk: 1 }],
    req: [
      { id: 'r1', from: 'prof', t: 'Extra worker for CS 210', by: 'Prof. Chen, Thu, Jan 28', cost: 40, st: 'wait', why: 'The room has two doors.', act: { do: 'staff', ex: 'e3', n: 1, was: 4 } },
    ],
    chat: [
      { who: 'Prof. Chen', t: 'Please bring a photo ID today. Doors open at 1:45 PM.', at: '8:10 AM' },
      { who: 'Bo T.', t: 'I will be there at 1:40.', at: '8:32 AM' },
    ],
    oldChat: [{ who: 'Bo T.', t: 'All papers are with Prof. Chen.', at: 'Jan 20' }, { who: 'Prof. Chen', t: 'Thank you all.', at: 'Jan 20' }],
    'dm:Alex R.|Sam Ortiz': [{ who: 'Sam Ortiz', t: 'You can move next week\'s homework to Monday if that helps.', at: 'Yesterday' }], 'dm:Prof. Chen|Sam Ortiz': [{ who: 'Sam Ortiz', t: 'Thanks, the team for CS 107 looks good.', at: 'Jan 27' }],
    chk: { in: {}, out: {}, off: false, more: false }, sv: null, contest: '', last: 1080,
    note: {
      isa: [['Confirm your backup place', 'MATH 150 Section 3 Midterm got longer', 'x:e6:b'], ['You can claim first until 9:15 AM', 'CS 210 Lab exam has an open shift', 'x:e8:i'], ['Answer a question about overlapping time', 'Wednesday, 11:00 AM to 12:00 PM', 'g:q']],
      prof: [['A replacement is needed', 'CS 160 Section 1 Midterm, Wed 10:00 AM', 'p:e2'], ['Time to approve', 'Due Tuesday, 11:59 PM', 'p:g'], ['Choose what happens to 1 hour', 'After a corrected entry', 'p:l']],
      coord: [['CS 160 Section 1 Midterm has no cover yet', '4 people can claim first until 9:15 AM', 'c:e2'], ['Work past the weekly limit', '1 person, ended the week at 20 h 30', 'c:lim'], ['Approval ends Feb 5', '$60 of $200 not used', 'c:apr']],
      admin: [['A rule change needs your review', 'Travel time from 15 to 20 minutes', 'u:rule'], ['1 person has two accounts', 'Check before they\'re joined', 'u:two']],
      ta: [['Your week report is due', 'CS 210, by Sunday, 11:59 PM', 'grading.0.0', 1]],
      owner: [['1 job needs a look', 'A sync failed twice at Demo University', 'o:job'], ['Support access ends today', 'Demo University, 5:00 PM', 'o:sup']],
    },
    budget: 2140,
    rule: 'open',
  });
  Object.values(d.note).forEach(l => l.forEach(n => { n[3] = 1; })); return d;
}
const newN = role => st.show === 'empty' ? 0 : db.note[role].filter(n => n[3]).length;      // notices nobody has opened yet
const ME = 'Alex R.';
const X = id => db.ex.find(e => e.id === id);
const hm = m => { const h = Math.floor(m / 60), r = Math.round(m % 60); return r ? (h ? `${h} h ${String(r).padStart(2, '0')}` : `${r} min`) : `${h} h`; };
const mine = e => e.seats.includes(ME), myBk = e => e.bk.find(b => b.n === ME), open = e => e.seats.filter(s => !s).length;
const heldFor = (e, b) => b.held || e.min;
function week(w) {
  const booked = db.ex.filter(e => e.wk === w && mine(e) && !(e.id === 'e1' && (db.chk.out[ME] || db.miss === 'no'))).reduce((s, e) => s + e.min, 0);
  const held = db.ex.filter(e => e.wk === w && myBk(e)).reduce((s, e) => s + heldFor(e, myBk(e)), 0);
  const plan = db.alloc.filter(a => a.wk === w).reduce((s, a) => s + Math.max(0, a.min - a.log), 0);
  const other = w > 2 ? (jobSum() + qxSum(w)) * 60 : db.base[w] || 0, counted = db.counted[w] || 0;
  const all = counted + booked + held + plan + other;
  return { counted, booked, held, plan, other, all, left: Math.max(0, LIMIT - all) };
}
const wkName = Array.from({ length: 16 }, (_, w) => wkLabel(w)), wkSay = wkName.map((_, w) => ['This week', 'Next week'][w] || `In ${w} weeks`);
function tell(role, title, sub, go) {
  if (role === 'isa' && title === 'New exam open' && st.g['S11Send me2'] === false) return;   // they switched it off
  db.note[role].unshift([title, sub, go, 1]); }
const full = e => `${e.c} ${e.n}`;

// What the worker can do
function fits(e, extra) { const b = myBk(e); return week(e.wk).all - (b ? heldFor(e, b) : 0) + extra <= LIMIT; }
const isoOf = e => e.iso || (e.d === 'Today' ? TODAY : `2027-${String(1 + MON.indexOf(e.d.slice(5, 8))).padStart(2, '0')}-${e.d.slice(9).padStart(2, '0')}`);
const toMin = t => +t.slice(0, 2) * 60 + +t.slice(3), clock = t => { const m = toMin(t), H = Math.floor(m / 60); return `${H % 12 || 12}:${String(m % 60).padStart(2, '0')} ${H < 12 ? 'AM' : 'PM'}`; };
function span(e) { const m = e.t.match(/(\d+):(\d+)(?: (AM|PM))? to (\d+):(\d+) (AM|PM)/), f = (h, i, p) => (+h % 12 + (p === 'PM' ? 12 : 0)) * 60 + +i; return [f(m[1], m[2], m[3] || m[6]), f(m[4], m[5], m[6])]; }
// Something else at that time: another shift, a class, or time kept free
function clash(e) {
  const [s0, s1] = span(e), T0 = db.policy.travel, GP = db.policy.gap, near = db.ex.find(x => x !== e && x.d === e.d && mine(x) && span(x)[0] < s1 && s0 < span(x)[1]);
  if (near) return span(near)[0] < s1 && s0 < span(near)[1] ? `It's at the same time as your ${full(near)} shift.` : `It's ${s0 >= span(near)[1] ? s0 - span(near)[1] : span(near)[0] - s1} minutes from your ${full(near)} shift, in another building. You need ${T0} minutes to get there.`;
  const cl = db.classes.find(q => q[2] && q[2].split(' ').includes(DAY[dow(isoOf(e))]) && toMin(q[3]) < s1 + GP && s0 < toMin(q[4]) + GP); if (cl) return `This exam is too close to your ${cl[0]} class (${clock(cl[3])} to ${clock(cl[4])}). ${GP ? `You need ${GP} minutes before and after a class.` : ''}`;
  const fl = db.classes.find(q => q[1] && q[1] === isoOf(e) && (!q[5] || toMin(q[5]) < s1 + GP && s0 < toMin(q[6]) + GP)); if (fl) return fl[5] ? `It's too close to your ${fl[0]} final (${clock(fl[5])} to ${clock(fl[6])}).` : `Your ${fl[0]} final is on that day. Please add its time under Free time so that we can check for a conflict.`;
  const bl = db.blocks.find(b => DAY[dow(isoOf(e))] === b[0] && toMin(b[1]) < span(e)[1] && span(e)[0] < toMin(b[2])); if (bl) return `You marked this time as free (${bl[0]}, ${clock(bl[1])} to ${clock(bl[2])}). To change it, open Calendar.`;
  return '';
}
function blocked(e) {
  if (e.opens) return `It opens to everyone on ${e.opens}.`;
  if (e.barred) return 'You dropped this exam, so you can\'t come back to it, also not as a backup.';
  if (db.classes.some(q => q[0] === baseC(e.c))) return `You're taking ${baseC(e.c)}, so you can't work at its exam.`;
  { const no = clash(e); if (no) return no; }
  if (db.chk.out[ME] && db.sv == null && X('e1') && mine(X('e1'))) return 'First answer the short question about CS 107 Quiz 3. It\'s under Shifts.';
  const others = db.ex.filter(x => x !== e && x.wk === e.wk && (mine(x) || myBk(x) || x.asked)), been = worked().filter(w => wkOf(isoOf(w)) === e.wk && !db.ex.some(x => full(x) === w.t && mine(x))).length;
  
  { const day = others.filter(x => x.d === e.d); if (day.length >= db.policy.perDay) return `You already have ${full(day[0])} that day. The limit is ${db.policy.perDay} ${db.policy.perDay === 1 ? 'shift' : 'shifts'} a day.`; if (day.some(x => span(x)[0] < span(e)[1] && span(e)[0] < span(x)[1])) return `It's at the same time as ${full(day.find(x => span(x)[0] < span(e)[1] && span(e)[0] < span(x)[1]))}.`; }
  if (others.length + been >= db.policy.perWeek) return `You already have ${others.length + been} shifts that week. The limit is ${db.policy.perWeek}.`;
  if (e.asked) return 'You asked to go over 20 hours. The shift is held for you until Sam Ortiz decides.';
  if (!fits(e, e.min)) return `It would take that week to ${hm(week(e.wk).all + e.min)}. The limit is 20 hours.`;
  return '';
}
const unlist = e => { e.bk = e.bk.filter(b => b.n !== ME); e.int = e.int.filter(n => n !== ME); };
const turnOf = e => e.first || e.int;                    // who was on the list when the shift opened: joining later doesn't jump the line
function claim(e) {
  if (mine(e)) return 'This shift is already yours.';
  if (e.stage === 'int' && !turnOf(e).includes(ME)) return 'The interested list goes first until 9:15 AM. After that it\'s open to everyone.';
  const why = blocked(e); if (why) return why;
  if (!open(e)) return 'Someone else just took the last shift. You can be a backup.';
  unlist(e); e.moved = ''; e.seats[e.seats.indexOf(null)] = ME; if (!open(e)) e.stage = null;
  if (e.prof === 'Prof. Chen') tell('prof', `${full(e)}: a shift was filled`, `${e.seats.length - open(e)} of ${e.seats.length} workers`, 'p:' + e.id);
  if (e.dept === 'CS') tell('coord', `${full(e)}: a shift was filled`, `${e.seats.length - open(e)} of ${e.seats.length} workers`, 'c:' + e.id);
  return 'The shift is yours. We added it to your calendar.';
}
function backup(e) {
  if (mine(e)) return 'This shift is already yours.'; if (myBk(e)) return `You are already a backup. You are number ${e.bk.indexOf(myBk(e)) + 1} in line.`;
  if (e.barred) return blocked(e);
  if (db.ex.filter(myBk).length >= db.policy.places) return `You already have ${db.policy.places} backup places. Please give up one before you add another.`;
  { const why = fits(e, e.min) ? blocked(e) : ''; if (why) return why; }
  if (!fits(e, e.min)) return `Holding ${hm(e.min)} would take that week over 20 hours. You can still be on the interested list.`;
  e.int = e.int.filter(n => n !== ME); e.bk.push({ n: ME, ok: true });
  return `You are a backup, number ${e.bk.length} in line. ${hm(e.min)} is reserved for you.`;
}
function unstar(e) { e.int = e.int.filter(n => n !== ME); return 'Removed from Interested.'; }
function interest(e) { const n = starN(), m = db.policy.stars; if (!e.int.includes(ME)) { if (n >= m) return `You can mark up to ${m} exams as Interested. Please remove one first.`; e.int.push(ME); } return `Added to Interested, ${starN()} of ${m}. No hours are reserved.`; }
const starN = () => db.ex.filter(x => x.int.includes(ME) && isoOf(x) >= TODAY && !mine(x)).length, bkN = () => db.ex.filter(x => myBk(x)).length;
function confirmAgain(e) {
  const b = myBk(e), no = clash(e); if (no) return no; if (!fits(e, e.min)) return `This exam needs ${hm(e.min)}, which does not fit that week. You keep your backup place, but you would be skipped.`;
  b.ok = true; b.held = 0; b.again = ''; return `Confirmed. You kept place ${e.bk.indexOf(b) + 1} of ${e.bk.length}.`;
}
// A place Alex can no longer keep is given back right away
function freeClashes() { const l = db.ex.filter(e => myBk(e) && clash(e)); l.forEach(unlist); const h = db.ex.filter(e => e.asked && (clash(e) || db.classes.some(z => z[0] === baseC(e.c)))); h.forEach(e => { const z = db.req.find(z => z.st === 'wait' && z.act && z.act.do === 'over' && z.act.ex === e.id); if (z) withdraw(z); }); return (l.length ? ` You're no longer a backup for ${l.map(full).join(' and ')}.` : '') + (h.length ? ` We took back your request for ${h.map(full).join(' and ')}.` : ''); }
function giveUp(e) { const m = hm(heldFor(e, myBk(e))); unlist(e); return `You're no longer a backup. ${m} is free again.`; }
// Backups are asked in order, and each one is checked again at that moment. Inside 6 hours their places have ended (v18.2).
const toGo = e => (Date.parse(isoOf(e)) - Date.parse(TODAY)) / 6e4 + span(e)[0] - mins(NOW[db.moment]);
function promote(e, i) {
  for (const b of [...e.bk]) {
    if (!b.ok) continue;
    if (b.n === ME) {
      const no = e.barred ? 'barred' : blocked(e);
      if (no && !/short question/.test(no)) { unlist(e); if (!e.barred) tell('isa', 'Your backup place has ended', `${full(e)} no longer fits your week`, 'n'); if (e.dept === 'CS') tell('coord', 'A backup was skipped', `${full(e)}, no longer available`, 'c:' + e.id); continue; }
      unlist(e); e.moved = ''; e.given = true; tell('isa', 'You have a new shift', `${full(e)}, ${e.d}`, `x:${e.id}:c`);
    }
    e.seats[i] = b.n; e.bk = e.bk.filter(q => q !== b); if (!open(e)) e.stage = null; return b;
  }
  return null;
}
function vacate(e, i) {
  e.seats[i] = null; const late = toGo(e) < db.policy.cut * 60, b = late ? null : promote(e, i);
  if (b) {
    if (e.prof === 'Prof. Chen') tell('prof', `${full(e)}: a backup took over`, 'You don\'t need to do anything', 'p:' + e.id);
    if (e.dept === 'CS') tell('coord', `${full(e)}: backup promoted`, `${b.n} has the shift now`, 'c:' + e.id);
    return true;
  }
  if (late) { if (myBk(e)) tell('isa', 'Your backup place has ended', `${full(e)} starts in less than ${db.policy.cut} hours`, 'n'); e.bk = []; }
  e.first = [...e.int]; e.stage = toGo(e) > 1440 && e.int.length ? 'int' : null; if (e.int.includes(ME) && !e.barred) tell('isa', e.stage ? `You can claim first until ${e.till = clk(NOWMIN[db.moment] + db.policy.window)}` : 'A spot is open', full(e), `x:${e.id}:i`);
  if (e.prof === 'Prof. Chen') tell('prof', `${full(e)}: a replacement is needed`, 'The spot is open. We\'re looking, or you can add your TA', 'p:' + e.id);
  if (e.dept === 'CS') tell('coord', `${full(e)} needs cover`, late ? `Less than ${db.policy.cut} hours left. Please assign someone` : 'No backup could take it', 'c:' + e.id);
  return false;
}
function drop(e) { e.barred = true; const ok = vacate(e, e.seats.indexOf(ME)); return ok ? 'You dropped this shift. A backup has taken it.' : `You dropped this shift. ${e.stage === 'int' ? 'We\'re asking the interested list.' : 'It\'s open to everyone now.'}`; }
function switchTo(a, b) {
  const keep = JSON.stringify(db); unlist(a);
  if (blocked(b) || !open(b)) { db = JSON.parse(keep); return 'The new shift didn\'t work, so nothing changed. You kept your place.'; }
  return claim(b) + ` Your ${full(a)} backup place was given up.`;
}

// Check-in, check-out
// Everyone has their own code (P-21, P-47), so nobody can check in for a friend.
const CODE_IN = '482913', CODE_OUT = '771204', CODES = { in: { 'Alex R.': CODE_IN, 'Bo T.': '305718', 'Cam L.': '914206', 'Dee R.': '550192' }, out: { 'Alex R.': CODE_OUT, 'Bo T.': '640385', 'Cam L.': '128857', 'Dee R.': '733460' } };
const NOW = { am: '9:00 AM', get in() { return clk(examStart() - 13); }, get during() { return clk(examStart() + 30); }, get end() { return clk(examEnd() + 2); } };
const examStart = () => X('e1') ? span(X('e1'))[0] : 840, opensAt = () => clk(examStart() - db.policy.ciOpen), shutsAt = () => clk(examStart() + db.policy.ciClose + (db.chk.more ? db.policy.ciExt : 0));
const examEnd = () => X('e1') ? span(X('e1'))[1] : 900;
function setMoment(m) {
  db.moment = m; const k = db.chk, late = m === 'during' || m === 'end';
  db.ex.forEach(e => { if (m !== 'am' && e.stage === 'int') { e.stage = null; e.wasInt = true; } else if (m === 'am' && e.wasInt && open(e)) { e.stage = 'int'; e.wasInt = false; } });   // the head start ends at 9:15 AM
  if (m !== 'am') { db.note.isa = db.note.isa.filter(n => !/claim first/.test(n[0])); db.note.coord.forEach(n => { if (/claim first/.test(n[1])) n[1] = 'Open to everyone now'; }); }
  if (m !== 'am') k.in['Bo T.'] = k.in['Bo T.'] || clk(examStart() - 14);
  if (m === 'during' || m === 'end') k.in['Cam L.'] = k.in['Cam L.'] || clk(examStart() + 4);
  if (m === 'end') k.out['Bo T.'] = k.out['Bo T.'] || clk(examEnd() + 1);
}
// Being there settles an open request to drop
function stayIn() { const z = db.req.find(q => q.st === 'wait' && q.act && q.act.do === 'drop' && q.act.ex === 'e1'); if (z) withdraw(z); return !!z; }
function checkIn(code) {
  if (db.chk.in[ME]) return `You're already checked in, ${db.chk.in[ME]}.`;
  if (db.moment === 'am') return `Check-in opens at ${opensAt()}.`;
  code = String(code || '').replace(/\D/g, ''); if (code.length !== 6) return 'The code has 6 digits.';
  if (db.moment !== 'in') return `Check-in closed at ${shutsAt()}. Ask Prof. Chen to mark you present.`;
  if (Object.values(CODES.in).includes(code) && code !== CODE_IN) return 'That\'s someone else\'s code. Ask Prof. Chen to show yours.';
  if (code !== CODE_IN) return 'That code isn\'t right. It changes every minute, so check the screen again.';
  db.chk.in[ME] = NOW[db.moment]; const shut = stayIn(); tell('prof', 'Alex R. checked in', `CS 107 Quiz 3, ${NOW[db.moment]}`, 'p:chk'); return `You're checked in, ${NOW[db.moment]}.${shut ? ' Your request to drop is closed.' : ''}`;
}
function checkOut(code) {
  if (db.chk.out[ME]) return leave0();
  if (db.moment !== 'end') return 'You can check out when the exam ends.';
  code = String(code || '').replace(/\D/g, ''); if (code !== CODE_OUT) return 'That code isn\'t right. Ask your professor to show the end code.';
  return leave0(NOW.end);
}
function leave0(at) {
  if (db.chk.out[ME]) return `Already checked out at ${db.chk.out[ME]}. ${stayed()} minutes counted.`;
  db.chk.out[ME] = at; if (!allow(1)) db.sv = 'off'; const m = stayed(); db.counted[0] += m; db.nout = db.nout && 'done'; tell('prof', 'Alex R. checked out', `CS 107 Quiz 3, ${m} minutes`, 'p:chk'); return `Checked out. ${m} minutes counted.`;
}

// From the start of the exam, or from when you came if that was later, until you left
const mins = t => { const [, h, m, p] = /(\d+):(\d+) (AM|PM)/.exec(t); return (+h % 12 + (p === 'PM' ? 12 : 0)) * 60 + +m; }, countFrom = () => Math.max(examStart(), mins(db.chk.in[ME] || clk(examStart()))), stayed = () => mins(db.chk.out[ME]) - countFrom() - outMin(ME, mins(db.chk.out[ME]));
// Grading time
const SKIND = ['Grading', 'Office hours', 'Questions and email', 'Preparing materials', 'Meeting with the professor', 'Something else'], kindsW = c => planOn(deptN(c)) ? KINDS : SKIND;
const KINDS = ['Course questions and email', 'Checking the gradebook', 'Preparing materials', 'Meeting with the professor', 'Something else'];
function logTime(a, day, start, min, what = {}) {
  min = Math.round(+min); if (!start) return 'Add the time you started.';
  if (!(min > 0 && min <= 600)) return 'Add how many minutes you worked, up to 600.';
  const it0 = what.k && db.items.find(z => z.id === what.k), x = what.off ? min : 0, over = false, h = +start.slice(0, 2), m0 = +start.slice(3), f = x => { x %= 1440; const H = Math.floor(x / 60); return `${H % 12 || 12}:${String(x % 60).padStart(2, '0')} ${H < 12 ? 'AM' : 'PM'}`; };
  a.off = (a.off || 0) + x; a.log += min - x; db.counted[a.wk] += min;
  db.work.unshift({ id: 'w' + (db.work.length + 1) + Date.now(), who: ME, t: `${a.t}, ${what.t || 'Homework 2'}`, k: what.k || '', n: what.n || 0, note: what.note || '', off: !!what.off, x, a: a.id, d: day, at: between(h * 60 + m0, h * 60 + m0 + min), min, st: 'sent', after: Math.max(0, Math.round((Date.parse(TODAY) - Date.parse(isoOf({ d: day }))) / 864e5)) });
  tell('prof', 'Time to approve', `Alex R., ${a.t}, ${what.t || 'Homework 2'}, ${hm(min)}`, 'p:g');
  { const w0 = db.work[0], days = new Set(db.work.filter(q => q.after > 0 && q !== w0).map(q => q.d)); if (w0.after > 0 && !days.has(w0.d)) { const n = days.size + 1; if (n === db.policy.late1) tell('prof', 'Several late entries', `Alex R., ${n} days in 30`, 'p:g'); if (n === db.policy.late2) { tell('prof', 'Several late entries', `Alex R., ${n} days in 30`, 'p:g'); tell('coord', 'Several late entries', `Alex R., ${n} days in 30. Have a friendly talk first`, 'n'); } } }
  if (week(a.wk).all > LIMIT) { tell('coord', 'Work past the weekly limit', `Alex R., ${hm(week(a.wk).all)}`, 'c:lim'); return 'Recorded. This takes you past 20 hours, so your coordinator was told. All of your time is kept.'; }
  return over ? 'Recorded. It\'s more than planned, so Prof. Chen will review it.' : 'Logged. Your week is up to date.';
}
function decide(w, how, min, why) {
  if (how === 'ok') { w.st = 'ok'; tell('isa', 'Your time was approved', `${w.t}, ${hm(w.min)}`, 'g:a1'); return 'Approved.'; }
  if (!why) return 'Choose a reason first.'; w.cutOn = TODAY;
  const cut = how === 'no' ? w.min : Math.min(w.min, Math.max(0, w.min - Math.round(+min || 0)));
  if (!cut) return 'Enter the corrected minutes. It must be less than was logged.';
  const cx = Math.min(cut, w.x || 0), cl = cut - cx; w.x = (w.x || 0) - cx; w.cut = [cx, cl]; w.was = w.was || w.min; w.min -= cut; w.st = 'cut'; delete w.acc; w.why = why; w.rej = how === 'no';
  const a = db.alloc.find(q => q.id === w.a); if (a) { a.off = (a.off || 0) - cx; a.log -= cl; a.min -= cl; } const src = db.items.find(q => q.id === w.k); if (src && src.split[w.who]) { src.split[w.who] = Math.max(0, src.split[w.who] - cl); if (!src.split[w.who]) delete src.split[w.who]; } db.counted[0] -= cut;
  if (cl) db.left.unshift({ id: 'l' + Date.now(), w: w.id, parts: [[w.k, cl]], who: w.who, t: w.t, min: cl, wk: 1 });
  tell('isa', how === 'no' ? 'Your time wasn\'t approved' : 'Your time was corrected', `${w.t}: ${hm(cut)} removed. Reason: ${why}`, `g:cut:${w.id}`);
  return `${hm(cut)} removed.${!cl ? '' : ' Next, choose what happens to that work under Leftover hours.'}`;
}
function settle(l, pick) {
  if (!db.left.includes(l)) return 'That\'s already settled.';
  if (pick == null) return 'Choose what should happen first.';
  if (pick === 1 && week(1).all + l.min > LIMIT) return 'Alex doesn\'t have room next week. Pick someone else, or release it.';
  db.left = db.left.filter(q => q !== l); const first = db.items.find(i => l.parts && l.parts[0] && i.id === l.parts[0][0]), name = first ? first.t : l.t.split(', ')[1] || l.t;
  if (l.gave) l.parts.forEach(([id, m]) => { const i = db.items.find(q => q.id === id); if (i) i.short = Math.max(0, i.short - m); });       // it's no longer waiting there
  if (pick === 0) { const m = Math.round(l.min / 60 * db.policy.rate); db.budget += m; return st.role === 'prof' ? 'Released. Nobody has to do this work.' : `Released. $${m} is back in the budget.`; }
  const who = pick === 1 ? ME : 'Cam L.', x = { ...newItem('CS 160 Section 1', { id: 'again-' + l.id, t: `${name}, ${l.gave ? 'handed on' : 'again'}`, due: '2027-02-07', turn: 0, fixed: l.min, who, ok: true, src: l.gave ? 'Handed on by Prof. Chen' : 'Given back after a correction' }), split: { [who]: l.min }, from: l.w || '' }; db.items.push(x);
  if (pick === 1) { db.alloc.find(a => a.id === 'a2').min += l.min; tell('isa', `${hm(l.min)} of work is yours again`, `CS 160 Section 1, ${name}, next week`, 'g:a2'); return `Given back to ${l.who} for next week.`; }
  return `Cam L. has it now: ${name}, next week.`;
}

// Exams, requests, messages
// One per 35 up to 140, each with a little slack, then one more per 50 (Q41, Q56)
function need(n, tol = db.policy.tol) {
  n = +n || 0; const r = db.policy.ratio;
  for (let k = 1; k <= 4; k++) if (n <= r * k + (tol ? tol - 1 : 0)) return k;
  return 4 + Math.max(1, Math.ceil((n - r * 4) / db.policy.step));
}
const ruleSay = () => `1 per ${db.policy.ratio}, with ${db.policy.tol} spare`;
const ROOMS = { 'Hall 101': 160, 'Hall 120': 140, 'Hall 405': 120, 'Hall 214': 80, 'Hall 310': 70, 'Lab 2': 40 };
function postExam(f) {
  const day = f.day || '', from = toMin(f.start || '13:00'), min = Math.round(+(f.len ?? 60)), st0 = Math.round(+f.students), room = f.room || 'Hall 214', c = f.course || 'CS 210', nm = (f.name || '').trim().slice(0, 40);
  if (!nm) return 'Give the exam a name.';
  if (!isIso(day)) return 'Choose the day.'; if (day <= TODAY) return 'Choose a day after today.'; if (day > SEM.finals[1]) return 'That day is after the semester ends.'; if (inBreak(day)) return 'That day is in spring break.';
  if (!(min >= 10 && min <= 360)) return 'Choose 10 to 360 minutes.'; if (from < 420 || from + min > 1320) return 'Choose a time between 7:00 AM and 10:00 PM.';
  if (!(st0 > 0 && st0 <= 2000)) return 'Add the number of students.';
  if (db.ex.some(q => q.c === c && q.n.toLowerCase() === nm.toLowerCase())) return `${c} ${nm} is already posted.`;
  const f2 = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`, a = clock(f2(from)), b = clock(f2(from + min)), e = { id: 'n' + Date.now(), iso: day, c, n: nm, d: label(day), t: `${a.slice(-2) === b.slice(-2) ? a.slice(0, -3) : a} to ${b}`, min, wk: wkOf(day), room, prof: 'Prof. Chen', dept: 'CS', by: clock(f2(from - 15)), st: st0, seats: Array(withP(planAt(day), () => need(st0))).fill(null), bk: [], int: [], isNew: true, opens: '' };
  const taken = db.ex.find(q => q.room === room && isoOf(q) === day && span(q)[0] < from + min && from < span(q)[1]); if (taken) return `${room} is taken then by ${full(taken)}.`;
  const cap = f.cap || ROOMS[room]; if (st0 > cap) { Object.assign(db.draft, { c, n: nm, day, start: f.start || '13:00', len: min, st: st0, groups: 1, rooms: [room], leads: [], lead: '' }); return `${room} holds ${cap}, so ${st0 - cap} ${st0 - cap === 1 ? 'student has' : 'students have'} no seat. Choose a bigger room, or continue under Several rooms. Your draft is saved there.`; }
  const opens = addDays(day, -db.policy.ahead); if (opens > TODAY) { e.opens = label(opens); e.openIso = opens; }
  db.ex.push(e); const i = db.items.find(q => q.id === f.from) || db.items.find(q => q.c === c && q.t.toLowerCase() === nm.toLowerCase()); if (i) { e.item = i.id; const more = i.exam && X(i.exam) && X(i.exam) !== e; if (!more) i.exam = e.id; if (more) i.ok = true; else if (i.ok && i.due !== day) { i.due = day; share(i); } else if (!i.ok) accept(i, day); }
  if (!e.opens) tell('isa', 'New exam open', `${full(e)}, ${e.d}`, `x:${e.id}:o`); tell('coord', 'New exam posted', `${full(e)}, ${e.seats.length} workers needed`, 'c:' + e.id); f.name = f.students = f.day = f.from = '';
  return `Posted. ${e.seats.length} ${e.seats.length === 1 ? 'worker is' : 'workers are'} needed. ${e.opens ? `It opens to ISAs on ${e.opens}. You can change it yourself until then.` : 'ISAs can claim it now.'}`;
}
function moveExam(e, t) {
  if (!t) return 'Choose the new time.'; if (began(e)) return 'People have already checked in, so the time can\'t change now.';
  const was = e.t; if (e.moved !== 'ask') e.old = was; e.t = t; e.conf = 0; e.by = clk(span(e)[0] - 15); e.moved = mine(e) ? 'ask' : ''; e.given = false; e.bk.forEach(b => { b.ok = false; b.why = 'hasn\'t confirmed the new time'; b.again = b.again || was; });
  if (mine(e)) tell('isa', `${full(e)} moved`, `Now ${t}. Does it still work for you?`, 'x:' + e.id + ':c'); else if (myBk(e)) tell('isa', 'Confirm your backup place', `${full(e)} moved to ${t}`, 'x:' + e.id + ':b'); else if (e.asked || e.int.includes(ME)) tell('isa', `${full(e)} moved`, e.asked ? `Now ${t}. Your request is still with Sam Ortiz` : `Now ${t}. You're still on the interested list`, `x:${e.id}:${e.asked ? 'o' : 'i'}`); tell('coord', `${full(e)} moved`, `Now ${t}`, 'c:' + e.id);
  return 'Moved. Everyone affected is asked to confirm. Nobody is penalised for saying no.';
}
const began = e => e.id === 'e1' && Object.keys(db.chk.in).length > 0;
function cancelExam(e) { if (began(e)) return 'People have already checked in, so it can\'t be cancelled now. Their time counts.'; const had = mine(e) || myBk(e) || e.int.includes(ME) || e.asked; db.req.forEach(z => { if (z.st === 'wait' && z.act && z.act.ex === e.id) z.st = 'no'; }); if (mine(e)) db.gone.unshift([full(e), when(e)]); db.ex = db.ex.filter(q => q !== e); db.items.forEach(i => { if (i.exam === e.id) i.exam = ''; }); if (had) tell('isa', `${full(e)} was cancelled`, 'Your hours are free again', 'n'); tell('coord', `${full(e)} was cancelled`, e.d, 'n'); return `${full(e)} is cancelled. Everyone was told.`; }
function assign(e, who) {
  if (!who) return 'Choose a person first.';
  if (who === ME && blocked(e)) return 'Alex can\'t take it: ' + blocked(e).replace('You need', 'Travel takes').replace(/You dropped.*/, 'Alex dropped this exam.').replace('You have', 'Alex has').replace('your', 'another');
  if (!open(e)) return 'All shifts are filled.';
  { const no = who !== ME && outside(who, e); if (no) return no; }
  if (who === ME) { unlist(e); tell('isa', 'You were given a shift', `${full(e)}, ${e.d}`, 'x:' + e.id + ':s'); }
  e.seats[e.seats.indexOf(null)] = who; e.bk = e.bk.filter(b => b.n !== who); e.int = e.int.filter(n => n !== who); if (!open(e)) e.stage = null;
  if (e.prof === 'Prof. Chen') tell('prof', `${full(e)}: a shift was filled`, 'Your coordinator assigned someone', 'p:' + e.id);
  return `${who} has the shift and was told.`;
}
function ask(from, t, why, cost, act) {
  if (!(t || '').trim()) return 'Say what you need.'; if (hasStudents(`${t} ${why || ''}`)) return { keep: 'Please take out student IDs or emails.' };
  db.req.unshift({ id: 'r' + Date.now(), from, t: t.trim().slice(0, 80), by: from === 'isa' ? 'Alex R., today' : 'Prof. Chen, today', cost: cost || 0, st: 'wait', why: (why || '').slice(0, 200), act });
  tell('coord', 'New request', t.trim().slice(0, 60), 'c:req'); return 'Sent to Sam Ortiz. You can follow it in your requests.';
}
// More or fewer workers: the seat and its money change together, or neither does
function askStaff(e, n, why) {
  if ((why || '').trim().length < 4) return { keep: 'Say why, in a few words.', at: 'sxw' };
  if (n < 0 && e.seats.length < 2) return { keep: 'An exam needs at least one worker.' };
  if (db.req.some(z => z.st === 'wait' && z.act && z.act.do === 'staff' && z.act.ex === e.id && z.by.endsWith('today'))) return { keep: 'You already asked for a change to this exam. Sam Ortiz is deciding.' };
  return ask('prof', `${n < 0 ? 'One fewer' : 'One more'} worker for ${full(e)}`, why, seatCost(e) * n, { do: 'staff', ex: e.id, n, was: e.seats.length });
}
const seatCost = e => Math.round(e.min / 60 * withP(planAt(isoOf(e)), () => db.policy.rate));
// Some requests carry the change itself, so approving one does it
function carry(r, ok) {
  const a = r.act, e = a && X(a.ex); if (!a) return ''; if (a.ex && !e) return ok ? 'That exam no longer exists.' : '';
  if (a.do === 'staff') {
    if (!ok) return 'Declined. They were told, and the exam stays as it is.';
    if (e.seats.length !== a.was) return `That exam no longer has ${a.was} shifts, so this request is out of date. Nothing changed.`;
    if (a.n > 0) { e.seats.push(null); return `Approved. ${full(e)} has ${e.seats.length} shifts now, and $${r.cost} is set aside for the new one.`; }
    const i = e.seats.lastIndexOf(null); if (i < 0) { r.st = 'wait'; return 'Every shift is taken. Release someone first, then approve this.'; }
    e.seats.splice(i, 1); if (!open(e)) e.stage = null; return `Approved. ${full(e)} has ${e.seats.length} shifts now, and $${-r.cost} is back in the budget.`;
  }
  if (a.do === 'extend') { if (!ok) return 'Declined. The exam ends as planned.'; if (db.moment === 'end') return 'That exam has ended, so nothing changed. It no longer exists as a request.'; const [x0, x1] = span(e); e.t = between(x0, x1 + a.m); e.min += a.m; tell('isa', `${full(e)} runs longer`, `Until ${clk(x1 + a.m)}. Tell us if you can't stay.`, 'x:e1:s'); return `Approved. The exam ends at ${clk(x1 + a.m)}.`; }
  if (a.do === 'over') {
    e.asked = false; const i = e.seats.indexOf('On hold'); if (i < 0) return ok ? 'That shift is gone.' : '';
    if (!ok) { e.seats[i] = null; return 'Declined. The shift is open again.'; }
    { e.asked = false; const no = blocked(e); if (no && !/limit is 20|short question/.test(no)) { e.seats[i] = null; return `Alex can no longer take it. ${no.replace(/\byour\b/g, 'their').replace(/^You're/, 'Alex is').replace(/^You /, 'Alex ').replace(/\byou\b/g, 'Alex').replace(/\bYou\b/g, 'Alex')}`; } }
    const extra = Math.max(0, week(e.wk).all + e.min - LIMIT), al = db.alloc.find(q => q.wk === e.wk); if (extra > (al ? al.min - al.log : 0)) { e.asked = true; r.st = 'wait'; return 'Alex no longer has that much planned work left to lower.'; }
    if (extra) { takeWork(e.wk, extra); al.min -= extra; } unlist(e); e.seats[i] = ME; if (extra) tell('prof', 'Planned work was lowered', `Alex R., ${hm(extra)} less in the week of ${wkName[e.wk]}`, 'p:g'); if (!extra) return 'Approved. Alex has the shift, and it fits the week.'; return `Approved. Alex has the shift, and the planned work that week is ${hm(extra)} lower, so it stays at 20 hours.`;
  }
  if (!ok) { if (a.do === 'bkout' && myBk(e)) myBk(e).out = 0; if (a.do === 'drop') e.late = false; if (a.do === 'dispute') { const w = entryOf(a.w); if (w) w.disp = 'no'; } return 'Declined. They were told, and nothing changes.'; }
  if (a.do === 'dispute') { const w = entryOf(a.w); if (w && w.kept) { r.st = 'wait'; return 'Check-in already counts that time, so it can\'t count twice. Decline it, or correct the exam first.'; } return w && w.was ? `Approved. ${hm(restore(w))} counts again in ${a.t}.` : 'That entry no longer exists.'; }
  if (a.do === 'time') {
    const z = worked().find(q => q.t === a.t); if (!z) return 'That exam no longer exists.'; const wk = wkOf(isoOf(z));
    const twice = doubled(z.d, a.a, a.b) || worked().some(q => q !== z && q.d === z.d && q.t !== z.t && q.a < a.b && a.a < q.b); if (twice) { r.st = 'wait'; return `Alex has other recorded time then. Settle that first, so nothing counts twice.`; }
    const min = a.b - a.a - (z.t === 'CS 107 Makeup quiz' && db.flags.ovlCut ? 60 : 0), diff = min - z.min; db.fix[a.t] = [a.a, a.b, min]; if (wk === 0) db.counted[0] += diff; else db.last += diff;
    const all = wk === 0 ? week(0).all : db.last; if (diff > 0 && all > LIMIT) tell('coord', wk === 0 ? 'Past the weekly limit' : 'Last week went past the limit', `Alex R., ${hm(all)}`, 'c:lim');
    return `Approved. ${a.t} now counts ${hm(min)}, was ${hm(z.min)}.${diff > 0 && all > LIMIT ? ` That week is at ${hm(all)}.` : ''}`;
  }
  if (a.do === 'note') { db.flags['fb' + a.i] = 1; return 'Approved. The note is taken off Alex\'s page.'; }
  if (a.do === 'camp') { db.more.push([a.n, a.h]); db.base = [0, 1, 1].map(k => k * (db.lib + db.more.reduce((n, q) => n + q[1], 0)) * 60); return `Confirmed. ${a.n} counts ${a.h} h a week from next week.${week(1).all > LIMIT ? ' That puts next week past 20 h. See People, Limits.' : ''}`; }
  if (a.do === 'lib') { db.lib = a.h; db.base = [0, 1, 1].map(k => k * (a.h + db.more.reduce((n, q) => n + q[1], 0)) * 60); const past = [1, 2].filter(w => week(w).all > LIMIT); past.forEach(w => tell('coord', 'Past the weekly limit', `Alex R., ${wkName[w]}, ${hm(week(w).all)}`, 'c:lim')); return `Confirmed. Alex's weeks now count ${a.h} library hours.${past.length ? ` That puts ${past.length === 1 ? 'a week' : `${past.length} weeks`} past 20 h. See People, Limits.` : ''}`; }
  if (a.do === 'hoursMany') { const l = a.items.map(id => db.items.find(i => i.id === id)).filter(i => i && i.short); if (!l.length) return 'Everything has a person already.'; const n = l.filter(i => { const x = carry({ ...r, act: { do: 'hours', item: i.id, min: i.short } }, ok); return !i.short || !/no longer|nothing/i.test(x || ''); }).length; return `Approved. ${n} ${n === 1 ? 'item has' : 'items have'} more hours now.`; }
  if (a.do === 'hours') {
    const i = db.items.find(q => q.id === a.item); if (!i) return 'That task no longer exists.'; const w = wOf(i), al = i.c === 'CS 160 Section 1' && db.alloc.find(q => q.wk === w);
    if (al && week(w).all + a.min <= LIMIT) al.min += a.min; else { const p = peopleOf(i.c).find(q => q !== ME); const k = [i.c, p, w].join(); db.plus[k] = (db.plus[k] || 0) + a.min; }
    const had = i.split[ME] || 0; { const x = giveTo(i, i.who, true); i.split = x.split; i.short = x.short; } if ((i.split[ME] || 0) !== had) tell('isa', `${i.c}, ${i.t}: your share changed`, `${papersIn(i)}`, 'g:later'); return `Approved. ${i.c} ${i.t}: ${splitSay(i)}.`;
  }
  if (a.do === 'urgent') { db.extra.push({ id: 'x' + Date.now(), t: a.t, by: a.by, min: a.min }); tell('isa', 'Extra work is open', `${a.t}, ${hm(a.min)}`, `g:x:${a.t}`); return 'Approved. Everyone cleared for the course can take a part.'; }
  if (a.do === 'job') { db.jobs.push({ t: a.t, h: a.h, end: a.end }); tell('isa', 'New job opening', a.t, 'h:job'); return 'Approved. The job is open for applications.'; }
  if (a.do === 'walkin') { db.oth.push({ id: 'w' + Date.now(), who: a.who, t: `${full(e)}, walk-in`, d: 'Fri, Jan 29', at: e.t, min: e.min, st: 'ok', note: 'Came for someone else. Photo ID checked by Prof. Chen' }); return `Approved. ${a.who} is paid for ${hm(e.min)}.`; }
  if (a.do === 'sup') { e.sup = 'Dana Whitfield'; return 'Approved. Dana Whitfield runs this exam.'; }
  if (a.do === 'bkout') { if (!myBk(e)) return 'Alex no longer has that place.'; unlist(e); return 'Approved. Alex is no longer a backup, and the hours are free again.'; }
  if (a.do === 'drop') { if (!mine(e)) return 'Alex no longer has that shift.'; if (e.id === 'e1' && db.chk.in[ME]) { e.late = false; return 'Alex has already checked in, so the shift stays.'; } drop(e); return 'Approved. It\'s recorded as a late drop.'; }
  if (a.do === 'move') return a.day ? moveTo(e, a) : moveExam(e, a.t);
  if (a.do === 'sharec') return shareOk(a);
  if (a.do === 'cancel') return cancelExam(e);
  if (a.do === 'swap') { const i = e.seats.indexOf(a.who); if (i < 0) return 'That person no longer has the shift.'; if (e.id === 'e1' && db.chk.in[a.who]) return `${a.who} has already checked in, so the shift stays.`; release(e, a.who); return `Approved. ${a.who} was released, and it isn't a drop.`; }
  return '';
}
function release(e, who) { vacate(e, e.seats.indexOf(who)); if (who === ME) tell('isa', 'You were released from a shift', `${full(e)}. This doesn't count as a drop.`, 'n'); }
function askOver(e, why) {
  if (e.asked) return 'Your request is already with Sam Ortiz.'; if (mine(e)) return 'This shift is already yours.';
  const i = e.seats.indexOf(null); if (i < 0) return 'Someone else just took the last shift.';
  e.asked = true; e.seats[i] = 'On hold'; ask('isa', `Go over 20 hours: ${full(e)}`, `${hm(week(e.wk).all + e.min)} in the week of ${wkName[e.wk]}. ${why}.`, 0, { do: 'over', ex: e.id }); return 'Sent to Sam Ortiz. The shift is held for you until tomorrow, 9:00 AM.';
}
const GONE = /no longer (exists|has|take)|already checked in|^That shift is gone/;
function answer(r, ok) {
  if (r.st !== 'wait') return 'That request is already decided.'; if (ok && r.cost > db.budget) return 'The budget can\'t cover it, so nothing changed.';
  r.st = ok ? 'yes' : 'no'; const did = carry(r, ok); if (r.st === 'wait') return did;
  if (ok && GONE.test(did)) { r.st = 'no'; tell(r.from, 'Request not approved', `${r.t}. ${did}`, 'req'); return did; }
  if (ok) { if (r.act && r.act.do === 'urgent' && r.cost <= RES() - (db.resU || 0)) db.resU = (db.resU || 0) + r.cost; else db.budget -= r.cost; }
  tell(r.from, ok ? 'Request approved' : 'Request not approved', r.t, 'req'); return did || (ok ? 'Approved. They were told.' : 'Declined. They were told.');
}
// Taking a request back also takes back what it was holding. Asking again starts it fresh.
function withdraw(r) { const a = r.act || {}, e = X(a.ex); if (a.do === 'over' && e) { e.asked = false; const i = e.seats.indexOf('On hold'); if (i >= 0) e.seats[i] = null; } if (a.do === 'drop' && e) e.late = false; if (a.do === 'bkout' && e && myBk(e)) myBk(e).out = 0; if (a.do === 'dispute') { const w = entryOf(a.w); if (w) w.disp = ''; } db.req = db.req.filter(q => q !== r); return 'Withdrawn.'; }
function askAgain(r) {
  const a = r.act || {}, e = X(a.ex);
  if (a.do === 'over') { const no = !e ? 'That exam is no longer planned.' : blocked(e); if (!e || !open(e) || no && !/limit is 20/.test(no)) return e && !open(e) ? 'That shift is taken now. You can be a backup.' : no; db.req = db.req.filter(q => q !== r); return askOver(e, 'Asked again'); }
  if (a.do === 'bkout') { if (!e || !myBk(e)) return 'You no longer have that place.'; myBk(e).out = 1; }
  if (a.do === 'drop') { if (!e || !mine(e)) return 'You no longer have that shift.'; e.late = true; } if (a.do === 'dispute') { const w = entryOf(a.w); if (!w) return 'That entry is gone.'; w.disp = 'sent'; }
  r.st = 'wait'; tell('coord', 'New request', r.t, 'c:req'); return 'Sent again.';
}
// An hour that check-in counts is taken off a logged entry at the same time. Alex sees it and can dispute it.
function trim(day, a, b, name) {
  hist().filter(w => w.min && w.d === day).forEach(w => { const [x, y] = span({ t: w.at }), cut = Math.min(w.min, Math.min(b, y) - Math.max(a, x)); if (cut <= 0) return;
    w.was = w.was || w.min; w.min -= cut; if (w.st === 'ok' || !w.min) w.st = 'cut'; w.kept = 1; delete w.acc; w.why = `Same time as ${name}`; if (wkOf(isoOf(w)) === 0) db.counted[0] -= cut; else db.last -= cut; const al = db.alloc.find(q => q.id === w.a); if (al) { const cx = Math.min(cut, w.x || 0); w.x = (w.x || 0) - cx; al.off = (al.off || 0) - cx; al.log -= cut - cx; }
    tell('isa', 'Your time was corrected', `${w.t}: ${hm(cut)} was at the same time as ${name}`, `g:cut:${w.id}`); });
}
const doubled = (day, a, b) => hist().filter(w => w.min && w.d === day).reduce((s, w) => { const [x, y] = span({ t: w.at }); return s + Math.max(0, Math.min(w.min, Math.min(b, y) - Math.max(a, x))); }, 0);
const entryOf = id => [...db.work, ...db.old].find(w => w.id === id);
function restore(w, to) {                              // a dispute that was right puts the time back everywhere
  const cut = (to || w.was) - w.min; w.min = to || w.was; w.st = 'ok'; w.disp = ''; delete w.was; delete w.why; delete w.rej; if (wkOf(isoOf(w)) === 0) db.counted[0] += cut; else db.last += cut;
  const a = db.alloc.find(q => q.id === w.a); const [cx, cl] = w.cut || [0, cut]; w.x = (w.x || 0) + cx; if (a) { a.off = (a.off || 0) + cx; a.log += cl; a.min += cl; } const i = db.items.find(q => q.id === w.k); if (i) i.split[w.who] = (i.split[w.who] || 0) + cl; delete w.cut;
  delete w.kept; db.left = db.left.filter(q => q.w !== w.id);
  const again = db.items.find(q => q.from === w.id); if (again && !doneOn(again)) { db.items = db.items.filter(q => q !== again); const n = db.alloc.find(q => q.wk === 1); if (n) n.min -= again.split[ME] || 0; }
  if (w.t.startsWith('CS')) tell('prof', 'A correction was reversed', `${w.t}, ${hm(cut)} counts again`, 'p:g'); return cut;
}
function say(who, list, text, others) { text = (text || '').trim(); if (!text) return 'Write a message first.'; if (hasStudents(text)) return 'Please take out student IDs or emails.'; db[list].push({ who, t: text.slice(0, 400), at: NOW[db.moment], mine: 1 }); others.forEach(o => tell(o, `Message from ${who}`, text.slice(0, 60), list === 'chat' ? 'chat' : 'dm:' + who)); return ''; }
function setRule(ok) { db.rule = ok ? 'done' : 'gone'; if (ok) { db.policy.travel = 20; tell('coord', 'Rule change', 'Travel time is now 20 minutes', 'n'); tell('isa', 'Rule change', 'Travel time between buildings is now 20 minutes', 'n'); } return ok ? 'Published. Travel time is now 20 minutes everywhere.' : 'Discarded. Nothing changed.'; }

let db = freshDb();
