import { roleError } from './guard';
import type { OverCapRequestRow, OverCapRequestSource } from './ports';
import { refuse } from './trail';
import { HOURS_REPORT_CATEGORIES } from './types';

/**
 * A stand-in for the Booking-backed source: rows per unit path, paged by ID like the real list.
 * The real source (and its disclosure, its expiry rule and its strict parse) is tested where it is
 * bound, in `apps/functions`.
 */
export function fakeRequests(byUnit: Record<string, OverCapRequestRow[]>): OverCapRequestSource {
  return {
    async list(ctx, unitPath, query, scope) {
      const target = `${unitPath}/reports/overCap`;
      const denied = roleError(ctx, unitPath, 'unit_admin');
      if (denied) return refuse(scope, ctx, target, HOURS_REPORT_CATEGORIES, denied);
      const all = (byUnit[unitPath] ?? [])
        .filter((r) => query.afterId === undefined || r.id > query.afterId)
        .sort((a, b) => a.id.localeCompare(b.id));
      const rows = all.slice(0, query.limit);
      const last = rows[rows.length - 1];
      return {
        ok: true,
        value: { rows, nextAfter: all.length > query.limit && last ? last.id : null },
      };
    },
  };
}
