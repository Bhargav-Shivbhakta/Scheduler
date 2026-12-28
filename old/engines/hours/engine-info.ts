export interface EngineInfo {
  readonly name: string;
  readonly purpose: string;
}

export function describeEngine(): EngineInfo {
  return {
    name: 'hours',
    purpose:
      'Hours ledger: owns the weekly ledger per person across all units (allocated minutes, work entries) and is the only code that writes it.',
  };
}
