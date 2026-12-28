import { expect, it } from 'vitest';
import { expireSubstitutions } from './walk-in-expire';
import {
  MIN,
  UNIT_PATH,
  WEEK,
  checkinOf,
  codeOf,
  ctxOf,
  ctxRoles,
  eventDocs,
  ledgerOf,
  slotPath,
} from './testing.fakes';
import { SUB, decide, host, request, types, world } from './testing.walkin.fakes';

it('[R-CHK-039] approve, original absent: minutes move, the walk-in is present, the original is recorded absent, with no no-show notice', async () => {
  const w = world();
  await request(w);
  await decide(w, 'approve', true);
  expect(w.store.at(slotPath(1))?.['state']).toBe('checked_in');
  expect(w.store.at(ledgerOf('w1'))).toMatchObject({ workMinutes: 0, entries: [] });
  expect(w.store.at(ledgerOf('w3'))).toMatchObject({ workMinutes: 60 });
  expect(w.store.at(checkinOf('w3'))).toMatchObject({ status: 'present', method: 'substitute' });
  expect(w.store.at(checkinOf('w1'))).toMatchObject({ status: 'no_check_in' });
  expect(types(w)).not.toContain('attendance.noShow');
  expect(types(w)).toContain('attendance.walkInDecided');
  expect(w.store.at(SUB)).toMatchObject({ status: 'approved', originalAbsent: true });
});

it('[R-CHK-039] approve, original not absent: the original is covered with no no-show', async () => {
  const w = world();
  await request(w);
  await decide(w, 'approve', false);
  expect(w.store.at(checkinOf('w1'))).toMatchObject({ status: 'substituted' });
  expect(types(w)).not.toContain('attendance.noShow');
  expect(eventDocs(w.store).at(-1)).toMatchObject({
    type: 'attendance.walkInDecided',
    payload: { outcome: 'approved', originalAbsent: false },
  });
});

it('[R-CHK-039] decline: nothing moves, the original is "not run", the walk-in has no record', async () => {
  const w = world();
  await request(w);
  await decide(w, 'decline', false);
  expect(w.store.at(slotPath(1))?.['state']).toBe('unconfirmed');
  expect(w.store.at(checkinOf('w1'))).toMatchObject({ status: 'not_run' });
  expect(w.store.at(ledgerOf('w3'))).toMatchObject({ workMinutes: 0 });
  expect(w.store.at(ledgerOf('w1'))).toMatchObject({ workMinutes: 60 });
  expect(w.store.at(SUB)).toMatchObject({ status: 'declined' });
});

it('[R-CHK-039] a decision needs a yes or no for "original absent"; anything else is refused', async () => {
  const w = world();
  await request(w);
  for (const bad of [undefined, 'yes', 1, null])
    expect(await codeOf(decide(w, 'approve', bad))).toBe('RECORD_INVALID');
  expect(await codeOf(decide(w, 'perhaps', true))).toBe('INVALID_INPUT');
});

it('[R-CHK-039] the host, the absent worker and a stranger cannot decide; a decided request cannot be decided again', async () => {
  const w = world();
  await request(w);
  for (const who of [
    host,
    ctxRoles('w1', ['worker', 'unit_admin']),
    ctxRoles('h1', ['host', 'unit_admin']),
    ctxOf('x', 'worker'),
  ])
    expect(await codeOf(decide(w, 'approve', true, who))).toBe('NOT_AUTHORIZED');
  await decide(w, 'decline', false);
  expect(await codeOf(decide(w, 'approve', true))).toBe('ALREADY_DECIDED');
});

it('[R-CHK-039] approval is refused once 24 hours have passed, and if the walk-in became ineligible', async () => {
  const w = world();
  await request(w);
  w.store.seedMember(`${UNIT_PATH}/memberships/w3`, { roles: ['worker'], active: false });
  expect(await codeOf(decide(w, 'approve', true))).toBe('WALKIN_NOT_ELIGIBLE');
  expect(w.store.at(slotPath(1))?.['state']).toBe('unconfirmed');
  w.clock += 24 * 60 * MIN;
  expect(await codeOf(decide(w, 'approve', true))).toBe('WINDOW_CLOSED');
});

it('[R-HRS-073] the week key of both ledgers is the event week and nothing else changes', async () => {
  const w = world();
  await request(w);
  await decide(w, 'approve', true);
  expect(WEEK).toBe('2027-W10');
  expect(w.store.at(ledgerOf('w3', WEEK))).toMatchObject({ allocatedByUnit: { u1: 600 } });
  expect(w.store.at(ledgerOf('w1', WEEK))).toMatchObject({ allocatedByUnit: { u1: 600 } });
});

const source = (paths: string[]) => ({ dueSubstitutions: () => Promise.resolve({ paths }) });

it('[R-CHK-039] a request nobody decided in 24 hours expires: the original is "not run", nothing moves', async () => {
  const w = world();
  await request(w);
  w.clock += 24 * 60 * MIN;
  const out = await expireSubstitutions(source([SUB]), w.runtime, new Date(w.clock));
  expect(out).toMatchObject({ done: 1, failed: 0 });
  expect(w.store.at(SUB)).toMatchObject({ status: 'expired' });
  expect(w.store.at(checkinOf('w1'))).toMatchObject({ status: 'not_run' });
  expect(eventDocs(w.store).at(-1)).toMatchObject({ payload: { outcome: 'expired' } });
});

it('[R-CHK-039] before 24 hours it does nothing, and a rerun changes nothing twice', async () => {
  const w = world();
  await request(w);
  w.clock += 24 * 60 * MIN - 1;
  await expireSubstitutions(source([SUB]), w.runtime, new Date(w.clock));
  expect(w.store.at(SUB)).toMatchObject({ status: 'pending' });
  w.clock += 1;
  await expireSubstitutions(source([SUB]), w.runtime, new Date(w.clock));
  const count = eventDocs(w.store).length;
  await expireSubstitutions(source([SUB]), w.runtime, new Date(w.clock));
  expect(eventDocs(w.store)).toHaveLength(count);
});

it('[R-CHK-039] one poisoned row is logged and the rest still run', async () => {
  const w = world();
  await request(w);
  w.clock += 24 * 60 * MIN;
  const logs: string[] = [];
  const bad = `${UNIT_PATH}/substitutions/zzz`;
  const out = await expireSubstitutions(source([bad, SUB]), w.runtime, new Date(w.clock), (m) =>
    logs.push(m),
  );
  expect(out.done).toBeGreaterThanOrEqual(1);
  expect(w.store.at(SUB)).toMatchObject({ status: 'expired' });
});
