import { expect, it } from 'vitest';
import { ApiError } from '../api/errors';
import { createMockServer } from '../api/mock/server';
import { createClient } from '../api/client';
import { fmt, S } from '../copy';
import { recordsError } from './records-error';

const NOW = Date.parse('2026-12-16T18:00:00Z');
const client = (scenarios: readonly string[] = ['changed']) =>
  createClient({
    transport: createMockServer({ now: () => NOW, scenarios }),
    now: () => NOW,
  });

it('[R-UX-058] the change notice and records copy is Legal’s text, word for word (TR §5.6, §5.7)', () => {
  expect(S.notice.title).toBe('This exam has changed');
  expect(
    fmt(S.notice.body, {
      course: 'CS 108',
      exam: 'Midterm',
      was: 'A',
      wasRoom: 'R1',
      now: 'B',
      nowRoom: 'R2',
    }),
  ).toBe('CS 108 Midterm. Was: A, R1. Now: B, R2.');
  expect(S.notice.released).toBe(
    'Your spot was released because of this change. It does not count as a late drop.',
  );
  expect(S.notice.refused).toBe("You can't view this notice.");
  expect(S.records.title).toBe('Download my records');
  expect(S.records.intro).toBe(
    'Get a file of your own records: your shifts, the hours credited to you, your check-ins (including any you contested or that were corrected), your over-20-hour requests, your "not enrolled" confirmations, and the courses our records show you as enrolled in. It lists only your own courses, never a class list. The link works for 15 minutes, and the file is deleted after 24 hours. You can do this once every 10 minutes.',
  );
  expect(S.records.wait).toBe('You can download your records again in {seconds} seconds.');
  expect(S.records.tooLarge).toBe(
    'Your records are too large to download here. Contact {privacyContact} and we will send them.',
  );
});

it('[R-UX-058] says how long to wait, and that the file is too large, in Legal’s sentences', () => {
  expect(recordsError(new ApiError('RATE_LIMITED', { retryAfterMs: 61_200 }))).toBe(
    'You can download your records again in 62 seconds.',
  );
  expect(recordsError(new ApiError('EXPORT_TOO_LARGE'))).toBe(
    'Your records are too large to download here. Contact your department coordinator and we will send them.',
  );
  expect(recordsError(new ApiError('INVALID_INPUT'))).toBe(new ApiError('INVALID_INPUT').message);
  expect(recordsError(new ApiError('NETWORK'))).toBe(new ApiError('NETWORK').message);
});

it('[R-UX-055] the notice page asks with the unit and event only and gets the exam’s change', async () => {
  const api = client();
  const slot = (await api.listMine()).slots.find((s) => s.change !== undefined);
  expect(slot?.change?.noticeUrl).toMatch(/^#\/notices\/u1\/[\w-]+$/);
  const id = slot?.eventPath.split('/').pop() as string;
  const out = await api.changeNotice(`units/u1/events/${id}`);
  expect(out).toMatchObject({ courseCode: slot?.courseCode, released: false });
  await expect(api.changeNotice('units/u1/events/nope')).rejects.toMatchObject({
    code: 'NOT_AUTHORIZED',
  });
});

it('[R-UX-057] the records download gives a file name and a link that ends in 15 minutes', async () => {
  const out = await client().myRecords();
  expect(out.fileName).toBe('my-records.csv');
  expect(Date.parse(out.expiresAt) - Date.now()).toBeLessThanOrEqual(15 * 60_000);
});
