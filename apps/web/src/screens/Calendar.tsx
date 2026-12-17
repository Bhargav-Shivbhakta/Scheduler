import { Notice } from '../app/Notice';
import { S } from '../copy';
import { Button } from '../ds';
import { useCalendar } from './calendar-actions';

export function Calendar() {
  const c = useCalendar();
  if (c.list.data === undefined && c.list.error === undefined) {
    return <p className="app-text">{S.app.loading}</p>;
  }
  return (
    <>
      <p className="app-muted">{S.calendar.intro}</p>
      {c.action.error === undefined ? null : <Notice kind="error">{c.action.error.message}</Notice>}
      {c.note === undefined ? null : <Notice kind="ok">{c.note}</Notice>}
      <p className="app-text">{c.active ? S.calendar.active : S.calendar.none}</p>
      {c.url === undefined ? null : (
        <section className="app-stack" aria-labelledby="cal-url">
          <h2 className="sc-heading" id="cal-url">
            {S.calendar.urlLabel}
          </h2>
          <p className="app-url">{c.url}</p>
          <p className="app-muted">{S.calendar.urlNote}</p>
          <Button variant="secondary" block onClick={() => void c.copy()}>
            {S.calendar.copy}
          </Button>
        </section>
      )}
      <Button block disabled={c.action.busy} onClick={() => void c.create()}>
        {c.active ? S.calendar.rotate : S.calendar.create}
      </Button>
      {c.active ? (
        <Button
          variant="destructive"
          block
          disabled={c.action.busy}
          onClick={() => void c.revoke()}
        >
          {S.calendar.revoke}
        </Button>
      ) : null}
    </>
  );
}
