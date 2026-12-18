import { findWorkerSlot } from '../booking';
import { checkCtx, notAuthorized } from './guard';
import { loadEvent } from './load';
import { parseEventPath } from './paths';
import type { AttendanceDeps } from './ports';
import { withRetry } from './retry';
import { nowMs } from './validate';
import { loadWindow } from './window';
import { viewOf } from './window-view';
import type { WindowView } from './window-view';

/**
 * `attendance.window(eventPath)`: the window and the server time, for hosts and assignees of the
 * event only (T3-002). It reads, never writes, and shows nothing about any person.
 */
export async function readWindow(
  rawCtx: unknown,
  eventPath: string,
  deps: AttendanceDeps,
): Promise<WindowView> {
  const ctx = checkCtx(rawCtx);
  const ref = parseEventPath(eventPath);
  const roles = ctx.units[ref.unitId] ?? [];
  if (ctx.orgId !== ref.orgId || !(roles.includes('host') || roles.includes('worker')))
    throw notAuthorized();
  return withRetry(deps.runtime, async (scope) => {
    const now = nowMs(scope.now);
    const event = await loadEvent(scope.tx, ref, eventPath);
    // A host is in the exam's hosts AND still holds the host role (Legal L19-5).
    const host = event.hostIds.includes(ctx.pid) && roles.includes('host');
    if (!host && (await findAssigned(scope.tx, eventPath, ctx.pid)) === false)
      throw notAuthorized();
    return viewOf((await loadWindow(scope.tx, ref, event, now)).doc, event.endsAt, now, host);
  });
}

async function findAssigned(
  tx: Parameters<typeof findWorkerSlot>[0],
  eventPath: string,
  pid: string,
): Promise<boolean> {
  try {
    return (await findWorkerSlot(tx, eventPath, pid)) !== undefined;
  } catch {
    return false;
  }
}
