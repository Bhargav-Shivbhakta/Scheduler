import { findStuckChanges } from '@scheduler/engine-calendar';
import type { ChangingEvent } from '@scheduler/engine-calendar';
import { applyEventChange } from '@scheduler/engine-booking';
import type { BookingRuntime } from '@scheduler/engine-booking';

/** The sweeper runs every 5 minutes and retries events that stayed `changing` over 2 minutes. */
export const SWEEP_SCHEDULE = 'every 5 minutes';
export const SWEEP_AFTER_MINUTES = 2;
/** Lapsed ordinary holds are cleared within a minute (T-56). */
export const HOLD_SWEEP_SCHEDULE = 'every 1 minutes';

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
  /** Events with no usable `changingSince`: logged and left for a person to look at. */
  readonly skipped: number;
}

/** Where failures go; the real one is `console.error`, which Cloud Logging collects. */
export type SweepLog = (message: string, detail: Record<string, string>) => void;
const defaultLog: SweepLog = (message, detail) => console.error(message, detail);

/** A fixed, data-free description of a failure (never the full message). */
function describe(error: unknown): string {
  const e = error as { code?: unknown; name?: unknown } | null;
  return String(e?.code ?? e?.name ?? 'Error');
}

const hasSince = (r: ChangingRow): boolean =>
  typeof r.changingSince === 'string' && !Number.isNaN(Date.parse(r.changingSince));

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
  log: SweepLog = defaultLog,
): Promise<SweepResult> {
  const all = await source.changing();
  const rows = all.filter(hasSince);
  for (const r of all.filter((x) => !hasSince(x)))
    log('sweeper: changing event has no start time', { path: r.path });
  const stuck = findStuckChanges(rows, now, SWEEP_AFTER_MINUTES) as ChangingRow[];
  let retried = 0;
  let failed = 0;
  let missing = 0;
  for (const row of stuck) {
    const id = await source.domainEventFor(row.path, row.version);
    if (id === undefined) {
      missing += 1;
      log('sweeper: no domain event for a changing event', { path: row.path });
      continue;
    }
    try {
      await applyEventChange(row.path, row.version, { ...runtime, domainEventId: id });
      retried += 1;
    } catch (error) {
      failed += 1;
      log('sweeper: retry failed', { path: row.path, error: describe(error) });
    }
  }
  return { retried, failed, missing, skipped: all.length - rows.length };
}
