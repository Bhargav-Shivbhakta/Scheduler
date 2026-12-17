import { listOverCapRequests } from '@scheduler/engine-booking';
import type { OverCapRequestRow, OverCapRequestSource } from '@scheduler/engine-reporting';

/**
 * Reporting's over-20 list, read through Booking's own `listOverCapRequests` (T-60, T-63): the
 * unit-admin check, the strict parse, the expiry rule (a request past its time reads `expired`
 * before any job has run) and the disclosure naming each worker are all Booking's. Reporting
 * reads no request document itself.
 */
export const boundOverCapSource: OverCapRequestSource = {
  async list(ctx, unitPath, query, scope) {
    const deps = { tx: scope.tx, auditTx: scope.auditTx, now: scope.now, newId: scope.newId };
    const read = await listOverCapRequests(ctx, unitPath, query, deps);
    if (!read.ok) return read;
    const rows: OverCapRequestRow[] = read.value.rows.map((v) => ({
      id: v.id,
      personId: v.personId,
      weekKey: v.weekKey,
      requestedMinutes: v.requestedMinutes,
      state: v.state === 'expired' ? 'expired' : 'pending',
      expiresAt: v.expiresAt,
    }));
    return { ok: true, value: { rows, nextAfter: read.value.nextAfter } };
  },
};
