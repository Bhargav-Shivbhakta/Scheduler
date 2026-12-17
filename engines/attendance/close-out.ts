import type { BookingRuntime } from '../booking';
import { recordNoCheckIn } from './no-check-in';
import { CLOSE_OUT_DELAY_MS } from './types';

/** The close-out job runs every 5 minutes (R-CHK-015). */
export const CLOSE_OUT_SCHEDULE = 'every 5 minutes';
export const PAGE_SIZE = 100;
/** Pages read per run; a run that hits it reports `truncated` and the next run goes on. */
export const MAX_PAGES = 20;

/** A worker whose slot is still `assigned` in an event that ended. */
export interface DueWorker {
  readonly eventPath: string;
  readonly personId: string;
}

export interface DuePage {
  readonly rows: readonly DueWorker[];
  /** Pass as `after` for the next page; absent on the last page. */
  readonly next?: string;
}

/**
 * Where the job looks. The platform adapter implements it with one bounded, ordered query over
 * slots that are still `assigned` and whose end is at or before `endedBy`, read outside any
 * transaction (hints only; each worker is checked again inside `recordNoCheckIn`). A slot that
 * was closed out, confirmed or cancelled is no longer `assigned`, so it never comes back: there
 * is no look-back limit, and a run that crashed is simply finished by the next one.
 */
export interface CloseOutSource {
  dueWorkers(endedBy: string, after: string | undefined, limit: number): Promise<DuePage>;
}

export interface CloseOutResult {
  readonly checked: number;
  readonly recorded: number;
  readonly failed: number;
  readonly truncated: boolean;
}

/** Where failures go; the real one is `console.error`. Only fixed words, never a record. */
export type CloseOutLog = (message: string, detail: Record<string, string>) => void;
const defaultLog: CloseOutLog = (message, detail) => console.error(message, detail);

const codeOf = (error: unknown): string => {
  const e = error as { code?: unknown; name?: unknown } | null;
  return String(e?.code ?? e?.name ?? 'Error');
};

/**
 * Records a missing check-in for every worker still `assigned` in an event that ended at least
 * 15 minutes ago, however long ago (R-CHK-015). Each worker is handled in their own transaction
 * and a failing one never stops the rest. Safe to repeat: nothing is recorded twice.
 */
// @rule R-CHK-015
export async function closeOutAttendance(
  source: CloseOutSource,
  runtime: BookingRuntime,
  now: Date,
  log: CloseOutLog = defaultLog,
): Promise<CloseOutResult> {
  const endedBy = new Date(now.getTime() - CLOSE_OUT_DELAY_MS).toISOString();
  const out = { checked: 0, recorded: 0, failed: 0, truncated: false };
  let after: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const { rows, next } = await source.dueWorkers(endedBy, after, PAGE_SIZE);
    for (const row of rows) await closeOutOne(runtime, row, out, log);
    out.checked += rows.length;
    if (next === undefined) return out;
    after = next;
  }
  return { ...out, truncated: true };
}

async function closeOutOne(
  runtime: BookingRuntime,
  row: DueWorker,
  out: { recorded: number; failed: number },
  log: CloseOutLog,
): Promise<void> {
  try {
    if ((await recordNoCheckIn(runtime, row.eventPath, row.personId)) === 'recorded')
      out.recorded += 1;
  } catch (error) {
    out.failed += 1;
    log('close-out: worker failed', { path: row.eventPath, error: codeOf(error) });
  }
}
