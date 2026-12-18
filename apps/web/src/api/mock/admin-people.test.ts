import { expect, it } from 'vitest';
import { as, code, U1, U2 } from './admin-test-kit';

const W = (n: number) => `${U1}/events/e${n}/substitutions/w${n}`;
const decide = (s: ReturnType<typeof as>, over: Record<string, unknown>) =>
  s.call('walkIns.decide', {
    walkInPath: W(1),
    decision: 'approve',
    absentOutcome: 'leave',
    version: 1,
    ...over,
  } as never);

it('[R-UX-091] approving a walk-in needs a valid choice for the other person and moves it off the list', async () => {
  const s = as('coordinator');
  expect(await code(decide(s, { absentOutcome: undefined }))).toBe('INVALID_INPUT');
  expect(await code(decide(s, { absentOutcome: 'maybe' }))).toBe('INVALID_INPUT');
  await decide(s, { absentOutcome: 'record_missing' });
  const list = (await s.call('walkIns.list', { unitPath: U1, page: 0 })) as {
    rows: { walkInPath: string }[];
  };
  expect(list.rows.map((r) => r.walkInPath)).not.toContain(W(1));
  expect(s.state.admin.audit).toContain(`walkin.approved:${W(1)}`);
});

it('[R-UX-091] a decline needs a fixed reason, stays on the list as declined and is audited', async () => {
  const s = as('coordinator');
  expect(await code(decide(s, { decision: 'decline' }))).toBe('INVALID_INPUT');
  expect(await code(decide(s, { decision: 'decline', reason: 'free text' }))).toBe('INVALID_INPUT');
  await decide(s, { decision: 'decline', reason: 'decline_not_verified' });
  const list = (await s.call('walkIns.list', { unitPath: U1, page: 0 })) as {
    rows: { walkInPath: string; state: string }[];
  };
  expect(list.rows.find((r) => r.walkInPath === W(1))?.state).toBe('declined');
  expect(s.state.admin.audit).toContain(`walkin.declined:${W(1)}`);
});

it('[R-UX-091] a second decision is ALREADY_DECIDED, a stale version VERSION_CONFLICT', async () => {
  const s = as('coordinator');
  expect(await code(decide(s, { version: 5 }))).toBe('VERSION_CONFLICT');
  await decide(s, { decision: 'decline', reason: 'decline_other' });
  expect(await code(decide(s, { decision: 'decline', reason: 'decline_other', version: 2 }))).toBe(
    'ALREADY_DECIDED',
  );
});

it('[R-UX-091] a walk-in marked not eligible cannot be approved, only declined', async () => {
  const s = as('coordinator');
  expect(await code(decide(s, { walkInPath: W(2) }))).toBe('INVALID_INPUT');
  expect(
    await code(
      decide(s, { walkInPath: W(2), decision: 'decline', reason: 'decline_not_eligible' }),
    ),
  ).toBe('OK');
});

it('[R-UX-081] walk-ins and Needs attention of another unit are refused', async () => {
  const s = as('coordinator');
  expect(await code(s.call('walkIns.list', { unitPath: U2, page: 0 }))).toBe('NOT_AUTHORIZED');
  expect(await code(s.call('attention.list', { unitPath: U2, page: 0 }))).toBe('NOT_AUTHORIZED');
});

it('[R-UX-086] Needs attention keeps an overdue item and decides nothing by itself', async () => {
  const s = as('coordinator');
  const out = (await s.call('attention.list', { unitPath: U1, page: 0 })) as {
    items: { kind: string; dueAt: string | null }[];
  };
  expect(out.items).toHaveLength(6);
  expect(out.items[0]).toMatchObject({ kind: 'not_run' });
  expect(Date.parse(out.items[0]?.dueAt ?? '')).toBeLessThan(Date.parse('2026-12-16T18:00:00Z'));
});

it('[R-UX-086] one fixed action resolves an item; another action or an unknown item is refused', async () => {
  const s = as('coordinator');
  const item = `${U1}/attention/a1`;
  expect(await code(s.call('attention.resolve', { itemPath: item, action: 'delete' }))).toBe(
    'INVALID_INPUT',
  );
  expect(
    await code(s.call('attention.resolve', { itemPath: item, action: 'confirm_not_run' })),
  ).toBe('OK');
  expect(
    await code(s.call('attention.resolve', { itemPath: item, action: 'confirm_not_run' })),
  ).toBe('NOT_FOUND');
});

const add = {
  unitPath: U1,
  email: 'new.isa@example.edu',
  startsOn: '2026-12-17',
  endsOn: '2027-01-15',
  gradingMinutesPerWeek: 0,
  hrHireConfirmed: true as const,
};

it('[R-UX-088] adding a temporary proctor checks the attestation, the domain, the dates and the term end', async () => {
  const s = as('coordinator');
  expect(
    await code(s.call('access.addTemporary', { ...add, hrHireConfirmed: false as never })),
  ).toBe('INVALID_INPUT');
  expect(await code(s.call('access.addTemporary', { ...add, email: 'x@gmail.example' }))).toBe(
    'EMAIL_DOMAIN_NOT_ALLOWED',
  );
  expect(await code(s.call('access.addTemporary', { ...add, startsOn: '2026-12-01' }))).toBe(
    'DATE_OUT_OF_RANGE',
  );
  expect(await code(s.call('access.addTemporary', { ...add, endsOn: '2026-12-10' }))).toBe(
    'DATE_OUT_OF_RANGE',
  );
  await expect(
    s.call('access.addTemporary', { ...add, endsOn: '2027-05-22' }),
  ).rejects.toMatchObject({ code: 'END_AFTER_TERM', details: { latest: '2027-05-21' } });
  expect(await code(s.call('access.addTemporary', { ...add, endsOn: '2027-05-21' }))).toBe('OK');
});

it('[R-UX-088] adding twice with the same dates changes nothing; other dates are ALREADY_A_WORKER', async () => {
  const s = as('coordinator');
  const first = (await s.call('access.addTemporary', add)) as { created: boolean };
  const again = (await s.call('access.addTemporary', add)) as { created: boolean };
  expect([first.created, again.created]).toEqual([true, false]);
  expect(await code(s.call('access.addTemporary', { ...add, endsOn: '2027-01-20' }))).toBe(
    'ALREADY_A_WORKER',
  );
});

it('[R-UX-099] at most 50 temporary proctors a day for one coordinator', async () => {
  const s = as('coordinator');
  for (let i = 0; i < 50; i += 1)
    await s.call('access.addTemporary', { ...add, email: `isa${i}@example.edu` });
  expect(await code(s.call('access.addTemporary', { ...add, email: 'isa51@example.edu' }))).toBe(
    'RATE_LIMITED',
  );
});

it('[R-UX-092] adding a temporary proctor is refused in a trial org on the server', async () => {
  const s = as('coordinator', 'trial');
  expect(await code(s.call('access.addTemporary', add))).toBe('NOT_AUTHORIZED');
});

it('[R-UX-088] extend and end early use fixed reasons, the version, and never pass the term end', async () => {
  const s = as('coordinator');
  const m = s.state.admin.members.find((x) => x.kind === 'temporary');
  if (m === undefined) throw new Error('seed');
  const base = { unitPath: U1, personId: m.personId, version: m.version };
  expect(
    await code(s.call('access.extend', { ...base, newEndsOn: '2027-02-01', reason: 'because' })),
  ).toBe('INVALID_INPUT');
  await expect(
    s.call('access.extend', { ...base, newEndsOn: '2027-06-01', reason: 'more_work' }),
  ).rejects.toMatchObject({ code: 'END_AFTER_TERM' });
  expect(
    await code(s.call('access.extend', { ...base, newEndsOn: '2026-12-20', reason: 'more_work' })),
  ).toBe('DATE_OUT_OF_RANGE');
  expect(
    await code(s.call('access.extend', { ...base, newEndsOn: '2027-02-01', reason: 'more_work' })),
  ).toBe('OK');
  await expect(
    s.call('access.endEarly', { ...base, newEndsOn: '2026-12-30', reason: 'no_longer_needed' }),
  ).rejects.toMatchObject({
    code: 'VERSION_CONFLICT',
    details: { currentEnd: expect.any(String) },
  });
  expect(
    await code(
      s.call('access.endEarly', {
        ...base,
        version: m.version,
        newEndsOn: '2026-12-30',
        reason: 'no_longer_needed',
      }),
    ),
  ).toBe('OK');
});

it('[R-UX-081] the unit list of members and exams is for that unit only', async () => {
  const s = as('coordinator');
  const out = (await s.call('members.list', { unitPath: U1, page: 0, kind: 'temporary' })) as {
    members: { kind: string }[];
  };
  expect(out.members.every((m) => m.kind === 'temporary')).toBe(true);
  expect(JSON.stringify(out)).not.toContain('"unitId"');
  expect(await code(s.call('events.listUnit', { unitPath: U2, from: 'a', to: 'b' }))).toBe(
    'NOT_AUTHORIZED',
  );
});
