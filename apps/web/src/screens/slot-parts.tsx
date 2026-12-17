import { shownOutcomes } from './outcomes';
import type { MySlot, RequestOutcome } from '../api/types';
import { IconLabel } from '../app/IconLabel';
import { Notice } from '../app/Notice';
import { fmt, S } from '../copy';
import { formatDateTime, formatHours, formatRange } from '../time';

/** What the card says about the state of a slot, as sentences (never colour alone). */
const CHANGED_WHAT = {
  time: S.slots.changedTime,
  room: S.slots.changedRoom,
  both: S.slots.changedBoth,
} as const;

/** "Changed": says what changed, the new details and where to read the notice. */
// @rule R-UX-050
export function ChangeNote({ slot, tz }: { readonly slot: MySlot; readonly tz: string }) {
  const change = slot.change;
  if (change === undefined) return null;
  return (
    <div className="app-stack">
      <p className="app-text">
        <strong>{S.slots.changed}</strong>{' '}
        {fmt(S.slots.changedBody, {
          what: CHANGED_WHAT[change.what],
          when: formatRange(slot.startsAt, slot.endsAt, tz),
          place: `${slot.location.building} · ${slot.location.room}`,
        })}
      </p>
      <a
        className="app-link"
        href={change.noticeUrl}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={fmt(S.slots.changeLinkLabel, { title: slot.title })}
      >
        <IconLabel icon="external">{S.slots.changeLink}</IconLabel>
      </a>
    </div>
  );
}

export function SlotNote({ slot, tz }: { readonly slot: MySlot; readonly tz: string }) {
  const at = (iso: string) => formatDateTime(iso, tz);
  if (slot.state === 'held' && slot.holdUntil !== undefined) {
    return <p className="app-muted">{fmt(S.slots.held, { time: at(slot.holdUntil) })}</p>;
  }
  if (slot.state === 'no_checkin' && slot.noCheckin !== undefined) {
    return (
      <p className="app-text">
        {fmt(S.slots.noCheckinBody, {
          title: slot.title,
          when: formatRange(slot.startsAt, slot.endsAt, tz),
          confirmBy: at(slot.noCheckin.confirmBy),
          contestBy: at(slot.noCheckin.contestBy),
        })}
      </p>
    );
  }
  if (slot.state === 'moved' && slot.move !== undefined) {
    return <MoveNote slot={slot} limit={slot.move.numbers.limitMinutes} tz={tz} />;
  }
  const request = slot.request;
  if (request === undefined) return null;
  const text = request.approvable ? S.slots.requested : S.slots.notApprovable;
  return <p className="app-muted">{fmt(text, { time: at(request.expiresAt) })}</p>;
}

function MoveNote(props: { readonly slot: MySlot; readonly limit: number; readonly tz: string }) {
  const decideBy = props.slot.move?.decideBy ?? props.slot.startsAt;
  return (
    <>
      <p className="app-text">
        <strong>
          {fmt(S.overcap.moveTitle, { title: props.slot.title, limit: formatHours(props.limit) })}
        </strong>
      </p>
      <p className="app-text">
        {fmt(S.overcap.moveBody, { time: formatDateTime(decideBy, props.tz) })}
      </p>
    </>
  );
}

/** How earlier over-20 requests ended, in the review's exact sentences. */
export function Outcomes({ items }: { readonly items: readonly RequestOutcome[] }) {
  return (
    <>
      {shownOutcomes(items).map((o) => (
        <Notice key={o.id} kind={o.kind === 'approved' ? 'ok' : 'info'}>
          {fmt(S.overcap[o.kind], { title: o.title, max: formatHours(o.maxMinutes ?? 0) })}
        </Notice>
      ))}
    </>
  );
}
