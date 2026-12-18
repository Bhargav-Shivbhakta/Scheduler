export interface EngineInfo {
  readonly name: string;
  readonly purpose: string;
}

export function describeEngine(): EngineInfo {
  return {
    name: 'health',
    purpose:
      'Health check: one nightly run per organization that applies safe automatic fixes, lists everything else for a person, keeps the per-unit attention list and the ops report.',
  };
}
