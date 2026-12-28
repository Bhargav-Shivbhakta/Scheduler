import { expect, it } from 'vitest';
import { unwrapRead } from '../admin-reads';
import { ctxOf, errorOf, slotPath, trailDocs } from '../testing.fakes';
import { decideOverCap } from './decide';
import { getOverCapRequest } from './reads';
import { ADMIN, APPROVE, ask, bookingDoc, doc, numbersOf, overWorld } from './testing.fakes';

// the whole path, through the engines together: ask, read, decide
it('[R-HRS-020] [R-HRS-021] [R-HRS-027] [R-HRS-031] [R-PRV-031] [R-HRS-032] ask, read, approve: each step is stored, audited and disclosed', async () => {
  const w = overWorld();
  expect((await numbersOf(w)).code).toBe('NEEDS_HOUR_REASON');
  const r = await ask(w);
  expect(w.store.at(slotPath(1))).toMatchObject({ state: 'open', held: true });
  expect(w.store.at(`${slotPath(1)}/private/assignment`)).toMatchObject({ assigneeId: null });
  const read = await w.runtime.transact((s) => getOverCapRequest(ADMIN, r.requestPath, s));
  expect(unwrapRead(read)).toMatchObject({ state: 'pending', personId: 'w1' });
  const done = await decideOverCap(ADMIN, r.requestPath, APPROVE, 1, w.runtime);
  expect(done.state).toBe('approved');
  expect(w.store.at(slotPath(1))).toMatchObject({ state: 'assigned' });
  expect(bookingDoc(w, 'w1')).toMatchObject({ pending: [] });
  const trail = trailDocs(w.store);
  const actions = trail.audit.map((a) => a['action']);
  expect(actions).toEqual(
    expect.arrayContaining(['overcap.requested', 'read', 'overcap.approved']),
  );
  expect(trail.audit.find((a) => a['action'] === 'read')).toMatchObject({
    recipientKind: 'school_official',
    categories: ['hours'],
  });
  expect(doc(w, r.requestPath)).toMatchObject({ state: 'approved', coordinatorConfirmed: true });
});

it('[R-HRS-053] a coordinator who is also the worker cannot decide their own request', async () => {
  const w = overWorld();
  const r = await ask(w);
  const both = { ...ctxOf('w1'), units: { u1: ['worker', 'unit_admin'] } };
  const e = await errorOf(decideOverCap(both, r.requestPath, APPROVE, 1, w.runtime));
  expect((e as { code: string }).code).toBe('SELF_DECISION');
});

it('[R-HRS-059] only a unit admin of the slot’s unit decides: a worker, a host and another unit’s admin are refused', async () => {
  const w = overWorld();
  const r = await ask(w);
  const others = [
    ctxOf('w2'),
    { ...ctxOf('w2'), units: { u1: ['host'] } },
    { ...ctxOf('w2'), units: { u2: ['unit_admin'] } },
  ];
  for (const who of others) {
    const e = await errorOf(decideOverCap(who, r.requestPath, APPROVE, 1, w.runtime));
    expect((e as { code: string }).code).toBe('NOT_AUTHORIZED');
  }
  expect(doc(w, r.requestPath)).toMatchObject({ state: 'pending' });
});
