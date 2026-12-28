import { record, emit } from '../audit';
import { effectiveAllocations, sumOf } from './effective';
import { findEntry, withExcluded, withOverSoftLimit } from './ledger';
import { requireInstantMs, requireSlotIn } from './input';
import { ledgerPathOf, parsePersonPath } from './paths';
import type { HoursTx, WorkDeps } from './ports';
import { loadOrgHours, weekKeyOf } from './settings';
import { readLedger, writeLedger } from './store';
import { allowHoursField } from './trail';
import { EXCLUDED_NO_SHOW, HOURS_CATEGORY } from './types';
import type { LedgerDoc } from './types';

export interface ExclusionResult {
  readonly weekKey: string;
  /** False when the entry was already as asked, or is not in the ledger (nothing was written). */
  readonly changed: boolean;
  /** True when putting the minutes back left the week over a limit (R-HRS-071). */
  readonly overLimit: boolean;
}

interface Where {
  readonly orgId: string;
  readonly pid: string;
  readonly weekKey: string;
}

async function trail(
  deps: WorkDeps,
  at: Where,
  action: 'ledger.workExcluded' | 'ledger.workIncluded',
  s: { slotPath: string; unitId: string; before: number; after: number },
): Promise<void> {
  await record(
    deps.auditTx,
    at.orgId,
    {
      actorId: deps.actorId,
      action,
      target: ledgerPathOf(at.orgId, at.pid, at.weekKey),
      categories: [HOURS_CATEGORY],
      before: { workMinutes: s.before },
      after: { workMinutes: s.after, unitId: s.unitId, weekKey: at.weekKey, slotPath: s.slotPath },
      reason: EXCLUDED_NO_SHOW,
      subjectIds: [at.pid],
    },
    { newId: deps.newId, now: deps.now, allowField: allowHoursField },
  );
}

/**
 * Takes one slot's minutes out of the week at once because no check-in was recorded (P-52). The
 * entry stays in the ledger marked `excluded`, so putting it back is exact. It never changes an
 * allocation or an approval reduction (R-HRS-072). Idempotent: an entry already excluded, or a
 * slot that is not in the ledger, changes nothing and writes nothing.
 */
// @rule R-HRS-071
// @rule R-HRS-072
export async function excludeWork(
  tx: HoursTx,
  personPath: string,
  slotPath: string,
  startsAt: number,
  deps: WorkDeps,
): Promise<ExclusionResult> {
  const { orgId, pid } = parsePersonPath(personPath);
  requireSlotIn(orgId, slotPath);
  const weekKey = weekKeyOf(
    await loadOrgHours(tx, orgId),
    requireInstantMs(startsAt, 'start time'),
  );
  const doc = await readLedger(tx, orgId, pid, weekKey);
  const entry = findEntry(doc, slotPath);
  if (entry === undefined || entry.excluded !== undefined)
    return { weekKey, changed: false, overLimit: false };
  const next = withExcluded(doc, slotPath, true);
  writeLedger(tx, orgId, pid, weekKey, next);
  const s = { slotPath, unitId: entry.unitId, before: doc.workMinutes, after: next.workMinutes };
  await trail(deps, { orgId, pid, weekKey }, 'ledger.workExcluded', s);
  return { weekKey, changed: true, overLimit: false };
}

async function overLimit(
  tx: HoursTx,
  at: Where,
  doc: LedgerDoc,
  limits: { soft: number; hard: number },
): Promise<boolean> {
  const allocated = sumOf(await effectiveAllocations(tx, at.orgId, at.pid, doc));
  return allocated + doc.workMinutes > limits.soft || doc.workMinutes > limits.hard;
}

/**
 * Puts one slot's minutes back after a correction (P-52). It ignores the soft and hard limits (a
 * correction must restore what was true). If the week is then over a limit it sets `overSoftLimit`
 * and emits `ledger.overLimitAfterCorrection` (person, unit, week and the slot, R-HRS-074); the
 * over-20 request flow never runs after the fact. Never changes an allocation or an approval
 * reduction (R-HRS-072). Idempotent.
 */
// @rule R-HRS-071
// @rule R-HRS-072
// @rule R-HRS-074
export async function includeWork(
  tx: HoursTx,
  personPath: string,
  slotPath: string,
  startsAt: number,
  deps: WorkDeps,
): Promise<ExclusionResult> {
  const { orgId, pid } = parsePersonPath(personPath);
  requireSlotIn(orgId, slotPath);
  const settings = await loadOrgHours(tx, orgId);
  const weekKey = weekKeyOf(settings, requireInstantMs(startsAt, 'start time'));
  const doc = await readLedger(tx, orgId, pid, weekKey);
  const entry = findEntry(doc, slotPath);
  if (entry === undefined || entry.excluded === undefined)
    return { weekKey, changed: false, overLimit: false };
  const back = withExcluded(doc, slotPath, false);
  const at = { orgId, pid, weekKey };
  const limits = {
    soft: settings.policy.softWeeklyMinutes,
    hard: settings.policy.hardWorkWeeklyMinutes,
  };
  const over = await overLimit(tx, at, back, limits);
  writeLedger(tx, orgId, pid, weekKey, over ? withOverSoftLimit(back) : back);
  const s = { slotPath, unitId: entry.unitId, before: doc.workMinutes, after: back.workMinutes };
  await trail(deps, at, 'ledger.workIncluded', s);
  if (over) await emitOver(deps, at, entry.unitId, slotPath);
  return { weekKey, changed: true, overLimit: over };
}

async function emitOver(
  deps: WorkDeps,
  at: Where,
  unitId: string,
  slotPath: string,
): Promise<void> {
  const writeDeps = { newId: deps.newId, now: deps.now, allowField: allowHoursField };
  const payload = { personId: at.pid, unitId, weekKey: at.weekKey, slotPath };
  await emit(
    deps.auditTx,
    at.orgId,
    { type: 'ledger.overLimitAfterCorrection', payload },
    writeDeps,
  );
}
