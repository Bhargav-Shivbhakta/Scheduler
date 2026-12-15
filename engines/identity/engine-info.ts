export interface EngineInfo {
  readonly name: string;
  readonly purpose: string;
}

/** Scaffold placeholder so CI has something to run; replaced by the real interface later. */
export function describeEngine(): EngineInfo {
  return {
    name: 'identity',
    purpose:
      'Identity and tenancy: resolves a verified sign-in into a session context, and owns organizations people, units, memberships and roles.',
  };
}
