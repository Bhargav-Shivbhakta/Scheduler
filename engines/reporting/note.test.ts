import { expect, it } from 'vitest';
import { shiftNote } from './index';
import { codeOf } from './testing.fakes';

const shift = {
  course: 'CS 160',
  title: 'Midterm 2',
  startsAt: Date.UTC(2025, 11, 18, 18, 0),
  endsAt: Date.UTC(2025, 11, 18, 19, 50),
};

it('[R-RPT-008] reads "{prefix} {course} {title}, {Ddd Mmm D} (scheduled {HH:MM}\u2013{HH:MM} {TZ})" in the organization zone', () => {
  expect(shiftNote('Note:', shift, 'America/Los_Angeles')).toBe(
    'Note: CS 160 Midterm 2, Thu Dec 18 (scheduled 10:00\u201311:50 PST)',
  );
});

it('[R-RPT-008] follows the zone, the date line and daylight saving', () => {
  expect(shiftNote('N:', shift, 'Asia/Kolkata')).toBe(
    'N: CS 160 Midterm 2, Thu Dec 18 (scheduled 23:30\u2013Fri Dec 19, 01:20 GMT+5:30)',
  );
  const late = {
    ...shift,
    startsAt: Date.UTC(2025, 11, 19, 7, 30),
    endsAt: Date.UTC(2025, 11, 19, 9, 0),
  };
  expect(shiftNote('N:', late, 'America/Los_Angeles')).toContain(
    'Thu Dec 18 (scheduled 23:30\u2013Fri Dec 19, 01:00 PST)',
  );
  const summer = {
    ...shift,
    startsAt: Date.UTC(2027, 5, 10, 17, 0),
    endsAt: Date.UTC(2027, 5, 10, 18, 0),
  };
  expect(shiftNote('N:', summer, 'America/Los_Angeles')).toContain(
    'Thu Jun 10 (scheduled 10:00\u201311:00 PDT)',
  );
});

it('[R-RPT-008] gives no minutes, totals or numbers other than the date and the times', () => {
  expect(shiftNote('N:', shift, 'America/Los_Angeles')).not.toMatch(
    /minute|\d+ ?(h|min)|total|150/i,
  );
});

it('refuses a missing zone, bad times and text that is not one line', async () => {
  const bad = (f: () => unknown) => codeOf(Promise.resolve().then(f));
  expect(await bad(() => shiftNote('N:', shift, ''))).toBe('INVALID_INPUT');
  expect(await bad(() => shiftNote('N:', shift, 'Mars/Base'))).toBe('INVALID_INPUT');
  expect(await bad(() => shiftNote('N:', { ...shift, endsAt: shift.startsAt }, 'UTC'))).toBe(
    'INVALID_INPUT',
  );
  expect(await bad(() => shiftNote('N:', { ...shift, startsAt: 1.5 }, 'UTC'))).toBe(
    'INVALID_INPUT',
  );
  expect(await bad(() => shiftNote('N:', { ...shift, title: 'a\nb' }, 'UTC'))).toBe(
    'INVALID_INPUT',
  );
});

it('[R-RPT-008] the over-midnight form names the end day', () => {
  const night = {
    ...shift,
    startsAt: Date.UTC(2025, 11, 18, 7, 0),
    endsAt: Date.UTC(2025, 11, 18, 9, 0),
  };
  expect(shiftNote('Note:', night, 'America/Los_Angeles')).toBe(
    'Note: CS 160 Midterm 2, Wed Dec 17 (scheduled 23:00\u2013Thu Dec 18, 01:00 PST)',
  );
});

it('[R-RPT-008] the clock-change forms name both zones', () => {
  const fall = {
    ...shift,
    startsAt: Date.UTC(2026, 10, 1, 8, 30),
    endsAt: Date.UTC(2026, 10, 1, 10, 30),
  };
  expect(shiftNote('P:', fall, 'America/Los_Angeles')).toContain(
    'Sun Nov 1 (scheduled 01:30 PDT\u201302:30 PST)',
  );
  const spring = {
    ...shift,
    startsAt: Date.UTC(2026, 2, 8, 9, 30),
    endsAt: Date.UTC(2026, 2, 8, 11, 30),
  };
  expect(shiftNote('P:', spring, 'America/Los_Angeles')).toContain(
    'Sun Mar 8 (scheduled 01:30 PST\u201304:30 PDT)',
  );
});
