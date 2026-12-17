import { DEFAULT_ORG_POLICY, localDateKey, validateOrgPolicy } from '../rules';
import type { OrgPolicy } from '../rules';
import { invalidInput, recordInvalid } from './errors';
import type { PeriodPolicy, ReportingPolicy } from './types';
import { asRecord, requireInt } from './validate';

/** P-51: a pay period is one calendar month, reported by the 1st; the reminder is off. */
export const DEFAULT_REPORTING_POLICY: ReportingPolicy = {
  payPeriod: 'calendar_month',
  timesheetDeadlineDay: 1,
  approverDeadlineDay: 5,
  monthEndReminder: false,
};
const KEYS = Object.keys(DEFAULT_REPORTING_POLICY);

/**
 * Validates the reporting settings (fail closed). A missing setting takes its P-51 default; a
 * present one must be valid, and an unknown setting is refused. `payPeriod` has one value for now.
 */
// @rule R-RPT-017
export function validateReportingPolicy(input: unknown): ReportingPolicy {
  const p = asRecord(input);
  if (p === undefined) throw invalidInput('The reporting settings must be an object.');
  const unknown = Object.keys(p).find((k) => !KEYS.includes(k));
  if (unknown !== undefined) throw invalidInput(`${unknown} is not a reporting setting.`);
  const d = DEFAULT_REPORTING_POLICY;
  const payPeriod = p['payPeriod'] ?? d.payPeriod;
  if (payPeriod !== 'calendar_month') throw invalidInput('The pay period is not supported.');
  const reminder = p['monthEndReminder'] ?? d.monthEndReminder;
  if (typeof reminder !== 'boolean')
    throw invalidInput('The reminder setting must be true or false.');
  const day = requireInt(
    p['timesheetDeadlineDay'] ?? d.timesheetDeadlineDay,
    'deadline day',
    1,
    28,
  );
  const approver = requireInt(
    p['approverDeadlineDay'] ?? d.approverDeadlineDay,
    'approver deadline day',
    2,
    28,
  );
  if (approver < day) throw invalidInput('The approver deadline cannot be before the deadline.');
  return {
    payPeriod,
    timesheetDeadlineDay: day,
    approverDeadlineDay: approver,
    monthEndReminder: reminder,
  };
}

export function updateReportingPolicy(current: ReportingPolicy, patch: unknown): ReportingPolicy {
  const q = asRecord(patch);
  if (q === undefined) throw invalidInput('The reporting settings must be an object.');
  return validateReportingPolicy({ ...current, ...q });
}

/** Everything a report needs from the organization, read once from committed documents. */
export interface ReportingEnv extends PeriodPolicy {
  readonly orgPolicy: OrgPolicy;
  readonly reporting: ReportingPolicy;
}

type Getter = { get<T>(path: string): Promise<T | undefined> };
const HOUR_KEYS = Object.keys(DEFAULT_ORG_POLICY);

/** The organization's zone, hour policy and reporting settings; nothing is defaulted from the process. */
export async function loadReportingEnv(tx: Getter, orgId: string): Promise<ReportingEnv> {
  const org = await tx.get<Record<string, unknown>>(`orgs/${orgId}`);
  const profile = await tx.get<{ timezone?: unknown }>(`orgs/${orgId}/public/profile`);
  const doc = await tx.get<Record<string, unknown>>(`orgs/${orgId}/policy/current`);
  const zone = profile?.timezone;
  if (org === undefined || doc === undefined || typeof zone !== 'string')
    throw recordInvalid('organization');
  try {
    localDateKey(0, zone);
    const orgPolicy = validateOrgPolicy(
      Object.fromEntries(HOUR_KEYS.map((k) => [k, doc[k]])),
      org['hourCeilingMinutes'] as number | undefined,
    );
    const given = Object.fromEntries(
      KEYS.filter((k) => doc[k] !== undefined).map((k) => [k, doc[k]]),
    );
    const reporting = validateReportingPolicy(given);
    return { timeZone: zone, workweekStartDay: orgPolicy.workweekStartDay, orgPolicy, reporting };
  } catch {
    throw recordInvalid('organization');
  }
}
