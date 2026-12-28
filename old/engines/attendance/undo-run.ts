import type { TxScope } from '../booking';
import { parseCheckin } from './docs';
import type { EventRef } from './paths';
import { checkinsOf, unitPathOf } from './paths';
import { iso } from './validate';
import { windowPathOf } from './window';
import type { WindowDoc } from './window';

const LIMIT = 100;

/**
 * After a Mark present is undone: "check-in ran" must rest only on confirmations that still
 * stand (R-CHK-033, P-54). With no code shown and no other host confirmation inside the window,
 * `firstHostConfirmAt` is cleared, so the event becomes "Check-in not run" and nobody else loses
 * minutes. With others still standing it moves to the earliest of them. A window that the
 * close-out already settled is left alone: the others were settled with it.
 */
// @rule R-CHK-033
export async function rederiveHostRun(
  scope: TxScope,
  ref: EventRef,
  win: WindowDoc,
  undonePid: string,
  now: number,
): Promise<WindowDoc> {
  if (win.state !== 'open' || win.firstHostConfirmAt === null) return win;
  const listed = await scope.tx.listPage<unknown>(checkinsOf(unitPathOf(ref)), {
    where: { field: 'eventId', equals: ref.eventId },
    limit: LIMIT,
  });
  const closes = Date.parse(win.closesAt);
  const standing = listed
    .map((d) => parseCheckin(d.data))
    .filter((d) => d.personId !== undonePid && d.confirmation !== undefined)
    .map((d) => Date.parse(d.hostConfirmedAt ?? ''))
    .filter((t) => t < closes)
    .sort((a, b) => a - b);
  const first = standing[0];
  const next: WindowDoc = {
    ...win,
    firstHostConfirmAt: first === undefined ? null : iso(first),
    updatedAt: iso(now),
  };
  scope.tx.set(windowPathOf(ref), next);
  return next;
}
