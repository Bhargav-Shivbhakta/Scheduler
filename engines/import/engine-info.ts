export interface EngineInfo {
  readonly name: string;
  readonly purpose: string;
}

export function describeEngine(): EngineInfo {
  return {
    name: 'import',
    purpose:
      'Import: reads a unit admin\u2019s schedule, enrollment and roster files, checks every row, and after review writes offerings, people, enrollments and busy time.',
  };
}
