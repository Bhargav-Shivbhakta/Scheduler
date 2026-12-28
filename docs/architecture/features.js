// The engines. An engine never calls another engine: only actions do (actions.js). `owns` = records nobody else may change.
// Names inside an engine are general. The university pack gives them school words.
const PACK = { Group: 'Class', 'Group plan': 'Syllabus and dates', Event: 'Exam', 'Place plan': 'Room plan', Host: 'Teacher' };
const KINDS = [['engine', 'Engines'], ['base', 'Shared base, used by every action'], ['addon', 'Add-ons, can be left out']];
const F = [
  // id, name, kind, purpose, owns
  ['people', 'People', 'engine', 'One record for each person, their jobs and what they may do', ['Person', 'Login', 'Job', 'Permission', 'Stand-in', 'Statement', 'Legal hold', 'Star']],
  ['calendar', 'Calendar', 'engine', 'Free time, holidays and pay dates', ['Busy time', 'Holiday', 'Pay period']],
  ['events', 'Events', 'engine', 'What happens, when, where and who leads it', ['Group', 'Group plan', 'Event', 'Place plan', 'Room count', 'Room lead', 'Staffing proposal', 'Host']],
  ['shifts', 'Shifts', 'engine', 'Who works when, and the backups', ['Shift', 'Backup place', 'Interest', 'Invite', 'Claim hold']],
  ['checkin', 'Check-in', 'engine', 'Codes, arrivals, departures and walk-ins', ['Scan', 'Attendance', 'Check-in window']],
  ['hours', 'Hours', 'engine', 'One ledger for each person and week', ['Planned time', 'Worked time', 'Correction', 'Person week']],
  ['work', 'Work', 'engine', 'Tasks given out, logged and approved', ['Task', 'Daily entry', 'Week report', 'Decision', 'Access grant']],
  ['money', 'Money', 'engine', 'One budget, one record for each cost', ['Budget', 'Cost', 'Pay rate']],
  ['requests', 'Requests', 'engine', 'Questions and approvals, with a deadline', ['Request', 'Approval', 'Case link']],
  ['messages', 'Messages', 'engine', 'Conversations and announcements', ['Conversation', 'Message', 'Message version']],
  ['cases', 'Safe reports', 'engine', 'Concerns only a chosen person can read', ['Case', 'Case reader', 'Case subject']],
  ['uploads', 'Uploads', 'engine', 'Lists and files, checked before they count', ['Upload', 'Conflict']],
  ['settings', 'Settings', 'base', 'Every number that can change, with its date', ['Setting version']],
  ['alerts', 'Alerts', 'base', 'Phone, email and calendar, after saving', ['Delivery', 'Alert choice', 'Calendar link']],
  ['timers', 'Timers', 'base', 'Opens, closes, reminds, and splits big jobs', ['Timer', 'Job piece']],
  ['history', 'History', 'base', 'Who changed what, never edited', ['History entry']],
  ['feedback', 'Feedback', 'addon', 'Surveys. Off until a university agrees', ['Survey', 'Score']],
  ['hiring', 'Hiring', 'addon', 'Job posts and applications', ['Job post', 'Application']],
  ['plan', 'Plan and price', 'addon', 'What a university pays for Quarters', ['Plan']],
].map(([id, name, kind, why, owns]) => ({ id, name, kind, why, owns }));

// Opening a page is one question to the database. Which engines answer it, for each page of the mockup.
const VIEWS = {
  'ta/home': 'shifts events work messages', 'lead/room': 'checkin shifts events', 'ta/work': 'work events requests', 'ta/hours': 'hours people', 'reader/cases': 'cases', 'former/case': 'requests',
  'isa/home': 'shifts events hours messages', 'isa/exams': 'shifts events calendar hours', 'isa/shifts': 'shifts events checkin', 'isa/grading': 'work events requests', 'isa/hours': 'hours people hiring', 'isa/cal': 'calendar shifts events', 'isa/inbox': 'alerts messages requests',
  'prof/home': 'events shifts work messages', 'prof/exams': 'events shifts', 'prof/cal': 'events calendar', 'prof/check': 'checkin shifts events', 'prof/grading': 'work events', 'prof/courses': 'events people', 'prof/inbox': 'alerts messages requests',
  'c/Overview': 'events shifts work', 'c/Work': 'work events', 'c/Exams': 'events shifts', 'c/Team': 'people events', 'c/Setup': 'events settings',
  'coord/home': 'shifts events requests money', 'coord/courses': 'events people shifts work hours', 'coord/staff': 'shifts events checkin calendar', 'coord/people': 'people hours hiring', 'coord/money': 'money', 'coord/req': 'requests hours', 'coord/inbox': 'alerts messages', 'coord/reports': 'shifts hours money history', 'coord/setup': 'settings events people',
  'admin/home': 'people requests', 'admin/dept': 'people calendar', 'admin/access': 'people', 'admin/rules': 'settings', 'admin/records': 'history hours', 'admin/inbox': 'alerts', 'admin/links': 'uploads',
  'owner/home': 'plan timers', 'owner/unis': 'plan', 'owner/jobs': 'timers', 'owner/support': 'people', 'owner/release': 'timers settings', 'owner/inbox': 'alerts',
};
for (const r of ['isa', 'ta', 'prof', 'coord', 'admin', 'owner']) { VIEWS[r + '/set'] = 'people alerts settings'; VIEWS[r + '/me'] = 'people history'; } // history here: only who looked at me
// What a role's pages must never ask for.
const NEVER = { prof: ['hours', 'money', 'cases'], c: ['hours', 'money', 'cases'], isa: ['money', 'cases'], coord: ['cases'], admin: ['cases', 'money'], ta: ['money', 'cases'], lead: ['hours', 'money', 'cases', 'messages'], reader: ['hours', 'money', 'shifts', 'people'], former: ['people', 'hours', 'shifts', 'messages', 'cases', 'money'], owner: ['hours', 'money', 'cases', 'shifts', 'work', 'messages', 'feedback'] };
for (const r of ['isa', 'ta', 'lead', 'prof', 'c', 'coord', 'admin', 'reader', 'former']) (NEVER[r] ||= []).push('feedback'); // scores have no page until a university agrees
if (typeof module !== 'undefined') module.exports = { PACK, KINDS, F, VIEWS, NEVER };
