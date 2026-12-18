/** The trial organization's tester list (T2-017 section 3, platform owner only). */
export interface Tester {
  readonly email: string;
  readonly name: string;
  readonly roles: readonly {
    readonly unitId: string;
    readonly role: 'worker' | 'host' | 'unit_admin';
  }[];
  readonly agreedAt: string | null;
}
export type Grant = Tester['roles'][number];

export interface TrialContracts {
  'trialAdmin.list': {
    in: Record<string, never>;
    out: { endsOn: string; zone: string; testers: readonly Tester[] };
  };
  'trialAdmin.add': {
    in: { email: string; grants: readonly Grant[]; consentRecordedAt: string };
    out: { email: string };
  };
  'trialAdmin.setRoles': {
    in: { email: string; grants: readonly Grant[] };
    out: { email: string };
  };
  'trialAdmin.remove': { in: { email: string; erase: true }; out: { email: string } };
}
