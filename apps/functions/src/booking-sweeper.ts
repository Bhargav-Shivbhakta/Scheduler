import { findStuckChanges } from '@scheduler/engine-calendar';
import type { ChangingEvent } from '@scheduler/engine-calendar';
import { applyEventChange } from '@scheduler/engine-booking';
import type { BookingRuntime } from '@scheduler/engine-booking';

/** The sweeper runs every 5 minutes and retries events that stayed `changing` over 2 minutes. */
export const SWEEP_SCHEDULE = 'every 5 minutes';
export const SWEEP_AFTER_MINUTES = 2;

export interface ChangingRow extends ChangingEvent {
  readonly version: number;
}

/** Where the sweeper looks: events in `changing`, and the domain event that started the change. */
export interface SweepSource {
  changing(): Promise<readonly ChangingRow[]>;
  domainEventFor(path: string, version: number): Promise<string | undefined>;
}

export interface SweepResult {
  readonly retried: number;
  readonly failed: number;
  readonly missing: number;
}

/**
 * Re-runs `applyEventChange` for every event stuck in `changing`. Safe to repeat: every step of
 * the consumer is keyed on the event version, the assignment and the consumer mark, so a slot
 * already handled is skipped and an event already completed is left alone (R-EXM-038). One failing
 * event never stops the rest.
 */
// @rule R-EXM-038
export async function sweepStuckChanges(
  source: SweepSource,
  runtime: BookingRuntime,
  now: Date,
): Promise<SweepResult> {
  const rows = await source.changing();
  const stuck = findStuckChanges(rows, now, SWEEP_AFTER_MINUTES) as ChangingRow[];
  let retried = 0;
  let failed = 0;
  let missing = 0;
  for (const row of stuck) {
    const id = await source.domainEventFor(row.path, row.version);
    if (id === undefined) {
      missing += 1;
      continue;
    }
    try {
      await applyEventChange(row.path, row.version, { ...runtime, domainEventId: id });
      retried += 1;
    } catch {
      failed += 1;
    }
  }
  return { retried, failed, missing };
}
