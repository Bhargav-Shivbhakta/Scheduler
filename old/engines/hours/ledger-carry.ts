import type { LedgerDoc } from './types';

/**
 * Carries a released approval's reduction over to the approvals that remain: those made after it
 * (`later`) have their prior value raised by `by`, and `owed` (the part of the reduction that
 * could not be restored) is added to the reduction of the approval on `owedTo`.
 */
export const withCarry = (
  doc: LedgerDoc,
  c: { later: readonly string[]; by: number; owedTo: string | undefined; owed: number },
): LedgerDoc => ({
  ...doc,
  entries: doc.entries.map((e) => {
    if (e.approval === undefined) return e;
    const priorMinutes = e.approval.priorMinutes + (c.later.includes(e.slotPath) ? c.by : 0);
    const reducedByMinutes = e.approval.reducedByMinutes + (e.slotPath === c.owedTo ? c.owed : 0);
    return { ...e, approval: { ...e.approval, priorMinutes, reducedByMinutes } };
  }),
});
