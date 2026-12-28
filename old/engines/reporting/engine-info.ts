export interface EngineInfo {
  readonly name: string;
  readonly purpose: string;
}

export function describeEngine(): EngineInfo {
  return {
    name: 'reporting',
    purpose:
      'Reporting: pay-period summary weeks, the unit admin weekly summary of scheduled shifts and check-in records, its CSV export, shift notes and the unit reports, all read-only and audited.',
  };
}
