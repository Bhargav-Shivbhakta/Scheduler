import type { ImportHold } from '@scheduler/engine-import';

export const HOLD_PAGE = 200;
/** More holds than this is an error, never a silent cut-off: deletion then waits (T-54 (6)). */
export const MAX_HOLDS = 5_000;

export interface HoldDoc {
  readonly id: string;
  readonly data: Readonly<Record<string, unknown>>;
}

/** Reads one page of `orgs/{o}/legalHolds`, ordered by document ID, after `afterId`. */
export interface HoldsSource {
  page(orgId: string, afterId: string | null, limit: number): Promise<readonly HoldDoc[]>;
}

/**
 * Every hold of the organization that can apply to this unit: org-wide holds, holds on this
 * unit, and holds on a person (a subject hold, which defers deletion of the unit's import data
 * too, fail closed). A hold naming another unit is not returned. Pages through all of them and
 * throws past `MAX_HOLDS`.
 */
export function legalHolds(
  source: HoldsSource,
): (orgId: string, unitId: string) => Promise<readonly ImportHold[]> {
  return async (orgId, unitId) => {
    const out: ImportHold[] = [];
    let seen = 0;
    let after: string | null = null;
    for (;;) {
      const page = await source.page(orgId, after, HOLD_PAGE);
      seen += page.length;
      if (seen > MAX_HOLDS) throw new Error('TOO_MANY_HOLDS');
      for (const { data } of page) {
        if (typeof data['unitId'] === 'string' && data['unitId'] !== unitId) continue;
        out.push({
          ...(typeof data['category'] === 'string' ? { category: data['category'] } : {}),
          ...(typeof data['subjectId'] === 'string' ? { subjectId: data['subjectId'] } : {}),
        });
      }
      const last = page[page.length - 1];
      if (page.length < HOLD_PAGE || last === undefined) return out;
      after = last.id;
    }
  };
}
