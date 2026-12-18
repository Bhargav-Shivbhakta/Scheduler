import { useState } from 'react';
import type { AdminContracts } from '../../api/types';
import { partsOfWeek, recentMondays, todayIn, weekKeyOf } from '../../api/week';
import { Notice } from '../../app/Notice';
import { useApp } from '../../app/ctx';
import { useLoad } from '../../app/hooks';
import { fmt, S } from '../../copy';
import { Button } from '../../ds';
import { calendarDate } from './admin-model';
import { CsvSheet } from './CsvSheet';
import { LoadState, Pager, useAdmin, useUnit } from './parts';
import { PersonTable } from './SummaryTable';
import { pageCount, pageOf, partLabel } from './summary-model';

const monthName = (key: string): string =>
  new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'long', year: 'numeric' }).format(
    new Date(`${key}-01T00:00:00Z`),
  );

function Pickers(props: {
  readonly weeks: readonly string[];
  readonly week: string;
  readonly part: number;
  readonly onWeek: (monday: string) => void;
  readonly onPart: (n: number) => void;
}) {
  const parts = partsOfWeek(props.week);
  return (
    <div className="app-row">
      <label className="app-field">
        <span>{S.admin.summary.week}</span>
        <select value={props.week} onChange={(e) => props.onWeek(e.target.value)}>
          {props.weeks.map((w) => (
            <option key={w} value={w}>{`${weekKeyOf(w)}: ${calendarDate(w)}`}</option>
          ))}
        </select>
      </label>
      {parts.length < 2 ? null : (
        <label className="app-field">
          <span>{S.admin.summary.part}</span>
          <select value={props.part} onChange={(e) => props.onPart(Number(e.target.value))}>
            {parts.map((p, i) => (
              <option key={p.monthKey} value={i}>
                {partLabel(p.startDate, p.endDate)}
              </option>
            ))}
          </select>
        </label>
      )}
    </div>
  );
}

type Week = AdminContracts['reports.weeklySummary']['out'];

function emptyText(d: Week, unit: string): string | null {
  if (d.people.length > 0) return null;
  return fmt(S.admin.summary.empty, {
    unit,
    start: calendarDate(d.startDate),
    end: calendarDate(d.endDate),
  });
}

function Body(props: {
  readonly d: Week;
  readonly unit: string;
  readonly own: boolean;
  readonly trial: boolean;
  readonly onCsv: () => void;
}) {
  const { d } = props;
  const [page, setPage] = useState(0);
  return (
    <>
      <p className="app-text">{d.notice}</p>
      {d.banner === null ? null : <Notice kind="info">{d.banner}</Notice>}
      <p className="app-muted">{d.generatedLabel}</p>
      <p className="app-muted">{S.admin.summary.sorted}</p>
      {props.trial ? (
        <p className="app-text">{S.admin.csv.trialOff}</p>
      ) : (
        <Button variant="secondary" onClick={props.onCsv}>
          {S.admin.summary.csv}
        </Button>
      )}
      {pageOf(d.people, page).map((p) => (
        <PersonTable
          key={p.personId}
          person={p}
          unit={props.unit}
          month={monthName(d.monthKey)}
          own={props.own}
        />
      ))}
      <Pager page={page} next={page + 1 < pageCount(d.people) ? page + 1 : null} onPage={setPage} />
    </>
  );
}

function useWeek(unitPath: string) {
  const { api, now } = useApp();
  const { zone } = useAdmin();
  const weeks = recentMondays(todayIn(now(), zone), 8);
  const [week, setWeek] = useState(weeks[0] ?? '');
  const [part, setPart] = useState(0);
  const parts = partsOfWeek(week);
  const chosen = parts[Math.min(part, parts.length - 1)] ?? parts[0];
  const input = { unitPath, weekKey: chosen?.weekKey ?? '', monthKey: chosen?.monthKey ?? '' };
  const key = `${unitPath}:${input.weekKey}:${input.monthKey}`;
  const load = useLoad(() => api.call('reports.weeklySummary', input), key);
  const pick = (w: string) => {
    setWeek(w);
    setPart(0);
  };
  return { weeks, week, part, setPart, pick, input, key, load };
}

/** A3: one department, one week part at a time. Never stored: it is read again each time (R13-9). */
export function Summary() {
  const { trial, units } = useAdmin();
  const { unit, unitPath, picker } = useUnit();
  const w = useWeek(unitPath);
  const [csv, setCsv] = useState(false);
  const own = units.some((u) => u.id === w.load.data?.unitId);
  return (
    <div className="app-stack">
      {picker}
      <Pickers weeks={w.weeks} week={w.week} part={w.part} onWeek={w.pick} onPart={w.setPart} />
      <LoadState load={w.load} empty={(d) => emptyText(d, unit?.name ?? '')}>
        {(d) => (
          <Body
            key={w.key}
            d={d}
            unit={unit?.name ?? ''}
            own={own}
            trial={trial}
            onCsv={() => setCsv(true)}
          />
        )}
      </LoadState>
      {csv ? <CsvSheet input={w.input} onClose={() => setCsv(false)} /> : null}
    </div>
  );
}
