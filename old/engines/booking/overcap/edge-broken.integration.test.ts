import { expect, it } from 'vitest';
import { claimSlot } from '../claim';
import { seedHold } from '../testing.seed.fakes';
import { ctxOf, DAY, errorOf, NOW, slotPath, UNIT_PATH } from '../testing.fakes';
import { requireApplied } from './approve';
import { decideOverCap } from './decide';
import { sweepOverCapRequests } from './sweep';
import { withdrawOverCap } from './withdraw';
import { ADMIN, APPROVE, ask, bookingDoc, movedOver, overWorld, requestIn } from './testing.fakes';

type W = ReturnType<typeof overWorld>;
const w1 = ctxOf('w1');
const tamper = (w: W, path: string, patch: Record<string, unknown>) =>
  w.store.seed(path, { ...(w.store.at<Record<string, unknown>>(path) ?? {}), ...patch });

// damaged records fail closed
it('a booking record with a malformed pending entry is refused', async () => {
  const w = overWorld();
  const bookingPath = w.store
    .paths('orgs/o1/')
    .find((p) => p.includes('w1') && p.includes('booking')) as string;
  tamper(w, bookingPath, { pending: [{ requestPath: 5 }] });
  expect((await errorOf(claimSlot(w1, slotPath(1), w.runtime))).code).toBe('RECORD_INVALID');
});

it('a pending reference with an unknown origin is refused', async () => {
  const w = overWorld();
  await ask(w);
  const bookingPath = w.store
    .paths('orgs/o1/')
    .find((p) => p.includes('booking') && p.includes('w1')) as string;
  const pending = (w.store.at<{ pending: object[] }>(bookingPath) as { pending: object[] }).pending;
  tamper(w, bookingPath, { pending: [{ ...pending[0], origin: 'x' }] });
  expect((await errorOf(claimSlot(w1, slotPath(2), w.runtime))).code).toBe('RECORD_INVALID');
});

it('a hold record that has already run out does not block a claim', async () => {
  const w = overWorld();
  seedHold(w.store, slotPath(1), 'w9', NOW - 1);
  // Past the hold check the over-limit worker is asked for hours, not told the slot is held.
  expect((await errorOf(claimSlot(ctxOf('w2'), slotPath(1), w.runtime))).code).toBe(
    'NEEDS_HOUR_REASON',
  );
});

it('approving with no pending reference on the worker record is refused', async () => {
  const w = overWorld();
  const r = await ask(w);
  const bookingPath = w.store
    .paths('orgs/o1/')
    .find((p) => p.includes('booking') && p.includes('w1')) as string;
  tamper(w, bookingPath, { pending: [] });
  const e = await errorOf(decideOverCap(ADMIN, r.requestPath, APPROVE, 1, w.runtime));
  expect((e as { code: string }).code).toBe('RECORD_INVALID');
});

it('withdrawing a hold whose marker names another request is refused', async () => {
  const w = overWorld();
  const r = await ask(w);
  w.store.seed(`${r.slotPath}/private/hold`, { requestId: 'other', until: NOW + DAY });
  expect((await errorOf(withdrawOverCap(w1, r.requestPath, w.runtime))).code).toBe(
    'RECORD_INVALID',
  );
});

it('releasing a kept slot with no pending reference is refused', async () => {
  const { w } = await movedOver();
  const bookingPath = w.store
    .paths('orgs/o1/')
    .find((p) => p.includes('booking') && p.includes('w1')) as string;
  tamper(w, bookingPath, { pending: [] });
  expect((await errorOf(withdrawOverCap(w1, requestIn(w), w.runtime))).code).toBe('RECORD_INVALID');
});

it('a request filed under another unit is refused', async () => {
  const w = overWorld();
  const r = await ask(w);
  tamper(w, r.requestPath, { unitId: 'u9' });
  expect((await errorOf(withdrawOverCap(w1, r.requestPath, w.runtime))).code).toBe(
    'RECORD_INVALID',
  );
});

it('a failed hours step after a good preview is a broken ledger', () => {
  expect(() => requireApplied({ ok: false, reason: 'LEDGER_MISSING' } as never)).toThrow();
});

// the sweep
it('[R-HRS-052] skips a request that ended between the listing and its own transaction', async () => {
  const w = overWorld();
  const r = await ask(w);
  let first = true;
  const runtime = {
    ...w.runtime,
    transact: async <T>(fn: Parameters<typeof w.runtime.transact<T>>[0]) => {
      const out = await w.runtime.transact(fn);
      if (first) tamper(w, r.requestPath, { state: 'withdrawn' });
      first = false;
      return out;
    },
  };
  expect(await sweepOverCapRequests(UNIT_PATH, runtime)).toMatchObject({ expired: 0 });
});

it('[R-HRS-052] leaves a request that already ended alone', async () => {
  const w = overWorld();
  const r = await ask(w);
  await withdrawOverCap(w1, r.requestPath, w.runtime);
  expect(await sweepOverCapRequests(UNIT_PATH, w.runtime)).toMatchObject({
    expired: 0,
    reminded: 0,
  });
  expect(bookingDoc(w, 'w1')).toBeDefined();
});

it('a hold record that is not valid is refused', async () => {
  const w = overWorld();
  w.store.seed(`${slotPath(1)}/private/hold`, { requestId: 5 });
  expect((await errorOf(claimSlot(ctxOf('w2'), slotPath(1), w.runtime))).code).toBe(
    'RECORD_INVALID',
  );
});

it('withdrawing a request whose slot has no hold record is refused', async () => {
  const w = overWorld();
  const r = await ask(w);
  w.store.docs.delete(`${r.slotPath}/private/hold`);
  expect((await errorOf(withdrawOverCap(w1, r.requestPath, w.runtime))).code).toBe(
    'RECORD_INVALID',
  );
});

it('a claim over a hold whose request has already ended is refused', async () => {
  const w = overWorld({ grades: { w2: 0 } });
  const r = await ask(w);
  tamper(w, r.requestPath, { state: 'declined' });
  seedHold(w.store, r.slotPath, 'w1', NOW - 1, r.requestPath.split('/').pop() as string);
  expect((await errorOf(claimSlot(ctxOf('w2'), r.slotPath, w.runtime))).code).toBe(
    'RECORD_INVALID',
  );
});

it('a claim over a lapsed hold whose request is not a claim request is refused', async () => {
  const w = overWorld({ grades: { w2: 0 } });
  const r = await ask(w);
  tamper(w, r.requestPath, { origin: 'event_moved', expiresAt: new Date(NOW - 1).toISOString() });
  seedHold(w.store, r.slotPath, 'w1', NOW - 1, r.requestPath.split('/').pop() as string);
  expect((await errorOf(claimSlot(ctxOf('w2'), r.slotPath, w.runtime))).code).toBe(
    'RECORD_INVALID',
  );
});
