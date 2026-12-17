import { expect, it } from 'vitest';
import { render } from '@scheduler/engine-notifications';
import type { OutboxDoc } from '@scheduler/engine-notifications';
import { PROCTORING_COPY } from './copy';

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

const SLOTS = {
  unit: 'Computer Science',
  product: 'the scheduling app',
  startDate: 'Mon, Jan 5',
  endDate: 'Fri, May 21',
  date: 'Fri, May 21',
  TZ: 'PDT',
  privacyLink: 'https://app.test/privacy',
  PRIVACY_CONTACT: 'privacy@sdsu.example',
  n: '3',
  shifts: '2 shifts after that date were released',
};
const textOf = (kind: string, data: Record<string, string | number> = { unitId: 'u1' }) =>
  render({ doc: { kind, recipientId: 'p1', data } as unknown as OutboxDoc, config, slots: SLOTS })
    .text;

it('[R-NOT-050] [R-NOT-051] the access notices read exactly as Legal worded them (review 6.2)', () => {
  expect(textOf('access_welcome')).toContain(
    'Your ISA access for Computer Science in the scheduling app is open from Mon, Jan 5 until 11:59 PM PDT on Fri, May 21. Sign in with your @sdsu.edu email. Read how the scheduling app uses your information: https://app.test/privacy.',
  );
  expect(textOf('access_ending')).toContain(
    'Your ISA access for Computer Science ends at 11:59 PM PDT on Fri, May 21. Ask your department coordinator if you need longer. To keep a copy of your records, download them from My hours before then.',
  );
  expect(textOf('access_ended')).toContain(
    "Your ISA access to Computer Science in the scheduling app ended at 11:59 PM PDT on Fri, May 21. Any shifts after that date were released. Your records are kept under SDSU's rules. To get a copy or ask for a correction, write to your department coordinator or privacy@sdsu.example.",
  );
  expect(textOf('access_endedEarly', { unitId: 'u1', count: 2 })).toContain(
    'Your ISA access to Computer Science now ends at 11:59 PM PDT on Fri, May 21. 2 shifts after that date were released and offered to other ISAs. Ask your department coordinator if you have questions.',
  );
  expect(textOf('access_extended')).toContain(
    'Your ISA access to Computer Science now lasts until 11:59 PM PDT on Fri, May 21.',
  );
  expect(textOf('access_reopened')).toContain(
    "Your ISA access to Computer Science is open again until 11:59 PM PDT on Fri, May 21. Shifts that were released aren't given back, but you can claim open ones.",
  );
});

it('[R-NOT-050] the coordinator notice says "ISA accesses" for many and "1 ISA access" for one, with no worker named', () => {
  expect(textOf('access_ending_admin', { unitId: 'u1', count: 3 })).toContain(
    '3 ISA accesses in Computer Science end in the next 7 days. Open People to review them.',
  );
  expect(textOf('access_ending_admin', { unitId: 'u1', count: 1 })).toContain(
    '1 ISA access in Computer Science ends in the next 7 days.',
  );
});

it('[R-NOT-050] [R-NOT-051] an early end with no shifts, or whose release failed, reads exactly as Legal worded it (LB-4)', () => {
  const early = (data: Record<string, string | number>) => textOf('access_endedEarly', data);
  expect(early({ unitId: 'u1', count: 0 })).toContain(
    'Your ISA access to Computer Science now ends at 11:59 PM PDT on Fri, May 21. Ask your department coordinator if you have questions.',
  );
  expect(early({ unitId: 'u1', count: 'pending' })).toContain(
    'Your ISA access to Computer Science now ends at 11:59 PM PDT on Fri, May 21. Any shifts after that date will be released and offered to other ISAs. Ask your department coordinator if you have questions.',
  );
  expect(early({ unitId: 'u1', count: 2 })).toContain('2 shifts after that date were released');
});
