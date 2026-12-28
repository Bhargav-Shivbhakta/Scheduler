// Every change in Quarters is one action, in one file. calls = engines it asks, the first one leads. save = records written together. tell = messages after saving.
// size: how many people one real case can touch. 1, EXAM (40) or PIECE (10 at a time). list = one checked list in one save.
const EXAM = 40, PIECE = 10, MOST = 300; // 40 people is a big exam: 800 students in rooms of 20. An exam of any size is one save, tested with 300 people
// Records that exist once for each person of a case. All others exist once.
const EACH = ['Shift', 'Backup place', 'Planned time', 'Worked time', 'Person week', 'Cost', 'Attendance', 'Correction', 'Scan', 'Delivery', 'Interest', 'Survey', 'Claim hold', 'Daily entry', 'Decision', 'Task'];
const sizeOf = c => c.how === 'list' ? c.people : c.save.reduce((n, r) => n + (EACH.includes(r) ? c.people : 1), 2 + c.tell.length); // 2 = history and tap receipt
const C = {}, act = (id, say, who, calls, save, tell, people = 1, how = '', note = '') => { C[id] = { id, say, who: who.split(' '), calls: calls.split(' '), save, tell, people, how, note }; };
act('people.add', 'Add a person', 'coord', 'people', ['Person', 'Job'], ['Person added']);
act('people.complete', 'Complete my profile', 'student ta prof', 'people calendar', ['Person', 'Busy time'], ['Profile complete']);
act('people.star', 'Star someone', 'prof', 'people', ['Star'], ['Kept on record']);
act('people.join', 'Link a second login', 'univ', 'people', ['Login'], ['Logins joined']);
act('people.merge', 'Join two records of one person', 'univ', 'people events shifts hours work money requests', ['Login', 'Person', 'Job', 'Shift', 'Backup place', 'Planned time', 'Worked time', 'Person week', 'Cost', 'Request'], ['Logins joined', 'Needs a look'], 2, '', 'A second person confirms it. Weeks are added together. More than 20 hours goes to someone, nothing is hidden.');
act('people.end', 'End a job and free its shifts', 'coord timer system', 'people shifts events hours money requests alerts', ['Job', 'Login', 'Shift', 'Backup place', 'Planned time', 'Person week', 'Cost', 'Case link', 'Calendar link'], ['Job ended', 'Shift given up'], PIECE, 'pieces', 'Only this job ends. If it was the last one, sign-in and calendar link stop, and open questions get a safe link.');
act('people.state', 'Confirm I\'m not in this class', 'student', 'people', ['Statement'], ['Kept on record']);
act('people.keep', 'Keep records for a legal case', 'univ', 'people', ['Legal hold'], ['Permission changed']);
act('people.export', 'Download my own records', 'student prof coord ta', 'people shifts hours work alerts', ['Delivery'], []);
act('people.purge', 'Delete records whose time is over', 'timer', 'people checkin messages', ['Person', 'Login', 'Scan', 'Message'], ['Records deleted'], PIECE, 'pieces', 'Records kept for a legal case are skipped, checked again at the moment of deleting.');
act('people.closeUniversity', 'Export and delete a university', 'univ', 'people checkin messages hours work', ['Person', 'Login', 'Job', 'Scan', 'Message'], ['Records deleted'], PIECE, 'pieces', 'Only after a written request and an export. Records kept for a legal case stay.');
act('people.allow', 'Give a permission', 'coord univ', 'people', ['Permission'], ['Permission changed']);
act('people.standin', 'Choose a stand-in', 'coord', 'people', ['Stand-in'], ['Permission changed']);
act('people.support', 'Let Quarters support in, for a short time', 'univ', 'people', ['Permission'], ['Permission changed']);
act('settings.change', 'Change a setting', 'coord univ', 'settings', ['Setting version'], ['Setting changed']);
act('calendar.dates', 'Set holidays and pay dates', 'univ', 'calendar', ['Holiday', 'Pay period'], ['Dates changed'], PIECE);
act('calendar.free', 'Say when I can\'t work', 'student', 'calendar', ['Busy time'], ['Free time changed']);
act('events.plan', 'Add a syllabus or date', 'prof coord', 'events', ['Group plan', 'Event'], ['Plan changed']);
act('events.class', 'Add or change a class', 'coord', 'events people', ['Group', 'Host'], ['Plan changed']);
act('events.declare', 'Say that an exam is online, or that there is none', 'prof', 'events', ['Group plan', 'Event'], ['Kept on record']);
act('events.staff', 'Ask for more or fewer people', 'prof', 'events requests', ['Request'], ['Request sent']);
act('events.copy', 'Copy last semester', 'coord prof', 'events work', ['Group plan', 'Event', 'Task'], ['Plan changed'], 300, 'list', 'Plans only. No people, hours, money, approvals or messages come along. The classes must already exist.');
act('events.lead', 'Ask someone to lead a room', 'prof coord', 'events people calendar', ['Room lead'], ['Lead asked'], 1, '', 'For that room and time only. Nobody can lead two rooms at once.');
act('events.acceptLead', 'Say yes or no to leading a room', 'prof ta student', 'events people calendar settings', ['Room lead'], ['Lead answered'], 1, '', 'A TA, or a certified ISA where the university allows it. The right ends with the exam.');
act('events.noLead', 'Report that nobody leads the room', 'student prof coord', 'events requests', ['Place plan', 'Request'], ['Request sent']);
act('events.freeze', 'Freeze class sizes after week two', 'timer', 'events', ['Group'], ['Sizes frozen']);
act('events.recount', 'Count again who is needed', 'system', 'events shifts money', ['Staffing proposal'], ['Needs a look'], 1, '', 'Shows the difference. A person decides, nobody loses a shift by itself.');
act('events.host', 'Change who teaches', 'coord', 'events people', ['Host'], ['Plan changed']);
act('events.post', 'Post an exam with its shifts', 'prof coord', 'events shifts people calendar hours money', ['Event', 'Place plan', 'Room count', 'Shift', 'Planned time', 'Person week', 'Cost'], ['Exam posted'], EXAM, '', 'Counted room by room. All rooms and times of one exam are published together, or none. Each room needs a lead who said yes.');
act('events.resize', 'Change how many people an exam needs', 'system', 'events shifts money', ['Room count', 'Shift', 'Cost'], ['Shift open'], EXAM, '', 'Nobody who already has a shift is taken off by this.');
act('events.move', 'Move an exam, or change its room', 'prof coord', 'events shifts calendar hours money', ['Event', 'Place plan', 'Room count', 'Room lead', 'Shift', 'Backup place', 'Planned time', 'Person week', 'Cost'], ['Exam moved', 'Please confirm', 'Lead asked'], EXAM, '', 'First you see who no longer fits. Only after your yes they are free, and their spots open for others. Everyone else, also who leads a room, says yes to the new time and room.');
act('events.cancel', 'Cancel an exam and free its people', 'prof coord', 'events shifts hours money', ['Event', 'Room lead', 'Shift', 'Backup place', 'Planned time', 'Person week', 'Cost'], ['Exam cancelled'], EXAM);
act('events.closeDay', 'Close a day', 'coord', 'calendar', ['Holiday'], ['Day closed']);
act('events.moveAll', 'Move each exam of a closed day', 'system', 'events shifts calendar hours money', ['Event', 'Place plan', 'Room count', 'Room lead', 'Shift', 'Backup place', 'Planned time', 'Person week', 'Cost'], ['Exam moved', 'Please confirm', 'Lead asked'], EXAM, 'pieces');
act('shifts.open', 'Open shifts to claim', 'timer', 'shifts', ['Shift'], ['Shift open'], EXAM);
act('shifts.claim', 'Claim a shift', 'student', 'shifts events people calendar hours money', ['Shift', 'Backup place', 'Planned time', 'Person week', 'Cost'], ['Shift taken']);
act('shifts.addTa', 'Add my TA', 'prof', 'shifts events people calendar hours money settings', ['Shift', 'Planned time', 'Person week', 'Cost'], ['Shift taken', 'TA over contract'], 1, '', 'The contract is a limit until the university allows more. Then it is a warning and a choice. The 20 hours are never passed.');
act('shifts.drop', 'Drop a shift', 'student', 'shifts events hours money', ['Shift', 'Planned time', 'Person week', 'Cost'], ['Shift given up']);
act('shifts.remove', 'Take someone off', 'prof coord', 'shifts events hours money', ['Shift', 'Planned time', 'Person week', 'Cost'], ['Shift given up']);
act('shifts.backup', 'Be a backup', 'student', 'shifts events people calendar hours', ['Backup place', 'Interest', 'Planned time', 'Person week'], ['Backup joined'], 1, '', 'Interested becomes backup in one step. A refusal keeps the interest.');
act('shifts.leaveList', 'Leave a backup or interested list', 'student', 'shifts hours', ['Backup place', 'Interest', 'Planned time', 'Person week'], ['Interest saved']);
act('shifts.askOver', 'Ask for a shift above 20 hours', 'student', 'shifts events people calendar hours requests', ['Shift', 'Request'], ['Request sent']);
act('shifts.makeRoom', 'Make room, then give the shift', 'system', 'shifts events people calendar hours work money', ['Shift', 'Backup place', 'Task', 'Planned time', 'Person week', 'Cost'], ['Shift taken', 'Hours changed'], 1, '', 'A yes never adds hours. First grading that is not needed any more, then grading that moves, if there are still 48 hours. Otherwise the answer is no, with other shifts.');
act('shifts.letGo', 'Take someone off a backup list', 'system', 'shifts hours', ['Backup place', 'Planned time', 'Person week'], ['Interest saved'], 1, '', 'Only the backup place. A shift the person already has stays.');
act('shifts.interest', 'Be told when a spot opens', 'student', 'shifts', ['Interest'], ['Interest saved']);
act('shifts.cover', 'Give the spot to a backup, or open it', 'system timer', 'shifts events people calendar hours money', ['Shift', 'Backup place', 'Planned time', 'Person week', 'Cost'], ['Shift taken', 'Shift open']);
act('shifts.invite', 'Ask one person', 'coord', 'shifts people calendar hours', ['Shift', 'Invite'], ['Person invited']);
act('shifts.answer', 'Say yes or no', 'student', 'shifts events people calendar hours money', ['Invite', 'Shift', 'Planned time', 'Person week', 'Cost'], ['Shift taken', 'Shift open']);
act('shifts.recheck', 'Check shifts again after a change', 'system', 'shifts events people calendar hours money settings', ['Shift', 'Backup place', 'Planned time', 'Person week', 'Cost'], ['Please confirm', 'Shift given up'], PIECE, 'pieces', 'Until a person is checked, they cannot be moved up from a backup list.');
act('shifts.extend', 'Extend a running exam', 'prof', 'shifts events calendar hours money', ['Event', 'Shift', 'Planned time', 'Person week', 'Cost'], ['Shift extended'], EXAM);
act('shifts.handover', 'Hand a shift over, midway or from the start', 'prof coord', 'shifts checkin events people calendar hours money', ['Shift', 'Attendance', 'Planned time', 'Worked time', 'Correction', 'Person week', 'Cost'], ['Shift taken', 'Shift finished'], 1, '', 'Both people in one save: 40 minutes for the first, 80 for the second. Nobody loses worked time.');
act('checkin.walkin', 'Accept someone who came instead', 'prof lead', 'checkin shifts people requests', ['Attendance', 'Request'], ['Request sent']);
act('checkin.longer', 'Keep check-in open 10 minutes longer', 'prof lead', 'checkin events', ['Check-in window'], ['Scan saved']);
act('checkin.confirm', 'Say who was there, when check-in never ran', 'prof coord lead', 'checkin shifts hours money', ['Attendance', 'Worked time', 'Person week', 'Cost'], ['Shift finished', 'Waits for signature'], EXAM, '', 'Same rule as closing: if someone else than the professor led the room, the time waits for the signature.');
act('checkin.undo', 'Undo a mistaken "present"', 'prof lead', 'checkin', ['Attendance'], ['Scan saved']);
act('checkin.scan', 'Check in or out', 'student', 'checkin shifts', ['Scan'], ['Scan saved']);
act('checkin.mark', 'Mark present', 'prof lead', 'checkin shifts people', ['Scan', 'Attendance'], ['Scan saved']);
act('checkin.close', 'Close check-in and count the time', 'timer prof', 'checkin shifts hours money', ['Attendance', 'Worked time', 'Person week', 'Cost'], ['Shift finished', 'Waits for signature'], EXAM, '', 'Led by the professor: counted at once. Led by anyone else: waits for the professor. No scan is not the same as absent.');
act('checkin.sign', 'Sign the time of a room led by a TA', 'prof', 'checkin hours money', ['Attendance', 'Worked time', 'Person week', 'Cost'], ['Time decided'], EXAM);
act('checkin.absent', 'Confirm that someone was absent', 'prof coord', 'checkin shifts hours money', ['Attendance', 'Planned time', 'Person week', 'Cost'], ['Time decided']);
act('checkin.correct', 'Correct time after the exam was closed', 'prof coord', 'checkin hours money', ['Attendance', 'Worked time', 'Correction', 'Person week', 'Cost'], ['Time decided'], 1, '', 'The first record stays. Only this person changes.');
act('checkin.dispute', 'Dispute an attendance record', 'student', 'checkin requests', ['Attendance', 'Request'], ['Request sent']);
act('hours.move', 'Ask to move unfinished time to another week', 'student prof coord', 'hours requests', ['Request'], ['Request sent'], 1, '', 'The worker, the professor and the coordinator all say yes, 48 hours before the exam. Time already worked never moves.');
act('hours.apply', 'Move the hours', 'system', 'hours work events money', ['Task', 'Planned time', 'Person week', 'Cost'], ['Hours changed'], 1, '', 'Both weeks, the task and the money change together, or nothing does.');
act('hours.otherJob', 'Tell about another campus job', 'student ta', 'hours', ['Planned time', 'Person week'], ['Hours changed']);
act('work.handover', 'Hand unfinished work to someone else', 'prof coord', 'work events people calendar hours money', ['Task', 'Access grant', 'Planned time', 'Person week', 'Cost'], ['Work planned'], 1, '', 'Only after the other person said yes.');
act('work.plan', 'Give out work', 'prof coord', 'work events people hours money', ['Task', 'Planned time', 'Person week', 'Cost'], ['Work planned'], PIECE);
act('work.log', 'Log time', 'student ta', 'work hours money', ['Daily entry', 'Worked time', 'Person week', 'Cost'], ['Time logged', 'Money short'], 1, '', 'Real work is always recorded, also when money or hours run out. Someone is told.');
act('work.expect', 'Open the report of the week', 'timer', 'work people calendar', ['Week report'], ['Report due'], 1, '', 'Opened for everyone with a job, so a missing report is noticed too.');
act('work.access', 'Ask for course access', 'student ta', 'work requests', ['Access grant', 'Request'], ['Request sent'], 1, '', 'For one task, until one date. It ends when the work is handed over.');
act('work.submit', 'Send the week for approval', 'student ta', 'work', ['Week report', 'Daily entry'], ['Week sent'], PIECE, '', '"Nothing this week" counts as sent too.');
act('work.grant', 'Give or end course access', 'system timer', 'work', ['Access grant'], ['Kept on record']);
act('work.emergency', 'Open emergency grading', 'coord', 'work events hours money', ['Task', 'Budget', 'Cost'], ['Work planned']);
act('work.decide', 'Approve or correct time', 'prof coord', 'work hours money', ['Decision', 'Week report', 'Daily entry', 'Worked time', 'Correction', 'Person week', 'Cost'], ['Time decided'], PIECE, '', 'A wrong date: the old entry stays, the right one is added, both weeks change together.');
act('work.finish', 'Finish a piece of work', 'student ta prof', 'work', ['Task'], ['Work finished']);
act('money.budget', 'Set or change the budget', 'coord univ', 'money', ['Budget'], ['Budget changed']);
act('money.rate', 'Change pay', 'coord', 'money people', ['Pay rate'], ['Pay changed']);
act('money.estimate', 'Estimate back pay after a late raise', 'system', 'money hours', ['Cost'], ['Needs a look'], PIECE, 'pieces', 'Old entries stay. Payroll\'s figure replaces the estimate once.');
act('money.payroll', 'Enter payroll\'s figure', 'coord', 'money', ['Cost'], ['Payroll entered'], PIECE);
act('requests.ask', 'Ask for something from the list', 'student prof ta', 'requests', ['Request'], ['Request sent']);
act('requests.decide', 'Decide a request', 'coord prof univ student', 'requests', ['Approval', 'Request'], ['Request decided'], 1, '', 'The last yes also runs the action below, in the same save. If the price, the time or the exam changed meanwhile, you look again first.');
act('requests.expire', 'Close a request that nobody decided', 'timer', 'requests shifts', ['Request', 'Shift'], ['Request decided', 'Shift given up'], 1, '', 'Gives back a held spot once. A shift you already had stays yours. Silence never means yes.');
act('requests.outside', 'Finish an open question after leaving', 'former', 'requests people', ['Request'], ['Request sent'], 1, '', 'Through a safe link for that question only. It keeps its first date, and goes to whoever decides that kind of question.');
act('messages.send', 'Send a message', 'student prof coord ta', 'messages shifts events', ['Conversation', 'Message'], ['Message sent']);
act('messages.edit', 'Change or withdraw a message', 'student prof coord ta', 'messages', ['Message', 'Message version'], ['Message changed'], 1, '', 'Within 5 minutes. The first text is kept, and people who got it are told.');
act('cases.report', 'Report a concern safely', 'student prof coord ta', 'cases', ['Case', 'Case reader', 'Case subject'], ['Case opened'], 1, '', 'The person it is about can never read it, whatever their role. Then someone else is chosen.');
act('cases.decide', 'Decide a case', 'reviewer', 'cases', ['Case'], ['Case updated']);
act('uploads.load', 'Check an uploaded list', 'coord prof univ', 'uploads people events calendar', ['Upload', 'Conflict'], ['List checked'], 300, 'list');
act('uploads.accept', 'Accept a checked list', 'coord univ', 'uploads people events calendar', ['Upload', 'Person', 'Job', 'Group', 'Busy time'], ['List loaded', 'Left the list'], 3040, 'list', 'Only if the file and the records are still the ones you checked. An empty or broken row never ends a job.');
act('uploads.acceptPlan', 'Accept a checked syllabus or schedule', 'prof coord', 'uploads events work', ['Upload', 'Group plan', 'Event', 'Task'], ['Plan changed'], 60, 'list');
act('alerts.send', 'Send alerts', 'system', 'alerts people', ['Delivery'], [], PIECE, 'pieces');
act('alerts.seen', 'Say that I have seen it', 'student prof coord ta', 'alerts', ['Delivery'], ['Kept on record']);
act('alerts.feed', 'Get or reset my calendar link', 'student prof ta', 'alerts', ['Calendar link'], ['Kept on record']);
act('alerts.choose', 'Choose my alerts', 'student prof coord ta univ', 'alerts', ['Alert choice'], []);
act('timers.set', 'Set or clear a timer', 'system', 'timers settings', ['Timer', 'Job piece'], []);
act('timers.nightly', 'Check all of the day\'s records', 'timer', 'timers shifts checkin hours money alerts', ['Job piece', 'Shift', 'Person week', 'Delivery', 'Calendar link'], ['Needs a look'], PIECE, 'pieces', 'Repairs only what has one right answer: totals, holds that ran out, alerts not sent, old calendar links. Never decides about a person.');
act('timers.watch', 'Notice a job that never ran', 'monitor', 'timers', ['Job piece'], ['Needs a look'], 1, '', 'Runs outside Quarters, because a job that never starts can\'t report itself.');
act('feedback.ask', 'Ask for a survey after an exam', 'system', 'feedback shifts settings', ['Survey', 'Claim hold'], ['Kept on record'], PIECE);
act('feedback.answer', 'Answer a survey', 'prof student', 'feedback shifts', ['Survey', 'Score', 'Claim hold'], ['Survey answered']);
act('hiring.post', 'Post a job', 'prof coord', 'hiring', ['Job post'], ['Job posted']);
act('hiring.apply', 'Apply for a job', 'student', 'hiring', ['Application'], ['Request sent']);
act('hiring.hire', 'Hire someone', 'coord', 'hiring people', ['Application', 'Person', 'Job'], ['Person added']);
act('plan.change', 'Change the plan', 'owner', 'plan', ['Plan'], ['Plan changed']);
// A request and what its last yes runs. ask = action that starts it, yes = the roles that must agree, each a different person, run = action in the same save, by = when it closes.
const REQ = [
  ['A late drop', 'requests.ask', ['coord'], 'shifts.drop', 'exam'], ['Leaving a backup list late', 'requests.ask', ['coord'], 'shifts.letGo', 'exam'],
  ['A shift above 20 hours', 'shifts.askOver', ['coord'], 'shifts.makeRoom', '24 h, or 24 h before'], ['A shift above 20 hours that moves grading', 'shifts.askOver', ['student', 'prof', 'coord'], 'shifts.makeRoom', '24 h, or 48 h before'], ['Hours to another week', 'hours.move', ['student', 'prof', 'coord'], 'hours.apply', '48 h before'],
  ['Someone came instead', 'checkin.walkin', ['coord'], 'shifts.handover', '24 h after'], ['Nobody leads the room', 'events.noLead', ['coord'], 'events.lead', 'exam'], ['More or fewer people', 'events.staff', ['coord'], 'events.resize', 'exam'], ['A team suggestion', 'requests.ask', ['coord'], 'shifts.invite', 'exam'],
  ['An attendance record is wrong', 'checkin.dispute', ['coord'], 'checkin.correct', '21 days'], ['A logged entry is wrong', 'requests.ask', ['prof'], 'work.decide', '48 h'], ['Work of two departments overlaps', 'requests.ask', ['student', 'coord'], 'work.decide', '48 h'],
  ['Emergency grading', 'requests.ask', ['coord'], 'work.emergency', '24 h'], ['Course access', 'work.access', ['prof'], 'work.grant', '24 h'], ['A job application', 'hiring.apply', ['coord'], 'hiring.hire', 'job post'],
  ['After leaving: attendance', 'requests.outside', ['coord'], 'checkin.correct', '21 days'], ['After leaving: grading', 'requests.outside', ['prof'], 'work.decide', '21 days'], ['After leaving: pay', 'requests.outside', ['coord'], 'money.payroll', '21 days'],
];
// What happens by itself after a message. Messages and timers are saved in the same step as the change, so a crash can't lose them.
const LOG = ['Interest saved', 'Scan saved', 'Work finished', 'Survey answered', 'List checked', 'Payroll entered', 'Records deleted', 'Kept on record']; // kept in history only
const ON = [
  ['Day closed', 'events.moveAll'], ['Shift finished', 'feedback.ask'], ['Shift given up', 'shifts.cover'], ['Left the list', 'people.end'], ['Sizes frozen', 'events.recount'], ['Pay changed', 'money.estimate'],
  ...['Free time changed', 'Dates changed', 'Setting changed', 'List loaded', 'Plan changed', 'Hours changed', 'Logins joined', 'Time logged', 'Time decided', 'Permission changed', 'Job ended', 'Profile complete'].map(e => [e, 'shifts.recheck']),
  ...['Exam posted', 'Exam moved', 'Exam cancelled', 'Shift open', 'Shift taken', 'Backup joined', 'Shift given up', 'Person invited', 'Lead asked', 'Request sent', 'Request decided', 'Work planned', 'Please confirm', 'Setting changed', 'Week sent', 'Report due', 'Shift extended', 'Waits for signature'].map(e => [e, 'timers.set']),
  ...['Shift open', 'Shift taken', 'TA over contract', 'Shift given up', 'Person invited', 'Lead asked', 'Lead answered', 'Backup joined', 'Please confirm', 'Exam moved', 'Exam cancelled', 'Day closed', 'Shift finished', 'Waits for signature', 'Time logged', 'Money short', 'Time decided', 'Work planned', 'Hours changed', 'Report due', 'Request sent', 'Request decided', 'Message sent', 'Message changed', 'Case opened', 'Case updated', 'Person added', 'Logins joined', 'Job ended', 'Permission changed', 'Pay changed', 'Job posted', 'Plan changed', 'List loaded', 'Exam posted', 'Budget changed', 'Week sent', 'Shift extended', 'Needs a look'].map(e => [e, 'alerts.send']),
];
if (typeof module !== 'undefined') module.exports = { C, ON, LOG, REQ, EACH, sizeOf, EXAM, MOST };
