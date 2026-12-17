import { Notice } from '../app/Notice';
import { useApp } from '../app/ctx';
import { useLoad } from '../app/hooks';
import { fmt, S } from '../copy';
import { formatDate, formatHours } from '../time';
import { hoursNotice, totalMinutes } from './hours-model';

/** This week's hours credit. It is labelled as credit, never as a timesheet. */
export function Hours() {
  const { api, session } = useApp();
  const list = useLoad(api.hours);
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
      <p className="app-muted">
        {fmt(S.hours.weekOf, { date: formatDate(h.weekStart, session.timeZone) })}
      </p>
      <dl className="app-stack">
        <Row term={S.hours.grading} value={formatHours(h.allocatedMinutes)} />
        <Row term={S.hours.proctoring} value={formatHours(h.proctoringMinutes)} />
        <Row term={S.hours.total} value={formatHours(totalMinutes(h))} />
        <Row
          term={fmt(S.hours.remaining, { limit: formatHours(h.limitMinutes) })}
          value={formatHours(remaining)}
        />
      </dl>
      {notice === null ? null : <Notice kind="error">{notice}</Notice>}
      <p className="app-muted">{S.hours.note}</p>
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
