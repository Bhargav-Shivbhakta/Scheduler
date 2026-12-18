/** Coordinator and admin contracts (T3-003): over-20 decisions, summaries, walk-ins, access. */

import type { Unit } from './types-hours';
import type { AdminContracts2 } from './types-admin2';

export type OrgKind = 'live' | 'demo' | 'trial';
export type RoleName = 'worker' | 'host' | 'unit_admin' | 'org_admin' | 'platform_owner';

/** Who the signed-in person is in the organization: the sign-in seam supplies it (T2-017). */
export interface AdminSession {
  readonly orgId: string;
  readonly orgKind: OrgKind;
  readonly roles: readonly RoleName[];
  /** The departments the person manages (`unit_admin`), never anyone else's. */
  readonly units: readonly Unit[];
  /** The last day of the trial in the org zone, for a trial org. */
  readonly trialEndsOn?: string;
  /** The last day of the current term, for the temporary-access form (P-68). */
  readonly termEndsOn?: string | null;
  /** The term new imports belong to (`session.me`, T2-018). */
  readonly termId?: string | null;
  /** A person with records only: no roles, no departments, their own records alone. */
  readonly recordsOnly?: boolean;
  /** True while the person's phone factor is not enrolled: host and department-admin roles are withheld (T2-017). */
  readonly needsSecondFactor?: boolean;
}

export const unitPathOf = (orgId: string, unitId: string): string =>
  `orgs/${orgId}/units/${unitId}`;

export const DECLINE_REASONS = ['hours_not_reducible', 'staffing', 'other'] as const;
export type DeclineReason = (typeof DECLINE_REASONS)[number];
export const COORDINATOR_TEXT_VERSION = 'coordinator-v1';

/** This department's numbers only; no total across departments is ever sent (L3C-3). */
export interface OverCapNumbers2 {
  readonly weekStart: string;
  readonly allocatedMinutes: number;
  readonly proctoringMinutes: number;
  readonly limitMinutes: number;
  /** The grading hours the worker would be reduced to if approved. */
  readonly maxGradingMinutes: number;
  /** False when lowering this unit's grading cannot keep the total within the limit. */
  readonly approvable: boolean;
}

/** One request as the coordinator reads it. Names and exam titles come from the read callable (T2-012). */
export interface OverCapRow {
  readonly id: string;
  readonly requestPath: string;
  readonly personId: string;
  readonly displayName?: string;
  readonly examTitle?: string;
  readonly weekKey: string;
  readonly requestedMinutes: number;
  readonly reasonCode: string;
  readonly otherCampusJob: 'yes' | 'no' | null;
  readonly state: string;
  readonly expiresAt: string;
  readonly version: number;
  readonly needsOtherCoordinator: boolean;
  readonly numbers?: OverCapNumbers2;
}

export type OverCapDecision =
  | { readonly kind: 'approve'; readonly coordinatorConfirmed: true; readonly textVersion: string }
  | { readonly kind: 'decline'; readonly reason: DeclineReason };

export type ShiftStatus = 'present' | 'missing' | 'pending' | 'contested' | 'corrected';
export interface SummaryRow {
  readonly course: string;
  readonly title: string;
  readonly date: string;
  readonly scheduledStart: string;
  readonly scheduledEnd: string;
  readonly checkedInAt: string | null;
  readonly method: string | null;
  readonly confirmedBy: string | null;
  readonly status: ShiftStatus;
  readonly statusLabel: string;
  readonly minutes: number;
  readonly canChangeNote: string | null;
  readonly updatedNote: string | null;
  /** The time of a check-in by the ISA's own code made after the exam started (R-CHK-035). */
  readonly lateAt?: string;
}
export interface Subtotal {
  readonly shifts: number;
  readonly scheduledMinutes: number;
  readonly checkedInMinutes: number;
}
export interface PersonSummary {
  readonly personId: string;
  readonly displayName: string;
  readonly rows: readonly SummaryRow[];
  readonly part: Subtotal;
  readonly month: Subtotal & { readonly monthKey: string; readonly monthClosed: boolean };
  readonly totalsLabel: string;
  readonly totalHeadings: {
    readonly part: string;
    readonly partCheckedIn: string;
    readonly month: string;
    readonly monthCheckedIn: string;
  };
}
export interface WeeklySummary {
  readonly unitId: string;
  readonly weekKey: string;
  readonly monthKey: string;
  readonly startDate: string;
  readonly endDate: string;
  readonly notice: string;
  readonly generatedAt: string;
  readonly generatedLabel: string;
  readonly readyAt: string;
  readonly banner: string | null;
  readonly people: readonly PersonSummary[];
}
export interface SummaryInput {
  readonly unitPath: string;
  readonly weekKey: string;
  readonly monthKey: string;
}
export interface UnitTotal {
  readonly unitId: string;
  readonly name: string;
  readonly workers: number;
  readonly events: number;
  readonly slots: number;
  readonly scheduledMinutes: number;
}

export interface AdminContracts extends AdminContracts2 {
  'session.me': { in: Record<string, never>; out: AdminSession };
  'overcap.list': {
    in: { unitPath: string; state: 'pending'; afterId?: string; limit?: number };
    out: { rows: readonly OverCapRow[]; nextAfter: string | null };
  };
  'overcap.get': { in: { requestPath: string }; out: OverCapRow };
  'overcap.decide': {
    in: { requestPath: string; decision: OverCapDecision; version: number };
    out: { requestPath: string; state: string; version: number; allocatedMinutes: number | null };
  };
  'reports.weeklySummary': { in: SummaryInput; out: WeeklySummary };
  'reports.weeklySummaryCsv': {
    in: SummaryInput & { acknowledged: true };
    out: { url: string; fileName: string; expiresAt: string };
  };
  'reports.hours': {
    in: { orgPath: string; from: string; to: string; afterId?: string; limit?: number };
    out: { notice: string; rows: readonly UnitTotal[]; next: string | null };
  };
}
