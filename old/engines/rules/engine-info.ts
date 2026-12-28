export interface EngineInfo {
  readonly name: string;
  readonly purpose: string;
}

/** Scaffold placeholder so CI has something to run; replaced by the real interface later. */
export function describeEngine(): EngineInfo {
  return {
    name: 'rules',
    purpose:
      'Rules: pure policy functions (required slot count, eligibility, lock time) with no storage of their own.',
  };
}
