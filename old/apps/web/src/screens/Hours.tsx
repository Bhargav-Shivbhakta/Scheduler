import { useState } from 'react';
import type { UnitHours, WeekChoice } from '../api/types';
import { Notice } from '../app/Notice';
import { useApp } from '../app/ctx';
import { useLoad } from '../app/hooks';
import { fmt, S } from '../copy';
import { Button } from '../ds';
import { formatDate, formatHours } from '../time';
import { PunchNotes } from './PunchNotes';
import { hoursNotice, totalMinutes } from './hours-model';

/** This week's hours credit. It is labelled as credit, never as a timesheet. */
export function Hours() {
  const { api, session } = useApp();
  const [week, setWeek] = useState<string | undefined>(undefined);
  const list = useLoad(() => api.hours(week), week ?? '');
  const h = list.data;
  if (h === undefined && list.error === undefined)
    return <p className="app-text">{S.app.loading}</p>;
  if (h === undefined) return <Notice kind="error">{list.error?.message ?? ''}</Notice>;
  const notice = hoursNotice(h);
  const remaining = Math.max(0, h.limitMinutes - totalMinutes(h));
  return (
    <section className="sc-card" aria-labelledby="hours-h">
      <h2 className="sc-heading" id="hours-h">
        {S.hours.label}
      </h2>
      <WeekSwitcher weeks={h.weeks} selected={h.weekKey} onPick={setWeek} />
      <p className="app-muted">
        {fmt(S.hours.weekOf, { date: formatDate(h.weekStart, session.timeZone) })}
      </p>
      <dl className="app-stack">
        <Row term={S.hours.grading} value={formatHours(h.allocatedMinutes)} />
        <Row term={S.hours.proctoring} value={formatHours(h.proctoringMinutes)} />
        <Row
          term={h.units.length > 1 ? S.hours.totalAll : S.hours.total}
          value={formatHours(totalMinutes(h))}
        />
        <Row
          term={fmt(S.hours.remaining, { limit: formatHours(h.limitMinutes) })}
          value={formatHours(remaining)}
        />
      </dl>
      {h.units.length > 1 ? <UnitBreakdown units={h.units} /> : null}
      <PunchNotes weekStart={h.weekStart} weekEnd={h.weekEnd} tz={session.timeZone} />
      {notice === null ? null : <Notice kind="error">{notice}</Notice>}
      <p className="app-muted">{S.hours.note}</p>
    </section>
  );
}

// @rule R-UX-042
function UnitBreakdown({ units }: { readonly units: readonly UnitHours[] }) {
  return (
    <section className="app-stack" aria-labelledby="hours-units-h">
      <h3 className="sc-heading" id="hours-units-h">
        {S.hours.byUnit}
      </h3>
      <ul className="app-stack app-plain">
        {units.map((u) => (
          <li key={u.unit.id} className="app-text">
            {fmt(S.hours.unitLine, {
              unit: u.unit.name,
              grading: formatHours(u.allocatedMinutes),
              proctoring: formatHours(u.proctoringMinutes),
            })}
          </li>
        ))}
      </ul>
      <p className="app-muted">{S.hours.unitsNote}</p>
    </section>
  );
}

function Row({ term, value }: { readonly term: string; readonly value: string }) {
  return (
    <div className="app-row">
      <dt className="app-muted">{term}</dt>
      <dd className="app-text app-dd">
        <strong>{value}</strong>
      </dd>
    </div>
  );
}

/** Last week, this week and the next two (P-53); each is a button and says which is chosen. */
// @rule R-UX-059
function WeekSwitcher({
  weeks,
  selected,
  onPick,
}: {
  readonly weeks: readonly WeekChoice[];
  readonly selected: string;
  readonly onPick: (weekKey: string) => void;
}) {
  return (
    <div role="group" aria-label={S.hours.chooseWeek} className="app-row">
      {weeks.map((w, i) => (
        <Button
          key={w.weekKey}
          variant={w.weekKey === selected ? 'primary' : 'secondary'}
          aria-pressed={w.weekKey === selected}
          onClick={() => onPick(w.weekKey)}
        >
          {S.hours.weeks[i] ?? w.weekKey}
        </Button>
      ))}
    </div>
  );
}
