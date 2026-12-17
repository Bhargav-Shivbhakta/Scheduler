import { describe, expect, it } from 'vitest';
import {
  CSV_HANDLING_NOTICE,
  PUNCH_NOTE_COPY_LINE,
  READY_PUSH,
  UPDATED_NOTICE,
  monthEndReminderText,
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

describe('punch note', () => {
  it('[R-RPT-008] is the spec example in the organization zone', () => {
    expect(punchNote(slot, 'America/Los_Angeles').note).toBe(
      'Proctoring: CS 160 Midterm 2, Thu Dec 18 (scheduled 10:00\u201311:50)',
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
});

describe('summary copy', () => {
  it('[R-RPT-010] the not-a-time-record notice is Legal\u2019s text and goes into the copy used by screens, CSV and reports', () => {
    const copy = reportCopy('Scheduler');
    expect(copy.notice).toBe(notice('Scheduler'));
    expect(copy.notice).toMatch(
      /^Scheduled proctoring credit and check-in records from Scheduler\. This is not a timesheet and not the official record of hours worked; the HR timesheet is\./,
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
      contested: 'Under review (ISA asked for a correction)',
      corrected: 'Corrected by {role}',
    });
    expect(JSON.stringify(reportCopy())).not.toMatch(/no[- _]?show|absent/i);
  });
});

describe('ready notice copy', () => {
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

  it('[R-RPT-017] the month-end reminder names the month and the deadline and no hours', () => {
    expect(monthEndReminderText('April', 'May 1')).toBe(
      'Report your April hours in your HR timesheet by May 1.',
    );
  });
});
