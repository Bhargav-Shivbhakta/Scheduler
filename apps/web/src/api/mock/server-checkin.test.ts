import { expect, it } from 'vitest';
import type { CallableName } from '../types';
import { createMockServer } from './server';
import { E, make, NOW } from './test-kit';
import { MOCK_CODE } from './state';

const m3 = `${E}/m3`;
it('checks in with the right code, refuses a wrong or malformed code', async () => {
  const server = make();
  await expect(
    server.call('attendance.checkIn', { eventPath: m3, code: '000000' }),
  ).rejects.toMatchObject({ code: 'CODE_INVALID' });
  await expect(
    server.call('attendance.checkIn', { eventPath: m3, code: '12345' }),
  ).rejects.toMatchObject({ code: 'CODE_INVALID' });
  await expect(
    server.call('attendance.checkIn', { eventPath: 'other', code: MOCK_CODE }),
  ).rejects.toMatchObject({ code: 'NOT_AUTHORIZED' });
  expect(
    await server.call('attendance.checkIn', { eventPath: m3, code: MOCK_CODE }),
  ).toHaveProperty('checkedInAt');
});

it('allows 5 attempts a minute, then RATE_LIMITED, and frees an attempt after a minute', async () => {
  let t = NOW;
  const server = createMockServer({ now: () => t });
  for (let i = 0; i < 5; i += 1)
    await expect(
      server.call('attendance.checkIn', { eventPath: m3, code: '000000' }),
    ).rejects.toMatchObject({ code: 'CODE_INVALID' });
  await expect(
    server.call('attendance.checkIn', { eventPath: m3, code: MOCK_CODE }),
  ).rejects.toMatchObject({ code: 'RATE_LIMITED' });
  t += 60_000;
  await expect(
    server.call('attendance.checkIn', { eventPath: m3, code: MOCK_CODE }),
  ).resolves.toBeDefined();
});

it('never lets a required notice be muted', async () => {
  const server = make();
  expect(
    await server.call('prefs.update', { muted: ['weeklySummary', 'weeklySummary'] }),
  ).toMatchObject({ muted: ['weeklySummary'] });
  await expect(server.call('prefs.update', { muted: ['urgentStaffing'] })).rejects.toMatchObject({
    code: 'INVALID_INPUT',
  });
});

it('creates and revokes the calendar link', async () => {
  const server = make();
  const r = (await server.call('calendar.rotateToken', {})) as { url: string };
  expect(r.url).toMatch(/^https:\/\/.+\/ics\/.+/);
  expect(await server.call('prefs.get', {})).toMatchObject({ calendarFeedActive: true });
  await server.call('calendar.revoke', {});
  expect(await server.call('prefs.get', {})).toMatchObject({ calendarFeedActive: false });
});

it('rejects a callable it does not know', async () => {
  await expect(make().call('nope' as CallableName, {})).rejects.toMatchObject({
    code: 'INVALID_INPUT',
  });
});
