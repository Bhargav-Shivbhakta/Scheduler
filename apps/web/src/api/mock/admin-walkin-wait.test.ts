import { expect, it } from 'vitest';
import { as, code, U1 } from './admin-test-kit';

it('[R-UX-091] a walk-in cannot be approved until the ISA has answered the course question; it stays pending and can still be declined', async () => {
  const s = as('coordinator', 'live', ['enrolmentPending']);
  const list = (await s.call('walkIns.list', { unitPath: U1, page: 0 })) as {
    rows: { walkInPath: string; version: number }[];
  };
  const w = list.rows[0];
  const approve = {
    walkInPath: w?.walkInPath ?? '',
    decision: 'approve',
    absentOutcome: 'leave',
    version: w?.version ?? 0,
  } as const;
  expect(await code(s.call('walkIns.decide', approve))).toBe('ENROLMENT_CONFIRMATION_REQUIRED');
  const again = (await s.call('walkIns.list', { unitPath: U1, page: 0 })) as {
    rows: { walkInPath: string }[];
  };
  expect(again.rows.map((r) => r.walkInPath)).toContain(w?.walkInPath);
  const decline = { ...approve, decision: 'decline', reason: 'decline_other' } as const;
  expect(await code(s.call('walkIns.decide', decline))).toBe('OK');
});
