/** Contracts of the trial callables (T2-017). Roles here are the trial's three. */
export type TrialRole = 'worker' | 'host' | 'unit_admin';

export interface TrialGrant {
  readonly unitId: string;
  readonly role: TrialRole;
}

export interface TesterRow {
  readonly pid: string;
  readonly email: string;
  readonly roles: readonly { readonly unitId: string; readonly roles: readonly string[] }[];
  readonly agreed: boolean;
  readonly agreedAt: string | null;
  readonly consentRecordedAt: string | null;
  readonly invitedAt: string;
}

export interface TrialList {
  readonly testers: readonly TesterRow[];
  /** ISO time the trial ends, or null while it is not set. */
  readonly trialEndsAt: string | null;
  readonly timeZone: string | null;
}

export type GateItem = 'chairNotifiedAt' | 'shadowConfirmedAt';

export interface TrialContracts {
  'trial.acknowledge': { in: { textVersion: string }; out: Record<string, unknown> };
  'trialAdmin.list': { in: Record<string, never>; out: TrialList };
  'trialAdmin.add': {
    in: { email: string; grants: readonly TrialGrant[]; consentRecordedAt: string };
    out: { pid: string; existing: boolean };
  };
  'trialAdmin.remove': { in: { email: string; erase: boolean }; out: Record<string, unknown> };
  'trialAdmin.setRoles': {
    in: { email: string; grants: readonly TrialGrant[] };
    out: { changed: boolean };
  };
  'trialAdmin.setGateDate': {
    in: { item: GateItem; date: string };
    out: { item: string };
  };
}
