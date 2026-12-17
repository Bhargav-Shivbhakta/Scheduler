import { expect, it } from 'vitest';
import { auditDocs, bookingOf, codeOf, ledgerOf, slotPath, START, MIN } from './testing.fakes';
import { SUB, decide, request, world } from './testing.walkin.fakes';

const refusedReasons = (w: ReturnType<typeof world>) =>
  auditDocs(w.store)
    .filter((a) => a['action'] === 'attendance.walkInRefused')
    .map((a) => a['reason']);

const refusal = async (w: ReturnType<typeof world>) => {
  try {
    await request(w);
    return 'OK';
  } catch (e) {
    return String((e as { code?: string }).code);
  }
};

it('[R-CHK-038] a walk-in with no booking record is not eligible', async () => {
  const w = world();
  w.store.seed(bookingOf('w3'), undefined as never);
  expect(await refusal(w)).toBe('WALKIN_NOT_ELIGIBLE');
  expect(refusedReasons(w)).toEqual(['NO_BOOKING_RECORD']);
});

it('[R-CHK-038] a walk-in whose booking record is unreadable is refused, not guessed', async () => {
  const w = world();
  w.store.seed(bookingOf('w3'), { broken: true });
  expect(await refusal(w)).toBe('RECORD_INVALID');
  expect(refusedReasons(w)).toEqual([]);
});

it('[R-CHK-038] a walk-in who would pass the soft hour limit is not eligible', async () => {
  const w = world();
  w.store.seed(ledgerOf('w3'), {
    allocatedByUnit: { u1: 600 },
    workMinutes: 500,
    entries: [{ slotPath: slotPath(9), unitId: 'u1', minutes: 500 }],
    version: 1,
  });
  w.store.seed('orgs/o1/policy/current', {
    softWeeklyMinutes: 1140,
    hardWorkWeeklyMinutes: 1140,
    workweekStartDay: 1,
  });
  expect(await refusal(w)).toBe('WALKIN_NOT_ELIGIBLE');
  expect(refusedReasons(w)).toEqual(['HOUR_CAP_SOFT']);
});

it('[R-CHK-039] a request whose slot moved on before the decision cannot be approved', async () => {
  const w = world();
  await request(w);
  w.store.seed(slotPath(1), { ...w.store.at(slotPath(1)), state: 'assigned' });
  w.clock = START + 6 * MIN;
  expect(await codeOf(decide(w, 'approve', true))).toBe('SLOT_STATE');
  expect(w.store.at(SUB)).toMatchObject({ status: 'pending' });
  expect(w.store.at(slotPath(1))).toMatchObject({ state: 'assigned' });
});
