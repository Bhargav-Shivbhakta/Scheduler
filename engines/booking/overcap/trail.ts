import { HOURS_CATEGORY } from '../../hours';
import type { RequestDoc } from './types';
import type { TxScope } from '../ports';
import { writeTrail } from '../trail';

export interface RequestTrail {
  readonly actorId: string;
  /** `requested`, `confirmed`, `approved`, `declined`, `expired`, `withdrawn`, `voided`, `reminder` ... */
  readonly name: string;
  readonly requestPath: string;
  readonly request: RequestDoc;
  readonly extra?: Readonly<Record<string, number | string>>;
}

/**
 * One audit entry and one domain event for a request, in the caller's transaction. Both carry only
 * paths, IDs, the state and fixed codes: no names, no hours in the event, no free text (Legal row
 * 8). Category `hours`, so requests are kept as long as ledgers and held by legal holds (row 13).
 */
// @rule R-HRS-031
export async function trailRequest(scope: TxScope, orgId: string, t: RequestTrail): Promise<void> {
  const r = t.request;
  await writeTrail(scope, orgId, {
    actorId: t.actorId,
    action: `overcap.${t.name}`,
    target: t.requestPath,
    subjectId: r.personId,
    categories: [HOURS_CATEGORY],
    ...(r.endReason === null ? {} : { reason: r.endReason }),
    after: { state: r.state, version: r.version, minutes: r.requestedMinutes, ...t.extra },
    event: {
      type: `overcap.${t.name}`,
      payload: {
        path: t.requestPath,
        personId: r.personId,
        unitId: r.unitId,
        state: r.state,
        ...(r.endReason === null ? {} : { reason: r.endReason }),
      },
    },
  });
}
