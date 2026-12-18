import { useEffect, useState } from 'react';
import type { HostEvent } from '../../api/types';
import { Sheet } from '../../app/Sheet';
import { useApp } from '../../app/ctx';
import { useOnline } from '../../app/online';
import { fmt, S } from '../../copy';
import { Button } from '../../ds';
import { CheckInCard } from './CheckInCard';
import { HostExamCard } from './HostExamCard';
import { Failure, Loading, OfflineLine } from './StateViews';
import { useNow, usePolled } from './host-hooks';
import { eventIdOf } from './host-text';
import { groupEvents, isPinned, phaseOf, POLL_MS } from './window-model';

const DAY = 86_400_000;
/** Exams whose pop-up was shown. In memory, so it is once per exam per open app (PC-03). */
const popped = new Set<string>();

function dayKey(ms: number, tz: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date(ms));
}

/** Check-in is open for an exam: shown once, with a way straight to it. */
function OpenPopup({ ev, onClose }: { readonly ev: HostEvent; readonly onClose: () => void }) {
  const text = fmt(S.host.checkin.openPopup, {
    course: ev.courseCode,
    exam: ev.title.split(',')[0] ?? ev.title,
  });
  return (
    <Sheet title={text} onClose={onClose}>
      <a
        className="sc-btn sc-btn--primary"
        href={`#/host/checkin/${eventIdOf(ev.eventPath)}`}
        onClick={onClose}
      >
        {S.host.checkin.popupOpen}
      </a>
      <Button variant="secondary" block onClick={onClose}>
        {S.host.checkin.popupClose}
      </Button>
    </Sheet>
  );
}

/** The pop-up for the first open window not yet announced on this device. */
function usePopup(events: readonly HostEvent[], now: number) {
  const [shown, setShown] = useState<HostEvent | undefined>(undefined);
  useEffect(() => {
    if (shown !== undefined) return;
    const next = events.find((e) => phaseOf(e, now) === 'open' && !popped.has(e.eventPath));
    if (next === undefined) return;
    popped.add(next.eventPath);
    setShown(next);
  }, [events, now, shown]);
  return { shown, close: () => setShown(undefined) };
}

function DayList(props: {
  readonly title: string;
  readonly events: readonly HostEvent[];
  readonly tz: string;
}) {
  if (props.events.length === 0) return null;
  return (
    <section className="app-stack" aria-label={props.title}>
      <h2 className="sc-heading">{props.title}</h2>
      {props.events.map((e) => (
        <HostExamCard key={e.eventPath} ev={e} tz={props.tz} />
      ))}
    </section>
  );
}

const range = (at: number) => ({
  from: new Date(at - 2 * DAY).toISOString(),
  to: new Date(at + 9 * DAY).toISOString(),
});

/**
 * Home (S1): the pinned check-in card first, then Today and Next 7 days. It re-checks every 15 s
 * and when the page returns, so the card pins itself at start − 15 min (R-UX-060).
 */
// @rule R-UX-060
export function HostHome() {
  const { api, session, now: clock } = useApp();
  const tz = session.timeZone;
  const now = useNow(1000);
  const online = useOnline();
  const list = usePolled(() => api.listHosted(range(clock())), POLL_MS);
  const events = list.data?.events ?? [];
  const popup = usePopup(events, now);
  if (list.data === undefined && list.error === undefined) return <Loading />;
  if (list.data === undefined && list.error !== undefined)
    return <Failure error={list.error} onRetry={list.reload} />;
  const pinned = events.filter((e) => isPinned(e, now));
  const groups = groupEvents(events, now, (a, b) => dayKey(a, tz) === dayKey(b, tz));
  const rest = (xs: readonly HostEvent[]) => xs.filter((e) => !pinned.includes(e));
  const empty = pinned.length === 0 && rest(groups.today).length + rest(groups.next7).length === 0;
  return (
    <>
      {online ? null : <OfflineLine />}
      {list.error === undefined ? null : <Failure error={list.error} onRetry={list.reload} />}
      {pinned.map((e) => (
        <CheckInCard key={e.eventPath} ev={e} onChanged={list.reload} />
      ))}
      <DayList title={S.host.home.today} events={rest(groups.today)} tz={tz} />
      <DayList title={S.host.home.next7} events={rest(groups.next7)} tz={tz} />
      {empty ? <p className="app-text">{S.host.home.empty}</p> : null}
      {popup.shown === undefined ? null : <OpenPopup ev={popup.shown} onClose={popup.close} />}
    </>
  );
}
