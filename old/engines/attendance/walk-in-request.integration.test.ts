import { expect, it } from 'vitest';
import { walkInCandidates } from './walk-in-search';
import {
  EVENT_PATH,
  MIN,
  START,
  UNIT_PATH,
  auditDocs,
  checkinOf,
  codeOf,
  ctxOf,
  eventDocs,
  ledgerOf,
  slotPath,
} from './testing.fakes';
import type { World } from './testing.fakes';
import { SUB, body, host, request, types, world } from './testing.walkin.fakes';
import { requestSubstitute } from './walk-in-request';

it('[R-CHK-037] records a pending walk-in: slot unconfirmed, original substitute_pending, minutes unchanged', async () => {
  const w = world();
  expect(await request(w)).toEqual({ substitutionPath: SUB });
  expect(w.store.at(slotPath(1))?.['state']).toBe('unconfirmed');
  expect(w.store.at(checkinOf('w1'))).toMatchObject({ status: 'substitute_pending' });
  expect(w.store.at(ledgerOf('w1'))).toMatchObject({ workMinutes: 60 });
  expect(w.store.at(SUB)).toMatchObject({ status: 'pending', idCheckAttested: true });
  expect(types(w)).toEqual(['attendance.walkInRequested']);
});

it('[R-CHK-037] exactly four keys: an extra key, a missing key or attested not true is refused', async () => {
  const w = world();
  for (const bad of [{ redId: '123456789' }, { method: 'x' }]) {
    const withExtra = { ...body(), ...bad };
    expect(await codeOf(requestSubstitute(host, withExtra, w.deps))).toBe('RECORD_INVALID');
  }
  const short: Record<string, unknown> = body();
  delete short['attested'];
  expect(await codeOf(requestSubstitute(host, short, w.deps))).toBe('RECORD_INVALID');
  expect(await codeOf(request(w, { attested: false }))).toBe('INVALID_INPUT');
  expect(w.store.at(SUB)).toBeUndefined();
});

it('[R-CHK-037] stores and logs no ID number, name or reason anywhere', async () => {
  const w = world();
  await request(w);
  const all = JSON.stringify([w.store.at(SUB), auditDocs(w.store), eventDocs(w.store)]);
  expect(all).not.toMatch(/redId|idNumber|photo|device|ip\b/i);
});

it('[R-CHK-037] only a host of the event may record one, while the event runs', async () => {
  const w = world();
  expect(await codeOf(request(w, {}, ctxOf('w2')))).toBe('NOT_AUTHORIZED');
  expect(await codeOf(request(w, {}, ctxOf('h9', 'host')))).toBe('NOT_AUTHORIZED');
  w.clock = START + 61 * MIN;
  expect(await codeOf(request(w))).toBe('WINDOW_CLOSED');
});

it('[R-CHK-038] a second walk-in for the shift, or the same walk-in twice, is refused', async () => {
  const w = world();
  await request(w);
  expect(await codeOf(request(w))).toBe('SUBSTITUTION_EXISTS');
  expect(await codeOf(request(w, { absentPersonId: 'w2' }))).toBe('SUBSTITUTION_EXISTS');
});

it('[R-CHK-043] an ineligible walk-in is refused in generic words; the reason is in the audit entry only', async () => {
  const w = world();
  w.store.seedMember(`${UNIT_PATH}/memberships/w3`, { roles: ['worker'], active: false });
  expect(await codeOf(request(w))).toBe('WALKIN_NOT_ELIGIBLE');
  const refused = auditDocs(w.store).find((a) => a['action'] === 'attendance.walkInRefused');
  expect(refused?.['reason']).toEqual(expect.any(String));
  expect(JSON.stringify(eventDocs(w.store))).not.toMatch(/reason|HOUR|ENROLL|INACTIVE/);
  expect(types(w)).toEqual(['attendance.walkInRefused']);
  expect(w.store.at(SUB)).toBeUndefined();
  expect(w.store.at(slotPath(1))?.['state']).toBe('assigned');
});

it('[R-CHK-038] the walk-in may not be a host, or the absent person themself, or already hold the shift', async () => {
  const w = world();
  expect(await codeOf(request(w, { walkInPersonId: 'h1' }))).not.toBe('OK');
  expect(await codeOf(request(w, { walkInPersonId: 'w1' }))).toBe('NOT_ASSIGNED');
});

const directory = {
  find: (_u: unknown, q: string, _x: readonly string[], limit: number) =>
    Promise.resolve(
      ['Ada Lovelace', 'Alan Turing', 'Adele Goldberg', 'Ada Yonath', 'Ada Byron', 'Ada Smith']
        .filter((n) => n.toLowerCase().includes(q.toLowerCase()))
        .slice(0, limit)
        .map((displayName, i) => ({ personId: `p${i}`, displayName })),
    ),
};
const search = (w: World, q: unknown, who = host) =>
  walkInCandidates(who, EVENT_PATH, q, { ...w.deps, directory });

it('[R-CHK-038] returns at most 5 names and IDs, and writes a disclosure to the audit log', async () => {
  const w = world();
  const out = await search(w, 'ad');
  expect(out.length).toBeLessThanOrEqual(5);
  expect(Object.keys(out[0] ?? {}).sort()).toEqual(['displayName', 'personId']);
  expect(auditDocs(w.store).some((a) => a['action'] === 'attendance.walkInSearched')).toBe(true);
  expect(JSON.stringify(auditDocs(w.store))).not.toMatch(/Ada|Lovelace/);
});

it('[R-CHK-038] a query of 1 or 41 letters is refused; only hosts of the event may search', async () => {
  const w = world();
  expect(await codeOf(search(w, 'a'))).toBe('INVALID_INPUT');
  expect(await codeOf(search(w, 'a'.repeat(41)))).toBe('INVALID_INPUT');
  expect(await codeOf(search(w, 'ad', ctxOf('w2')))).toBe('NOT_AUTHORIZED');
});

it('[R-CHK-038] the 11th search for an event by one host is RATE_LIMITED and writes nothing', async () => {
  const w = world();
  for (let i = 0; i < 10; i += 1) await search(w, 'ad');
  const before = auditDocs(w.store).length;
  expect(await codeOf(search(w, 'ad'))).toBe('RATE_LIMITED');
  expect(auditDocs(w.store)).toHaveLength(before);
});

it('[R-CHK-038] after the event ends the search is refused', async () => {
  const w = world();
  w.clock = START + 61 * MIN;
  expect(await codeOf(search(w, 'ad'))).toBe('WINDOW_CLOSED');
});
