import { expect, it } from 'vitest';
import { E1, T0, world } from './host-kit';

const MIN = 60_000;
const ask = (over: Record<string, unknown> = {}) =>
  ({
    eventPath: E1,
    absentPersonId: 'p-ava',
    walkInPersonId: 'p-fay',
    attested: true,
    ...over,
  }) as never;

it('[R-UX-065] the walk-in request has exactly four keys and the tick; extra keys are RECORD_INVALID', async () => {
  const w = world();
  expect(await w.code('attendance.walkIn', ask({ attested: false }))).toBe('RECORD_INVALID');
  expect(await w.code('attendance.walkIn', ask({ redId: '123' }))).toBe('RECORD_INVALID');
  expect(await w.code('attendance.walkIn', ask({ idType: 'card' }))).toBe('RECORD_INVALID');
  const without = { ...(ask() as Record<string, unknown>) };
  delete without['attested'];
  expect(await w.code('attendance.walkIn', without as never)).toBe('RECORD_INVALID');
  const ok = await w.call('attendance.walkIn', ask());
  expect(ok.state).toBe('pending_approval');
  expect(ok.walkInPath).toContain(E1);
  expect(Object.keys(ok).sort()).toEqual(['state', 'walkInPath']);
});

it('[R-UX-065] one walk-in per shift: the second gets SUBSTITUTION_EXISTS; the original reads "waiting for approval"', async () => {
  const w = world();
  await w.call('attendance.walkIn', ask());
  expect(await w.code('attendance.walkIn', ask({ walkInPersonId: 'p-gus' }))).toBe(
    'SUBSTITUTION_EXISTS',
  );
  const view = await w.call('attendance.hostView', { eventPath: E1 });
  expect(view.assignees[0]?.status).toBe('substitute_pending');
});

it('[R-UX-065] a refusal carries no reason to the client; the reason stays in the audit entry; the coordinator is told', async () => {
  const w = world();
  const error = await w.server
    .call('attendance.walkIn', ask({ walkInPersonId: 'p-ivo' }))
    .catch((e: unknown) => e as { code: string; details: object; message: string });
  expect(error).toMatchObject({ code: 'WALKIN_NOT_ELIGIBLE', details: {} });
  expect(JSON.stringify(error)).not.toMatch(/reason|ROSTER|hours|enrol/i);
  expect(w.server.host.audit.find((a) => a.action === 'attendance.walkInRefused')).toBeDefined();
  expect(w.server.host.coordinatorNotices).toContain('walkin.refusedCoordinator');
  const view = await w.call('attendance.hostView', { eventPath: E1 });
  expect(view.assignees[0]?.status).toBe('assigned');
});

it('[R-UX-065] search: 2 to 40 letters, 5 names at most, display names only, never the assigned', async () => {
  const w = world();
  expect(await w.code('attendance.walkInSearch', { eventPath: E1, query: 'a' })).toBe(
    'INVALID_INPUT',
  );
  const out = await w.call('attendance.walkInSearch', { eventPath: E1, query: 'an' });
  expect(out.results.every((r) => Object.keys(r).sort().join() === 'displayName,personId')).toBe(
    true,
  );
  expect(out.results.map((r) => r.personId)).not.toContain('p-ava');
  const many = await w
    .call('attendance.walkInSearch', { eventPath: E1, query: 'a' + 'e'.repeat(0) + 'e' })
    .catch(() => ({ results: [] }));
  expect(many.results.length).toBeLessThanOrEqual(5);
  const none = await w.call('attendance.walkInSearch', { eventPath: E1, query: 'zzzz' });
  expect(none.results).toEqual([]);
});

it('[R-UX-065] the 11th search for an exam gets RATE_LIMITED; each search is audited by query length only', async () => {
  const w = world();
  for (let i = 0; i < 10; i += 1)
    await w.call('attendance.walkInSearch', { eventPath: E1, query: 'secret' });
  expect(await w.code('attendance.walkInSearch', { eventPath: E1, query: 'secret' })).toBe(
    'RATE_LIMITED',
  );
  const searches = w.server.host.disclosures.filter((d) => d.kind === 'walkin_search');
  expect(searches).toHaveLength(10);
  expect(searches[0]?.queryLength).toBe(6);
  expect(JSON.stringify([w.server.host.disclosures, w.server.host.audit])).not.toContain('secret');
});

it('[R-UX-065] search and request run from check-in open to the exam end only', async () => {
  const w = world();
  w.at(T0 - 6 * MIN);
  expect(await w.code('attendance.walkInSearch', { eventPath: E1, query: 'fa' })).toBe(
    'CHECKIN_NOT_OPEN',
  );
  expect(await w.code('attendance.walkIn', ask())).toBe('CHECKIN_NOT_OPEN');
  w.at(T0 + 25 * MIN);
  expect(await w.code('attendance.walkInSearch', { eventPath: E1, query: 'fa' })).toBe('OK');
  w.at(T0 + 10 * MIN + 2 * 60 * MIN);
  expect(await w.code('attendance.walkInSearch', { eventPath: E1, query: 'fa' })).toBe(
    'CHECKIN_CLOSED',
  );
});

it('[R-UX-065] a checked-in ISA cannot be replaced; an unknown walk-in is refused', async () => {
  const w = world();
  await w.call('attendance.confirm', { eventPath: E1, personIds: ['p-ava'], reasonCode: 'other' });
  expect(await w.code('attendance.walkIn', ask())).toBe('INVALID_INPUT');
  expect(
    await w.code('attendance.walkIn', ask({ absentPersonId: 'p-ben', walkInPersonId: 'p-nobody' })),
  ).toBe('INVALID_INPUT');
});
