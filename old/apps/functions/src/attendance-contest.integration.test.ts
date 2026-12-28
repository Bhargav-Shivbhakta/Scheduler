import { recordNoCheckIn } from '@scheduler/engine-attendance';
import { expect, it } from 'vitest';
import { slotsClaim } from './api-claim';
import { attendanceCheckIn, attendanceCode, attendanceContest } from './attendance-handlers';
import { END, EVENT_PATH, START, makeApi } from './api-world.fakes';

const CHECKIN = 'orgs/o1/units/u1/checkins/e1_w1';
const keys = { load: () => Promise.reject(new Error('not used')) };
const realKeys = {
  load: () => Promise.resolve({ current: { id: 'k1', secret: new Uint8Array(32).fill(7) } }),
};

async function missed() {
  const w = makeApi();
  await slotsClaim('t', { eventPath: EVENT_PATH }, w.rt);
  // Check-in ran (a code was shown), so a worker without a check-in is a no-show (R-CHK-033).
  w.store.seed('orgs/o1/units/u1/checkinWindows/e1', {
    eventId: 'e1',
    unitId: 'u1',
    opensAt: new Date(START - 15 * 60_000).toISOString(),
    closesAt: new Date(START + 10 * 60_000).toISOString(),
    extended: false,
    extendedAt: null,
    firstCodeShownAt: new Date(START - 5 * 60_000).toISOString(),
    firstHostConfirmAt: null,
    state: 'closed',
    openNotified: true,
    hostIds: ['h1'],
    updatedAt: new Date(START).toISOString(),
    updatedBy: 'system',
  });
  w.clock = END + 15 * 60_000;
  await recordNoCheckIn(w.rt.booking, EVENT_PATH, 'w1');
  w.clock += 60_000;
  return { w, rt: { ...w.rt, keys } };
}

it('[R-API-018] a worker contests a missed check-in with {checkinPath, reason} and gets decideBy', async () => {
  const { w, rt } = await missed();
  const out = await attendanceContest('t', { checkinPath: CHECKIN, reason: 'was_present' }, rt);
  expect(Object.keys(out).sort()).toEqual(['checkinPath', 'decideBy']);
  expect(out.checkinPath).toBe(CHECKIN);
  expect(Date.parse(out.decideBy)).toBeGreaterThan(w.clock);
  const again = await attendanceContest('t', { checkinPath: CHECKIN, reason: 'was_present' }, rt);
  expect(again).toEqual(out);
});

it('[R-API-018] refuses the old field name, an unknown reason and another worker’s record', async () => {
  const { w, rt } = await missed();
  for (const bad of [
    { checkinPath: CHECKIN, reasonCode: 'was_present' },
    { checkinPath: CHECKIN, reason: 'because' },
  ])
    await expect(attendanceContest('t', bad, rt)).rejects.toMatchObject({ code: 'INVALID_INPUT' });
  w.as('w2');
  await expect(
    attendanceContest('t', { checkinPath: CHECKIN, reason: 'was_present' }, rt),
  ).rejects.toMatchObject({ code: 'NOT_AUTHORIZED' });
});

it('[R-API-018] a worker checks in with {eventPath, code} and gets {checkinPath, status, method, at, existing}; a repeat reports the first one', async () => {
  const w = makeApi();
  await slotsClaim('t', { eventPath: EVENT_PATH }, w.rt);
  const rt = { ...w.rt, keys: realKeys };
  w.clock = START + 5 * 60_000;
  w.as('h1', 'host');
  const shown = await attendanceCode('t', { eventPath: EVENT_PATH, personId: 'w1' }, rt);
  w.as('w1');
  const first = await attendanceCheckIn('t', { eventPath: EVENT_PATH, code: shown.code }, rt);
  expect(first).toEqual({
    checkinPath: CHECKIN,
    status: 'present',
    method: 'code',
    at: new Date(w.clock).toISOString(),
    existing: false,
  });
  w.clock += 60_000;
  const again = await attendanceCheckIn('t', { eventPath: EVENT_PATH, code: shown.code }, rt);
  expect(again).toEqual({ ...first, existing: true });
  await expect(
    attendanceCheckIn('t', { eventPath: EVENT_PATH, code: shown.code, extra: 1 }, rt),
  ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
});
