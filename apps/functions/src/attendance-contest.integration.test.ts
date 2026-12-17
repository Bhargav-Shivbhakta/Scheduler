import { recordNoCheckIn } from '@scheduler/engine-attendance';
import { expect, it } from 'vitest';
import { slotsClaim } from './api-claim';
import { attendanceContest } from './attendance-handlers';
import { END, EVENT_PATH, makeApi } from './api-world.fakes';

const CHECKIN = 'orgs/o1/units/u1/checkins/e1_w1';
const keys = { load: () => Promise.reject(new Error('not used')) };

async function missed() {
  const w = makeApi();
  await slotsClaim('t', { eventPath: EVENT_PATH }, w.rt);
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
