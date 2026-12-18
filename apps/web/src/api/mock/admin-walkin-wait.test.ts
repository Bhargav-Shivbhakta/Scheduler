import { expect, it } from 'vitest';
import { as, code, U1 } from './admin-test-kit';

type Server = ReturnType<typeof as>;
const W = (n: number) => `${U1}/substitutions/e${n}_s${n}`;
const decide = (s: Server, over: Record<string, unknown>) =>
  s.call('attendance.decideSubstitution', {
    subPath: W(1),
    decision: 'approve',
    originalAbsent: false,
    reasonCode: 'approve_covered',
    ...over,
  } as never);
const decline = { decision: 'decline', reasonCode: 'decline_other' };

it.each([true, false])(
  '[R-UX-091] approving with originalAbsent %s moves the walk-in off the list and is audited',
  async (originalAbsent) => {
    const s = as('coordinator');
    await decide(s, { originalAbsent });
    const list = (await s.call('walkIns.list', { unitPath: U1, page: 0 })) as {
      rows: { subPath: string }[];
    };
    expect(list.rows.map((r) => r.subPath)).not.toContain(W(1));
    expect(s.state.admin.audit).toContain(`walkin.approved:${W(1)}`);
  },
);

it('[R-UX-091] the decision must carry a boolean for the original ISA and the reason that matches the decision', async () => {
  const s = as('coordinator');
  expect(await code(decide(s, { originalAbsent: undefined }))).toBe('UNKNOWN');
  expect(await code(decide(s, { originalAbsent: 'record_missing' }))).toBe('UNKNOWN');
  expect(await code(decide(s, { reasonCode: 'decline_other' }))).toBe('INVALID_INPUT');
  expect(await code(decide(s, { decision: 'decline' }))).toBe('INVALID_INPUT');
  expect(await code(decide(s, { reasonCode: 'free text', decision: 'decline' }))).toBe(
    'INVALID_INPUT',
  );
  // A path of the wrong shape reads no record, as on the server.
  expect(await code(decide(s, { subPath: `${U1}/events/e1/substitutions/w1` }))).toBe(
    'NOT_CONTESTABLE',
  );
  // The boolean is checked before anything else: a bad decision with no boolean is the boolean's error.
  expect(await code(decide(s, { originalAbsent: undefined, decision: 'maybe' }))).toBe('UNKNOWN');
});

it('[R-UX-091] a decline stays on the list as declined and is audited', async () => {
  const s = as('coordinator');
  await decide(s, decline);
  const list = (await s.call('walkIns.list', { unitPath: U1, page: 0 })) as {
    rows: { subPath: string; state: string }[];
  };
  expect(list.rows.find((r) => r.subPath === W(1))?.state).toBe('declined');
  expect(s.state.admin.audit).toContain(`walkin.declined:${W(1)}`);
});

it('[R-UX-091] a second decision, even from a second tap, is ALREADY_DECIDED; an unknown record is NOT_CONTESTABLE', async () => {
  const s = as('coordinator');
  await decide(s, decline);
  expect(await code(decide(s, decline))).toBe('ALREADY_DECIDED');
  expect(await code(decide(s, { subPath: W(9) }))).toBe('NOT_CONTESTABLE');
});

it('[R-UX-091] a walk-in marked not eligible is WALKIN_NOT_ELIGIBLE on approve and can be declined', async () => {
  const s = as('coordinator');
  expect(await code(decide(s, { subPath: W(2) }))).toBe('WALKIN_NOT_ELIGIBLE');
  expect(
    await code(
      decide(s, { subPath: W(2), decision: 'decline', reasonCode: 'decline_not_eligible' }),
    ),
  ).toBe('OK');
});

it('[R-UX-091] a walk-in cannot be approved until the ISA has answered the course question; it stays pending and can still be declined', async () => {
  const s = as('coordinator', 'live', ['enrolmentPending']);
  expect(await code(decide(s, {}))).toBe('ENROLMENT_CONFIRMATION_REQUIRED');
  const again = (await s.call('walkIns.list', { unitPath: U1, page: 0 })) as {
    rows: { subPath: string }[];
  };
  expect(again.rows.map((r) => r.subPath)).toContain(W(1));
  expect(await code(decide(s, decline))).toBe('OK');
});

it('[R-UX-091] a walk-in of another department is refused', async () => {
  const s = as('coordinator');
  const other = 'orgs/o1/units/u2/substitutions/e9_s9';
  s.state.admin.walkIns.push({
    ...(s.state.admin.walkIns[0] as (typeof s.state.admin.walkIns)[number]),
    subPath: other,
    unitId: 'u2',
  });
  expect(await code(decide(s, { subPath: other }))).toBe('NOT_AUTHORIZED');
  // A path nobody has a record for reads as no record, not as a refusal.
  expect(await code(decide(s, { subPath: 'orgs/o1/units/u2/substitutions/none' }))).toBe(
    'NOT_CONTESTABLE',
  );
});
