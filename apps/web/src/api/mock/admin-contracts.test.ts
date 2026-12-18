import { expect, it } from 'vitest';
import { temporaryPage } from '../../screens/admin/temp-page';
import type { Api } from '../client';
import { as, code, U1 } from './admin-test-kit';

const W = (n: number) => `${U1}/substitutions/e${n}_s${n}`;
const decide = (s: ReturnType<typeof as>, over: Record<string, unknown>) =>
  s.call('attendance.decideSubstitution', {
    subPath: W(1),
    decision: 'approve',
    originalAbsent: false,
    reasonCode: 'approve_covered',
    ...over,
  } as never);

it('[R-UX-091] a walk-in nobody decided within 24 hours is WINDOW_CLOSED, and an already decided one is ALREADY_DECIDED first', async () => {
  const s = as('coordinator');
  expect(await code(decide(s, { subPath: W(3) }))).toBe('WINDOW_CLOSED');
  await decide(s, { decision: 'decline', reasonCode: 'decline_other', subPath: W(2) });
  expect(
    await code(decide(s, { subPath: W(2), decision: 'decline', reasonCode: 'decline_other' })),
  ).toBe('ALREADY_DECIDED');
});

it('[R-UX-091] the server answers a decision with nothing, so the screen reloads the list', async () => {
  expect(await decide(as('coordinator'), {})).toEqual({});
});

it.each([
  ['members.list', { unitPath: U1, kind: 'temporary' }],
  ['members.list', { unitPath: U1, page: 0 }],
  ['events.listUnit', { unitPath: U1, from: '2026-12-01T00:00:00Z' }],
  ['events.listUnit', { unitPath: U1, from: 'x', to: 'y' }],
  ['imports.get', { jobPath: `${U1}/imports/i1`, extra: 1 }],
  ['session.me', { anything: 1 }],
])(
  '[R-UX-084] %s takes exactly the keys the server reads: %j is INVALID_INPUT',
  async (name, input) => {
    expect(await code(as('coordinator').call(name as never, input as never))).toBe('INVALID_INPUT');
  },
);

it('[R-UX-084] events.listUnit accepts from equal to to and refuses from after to, as the server does', async () => {
  const s = as('coordinator');
  const at = '2026-12-10T00:00:00.000Z';
  expect(await code(s.call('events.listUnit', { unitPath: U1, from: at, to: at }))).toBe('OK');
  expect(
    await code(
      s.call('events.listUnit', { unitPath: U1, from: '2026-12-11T00:00:00.000Z', to: at }),
    ),
  ).toBe('INVALID_INPUT');
});

it('[R-UX-089] imports.get checks the path and the role in its unit first, then the trial, then answers a missing job like a refused one', async () => {
  const s = as('coordinator');
  expect(await code(s.call('imports.get', { jobPath: 'orgs/o1/imports/i1' }))).toBe(
    'INVALID_INPUT',
  );
  expect(await code(s.call('imports.get', { jobPath: 'orgs/o1/units/u2/imports/i1' }))).toBe(
    'NOT_AUTHORIZED',
  );
  expect(await code(s.call('imports.get', { jobPath: `${U1}/imports/none` }))).toBe(
    'NOT_AUTHORIZED',
  );
  expect(s.state.admin.audit).toContain('refused:imports.get');
  const trial = as('coordinator', 'trial');
  expect(await code(trial.call('imports.get', { jobPath: `${U1}/imports/i1` }))).toBe(
    'NOT_AUTHORIZED',
  );
});

it('[R-UX-082] session.me for a person with records only has no roles, no departments and no term', async () => {
  const me = (await as('records').call('session.me', {})) as Record<string, unknown>;
  expect(me).toMatchObject({ recordsOnly: true, roles: [], units: [] });
  expect(me).not.toHaveProperty('termId');
  expect(me).not.toHaveProperty('termEndsOn');
});

it('[R-UX-084] the temporary list reads on past pages that hold no temporary ISA and stops at the last page', async () => {
  const pages = [
    { members: [{ kind: 'term' }], nextCursor: 'a' },
    { members: [{ kind: 'term' }], nextCursor: 'b' },
    { members: [{ kind: 'temporary' }, { kind: 'term' }], nextCursor: 'c' },
  ];
  const seen: (string | undefined)[] = [];
  const api = {
    call: async (_n: string, i: { cursor?: string }) => {
      seen.push(i.cursor);
      return pages[seen.length - 1];
    },
  } as unknown as Api;
  const out = await temporaryPage(api, U1, undefined);
  expect(seen).toEqual([undefined, 'a', 'b']);
  expect(out).toEqual({ members: [{ kind: 'temporary' }], nextCursor: 'c' });
  const none = {
    call: async () => ({ members: [{ kind: 'term' }], nextCursor: null }),
  } as unknown as Api;
  expect(await temporaryPage(none, U1, undefined)).toEqual({ members: [], nextCursor: null });
});
