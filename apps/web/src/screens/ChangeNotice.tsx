import { Notice } from '../app/Notice';
import { useApp } from '../app/ctx';
import { useLoad } from '../app/hooks';
import type { ChangeNotice as ChangeData } from '../api/types-hours';
import { fmt, S } from '../copy';
import { formatRange } from '../time';

function NoticeBody({ n, tz }: { readonly n: ChangeData; readonly tz: string }) {
  const words = {
    course: n.courseCode,
    exam: n.title,
    was: formatRange(n.was.startsAt, n.was.endsAt, tz),
    wasRoom: n.was.room,
    now: formatRange(n.now.startsAt, n.now.endsAt, tz),
    nowRoom: n.now.room,
  };
  return (
    <section className="app-stack" aria-labelledby="notice-h">
      <h2 className="sc-heading" id="notice-h">
        {S.notice.title}
      </h2>
      <p className="app-text">{fmt(S.notice.body, words)}</p>
      {n.released ? <p className="app-text">{S.notice.released}</p> : null}
      <a className="app-link" href="#/slots">
        {S.notice.back}
      </a>
    </section>
  );
}

/**
 * The page a change notice links to (C7, R-UX-055). Its address is `#/notices/{unit}/{event}`: no
 * token and no person in it. The server shows it only to a host of the exam, a worker with a spot
 * on it, or a worker the change released; everyone else, and an unknown exam, sees the same line.
 */
// @rule R-UX-055
export function ChangeNotice(props: { readonly unitId: string; readonly eventId: string }) {
  const { api, session } = useApp();
  const { unitId, eventId } = props;
  const notice = useLoad(
    () => api.changeNotice(`units/${unitId}/events/${eventId}`),
    `${unitId}/${eventId}`,
  );
  if (notice.loading) return <p className="app-text">{S.app.loading}</p>;
  if (notice.error !== undefined)
    return notice.error.code === 'NOT_AUTHORIZED' ? (
      <p className="app-text">{S.notice.refused}</p>
    ) : (
      <Notice kind="error">{notice.error.message}</Notice>
    );
  return notice.data === undefined ? null : <NoticeBody n={notice.data} tz={session.timeZone} />;
}
