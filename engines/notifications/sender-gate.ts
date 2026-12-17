import type { OutboxDoc } from './types';
import { jobPathOf } from './paths';
import type { Clock, TxRunner } from './ports';

const GATE_RECHECK_MS = 30_000;

/**
 * A competitive message waits until the whole of its fan-out is queued, so a unit of more than one
 * page cannot send page 1 before page 2 exists (fairness, Legal L10-3b). Returns when to look
 * again, or null when it may go. A fan-out job that is gone has nothing left to wait for.
 */
export async function gateWait(
  d: Clock & { readonly run: TxRunner },
  orgId: string,
  doc: OutboxDoc,
): Promise<Date | null> {
  if (typeof doc.gate !== 'string') return null;
  const gate = doc.gate;
  const job = await d.run((tx) => tx.get<{ releasedAt?: string }>(jobPathOf(orgId, gate)));
  if (job === undefined || typeof job.releasedAt === 'string') return null;
  return new Date(d.now().getTime() + GATE_RECHECK_MS);
}
