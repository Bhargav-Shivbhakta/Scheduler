export interface EngineInfo {
  readonly name: string;
  readonly purpose: string;
}

export function describeEngine(): EngineInfo {
  return {
    name: 'attendance',
    purpose:
      'Attendance: personal check-in codes shown by a host, check-in by the assigned worker, host confirmation, no-check-in close-out with notice, contest and correction.',
  };
}
