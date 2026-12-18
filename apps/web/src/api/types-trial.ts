import type { Unit } from './types-hours';

export type TesterRole = 'worker' | 'host' | 'unit_admin';
/** One role in one department, as `trialAdmin.add` and `setRoles` take it (T2-017). */
export interface Grant {
  readonly unitId: string;
  readonly role: TesterRole;
}

/** One tester as `trialAdmin.list` sends them: no name, roles grouped by department (T2-017). */
export interface Tester {
  readonly pid: string;
  readonly email: string;
  readonly roles: readonly { readonly unitId: string; readonly roles: readonly TesterRole[] }[];
  readonly agreed: boolean;
  readonly agreedAt?: string | null;
  readonly consentRecordedAt: string | null;
  readonly invitedAt: string;
}

/** The trial setup checks that must be done before anyone is invited (`trialGateMissing`). */
export const GATE_KEYS = [
  'chairNotifiedAt',
  'shadowConfirmedAt',
  'purgeRehearsedAt',
  'privacyContact',
  'logsOwnerList',
] as const;
export type GateKey = (typeof GATE_KEYS)[number];
/** The two checks the owner records here; the others are set by operations. */
export const OWNER_GATE_ITEMS = { chairNotifiedAt: 3, shadowConfirmedAt: 4 } as const;

export interface GateItem {
  readonly key: GateKey;
  readonly done: boolean;
  readonly date: string | null;
}

export interface TrialContracts {
  'trialAdmin.list': {
    in: Record<string, never>;
    out: {
      /** The trial's last instant and the zone to show it in: what the server sends (T2-017). */
      trialEndsAt?: string | null;
      timeZone?: string | null;
      /** Not in the server's list (flagged for T2-017, no ruling yet): the web falls back to the session. */
      units?: readonly Unit[];
      gate?: readonly GateItem[];
      testers: readonly Tester[];
    };
  };
  'trialAdmin.add': {
    in: { email: string; grants: readonly Grant[]; consentRecordedAt: string };
    /** `existing` is true when the person was already a tester: nothing was changed. */
    out: { pid: string; existing: boolean };
  };
  'trialAdmin.setRoles': {
    in: { email: string; grants: readonly Grant[] };
    out: { changed: boolean };
  };
  'trialAdmin.remove': { in: { email: string; erase: true }; out: { removed: boolean } };
  'trialAdmin.setGateDate': {
    in: { item: 3 | 4; date: string };
    out: { item: 3 | 4; date: string };
  };
}
