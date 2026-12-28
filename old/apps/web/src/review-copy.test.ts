import { expect, it } from 'vitest';
import { S } from './copy';

/** Legal-approved wording (review 2026-12-16, C-1..C-20), word for word. A change needs a new review. */
const APPROVED: readonly (readonly [string, string])[] = [
  [
    'exams.intro',
    'Claim a spot in an exam. Spots go first come, first served: the first eligible claim we receive gets it. Claiming is always your choice.',
  ],
  ['overcap.title', 'Ask for approval'],
  [
    'overcap.numbers',
    "This would bring you to {total} this week ({allocated} grading allocated + {proctoring} proctoring). The limit is {limit}. If your grading for this week has been lowered, moved or not assigned, you can ask your coordinator to approve this exam. Your coordinator decides. You don't have to ask: you can choose another exam instead.",
  ],
  ['overcap.campusLegend', 'Do you have another job on campus this week?'],
  [
    'overcap.campusHelp',
    "We ask everyone. Your coordinator sees only Yes or No, as a reminder to check your total hours across jobs. Don't add any other details.",
  ],
  ['overcap.cancel', "Don't ask"],
  [
    'overcap.approved',
    'Approved. Your grading this week is now {max}. Do not grade more than {max}. If you do, tell your coordinator so your hours are recorded and paid.',
  ],
  [
    'overcap.declined',
    'Your request for {title} was not approved. The spot has reopened. This does not affect your other claims.',
  ],
  [
    'overcap.expired',
    'No one decided your request for {title} in time, so the spot has reopened. This does not affect your other claims.',
  ],
  ['overcap.moveTitle', '{title} was moved, and it now takes you over {limit} this week'],
  [
    'overcap.moveBody',
    "You can keep it and ask your coordinator to approve, or release it. Releasing is not a drop and is never recorded as a late drop. If you don't choose by {time}, it is released.",
  ],
  ['overcap.moveKeep', 'Keep and ask for approval'],
  ['overcap.moveRelease', 'Release this exam'],
  [
    'slots.confirmBody',
    'The spot reopens right away and other eligible ISAs are alerted. You keep it until you confirm.',
  ],
  [
    'slots.late',
    'This is less than 24 hours before the exam, so it is recorded as a late drop. Your coordinator can see late drops. A late drop does not stop you claiming other exams.',
  ],
  [
    'slots.requested',
    'Waiting for your coordinator. Decision due by {time}. If no one decides, the spot reopens. You can cancel the request before then.',
  ],
  ['slots.noCheckin', 'No check-in recorded'],
  [
    'slots.noCheckinBody',
    'No check-in was recorded for {title}, {when}. If you were there, ask your professor to mark you present by {confirmBy}, or ask for a correction by {contestBy}. This is not a timesheet and does not replace any university process.',
  ],
  ['slots.correct', 'Ask for a correction'],
  ['hours.remaining', 'Left before the {limit} limit (this platform only)'],
  [
    'hours.note',
    "This is scheduled credit the platform can see. It is not a timesheet and does not include other campus jobs. Record every hour you actually work in your employer's timekeeping system, so all of it is paid.",
  ],
  [
    'hours.over',
    'Your allocated grading plus proctoring comes to {total} this week, above the {limit} limit. Ask your coordinator to adjust it. Record every hour you actually work, so all of it is paid.',
  ],
  [
    'checkin.intro',
    "Your professor shows you your own 6-digit code in person. Enter it here. If the code doesn't work, or you can't use your phone, ask your professor to mark you present. There is no timer for that.",
  ],
  [
    'prefs.intro',
    "Required notices are about your own shifts, hours and records, and can't be switched off. They always come by email, and by push if you turn it on. If you switch a notice off, you get neither email nor push for it.",
  ],
  [
    'calendar.intro',
    "A private link that shows your own claimed shifts in Outlook, Google Calendar or Apple Calendar. Anyone with this link can see your shifts, and your calendar app's provider will fetch it. Keep it private.",
  ],
  [
    'calendar.urlNote',
    'This is shown once. Copy it now. If the link may have been shared, make a new one: the old link stops working.',
  ],
  [
    'signin.notice',
    "Scheduler is run by {operator} for {university}. To schedule exam proctoring, it collects your name and university email, your department roster role, the courses you are enrolled in that can clash with exams, the busy times you add, the exams you claim or drop, your check-ins, your confirmations that you are not enrolled in a course you proctor, the devices you turn on push notifications for, and your hours credit. Our servers' request logs record your IP address for security and are kept for up to 30 days. We do not sell or share your information and never use it for ads. Your hours and check-in records are education records under FERPA, controlled by {university}.",
  ],
  [
    'legal.ferpaText',
    "Your hours, check-in and request records are education records. Only you, your department coordinators and, for their own exams, your professors can see them, and every coordinator view is logged. You can ask your coordinator to see or correct them. {university}'s annual FERPA notice explains your rights.",
  ],
  ['legal.contact', 'Questions about your data: contact {privacyContact}'],
  ['hold.pendingSurveys_one', 'You have 1 survey waiting.'],
  ['hold.pendingSurveys_other', 'You have {n} surveys waiting.'],
  [
    'errors.NEEDS_HOUR_REASON',
    'This would take you over the weekly limit. You can ask your coordinator to approve it, or choose another exam.',
  ],
  [
    'errors.HOUR_CAP_SOFT',
    'This would take you over the weekly limit of {limit}, counting your allocated grading. To claim it, ask your supervisor to lower your grading hours for this week first.',
  ],
  [
    'errors.NEEDS_WORKER_RECONFIRM',
    'Approving this would lower your grading more than you agreed to. Check the new numbers. You can confirm again or cancel the request. Either choice is fine.',
  ],
  [
    'errors.CODE_INVALID',
    'That code is wrong or has expired. Ask your professor to show your code again, or to mark you present.',
  ],
  [
    'errors.reasons.NOT_MEMBER',
    "You're not on this department's proctoring roster for this term. If this is a mistake, contact your coordinator.",
  ],
  [
    'prefs.types.urgentStaffing',
    'Urgent staffing alerts (for your information; you never have to claim)',
  ],
  ['prefs.types.examChanged', 'My exam was moved or cancelled'],
  ['prefs.types.shiftReleased', 'A shift of mine was released'],
  ['prefs.types.overCapDecision', 'My over-20 requests: reminders and decisions'],
  ['prefs.types.allocationChange', 'Changes to my grading allocation'],
  ['prefs.types.checkinRecords', 'Check-in records and corrections'],
  ['prefs.types.accessChange', 'Changes to my proctoring access'],
];

const at = (path: string): unknown =>
  path.split('.').reduce<unknown>((v, k) => (v as Record<string, unknown>)[k], S);

it.each(APPROVED)('uses the Legal-approved wording for %s', (path, text) => {
  expect(at(path)).toBe(text);
});

it('T-57: the draft banner says the pages are not for real data', () => {
  expect(S.legal.draftBanner).toBe('Draft — not for use with real data');
});

it('C-7: says a late drop affects nothing else, without naming any score or penalty', () => {
  expect(S.slots.late).toContain('A late drop does not stop you claiming other exams.');
  expect(JSON.stringify({ ...S, trial: undefined })).not.toMatch(/penalt|disciplin|score|strike/i);
});

it('never uses the words no-show, absent, missed or failed for a missing check-in', () => {
  expect([...Object.values(S.slots), ...Object.values(S.checkin)].join(' ')).not.toMatch(
    /no-show|absent|missed|failed/i,
  );
});
