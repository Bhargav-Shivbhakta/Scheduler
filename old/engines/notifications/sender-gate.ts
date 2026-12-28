import type { OutboxDoc } from './types';
import { jobPathOf } from './paths';
import type { Clock, TxRunner } from './ports';

const GATE_RECHECK_MS = 30_000;

/**
 * A competitive message waits until the whole of its fan-out is queued and the job's single
 * `releasedAt` (the moment the last page was queued, plus 30 s) has come, so the first page has no
 * head start over the last (fairness, Legal L10-3b). Every message of the fan-out reads the same
 * `releasedAt` through its gate. Returns when to look again, or null when it may go. A fan-out job
 * that is gone has nothing left to wait for.
 */
// @rule R-NOT-038
export async function gateWait(
  d: Clock & { readonly run: TxRunner },
  orgId: string,
  doc: OutboxDoc,
): Promise<Date | null> {
  if (typeof doc.gate !== 'string') return null;
  const gate = doc.gate;
  const job = await d.run((tx) => tx.get<{ releasedAt?: string }>(jobPathOf(orgId, gate)));
  if (job === undefined) return null;
  if (typeof job.releasedAt === 'string') {
    const at = new Date(job.releasedAt);
    return at.getTime() > d.now().getTime() ? at : null;
  }
  return new Date(d.now().getTime() + GATE_RECHECK_MS);
}
