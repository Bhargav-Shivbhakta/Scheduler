import { useEffect, useMemo } from 'react';
import type { MySlot } from '../api/types';
import { useApp } from '../app/ctx';
import { IconLabel } from '../app/IconLabel';
import { fmt, S } from '../copy';
import { Sheet } from '../app/Sheet';
import { Button } from '../ds';
import { eventOf, type CalendarEvent, googleUrl, icsText, outlookUrl } from './calendar-links';

/** A blob address for the event's .ics file, released when the sheet closes. */
function useIcs(event: CalendarEvent, now: number): string {
  const ics = useMemo(() => {
    const body = icsText(event, new Date(now).toISOString());
    return URL.createObjectURL(new Blob([body], { type: 'text/calendar;charset=utf-8' }));
  }, [event.title, event.startsAt, event.endsAt, event.location]);
  useEffect(() => () => URL.revokeObjectURL(ics), [ics]);
  return ics;
}

function Option(props: {
  readonly href: string;
  readonly icon: 'calendar' | 'records';
  readonly label: string;
  readonly external?: boolean;
  readonly download?: string;
}) {
  return (
    <li>
      <a
        className="app-link"
        href={props.href}
        {...(props.external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
        {...(props.download === undefined ? {} : { download: props.download })}
      >
        <IconLabel icon={props.icon}>{props.label}</IconLabel>
      </a>
    </li>
  );
}

/** A sheet with the four ways to put one claimed slot in a calendar (P-46). */
export function AddToCalendar(props: { readonly slot: MySlot; readonly onClose: () => void }) {
  const { session, now } = useApp();
  const event = eventOf(props.slot, session.timeZone);
  const ics = useIcs(event, now());
  const title = fmt(S.calendar.addTitle, { title: props.slot.title });
  return (
    <Sheet title={title} onClose={props.onClose}>
      <ul className="app-stack app-plain">
        <Option href={googleUrl(event)} icon="calendar" label={S.calendar.google} external />
        <Option href={ics} icon="calendar" label={S.calendar.apple} />
        <Option href={outlookUrl(event)} icon="calendar" label={S.calendar.outlook} external />
        <Option
          href={outlookUrl(event, 'live')}
          icon="calendar"
          label={S.calendar.outlookCom}
          external
        />
        <Option href={ics} icon="records" label={S.calendar.ics} download="exam.ics" />
      </ul>
      <p className="app-muted">{S.calendar.oneTime}</p>
      <Button variant="secondary" block onClick={props.onClose}>
        {S.calendar.close}
      </Button>
    </Sheet>
  );
}
