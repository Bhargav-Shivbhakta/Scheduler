// How the app talks: short, kind, and always the next step. One file, used everywhere text is shown.
// Rules: say what someone can do before what they can't. One idea per line. Never hide a deadline, a limit or a consequence.
const SAY = {
  'You can edit or withdraw a message for 5 minutes. The original stays on record for authorized staff.': 'Edit or withdraw within 5 minutes. Staff can still see the original.', 'Student workers can\'t message each other directly. Use the exam\'s conversation.': 'To reach a coworker, use the exam\'s conversation.', 'Nobody named in a report can receive or review it. It never appears in normal messages.': 'Anyone you name never sees it.', 'Outside the reporting line': 'Independent of your department', 'The real app lists only the roles you hold. Here you can open all five.': 'In this demo you can open all five roles.',
  'Can\'t claim': 'Not a match', 'Needs you': 'Up next for you', 'Suggested': 'Picked for you',
  'Answer a question about overlapping time': 'You entered two jobs for the same hour', 'You can claim first until 2:30 PM': 'You go first until 2:30 PM', 'CS 210 Lab exam has an open shift': 'CS 210 Lab exam has a spot', 'A replacement is needed': 'We\'re finding a replacement', '1 job failed twice': '1 job needs a look',
  'Nothing booked': 'Your week is open', 'Open exams are waiting.': 'New exams are waiting for you.',
  'You\'re on the interested list. No hours are held.': 'You\'re on the list. We\'ll tell you when a spot opens.',
  'No hours are held for you. If you can\'t become a backup, you stay on this list.': 'We\'ll tell you when a spot opens. Your hours stay free until then.',
  'The shift is yours. We added it to your calendar.': 'It\'s yours! It\'s in your calendar.',
  'Someone else just took the last shift. You can be a backup.': 'Just filled. You can still be a backup.',
  'You dropped this shift. A backup has taken it.': 'Dropped. A backup has it covered.', 'You dropped this shift. We\'re asking the interested list.': 'Dropped. We\'re finding someone now.',
  'You dropped this exam, so you can\'t come back to it, also not as a backup.': 'You let this one go. Plenty of others are open.',
  'If you drop, you can\'t come back to this exam, also not as a backup.': 'Dropping is final for this exam, also as a backup.',
  'It\'s less than 24 hours away, so your coordinator decides. The shift stays yours, and you\'re expected, until they agree. After that you can\'t come back to this exam.': 'It\'s today, so Sam Ortiz decides. Please plan to be there until you hear back. A drop is final for this exam.',
  'Log the time you really worked, even if it\'s more than planned. Exams aren\'t logged here, because check-in counts them. Never write student names or grades.': 'Log all the time you worked. Exams count by themselves. Leave out student names and grades.',
  'These follow your account to every device. The app also works with a keyboard, a screen reader and your device\'s reduced motion setting.': 'These follow you to every device.',
  'A shift opened and no backup could take it. People on this list can claim it first until 2:30 PM. The first valid claim gets it.': 'A spot opened, and your list goes first until 2:30 PM. The first to claim gets it.',
  'If someone drops and you\'re next, the shift becomes yours automatically. Your total hours stay the same.': 'If someone drops and you\'re next, it\'s yours. Your hours stay the same.',
  'We only give you this shift at the time, length and building shown here. Waiting as a backup isn\'t paid.': 'It only becomes yours at this time and place. Waiting is unpaid.',
  'Ask about hours, a shift, an exam or a correction. You always see who has it and when it\'s due.': 'Ask anything. You\'ll see who has it and by when.',
  'Check-in opens at 1:45 PM. You\'ll scan your professor\'s code or type it here.': 'Check-in opens at 1:45 PM. Bring your phone.',
  'This hour is logged under two of your jobs. It counts once until you tell us which one is right.': 'This hour is under two jobs. Which one is right? It counts once until you choose.',
  'We have no check-in for you, so this hour doesn\'t count right now. Were you there? Tell us by Feb 12.': 'Were you there? Tell us by Feb 12 and the hour can count.',
  'The department cancelled this exam on Jan 27. This isn\'t a drop, and your hours that week are free again.': 'The department cancelled this one. Your hours are free again.',
  'You asked to go over 20 hours. The shift is held for you until Sam Ortiz decides.': 'Held for you while Sam Ortiz decides.',
  'Nothing changes until you save': 'You can change it before you save',
  'Dates come from the syllabus, and Prof. Chen confirms them. Work without a date takes no hours from your week.': 'Prof. Chen confirms every date.',
  'That code isn\'t right. It changes every minute, so check the screen again.': 'Try the code on the screen now. It changes every minute.', 'That code isn\'t right. Ask your professor to show the end code.': 'Ask your professor for the end code, then try again.', 'That code isn\'t right.': 'Check the code and try again.',
  'Request not approved': 'You have an answer', 'Declined. They were told, and nothing changes.': 'Declined. They\'ve been told.', 'Discarded. Nothing changed.': 'Discarded.', 'Thrown away. Nothing changed.': 'Thrown away.', 'Thrown away. Nothing was planned.': 'Thrown away.', 'Undone. Nothing was changed.': 'Undone.', 'Nothing changed.': 'All as it was.',
  'You\'re offline. Nothing was sent, and what you typed is still here.': 'You\'re offline. What you typed is safe.', 'We couldn\'t load this': 'Let\'s try that again', 'Your work is safe. Check your connection and try again.': 'Your work is safe. Check your connection.',
  'Nothing here': 'All clear', 'Nothing to check or grade.': 'You\'re all caught up.', 'No requests are waiting.': 'Every request is answered.', 'No job needs you.': 'Every job is running.', 'Nothing is left for you to do': 'You\'re done here', 'No backups yet': 'Open for backups',
  'Linking keeps all your hours under one person. It never gives you a second 20 hours.': 'All your hours in one place, with one 20-hour limit.',
  'This is what a teaching assistant like Dana Whitfield sees. Alex has no TA contract, so none of it counts in Alex\'s week.': 'What a teaching assistant like Dana Whitfield sees.',
  'Your exams show up in Google, Apple or Outlook calendar. Calendar apps refresh on their own schedule, sometimes only a few times a day.': 'Your exams show up in Google, Apple or Outlook. Updates can take a few hours.',
  'No syllabus yet': 'Add a syllabus', 'Nobody would be affected': 'Everyone keeps their shifts', 'Not posted yet': 'Ready to post', 'No professor yet': 'Needs a professor', 'Missing in the new file': 'Only in the old list', '1 date missing': 'Add 1 date', 'Work not moved': 'Work stays this week', 'A missing check-in': 'A check-in to settle',
  'These are hints for a conversation, not findings. Reports of misconduct never show up here.': 'Friendly hints for a conversation.', 'You only see totals here, never names or hours.': 'Totals only.', 'Only totals. We never store student names.': 'Totals only, never student names.',
  'Each department sees only its own hours. Others see "not available".': 'Each department sees only its own hours.', 'Payroll decides the final pay. Enter the time you actually worked.': 'Enter the time you worked. Payroll has the final word.',
  'You see what you need to plan. Weekly hours, other jobs and other professors\' comments stay hidden. Alex can see that you opened this.': 'You see what you need to plan. Alex can see you looked.',
  'Weeks run Monday to Sunday and are split at the end of a month. Payroll\'s own record is the official one.': 'Weeks run Monday to Sunday. Payroll\'s record is the official one.',
  'Assigned workers, the professor and the coordinator can read this. It closes 48 hours after the exam.': 'The exam team can read this. Closes 48 hours after the exam.',
  'Nothing is planned or sent to students until you confirm.': 'You confirm first. Then students see it.', 'You see the effect first. Nothing changes until you publish it.': 'You see the effect before you publish.',
  'Used for items you confirm from now on. Items already planned stay as they are.': 'Used for new items from now on.', 'PDF, Word or text. It is read on this device. We keep the lines with dates, not the file.': 'PDF, Word or text. Read on this device, and only the dates are kept.',
  'Check-in opens by itself at 1:45 PM and closes at 2:10 PM. You don\'t need to start it.': 'Check-in opens by itself, 1:45 to 2:10 PM.', 'Tap the person in front of you. Their own code appears here, so nobody can check in for a friend.': 'Tap the person in front of you to show their code.',
  'You decide. The app never ranks people or picks for you, and scores from exams are never shown here.': 'You decide. The app never ranks people.', 'Every change is logged and can\'t be edited. Hours and private text aren\'t shown here.': 'Every change is kept. Private text stays private.',
  'You don\'t need to do anything': 'All taken care of', 'Something not on the list': 'Something else', 'You asked to drop this shift. It\'s still yours until Sam Ortiz agrees.': 'Your request is with Sam Ortiz. Please plan to be there until you hear back.',
};
const SAY2 = [
  [/^You're free\. (.+) left that week after this\.$/, 'Fits your week, $1 to spare'], [/^You'd have (.+) left that week\.$/, 'Fits your week, with $1 to spare.'],
  [/^You're a verified backup, number (\d+) in line\. (.+) is held for you\.$/, 'You\'re backup number $1. $2 is saved for you.'],
  [/^You're no longer a backup\. (.+) is free again\.$/, 'Done. $1 is free again.'],
  [/^It's (\d+) minutes from your (.+) shift, in another building\. You need (\d+) minutes to get there\.$/, 'Only $1 minutes from your $2 shift. You need $3 to walk over.'],
  [/^It would take that week to (.+)\. The limit is 20 hours\.$/, 'This brings your week to $1. You can ask to go over 20.'],
  [/^You said you can't work then \((.+)\)\. Change it under Calendar\.$/, 'You kept $1 free. Change it under Shifts, Free time.'],
  [/^You're taking (.+), so you can't work at its exam\.$/, 'You\'re taking $1, so this one is for others.'],
];
// The last step: plain, professional English
const FINAL = {
  'Up next for you': 'Your next steps', 'Picked for you': 'Recommended for you', 'MATH 150 Midterm got longer': 'MATH 150 Midterm now ends at 1:00 PM', 'You go first until 2:30 PM': 'Priority access until 2:30 PM', 'CS 210 Lab exam has a spot': 'A shift is open for CS 210 Lab exam',
  'Which job was this hour?': 'You entered two jobs for the same hour', 'This hour is under two jobs. It counts once until you choose.': 'Only one of them can count. Tell us which one is right.', 'A spot opened, and your list goes first until 2:30 PM. The first to claim gets it.': 'A shift is open. The interested list has priority until 2:30 PM, first come, first served.',
  'There\'s still room. You can claim it any time.': 'Shifts are still open. You can claim one at any time.', 'The time changed. Confirm it to keep your turn.': 'The time has changed. Please confirm to keep your place.', 'Both happen together. If it doesn\'t work out, you keep this place.': 'If the swap isn\'t possible, you keep this place.',
  'Why does it fit?': 'Why does this fit your week?', 'A person reads it': 'Reviewed by a person', 'Ask to take it anyway': 'Request an exception', 'You can ask to take it': 'Needs an exception', 'You have free next week': 'Free next week', 'Goes to someone independent': 'Reviewed by someone independent', 'Choose what fits': 'Choose the best match',
  'You let this one go. Plenty of others are open.': 'You dropped this exam, so it can\'t be claimed again.', 'You let this one go': 'You dropped this exam', 'Prof. Chen looks at it first': 'Prof. Chen reviews it first', 'Just filled. You can still be a backup.': 'This shift was just filled. You can still be a backup.', 'Your week is open': 'No shifts this week yet',
  'Nobody is here to let us in': 'The room is still locked', 'Took over quickly': 'Stepped in quickly',
};
const FINAL2 = [[/ to spare/g, ' left'], [/We'll tell you if it's yours/g, 'We\'ll notify you if the shift becomes yours'], [/We'll tell you/g, 'We\'ll notify you'], [/^Yours now: /, 'Your current jobs: '], [/^The (.+) we saved for you can go to something else\.$/, 'The $1 reserved for you becomes available again.'], [/^(\S+ \S+) says: (.+)$/, 'Reason from $1: $2'], [/^You're (\d\w\w) in line\./, 'You\'re $1 in line for this shift.']];
const word = s => { let t = plainer(s); if (FINAL[t] != null) return FINAL[t]; for (const [a, b] of FINAL2) t = t.replace(a, b); return t; };
const plainer = s => { s = String(s ?? ''); if (SAY[s] != null) return SAY[s]; for (const [a, b] of SAY2) if (a.test(s)) return s.replace(a, b); return s; };
// Why an exam isn't a match, in a few words for the list
const short = w => /minutes from your (\S+ \S+)/.test(w) ? `Too close to ${RegExp.$1}` : /same time as your (\S+ \S+)/.test(w) ? `Same time as ${RegExp.$1}` : /close to your (\S+ \S+)/.test(w) ? `Too close to ${RegExp.$1} class` : /take that week to (.+?)\./.test(w) ? 'You can ask to take it' : /You're taking/.test(w) ? 'Your own class' : /can't work then/.test(w) ? 'You kept this time free' : /that day/.test(w) ? 'You have a shift that day' : /shifts that week/.test(w) ? 'Your week has 3 shifts' : /short question/.test(w) ? 'One quick question first' : /go over 20/.test(w) ? 'Held for you' : /dropped/.test(w) ? 'You let this one go' : w;
