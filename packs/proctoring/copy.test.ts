import { expect, it } from 'vitest';
import { render } from '@scheduler/engine-notifications';
import type { OutboxDoc } from '@scheduler/engine-notifications';
import { ATTENDANCE_COPY, PROCTORING_COPY } from './copy';

const config = {
  from: 'a@b.test',
  replyTo: 'a@b.test',
  baseUrl: 'https://app.test',
  privacyUrl: 'https://app.test/privacy',
  settingsUrl: 'https://app.test/settings',
  copy: PROCTORING_COPY,
};
const doc = (kind: string) =>
  ({ kind, recipientId: 'p1', data: { unitId: 'u1' } }) as unknown as OutboxDoc;

it('[R-NOT-034] the removal notice reads exactly as Legal worded it (I9-2)', () => {
  const slots = {
    unit: 'Computer Science',
    term: 'Spring 2027',
    date: 'Wed, Mar 10',
    shifts: 'Mar 12, Mar 19',
  };
  const { text, pushBody, subject } = render({ doc: doc('removal_notice'), config, slots });
  expect(text).toContain(
    'Your proctoring access in Computer Science for Spring 2027 ended on Wed, Mar 10. Shifts released: Mar 12, Mar 19. If this is a mistake, contact your coordinator.',
  );
  expect(`${pushBody} ${subject}`).not.toMatch(/proctoring|ended/);
});

it('[R-NOT-034] with no shifts released the sentence says "None" in their place', () => {
  const slots = {
    unit: 'Computer Science',
    term: 'Spring 2027',
    date: 'Wed, Dec 16',
    shifts: 'None',
  };
  const { text } = render({ doc: doc('removal_notice'), config, slots });
  expect(text).toContain(
    'Your proctoring access in Computer Science for Spring 2027 ended on Wed, Dec 16. Shifts released: None. If this is a mistake, contact your coordinator.',
  );
});

it('[R-NOT-043] the overdue correction notice reads exactly as Legal worded it, and says someone has been told', () => {
  const { text, pushBody } = render({ doc: doc('contest_overdue'), config });
  expect(text).toContain(
    "Your correction request was not decided by its due date. Your record is unchanged, and nothing is decided automatically. Your organization's administrators have been told. If you have questions, contact your coordinator. This is not a timesheet and does not replace any university process.",
  );
  expect(pushBody).toBe('Open Scheduler to see it.');
});

const released = (item: string) =>
  ({
    kind: 'shift_released',
    recipientId: 'p1',
    data: { path: 'orgs/o/units/u1/events/e1/slots/s1', item },
  }) as unknown as OutboxDoc;
const shift = { course: 'CS 160', day: 'Wed, Mar 10', time: '10:00 AM to 11:00 AM' };

it('[R-NOT-044] a released shift sent to a former member carries the exact shift line; the push and subject stay fixed', () => {
  const r = render({ doc: released('dropped'), config, slots: shift, former: true });
  expect(r.text).toContain(
    'Shift released: CS 160, Wed, Mar 10, 10:00 AM to 11:00 AM. If this is a mistake, contact your coordinator.',
  );
  expect(`${r.pushBody} ${r.subject}`).not.toMatch(/CS 160|Shift released/);
});

it('[R-NOT-044] the line is left out when the removal notice already lists the shift, and for a current member', () => {
  const removal = render({ doc: released('roster_removal'), config, slots: shift, former: true });
  expect(removal.text).not.toContain('Shift released:');
  const current = render({ doc: released('dropped'), config, slots: shift, former: false });
  expect(current.text).not.toContain('Shift released:');
});

it('[R-CHK-046] the check-in, walk-in and correction notices read exactly as Legal worded them (6.1)', () => {
  const t = ATTENDANCE_COPY;
  expect(t['checkin_open.push']).toBe('Check-in is open for {course} {eventKind}');
  expect(t['checkin_open']).toBe(
    'Check-in for {course} {eventKind} is open until {until}. ISAs check in with their own code. You can extend it once by 10 minutes.',
  );
  expect(t['checkin_not_run_host']).toBe(
    "Check-in didn't run for {course} {eventKind}, so nobody is recorded as missing. Confirm who was there by {confirmBy}.",
  );
  expect(t['checkin_not_run_admin']).toBe(
    "Check-in didn't run for {course} {eventKind} in {unit}. Nobody is recorded as missing. The professor can confirm until {confirmBy}; after that your department admin will be told.",
  );
  expect(t['late_cleared']).toBe(
    'Your check-in record for {course} {eventKind} on {date} was corrected.',
  );
  expect(t['walkin_unresolved_original']).toBe(
    'Your record for {course} {eventKind} on {date} is waiting for your department coordinator to confirm. Nobody has recorded you as missing.',
  );
  expect(t['walkin_to_decide']).toBe('A walk-in in {unit} needs your decision by {decideBy}.');
  expect(t['walkin_refused_coordinator']).toBe(
    "A walk-in in {unit} couldn't be recorded. Contact your department admin.",
  );
});

it('[R-CHK-046] no check-in notice to a coordinator names a worker, and the declined line points to the HR timesheet', () => {
  const t = ATTENDANCE_COPY;
  for (const k of ['checkin_not_run_host', 'checkin_not_run_admin', 'walkin_to_decide'])
    expect(t[k], k).not.toMatch(/\{(person|name|worker)/);
  expect(t['walkin_declined']).toContain(
    'record the time you actually worked on your HR timesheet',
  );
  expect(t['walkin_expired']).toContain('record the time you actually worked on your HR timesheet');
  expect(t['review_correction_over_limit']).not.toMatch(/\{(course|date|week)/);
});

it('[R-CHK-041] [R-CHK-046] the rejected-request and absent-original notices read as the rulings worded them, and no notice points to Needs attention', () => {
  const t = ATTENDANCE_COPY;
  expect(t['late_rejected']).toContain("and didn't change it.");
  expect(t['late_rejected']).toContain('{privacyContact}');
  expect(t['walkin_original_absent']).toBe(
    'Your coordinator recorded that someone else covered your shift on {date}. If you were there, contact your coordinator within 21 days.',
  );
  for (const [k, v] of Object.entries(t)) expect(v, k).not.toMatch(/Needs attention/);
});
