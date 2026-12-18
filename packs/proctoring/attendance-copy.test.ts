import { expect, it } from 'vitest';
import { ATTENDANCE_COPY } from './copy';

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
    "Check-in didn't run for {course} {eventKind} in {unit}. Nobody is recorded as missing. The professor can confirm until {confirmBy}; after that, you can confirm who was there.",
  );
  expect(t['late_cleared']).toBe(
    'Your check-in record for {course} {eventKind} on {date} was corrected.',
  );
  expect(t['walkin_unresolved_original']).toBe(
    'Your record for {course} {eventKind} on {date} is waiting for your department coordinator to confirm. Nobody has recorded you as missing.',
  );
  expect(t['walkin_to_decide']).toBe('A walk-in in {unit} needs your decision by {decideBy}.');
  expect(t['walkin_refused_coordinator']).toBe(
    "A walk-in in {unit} couldn't be recorded. Nothing has changed on anyone's record.",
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
    'Your department coordinator recorded that another ISA covered your shift for {course} {eventKind} on {date} and that you weren\'t there, so your record shows "No check-in recorded". If you were there, tell your department coordinator within 21 days. They can change your record.',
  );
  expect(t['walkin_amended_original']).toBe(
    "Your record for {course} {eventKind} on {date} now shows that another ISA covered your shift, not that you were missing. {productCap} isn't your timesheet: record the time you actually worked on your HR timesheet.",
  );
  expect(t['review_correction_over_limit']).toBe(
    "Minutes were added back after a correction, and one ISA's week in {unit} is now over the weekly limit. The ISA has been told. Nothing else changes automatically.",
  );
  for (const [k, v] of Object.entries(t)) expect(v, k).not.toMatch(/Needs attention/);
});
