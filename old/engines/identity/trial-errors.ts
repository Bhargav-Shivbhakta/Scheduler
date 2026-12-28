/** The only sign-in refusal codes a trial client may see (T2-017 outcomes); the rest is FAILED. */
export type TrialRefusalCode =
  | 'NOT_ON_ROSTER'
  | 'WRONG_ACCOUNT'
  | 'ORG_INACTIVE'
  | 'LINK_EXPIRED'
  | 'RATE_LIMITED'
  | 'TRIAL_NOTICE_REQUIRED'
  | 'TRIAL_GATE_INCOMPLETE'
  | 'OWNER_ONLY_WORKER'
  | 'OWNER_CHECK_UNAVAILABLE'
  | 'NOT_TRIAL_ORG';

/** Typed refusal for the trial sign-in and the tester admin. The message never holds an address. */
export class TrialRefusal extends Error {
  readonly code: TrialRefusalCode;
  /** Only for the owner's own screen: which gate item is missing, or minutes to wait. */
  readonly detail?: string | number;
  /** True when the per-tenant daily cap was hit; the caller raises an ops alert naming no one. */
  readonly tenantCap: boolean;

  constructor(code: TrialRefusalCode, detail?: string | number, tenantCap = false) {
    super(code);
    this.name = 'TrialRefusal';
    this.code = code;
    this.detail = detail;
    this.tenantCap = tenantCap;
  }
}

export function isTrialRefusal(value: unknown): value is TrialRefusal {
  return value instanceof TrialRefusal;
}
