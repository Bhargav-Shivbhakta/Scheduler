export interface EngineInfo {
  readonly name: string;
  readonly purpose: string;
}

/** Scaffold placeholder so CI has something to run; replaced by the real interface later. */
export function describeEngine(): EngineInfo {
  return {
    name: 'audit',
    purpose:
      'Audit and retention: append-only audit trail, audited reads, organization export and deletion, retention purge.',
  };
}
