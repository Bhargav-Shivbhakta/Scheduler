import { expect, it } from 'vitest';
import { holdSlot } from '../hold';
import { bookingOf, ctxOf, emptyBooking, slotPath, START } from '../testing.fakes';
import { ask, doc, overWorld } from './testing.fakes';

// the public slot of an over-20 hold is the public slot of any other hold (T-49 (4), Legal M1)
it('[R-HRS-020] [R-PRV-031] an over-20 hold and an ordinary hold leave public slot documents with the same fields and values', async () => {
  const w = overWorld({ slots: 2, grades: { w2: 100 } });
  w.store.seed('orgs/o1/flags/current', { overCapRequestsEnabled: true, surveysEnabled: true });
  w.store.seed(bookingOf('w2'), emptyBooking({ pendingSurveyCount: 1 }));
  w.clock = START - 48 * 3_600_000;
  await holdSlot(ctxOf('w2'), slotPath(2), w.runtime);
  const r = await ask(w);
  expect(r.slotPath).toBe(slotPath(1));
  const ordinary = doc(w, slotPath(2)) as Record<string, unknown>;
  const request = doc(w, slotPath(1)) as Record<string, unknown>;
  expect(Object.keys(request).sort()).toEqual(Object.keys(ordinary).sort());
  for (const key of ['state', 'holdUntil', 'updatedBy', 'version', 'updatedAt']) {
    expect(request[key]).toEqual(ordinary[key]);
  }
  expect(JSON.stringify(request)).not.toMatch(/request|w1|w2/i);
});

it('[R-HRS-020] the link from the slot to its request is in a server-only record, and ends with the request', async () => {
  const w = overWorld();
  const r = await ask(w);
  const id = r.requestPath.split('/').pop();
  expect(doc(w, `${r.slotPath}/private/requestHold`)).toMatchObject({ requestId: id });
  expect(Object.keys(doc(w, r.slotPath) as object)).not.toContain('heldRequestId');
});
