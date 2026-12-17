import { expect, it } from 'vitest';
import { shiftNote } from './index';
import { codeOf } from './testing.fakes';

const shift = {
  course: 'CS 160',
  title: 'Midterm 2',
  startsAt: Date.UTC(2025, 11, 18, 18, 0),
  endsAt: Date.UTC(2025, 11, 18, 19, 50),
};

it('[R-RPT-008] reads "{prefix} {course} {title}, {Ddd Mmm D} (scheduled {HH:MM}\u2013{HH:MM})" in the organization zone', () => {
  expect(shiftNote('Note:', shift, 'America/Los_Angeles')).toBe(
    'Note: CS 160 Midterm 2, Thu Dec 18 (scheduled 10:00\u201311:50)',
  );
});

it('[R-RPT-008] follows the zone, the date line and daylight saving', () => {
  expect(shiftNote('N:', shift, 'Asia/Kolkata')).toBe(
    'N: CS 160 Midterm 2, Thu Dec 18 (scheduled 23:30\u201301:20)',
  );
  const late = {
    ...shift,
    startsAt: Date.UTC(2025, 11, 19, 7, 30),
    endsAt: Date.UTC(2025, 11, 19, 9, 0),
  };
  expect(shiftNote('N:', late, 'America/Los_Angeles')).toContain(
    'Thu Dec 18 (scheduled 23:30\u201301:00)',
  );
  const summer = {
    ...shift,
    startsAt: Date.UTC(2027, 5, 10, 17, 0),
    endsAt: Date.UTC(2027, 5, 10, 18, 0),
  };
  expect(shiftNote('N:', summer, 'America/Los_Angeles')).toContain(
    'Thu Jun 10 (scheduled 10:00\u201311:00)',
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
