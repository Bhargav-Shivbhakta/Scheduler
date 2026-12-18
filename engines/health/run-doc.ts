import { recordInvalid } from './errors';
import { CHECK_IDS, EMPTY_REPORT } from './types';
import type { CheckId, CheckReport } from './types';
import { asRecord } from './validate';

export type RunStatus = 'running' | 'finished' | 'missed' | 'skipped_inactive';

/** `orgs/{o}/healthRuns/{date}`: counts and audit IDs only, never a person or an hour (R-HLT-008). */
export interface RunDoc {
  readonly date: string;
  readonly status: RunStatus;
  readonly startedAt: string;
  readonly sinceMs: number;
  readonly leaseUntilMs: number;
  readonly plan: readonly CheckId[];
  readonly checks: Readonly<Partial<Record<CheckId, CheckReport>>>;
  /** Fixes counted so far, written in the same transaction as each fix (checklist 31). */
  readonly fixedBy: Readonly<Partial<Record<CheckId, number>>>;
  readonly newByUnit: Readonly<Record<string, number>>;
  readonly fixAuditIds: readonly string[];
  readonly finishedAt?: string;
  readonly version: number;
}

export const MAX_AUDIT_IDS = 2000;

const STATUSES: readonly string[] = ['running', 'finished', 'missed', 'skipped_inactive'];

/** Parses a stored run document; a wrong shape is RECORD_INVALID, never defaulted. */
export function parseRun(raw: unknown): RunDoc {
  const r = asRecord(raw);
  const ok =
    r !== undefined &&
    typeof r['date'] === 'string' &&
    typeof r['status'] === 'string' &&
    STATUSES.includes(r['status']) &&
    typeof r['startedAt'] === 'string' &&
    typeof r['sinceMs'] === 'number' &&
    typeof r['leaseUntilMs'] === 'number' &&
    Array.isArray(r['plan']) &&
    r['plan'].every((c) => (CHECK_IDS as readonly unknown[]).includes(c)) &&
    asRecord(r['checks']) !== undefined &&
    asRecord(r['fixedBy']) !== undefined &&
    asRecord(r['newByUnit']) !== undefined &&
    Array.isArray(r['fixAuditIds']) &&
    typeof r['version'] === 'number';
  if (!ok) throw recordInvalid('health run');
  return structuredClone(r) as unknown as RunDoc;
}

export const reportOf = (run: RunDoc, id: CheckId): CheckReport => ({
  ...EMPTY_REPORT,
  ...run.checks[id],
  fixed: run.fixedBy[id] ?? 0,
});

export function withReport(run: RunDoc, id: CheckId, report: CheckReport): RunDoc {
  return { ...run, checks: { ...run.checks, [id]: report }, version: run.version + 1 };
}

export function withFix(run: RunDoc, id: CheckId, auditId: string | undefined, count = 1): RunDoc {
  const ids =
    auditId === undefined || run.fixAuditIds.length >= MAX_AUDIT_IDS
      ? run.fixAuditIds
      : [...run.fixAuditIds, auditId];
  return {
    ...run,
    fixedBy: { ...run.fixedBy, [id]: (run.fixedBy[id] ?? 0) + count },
    fixAuditIds: ids,
    version: run.version + 1,
  };
}

export function withNewItem(run: RunDoc, unitId: string): RunDoc {
  const newByUnit = { ...run.newByUnit, [unitId]: (run.newByUnit[unitId] ?? 0) + 1 };
  return { ...run, newByUnit, version: run.version + 1 };
}
