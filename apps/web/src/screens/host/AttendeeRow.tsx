import type { Assignee } from '../../api/types';
import { IconLabel } from '../../app/IconLabel';
import { fmt, S } from '../../copy';
import { Button } from '../../ds';
import { formatTime } from '../../time';
import { markable } from './window-model';
import { YourTime } from './YourTime';

interface Props {
  readonly a: Assignee;
  readonly tz: string;
  /** Mark present is offered only while this is true (window open, or closed but still allowed). */
  readonly canMark: boolean;
  readonly offline: boolean;
  readonly examTitle: string;
  readonly onMark: (a: Assignee) => void;
}

/**
 * One ISA on an exam: name, status as text plus an icon, the time of check-in, and the factual
 * "after the exam started" line for a check-in by the ISA's own code (P-55, R-UX-068). The line
 * is neutral: no warning icon, colour or word, and nothing counts or sorts by it.
 */
// @rule R-UX-068
export function AttendeeRow({ a, tz, canMark, offline, examTitle, onMark }: Props) {
  const here = a.status === 'checked_in';
  return (
    <li className="app-host-row" id={`row-${a.personId}`} tabIndex={-1}>
      <div className="app-host-row__name">
        <strong>{a.displayName}</strong>
        <IconLabel icon={here ? 'check' : 'info'}>{S.host.status[a.status]}</IconLabel>
        {here && a.at !== undefined ? (
          <span className="app-muted">
            {a.afterStart === true
              ? fmt(S.host.checkin.afterStart, { time: formatTime(a.at, tz) })
              : fmt(S.host.checkin.checkedAt, { time: formatTime(a.at, tz) })}
            <YourTime iso={a.at} tz={tz} inline />
          </span>
        ) : null}
      </div>
      {canMark && markable(a) ? (
        <Button
          variant="secondary"
          disabled={offline}
          aria-label={`${S.host.checkin.markPresent}: ${a.displayName}, ${examTitle}`}
          onClick={() => onMark(a)}
        >
          {S.host.checkin.markPresent}
        </Button>
      ) : null}
    </li>
  );
}
