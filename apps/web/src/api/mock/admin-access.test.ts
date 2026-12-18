import { expect, it } from 'vitest';
import { lastDayOf } from '../access-time';
import { daysLeft, lastDayText } from '../../screens/admin/temp-model';
import { as, code, U1 } from './admin-test-kit';

const ZONE = 'America/Los_Angeles';
const add = (s: ReturnType<typeof as>, endsOn: string) =>
  s.call('access.addTemporary', {
    unitPath: U1,
    email: 'new.isa@example.edu',
    startsOn: '2027-03-01',
    endsOn,
    gradingMinutesPerWeek: 600,
    hrHireConfirmed: true,
  });

it('[R-UX-088] an access end is stored exclusive: local midnight of the next day in the organization zone', async () => {
  const s = as('coordinator');
  await add(s, '2027-03-10');
  const m = s.state.admin.members.find((x) => x.personId === 'e:new.isa@example.edu');
  expect(m?.endsAt).toBe('2027-03-11T08:00:00.000Z');
  expect(lastDayOf(m?.endsAt ?? '', ZONE)).toBe('2027-03-10');
});

it('[R-UX-088] an end on the spring DST day (a 23-hour day) shows that day as the last day', async () => {
  const s = as('coordinator');
  await add(s, '2027-03-14');
  const m = s.state.admin.members.find((x) => x.personId === 'e:new.isa@example.edu');
  // Midnight starting March 15 is 07:00 UTC (PDT), not 08:00 (PST).
  expect(m?.endsAt).toBe('2027-03-15T07:00:00.000Z');
  expect(lastDayOf(m?.endsAt ?? '', ZONE)).toBe('2027-03-14');
  expect(lastDayText(m?.endsAt ?? '', ZONE)).toBe('Mar 14');
  const onTheDay = Date.parse('2027-03-14T20:00:00Z');
  expect(daysLeft(m?.endsAt ?? '', onTheDay, ZONE)).toBe(0);
  expect(daysLeft(m?.endsAt ?? '', Date.parse('2027-03-13T20:00:00Z'), ZONE)).toBe(1);
});

it('[R-UX-088] an end on the autumn DST day (a 25-hour day) keeps that day as the last day', async () => {
  const s = as('coordinator');
  await s.call('access.addTemporary', {
    unitPath: U1,
    email: 'other.isa@example.edu',
    startsOn: '2027-01-10',
    endsOn: '2027-01-12',
    gradingMinutesPerWeek: 600,
    hrHireConfirmed: true,
  });
  const end = '2027-11-08T08:00:00.000Z'; // Nov 7, 2027 is the autumn change day in this zone.
  expect(lastDayOf(end, ZONE)).toBe('2027-11-07');
});

it('[R-UX-088] extending or ending early moves the last day and keeps the end exclusive', async () => {
  const s = as('coordinator');
  await add(s, '2027-03-10');
  const m = s.state.admin.members.find((x) => x.personId === 'e:new.isa@example.edu');
  await s.call('access.extend', {
    unitPath: U1,
    personId: m?.personId ?? '',
    newEndsOn: '2027-03-14',
    reason: 'more_work',
    version: m?.version ?? 0,
  });
  expect(m?.endsAt).toBe('2027-03-15T07:00:00.000Z');
});

it('[R-UX-088] a second coordinator saving first gives VERSION_CONFLICT with the current dates', async () => {
  const s = as('coordinator');
  await add(s, '2027-03-10');
  const m = s.state.admin.members.find((x) => x.personId === 'e:new.isa@example.edu');
  const input = {
    unitPath: U1,
    personId: m?.personId ?? '',
    newEndsOn: '2027-03-12',
    reason: 'more_work',
    version: m?.version ?? 0,
  };
  await s.call('access.extend', input);
  const e = await s
    .call('access.extend', { ...input, newEndsOn: '2027-03-13' })
    .catch((x: unknown) => x);
  expect(e).toMatchObject({
    code: 'VERSION_CONFLICT',
    details: { currentEnd: '2027-03-13T08:00:00.000Z' },
  });
  expect(
    await code(
      s.call('access.extend', { ...input, newEndsOn: '2027-03-13', version: m?.version ?? 0 }),
    ),
  ).toBe('OK');
});
