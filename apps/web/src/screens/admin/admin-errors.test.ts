import { expect, it } from 'vitest';
import { ApiError } from '../../api/errors';
import { ERROR_CODES, type ErrorCode } from '../../api/types';
import { S } from '../../copy';
import { adminMessage } from './admin-errors';

const vars = { tz: 'America/Los_Angeles', unit: 'Computer Science' };
const ADMIN = ERROR_CODES.slice(ERROR_CODES.indexOf('ALREADY_DECIDED'));

it.each(ADMIN)(
  '[R-UX-083] %s has its own sentence, never the raw code and never an exclamation',
  (code) => {
    const text = adminMessage(new ApiError(code as ErrorCode), 'default', vars);
    expect(text).not.toContain(code);
    expect(text).not.toMatch(/[A-Z]{3,}_[A-Z_]+/);
    expect(text).toMatch(/[.]$/);
    expect(text).not.toContain('!');
    expect(text).not.toContain('{');
  },
);

it('[R-UX-083] DATE_OUT_OF_RANGE has a different sentence at each place (Legal 4.2)', () => {
  const e = new ApiError('DATE_OUT_OF_RANGE');
  expect(adminMessage(e, 'add', vars)).toBe(
    'Choose a start date between today and 90 days from now, and an end date on or after the start date.',
  );
  expect(adminMessage(e, 'extend', vars)).toBe('Choose an end date later than the current one.');
  expect(adminMessage(e, 'endEarly', vars)).toBe(
    'Choose an end date from today on, earlier than the current end date.',
  );
  expect(adminMessage(e, 'default', vars)).toBe('Choose an end date from today on.');
});

it('[R-UX-083] END_AFTER_TERM shows the latest allowed date, or the no-term sentence', () => {
  expect(adminMessage(new ApiError('END_AFTER_TERM', { latest: '2027-05-21' }), 'add', vars)).toBe(
    "Access can't go past the last day of the term, 2027-05-21.",
  );
  expect(adminMessage(new ApiError('END_AFTER_TERM'), 'add', vars)).toBe(
    "There's no term set up for these dates yet, so access can't be set. Ask your organization's administrator.",
  );
});

it('[R-UX-083] the same person already having access names the department; the daily limit and conflict have their own words', () => {
  expect(adminMessage(new ApiError('ALREADY_A_WORKER'), 'add', vars)).toBe(
    'This person already has access in Computer Science.',
  );
  expect(adminMessage(new ApiError('DUPLICATE_MEMBER'), 'add', vars)).toBe(
    'This person already has access in Computer Science.',
  );
  expect(adminMessage(new ApiError('RATE_LIMITED'), 'add', vars)).toBe(
    "You've added the most people allowed for today. Try again tomorrow.",
  );
  expect(adminMessage(new ApiError('RATE_LIMITED'), 'default', vars)).toBe(S.errors.RATE_LIMITED);
  expect(adminMessage(new ApiError('VERSION_CONFLICT'), 'access', vars)).toBe(
    "Someone else just changed this person's access. Here are the current dates.",
  );
  expect(adminMessage(new ApiError('VERSION_CONFLICT'), 'overcap', vars)).toBe(
    S.errors.VERSION_CONFLICT,
  );
});

it("[R-UX-090] a decided or expired over-20 request says so in the coordinator's words", () => {
  expect(adminMessage(new ApiError('REQUEST_NOT_PENDING'), 'overcap', vars)).toBe(
    'That request has already been decided.',
  );
  expect(adminMessage(new ApiError('REQUEST_EXPIRED'), 'overcap', vars)).toBe(
    'This request expired.',
  );
});

it('[R-UX-089] a second import says when the first started, in the organization zone', () => {
  const e = new ApiError('IMPORT_IN_PROGRESS', { startedAt: '2026-12-16T18:00:00Z' });
  expect(adminMessage(e, 'default', vars)).toBe(
    'Another import of this kind is in progress (started Wed, Dec 16, 10:00 AM PST).',
  );
});

it('[R-UX-091] a walk-in that was already decided says so', () => {
  expect(adminMessage(new ApiError('ALREADY_DECIDED'), 'default', vars)).toBe(
    'This walk-in has already been decided.',
  );
});

it("[R-UX-091] a walk-in waiting for the ISA's answer says so word for word, with the expiry in the org zone", () => {
  const text = adminMessage(new ApiError('ENROLMENT_CONFIRMATION_REQUIRED'), 'default', {
    ...vars,
    decideBy: '2026-12-18T18:00:00Z',
  });
  expect(text).toBe(
    "You can't approve this walk-in yet. The ISA hasn't answered the course question, and they have been asked. You can approve once they answer, until Fri, Dec 18, 10:00 AM PST.",
  );
});
