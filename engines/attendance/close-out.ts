import { noteCloseOutFailure } from '../booking';
import type { BookingRuntime } from '../booking';
import { recordNoCheckIn } from './no-check-in';
import { withRetry } from './retry';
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
  /** The slot document the row came from; where failed attempts are counted. */
  readonly slotPath: string;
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
  /** Leaves out slots flagged `closeOutBlocked`, so stuck rows cannot starve new events (T-48). */
  dueWorkers(endedBy: string, after: string | undefined, limit: number): Promise<DuePage>;
  /** How many `assigned` slots are flagged `closeOutBlocked` (for the alert). */
  blockedCount(): Promise<number>;
}

/** Page size and page count per run; tests scale them down. */
export interface CloseOutLimits {
  readonly pageSize: number;
  readonly maxPages: number;
}
const DEFAULT_LIMITS: CloseOutLimits = { pageSize: PAGE_SIZE, maxPages: MAX_PAGES };

export interface CloseOutResult {
  readonly checked: number;
  readonly recorded: number;
  readonly failed: number;
  /** Rows flagged `closeOutBlocked` and left out of the sweep; any above zero needs a person. */
  readonly blocked: number;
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
 * and a failing one never stops the rest: the failure is counted on the slot and, at the third,
 * the slot is flagged `closeOutBlocked` and left out of the sweep, logged with a fixed code, so
 * stuck rows can never starve new events (T-48). Safe to repeat: nothing is recorded twice.
 */
// @rule R-CHK-015
export async function closeOutAttendance(
  source: CloseOutSource,
  runtime: BookingRuntime,
  now: Date,
  log: CloseOutLog = defaultLog,
  limits: CloseOutLimits = DEFAULT_LIMITS,
): Promise<CloseOutResult> {
  const endedBy = new Date(now.getTime() - CLOSE_OUT_DELAY_MS).toISOString();
  const out = { checked: 0, recorded: 0, failed: 0 };
  let after: string | undefined;
  let truncated = true;
  for (let page = 0; page < limits.maxPages && truncated; page += 1) {
    const { rows, next } = await source.dueWorkers(endedBy, after, limits.pageSize);
    for (const row of rows) await closeOutOne(runtime, row, out, log);
    out.checked += rows.length;
    after = next;
    truncated = next !== undefined;
  }
  const blocked = await source.blockedCount();
  if (blocked > 0) log('close-out: rows blocked', { count: String(blocked) });
  return { ...out, blocked, truncated };
}

async function closeOutOne(
  runtime: BookingRuntime,
  row: DueWorker,
  out: { recorded: number; failed: number },
  log: CloseOutLog,
): Promise<void> {
  try {
    const result = await recordNoCheckIn(runtime, row.eventPath, row.personId);
    if (result === 'recorded') out.recorded += 1;
    if (result === 'stuck') await stuckRow(runtime, row, out, log);
  } catch (error) {
    out.failed += 1;
    log('close-out: worker failed', { path: row.eventPath, error: codeOf(error) });
    await countFailure(runtime, row, log);
  }
}

async function stuckRow(
  runtime: BookingRuntime,
  row: DueWorker,
  out: { failed: number },
  log: CloseOutLog,
): Promise<void> {
  out.failed += 1;
  log('close-out: worker stuck', { path: row.eventPath });
  await countFailure(runtime, row, log);
}

async function countFailure(runtime: BookingRuntime, row: DueWorker, log: CloseOutLog) {
  try {
    const note = await withRetry(runtime, (scope) =>
      noteCloseOutFailure(scope.tx, row.slotPath, scope.now),
    );
    if (note?.blocked === true) log('close-out: row blocked', { path: row.eventPath });
  } catch (error) {
    log('close-out: attempt not counted', { path: row.eventPath, error: codeOf(error) });
  }
}
