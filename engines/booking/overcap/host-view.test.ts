import { expect, it } from 'vitest';
import { claimSlot } from '../claim';
import { holdSlot } from '../hold';
import { HOST_VIEW, readHostSlots } from '../host-reads';
import {
  bookingOf,
  ctxOf,
  emptyBooking,
  EVENT_PATH,
  errorOf,
  slotPath,
  START,
} from '../testing.fakes';
import { decideOverCap } from './decide';
import { ADMIN, APPROVE, ask, overWorld } from './testing.fakes';

type W = ReturnType<typeof overWorld>;
const h1 = ctxOf('h1', 'host');
const view = (w: W, ctx = h1) => w.runtime.snapshot((r) => readHostSlots(ctx, EVENT_PATH, r));

// hosts never see hold state: an approved request looks exactly like a direct claim (T-56)
it('[R-PRV-031] the host view of an ordinary claim and of an approved over-20 request is the same sequence', async () => {
  const direct = overWorld({ grades: { w1: 0 } });
  const before = await view(direct);
  await claimSlot(ctxOf('w1'), slotPath(1), direct.runtime);
  const after = await view(direct);

  const over = overWorld();
  const overBefore = await view(over);
  const r = await ask(over);
  const overHeld = await view(over); // the 24 h hold is on
  await decideOverCap(ADMIN, r.requestPath, APPROVE, 1, over.runtime);
  const overAfter = await view(over);

  expect(overBefore).toEqual(before);
  expect(overHeld).toEqual(before); // held reads open
  expect(overAfter).toEqual(after);
  expect(before.map((x) => x.state)).toEqual(['open', 'open']);
  expect(after.map((x) => x.state)).toEqual(['assigned', 'open']);
  expect(JSON.stringify(overHeld)).not.toMatch(/held|hold|request|w1/i);
});

it('[R-PRV-031] an ordinary two-minute hold also reads open to a host', async () => {
  const w = overWorld({ slots: 2, grades: { w2: 100 } });
  w.store.seed('orgs/o1/flags/current', { overCapRequestsEnabled: true, surveysEnabled: true });
  w.store.seed(bookingOf('w2'), emptyBooking({ pendingSurveyCount: 1 }));
  w.clock = START - 48 * 3_600_000;
  await holdSlot(ctxOf('w2'), slotPath(2), w.runtime);
  expect((await view(w)).map((x) => x.state)).toEqual(['open', 'open']);
});

it('[R-PRV-031] a host sees only open, assigned and checked_in; closed and cancelled slots are left out', () => {
  expect(HOST_VIEW).toEqual({
    closed: null,
    cancelled: null,
    open: 'open',
    assigned: 'assigned',
    no_show: 'assigned',
    unconfirmed: 'assigned',
    checked_in: 'checked_in',
    completed: 'checked_in',
  });
});

it('[R-PRV-031] the host view is refused to a worker, to a host of another event and to a damaged record', async () => {
  const w = overWorld();
  expect((await errorOf(view(w, ctxOf('w1')))).message).toMatch(/access/i);
  expect((await errorOf(view(w, ctxOf('h9', 'host')))).message).toMatch(/not a host/i);
  w.store.seed(EVENT_PATH, { offeringId: 5 });
  expect((await errorOf(view(w))).code).toBe('RECORD_INVALID');
});

it('[R-PRV-031] a missing offering record is a damaged record, never a host view', async () => {
  const w = overWorld();
  w.store.docs.delete('orgs/o1/units/u1/offerings/off1');
  expect((await errorOf(view(w))).code).toBe('RECORD_INVALID');
});
