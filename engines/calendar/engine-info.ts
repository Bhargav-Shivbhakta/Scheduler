export interface EngineInfo {
  readonly name: string;
  readonly purpose: string;
}

/** Scaffold placeholder so CI has something to run; replaced by the real interface later. */
export function describeEngine(): EngineInfo {
  return {
    name: 'calendar',
    purpose:
      'Calendar: owns events, their lifecycle (created, updated, locked, cancelled) and peoples busy blocks.',
  };
}
