import type { BookingRuntime } from '../booking';
import { recordNoCheckIn } from './no-check-in';
import { CLOSE_OUT_DELAY_MS, CONFIRM_WINDOW_MS } from './types';

/** The close-out job runs every 5 minutes (R-CHK-015). */
export const CLOSE_OUT_SCHEDULE = 'every 5 minutes';
export const PAGE_SIZE = 100;
/** Pages read per run; a run that hits it reports `truncated` and the next run goes on. */
export const MAX_PAGES = 20;

/** The events whose end falls in `[from, to)`, one bounded page after `afterPath`. */
export interface EndedRange {
  readonly from: string;
  readonly to: string;
}

/**
 * Where the job looks. The platform adapter implements it: `endedEvents` is one bounded,
 * ordered query (by path) over events that ended in the range, and `holders` lists the people
 * whose slot in the event is still `assigned`, read outside any transaction (hints only; each
 * worker is checked again inside `recordNoCheckIn`).
 */
export interface CloseOutSource {
  endedEvents(
    range: EndedRange,
    afterPath: string | undefined,
    limit: number,
  ): Promise<readonly string[]>;
  holders(eventPath: string): Promise<readonly string[]>;
}

export interface CloseOutResult {
  readonly events: number;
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
 * Records a missing check-in for every worker still `assigned` in events that ended 15 minutes
 * to 24 hours ago (R-CHK-015). The look-back reaches back as far as hosts can still confirm, so
 * a missed run is caught up by the next one; each worker is handled in their own transaction
 * and a failing one never stops the rest. Safe to repeat (nothing is recorded twice).
 */
// @rule R-CHK-015
export async function closeOutAttendance(
  source: CloseOutSource,
  runtime: BookingRuntime,
  now: Date,
  log: CloseOutLog = defaultLog,
): Promise<CloseOutResult> {
  const range = {
    from: new Date(now.getTime() - CONFIRM_WINDOW_MS - CLOSE_OUT_DELAY_MS).toISOString(),
    to: new Date(now.getTime() - CLOSE_OUT_DELAY_MS + 1).toISOString(),
  };
  const out = { events: 0, recorded: 0, failed: 0, truncated: false };
  let after: string | undefined;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const paths = await source.endedEvents(range, after, PAGE_SIZE);
    for (const path of paths) await closeOutEvent(source, runtime, path, out, log);
    out.events += paths.length;
    if (paths.length < PAGE_SIZE) return out;
    after = paths[paths.length - 1];
  }
  return { ...out, truncated: true };
}

async function closeOutEvent(
  source: CloseOutSource,
  runtime: BookingRuntime,
  path: string,
  out: { recorded: number; failed: number },
  log: CloseOutLog,
): Promise<void> {
  try {
    for (const pid of await source.holders(path)) {
      if ((await recordNoCheckIn(runtime, path, pid).catch(failed(out, log, path))) === 'recorded')
        out.recorded += 1;
    }
  } catch (error) {
    out.failed += 1;
    log('close-out: event failed', { path, error: codeOf(error) });
  }
}

const failed =
  (out: { failed: number }, log: CloseOutLog, path: string) =>
  (error: unknown): 'skipped' => {
    out.failed += 1;
    log('close-out: worker failed', { path, error: codeOf(error) });
    return 'skipped';
  };
