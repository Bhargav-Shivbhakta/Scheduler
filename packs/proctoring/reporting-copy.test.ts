import { expect, it } from 'vitest';
import {
  CSV_HANDLING_NOTICE,
  PUNCH_NOTE_COPY_LINE,
  READY_PUSH,
  UPDATED_NOTICE,
  PRODUCT_NAME,
  monthEndReminder,
  reminderDeadline,
  reminderMonth,
  notice,
  punchNote,
  readyEmail,
  reportCopy,
  summaryLink,
} from './index';

const slot = {
  course: 'CS 160',
  title: 'Midterm 2',
  startsAt: Date.UTC(2025, 11, 18, 18, 0),
  endsAt: Date.UTC(2025, 11, 18, 19, 50),
};

it('[R-RPT-008] is the spec example in the organization zone', () => {
  expect(punchNote(slot, 'America/Los_Angeles').note).toBe(
    'Proctoring: CS 160 Midterm 2, Thu Dec 18 (scheduled 10:00\u201311:50 PST)',
  );
});

it('[R-RPT-009] says "scheduled", comes with the Punch-the-times line, and shows no minutes', () => {
  const { note, copyLine } = punchNote(slot, 'America/Los_Angeles');
  expect(note).toContain('scheduled');
  expect(copyLine).toBe(PUNCH_NOTE_COPY_LINE);
  expect(copyLine).toContain(
    'Punch the times you actually worked, even if they differ from the schedule.',
  );
  expect(copyLine).toContain('Your HR timesheet is the official record.');
  expect(note).not.toMatch(/minute|\b150\b|total/i);
});

it('[R-RPT-010] the not-a-time-record notice is Legal\u2019s text and goes into the copy used by screens, CSV and reports', () => {
  const copy = reportCopy();
  expect(PRODUCT_NAME).toBe('the proctoring scheduling app');
  expect(copy.notice).toBe(notice(PRODUCT_NAME));
  expect(copy.notice).toMatch(
    /^Scheduled proctoring credit and check-in records from the proctoring scheduling app\. This is not a timesheet and not the official record of hours worked; the HR timesheet is\./,
  );
  expect(copy.notice).toMatch(/Talk to the ISA before acting on any difference\.$/);
  expect(CSV_HANDLING_NOTICE).toMatch(
    /^This file contains FERPA-protected records of student employees\./,
  );
});

it('[R-RPT-016] labels are Legal\u2019s, and nothing says no-show or absent', () => {
  const { statusLabels } = reportCopy();
  expect(statusLabels).toMatchObject({
    present: 'Checked in',
    missing: 'No check-in recorded',
    pending: 'No check-in recorded yet (not final)',
    contested: 'Under review (ISA asked for a correction)',
    corrected: 'Corrected by {role}',
  });
  expect(JSON.stringify(reportCopy())).not.toMatch(/no[- _]?show|absent/i);
});

it('[R-RPT-016] the method and role words are Legal\u2019s plain labels (L13-9)', () => {
  const { methodLabels, roleLabels } = reportCopy();
  expect(methodLabels).toEqual({
    code: 'Check-in code',
    host: 'Confirmed by professor',
    admin_correction: 'Corrected by department admin',
    admin_confirm: 'Confirmed by department coordinator',
    walk_in: 'Walk-in, approved by department coordinator',
  });
  expect(roleLabels).toEqual({ host: 'Professor', admin: 'Department admin' });
});

it('[R-RPT-010] the subtotals say scheduled minutes, and "all of" for a closed month (L13-5)', () => {
  const t = reportCopy().totalLabels;
  expect(t.part).toBe('Scheduled minutes, this part');
  expect(t.monthSoFar).toBe('Scheduled minutes, {month} so far');
  expect(t.monthAll).toBe('Scheduled minutes, all of {month}');
  expect(JSON.stringify(t)).not.toMatch(/worked|hours/i);
  expect(reportCopy().notFinal).toBe('Not final. This summary is ready on {date}.');
});

it('[R-RPT-006] push and email hold no hours, names or counts, and the link holds no token', () => {
  const link = summaryLink('https://app.example.edu', 'u1', '2027-W13', '2027-04');
  expect(link).toBe('https://app.example.edu/summary/u1/2027-W13/2027-04');
  const mail = readyEmail({ unit: 'Computer Science', start: 'Mar 29', end: 'Mar 31', link });
  expect(mail.subject).toBe('Proctoring summary ready: Computer Science, Mar 29\u2013Mar 31');
  expect(mail.body).toBe(
    'The proctoring summary for Computer Science for Mar 29\u2013Mar 31 is ready. Sign in to view it: https://app.example.edu/summary/u1/2027-W13/2027-04. This email contains no records.',
  );
  expect(READY_PUSH).toEqual({
    title: 'Proctoring summary ready',
    body: "Open the app to view this week's summary.",
  });
  expect(`${mail.body}${READY_PUSH.body}${UPDATED_NOTICE}`).not.toMatch(
    /\bminutes?\b|\bhours?\b|token|\?/i,
  );
  for (const bad of ['http://x.edu', 'https://x.edu/a?b=1', 'https://x.edu/#t', 'x'])
    expect(() => summaryLink(bad, 'u1', 'w', 'm')).toThrow();
  expect(() => summaryLink('https://x.edu', 'u/1', 'w', 'm')).toThrow();
});

it('[R-RPT-017] the month-end reminder is Legal\u2019s text, names the month and the deadline, and holds no hours', () => {
  const month = reminderMonth('2026-12');
  const deadline = reminderDeadline('2027-01-01');
  expect([month, deadline]).toEqual(['December 2026', 'Friday, January 1, 2027']);
  const m = monthEndReminder({ month, deadline, product: PRODUCT_NAME });
  expect(m.push).toEqual({
    title: 'Timesheet reminder',
    body: 'Enter the hours you actually worked in December 2026 in your HR timesheet by Friday, January 1, 2027. Your HR timesheet is the official record.',
  });
  expect(m.email.subject).toBe(
    'Timesheet reminder: December 2026 hours due by Friday, January 1, 2027',
  );
  expect(m.email.body).toBe(
    `${m.push.body} The proctoring scheduling app does not send hours to HR. Questions about your hours or the deadline go to your department or HR. This email contains no records.`,
  );
});

it('[R-CHK-044] the new status labels and the after-start line are Legal 6.1 word for word', () => {
  const c = reportCopy();
  expect(c.statusLabels.not_run).toBe('Check-in not run');
  expect(c.statusLabels.substitute_pending).toBe('Walk-in waiting for approval');
  expect(c.statusLabels.substituted).toBe('Covered by another ISA');
  expect(c.statusLabels.walk_in_not_approved).toBe('Walk-in not approved');
  expect(c.hrNote).toMatch(/HR timesheet/);
  expect(c.methodLabels.admin_confirm).toBe('Confirmed by department coordinator');
  expect(c.methodLabels.walk_in).toBe('Walk-in, approved by department coordinator');
  expect(c.afterStart).toBe('Checked in at {time}, after the exam started');
  expect(JSON.stringify(c)).not.toMatch(/no[- _]?show|absent/i);
});
