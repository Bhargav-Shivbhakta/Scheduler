export interface EngineInfo {
  readonly name: string;
  readonly purpose: string;
}

/** Scaffold placeholder so CI has something to run; replaced by the real interface later. */
export function describeEngine(): EngineInfo {
  return {
    name: 'booking',
    purpose:
      'Booking: owns slots and claims; the per-person booking record is the single serialisation point for every claim, release and hold.',
  };
}
