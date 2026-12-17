import { expect, it } from 'vitest';
import { processSlot } from '../change-slot';
import { claimSlot } from '../claim';
import { ctxOf, errorOf, EVENT_PATH, slotPath, UNIT_PATH } from '../testing.fakes';
import { requireApplied } from './approve';
import { decideOverCap } from './decide';
import { sweepOverCapRequests } from './sweep';
import { withdrawOverCap } from './withdraw';
import {
  ADMIN,
  APPROVE,
  ask,
  bookingDoc,
  cancelEventNow,
  doc,
  moveEvent,
  movedOver,
  overWorld,
  requestIn,
} from './testing.fakes';

type W = ReturnType<typeof overWorld>;
const w1 = ctxOf('w1');
const tamper = (w: W, path: string, patch: Record<string, unknown>) =>
  w.store.seed(path, { ...(w.store.at<Record<string, unknown>>(path) ?? {}), ...patch });
const ended = (w: W) => tamper(w, requestIn(w), { state: 'withdrawn' });

// a request that ended while its hold or kept slot was still in place
it('[R-HRS-058] a cancelled event leaves a kept slot alone when its request already ended', async () => {
  const { w } = await movedOver();
  ended(w);
  await cancelEventNow(w);
  expect(w.store.at(slotPath(1))).toMatchObject({ state: 'assigned' });
});

it('[R-HRS-058] a second move leaves a kept slot alone when its request already ended', async () => {
  const { w } = await movedOver();
  ended(w);
  await moveEvent(w, 60_000, 90);
  expect(w.store.at(slotPath(1))).toMatchObject({ state: 'assigned' });
});

it('[R-HRS-058] a retry of the same event version does nothing to a waiting request', async () => {
  const { w } = await movedOver();
  const pending = bookingDoc(w, 'w1')?.['pending'] as { eventVersion: number }[];
  const version = pending[0]?.eventVersion as number;
  tamper(w, EVENT_PATH, { status: 'changing', version });
  const out = await w.runtime.transact((scope) => processSlot(scope, slotPath(1), version));
  expect(out).toBe('skipped');
  expect(doc(w, requestIn(w))).toMatchObject({ state: 'awaiting_worker' });
});

it('[R-HRS-058] a held slot whose request already ended is left alone by a move', async () => {
  const w = overWorld();
  await ask(w);
  ended(w);
  await moveEvent(w, 0, 60);
  expect(w.store.at(slotPath(1))?.['heldRequestId']).toBeDefined();
});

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

it('a marker with no hold time does not block a claim', async () => {
  const w = overWorld();
  tamper(w, slotPath(1), { heldRequestId: 'r9', holdUntil: null });
  const out = await errorOf(claimSlot(ctxOf('w2'), slotPath(1), w.runtime));
  expect((out as { code?: string }).code).not.toBe('HOLD_BY_OTHER');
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
  tamper(w, r.slotPath, { heldRequestId: 'other' });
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
