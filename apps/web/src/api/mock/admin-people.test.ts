import { expect, it } from 'vitest';
import { as, code, U1, U2 } from './admin-test-kit';

it('[R-UX-081] walk-ins and Needs attention of another unit are refused', async () => {
  const s = as('coordinator');
  expect(await code(s.call('walkIns.list', { unitPath: U2, page: 0 }))).toBe('NOT_AUTHORIZED');
  expect(await code(s.call('health.attention', { unitPath: U2, page: 0 }))).toBe('NOT_AUTHORIZED');
});

it('[R-UX-086] health.attention lists open items 50 a page with the check ID as kind and decides nothing by itself', async () => {
  const s = as('coordinator');
  const out = (await s.call('health.attention', { unitPath: U1, page: 0 })) as {
    items: {
      kind: string;
      targetPath: string;
      status: string;
      createdAt: string;
      lastSeenAt: string;
    }[];
    nextPage: number | null;
  };
  expect(out.items.map((i) => i.kind)).toEqual(['H-13', 'H-14', 'H-17', 'H-16', 'H-18', 'H-15']);
  expect(out.items.every((i) => i.status === 'open' && i.targetPath !== '')).toBe(true);
  expect(out.nextPage).toBeNull();
  expect(Object.keys(out.items[0] ?? {}).sort()).not.toContain('dueAt');
});

it('[R-UX-086] a coordinator never sees an item about her own record, and every read is an audited disclosure', async () => {
  const s = as('coordinator');
  const out = (await s.call('health.attention', { unitPath: U1, page: 0 })) as {
    items: { displayName: string | null }[];
  };
  expect(out.items.map((i) => i.displayName)).not.toContain('The coordinator');
  expect(s.state.admin.disclosures).toContain(`health.attention:u1`);
});

it('[R-UX-086] there is no resolve callable: an item clears when the fault clears', async () => {
  const s = as('coordinator');
  expect(
    await code(s.call('attention.resolve' as never, { itemPath: `${U1}/attention/x` } as never)),
  ).not.toBe('OK');
});

it("[R-UX-084] members.list pages by cursor, shows this department's shift count and a role and name for who set access, and no email or ID", async () => {
  const s = as('coordinator');
  const out = (await s.call('members.list', { unitPath: U1 })) as {
    members: Record<string, unknown>[];
    nextCursor: string | null;
  };
  expect(out.nextCursor).toBeNull();
  expect(out.members[0]).toMatchObject({ futureShifts: 2, setBy: { role: 'import' } });
  expect(JSON.stringify(out)).not.toMatch(/@/);
  expect(await code(s.call('members.list', { unitPath: U1, cursor: 'x' as never }))).toBe(
    'INVALID_INPUT',
  );
  expect(await code(s.call('members.list', { unitPath: U2 }))).toBe('NOT_AUTHORIZED');
});

it('[R-UX-084] events.listUnit answers at most 120 days, with states and head counts and no worker names', async () => {
  const s = as('coordinator');
  const from = '2026-12-01T00:00:00.000Z';
  const ok = (await s.call('events.listUnit', {
    unitPath: U1,
    from,
    to: '2027-03-01T00:00:00.000Z',
  })) as {
    events: Record<string, unknown>[];
  };
  expect(ok.events.map((e) => e['state']).sort()).toEqual([
    'cancelled',
    'draft',
    'frozen',
    'locked',
  ]);
  expect(Object.keys(ok.events[0] ?? {}).sort()).toEqual(
    [
      'canEdit',
      'courseCode',
      'endsAt',
      'eventPath',
      'filledSlots',
      'requiredSlots',
      'rooms',
      'startsAt',
      'state',
      'title',
    ].sort(),
  );
  expect(
    await code(s.call('events.listUnit', { unitPath: U1, from, to: '2027-06-01T00:00:00.000Z' })),
  ).toBe('INVALID_INPUT');
});
