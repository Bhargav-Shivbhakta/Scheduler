import type { TxScope } from '../booking';
import type { Ctx } from '../identity';
import { parseCheckin } from './docs';
import { recordInvalid } from './errors';
import { displayNames } from './host-names';
import type { EventInfo } from './load';
import { checkInRan } from './no-check-in';
import { checkinPathOf } from './paths';
import type { EventRef } from './paths';
import { substitutionIdOf, substitutionPathOf } from './substitution';
import { UNDO_GRACE_MS, UNDO_WINDOW_MS } from './types';
import type { CheckinDoc } from './types';
import { asRecord, isId } from './validate';
import { stateOf } from './window-view';
import type { WindowDoc } from './window';

export type HostStatus =
  'assigned' | 'checked_in' | 'no_check_in' | 'not_run' | 'substitute_pending' | 'covered';

/** Exactly these keys, and the three after `status` only where the rules allow (Legal L19-9). */
export interface HostAssignee {
  readonly personId: string;
  readonly displayName: string;
  readonly status: HostStatus;
  readonly at?: string;
  readonly afterStart?: true;
  readonly checkinPath?: string;
  readonly confirmedAt?: string;
}

export interface RowScope {
  readonly ctx: Ctx;
  readonly ref: EventRef;
  readonly eventPath: string;
  readonly win: WindowDoc;
  readonly event: EventInfo;
  readonly now: number;
}

interface Held {
  readonly personId: string;
  readonly slotState: string;
  readonly covered: boolean;
}

/** Who holds each slot, in slot order. Hosts never read these documents directly (T-56). */
async function holders(scope: TxScope, r: RowScope): Promise<Held[]> {
  const out: Held[] = [];
  for (const row of await scope.tx.list<unknown>(`${r.eventPath}/slots`)) {
    const slot = asRecord(row.data);
    if (slot === undefined || ['open', 'closed', 'cancelled'].includes(String(slot['state'])))
      continue;
    const base = `${r.eventPath}/slots/${row.id}`;
    const who = asRecord(await scope.tx.get<unknown>(`${base}/private/assignment`))?.['assigneeId'];
    if (isId(who)) out.push({ personId: who, slotState: String(slot['state']), covered: false });
    const sub = asRecord(
      await scope.tx.get<unknown>(
        substitutionPathOf(r.ref, substitutionIdOf(r.ref.eventId, row.id)),
      ),
    );
    const gone = sub?.['absentPersonId'];
    if (sub?.['status'] === 'approved' && isId(gone) && gone !== who)
      out.push({ personId: gone, slotState: 'covered', covered: true });
  }
  return out;
}

/** The status the host sees. Between the window end and the close-out job it follows the rule the close-out will apply (L19-4). */
// @rule R-API-058
function statusOf(doc: CheckinDoc | undefined, h: Held, r: RowScope): HostStatus {
  const s = doc?.status;
  if (s === 'present') return 'checked_in';
  if (s === 'no_check_in' || s === 'not_run' || s === 'substitute_pending') return s;
  if (h.covered || s === 'substituted') return 'covered';
  if (h.slotState === 'checked_in' || h.slotState === 'completed') return 'checked_in';
  if (stateOf(r.win, r.now) === 'closed' || stateOf(r.win, r.now) === 'not_run')
    return checkInRan(r.win) ? 'no_check_in' : 'not_run';
  return 'assigned';
}

function undoable(doc: CheckinDoc, r: RowScope): { checkinPath: string; confirmedAt: string } | {} {
  const c = doc.confirmation;
  const live = c !== undefined && Date.parse(c.at) + UNDO_WINDOW_MS + UNDO_GRACE_MS > r.now;
  if (!live || doc.confirmedBy !== r.ctx.pid || doc.status !== 'present') return {};
  return { checkinPath: checkinPathOf(r.ref, doc.personId), confirmedAt: c.at };
}

function rowOf(doc: CheckinDoc | undefined, h: Held, name: string, r: RowScope): HostAssignee {
  const status = statusOf(doc, h, r);
  const checked = status === 'checked_in' && doc?.at != null ? { at: doc.at } : {};
  const late = status === 'checked_in' && doc?.method === 'code' && doc.late === true;
  return {
    personId: h.personId,
    displayName: name,
    status,
    ...checked,
    ...(late ? { afterStart: true as const } : {}),
    ...(doc === undefined || h.covered ? {} : undoable(doc, r)),
  };
}

/** The people of the exam with names, status and the caller's own undo fields. */
export async function buildAssignees(scope: TxScope, r: RowScope): Promise<HostAssignee[]> {
  const held = await holders(scope, r);
  const people = [];
  const docs = new Map<string, CheckinDoc | undefined>();
  for (const h of held) {
    const raw = await scope.tx.get<unknown>(checkinPathOf(r.ref, h.personId));
    const doc = raw === undefined ? undefined : parseCheckin(raw);
    if (doc !== undefined && doc.personId !== h.personId) throw recordInvalid('check-in');
    docs.set(h.personId, doc);
    const p = asRecord(await scope.tx.get<unknown>(`orgs/${r.ref.orgId}/people/${h.personId}`));
    people.push({ personId: h.personId, displayName: p?.['displayName'], removed: p?.['removed'] });
  }
  const names = displayNames(people);
  return held
    .map((h) => rowOf(docs.get(h.personId), h, names.get(h.personId) ?? 'ISA', r))
    .sort((a, b) => a.personId.localeCompare(b.personId));
}
