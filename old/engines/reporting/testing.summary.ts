import { weeklySummary } from './index';
import type { ShiftFact } from './types';
import { COPY, UNIT_PATH, fact, fakeSource, makeWorld } from './testing.fakes';

export const IN = { unitPath: UNIT_PATH, weekKey: '2027-W13', monthKey: '2027-04' };
export const at = (day: number, hour = 17) => Date.UTC(2027, 3, day, hour, 0);
export const slot = (n: number) => `${UNIT_PATH}/events/e${n}/slots/s1`;

export const facts = (): ShiftFact[] => [
  fact({
    personId: 'w1',
    eventId: 'e1',
    slotPath: slot(1),
    startsAt: at(1),
    endsAt: at(1, 19),
  }),
  fact({
    personId: 'w1',
    eventId: 'e2',
    slotPath: slot(2),
    startsAt: at(2),
    endsAt: at(2, 19),
    status: 'missing',
    method: null,
    checkedInAt: null,
    changeableUntil: at(30),
  }),
  fact({ personId: 'w1', eventId: 'e3', slotPath: slot(3), startsAt: at(20), endsAt: at(20, 19) }),
  fact({
    personId: 'w2',
    eventId: 'e4',
    slotPath: slot(4),
    startsAt: at(3),
    endsAt: at(3, 19),
    status: 'corrected',
    method: 'admin_correction',
    confirmedByRole: 'admin',
    changedAt: at(2) + 86_400_000 * 3,
  }),
  fact({
    personId: 'w3',
    eventId: 'e5',
    slotPath: slot(5),
    startsAt: Date.UTC(2027, 2, 30, 17, 0),
    endsAt: Date.UTC(2027, 2, 30, 19, 0),
  }),
];
export const run = (ctx: unknown, input: unknown, f = facts(), w = makeWorld()) => {
  const source = fakeSource({ [UNIT_PATH]: f });
  return { w, source, out: w.run((s) => weeklySummary(ctx, input, s, { source, copy: COPY })) };
};
