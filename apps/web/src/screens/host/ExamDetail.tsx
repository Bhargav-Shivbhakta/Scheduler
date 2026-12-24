import type { Assignee, HostEvent } from '../../api/types';
import { useApp } from '../../app/ctx';
import { fmt, S } from '../../copy';
import { AttendeeRow } from './AttendeeRow';
import { Denied, Failure, Loading } from './StateViews';
import { HostExamCard } from './HostExamCard';
import { useHostEvent } from './use-host-event';
import { usePolled, type Polled } from './host-hooks';
import { POLL_MS } from './window-model';

function People(props: {
  readonly view: Polled<{ assignees: readonly Assignee[] }>;
  readonly ev: HostEvent;
  readonly tz: string;
}) {
  const { view, ev, tz } = props;
  const people = view.data?.assignees ?? [];
  return (
    <>
      {view.data === undefined && view.error === undefined ? <Loading /> : null}
      {view.error !== undefined && view.data === undefined ? (
        <Failure error={view.error} onRetry={view.reload} />
      ) : null}
      {view.data !== undefined && people.length === 0 ? (
        <p className="app-text">{S.host.detail.empty}</p>
      ) : null}
      <ul className="app-plain" aria-label={fmt(S.host.checkin.isaList, { exam: ev.title })}>
        {people.map((a) => (
          <AttendeeRow
            key={a.personId}
            a={a}
            tz={tz}
            canMark={false}
            offline={false}
            examTitle={ev.title}
            onMark={() => undefined}
          />
        ))}
      </ul>
    </>
  );
}

/**
 * Exam detail (S9): this exam's assigned ISAs with their check-in status and time. A read view
 * of the audited host view; it shows lateness for this exam only and nothing across exams
 * (R-UX-068).
 */
export function ExamDetail({ eventId }: { readonly eventId: string }) {
  const { api, session } = useApp();
  const found = useHostEvent(eventId, 60_000);
  const ev = found.data;
  const view = usePolled(
    () => (ev === undefined ? Promise.reject(new Error('wait')) : api.hostView(ev.eventPath)),
    POLL_MS,
    ev?.eventPath ?? '',
  );
  if (found.error?.code === 'NOT_AUTHORIZED') return <Denied />;
  if (ev === undefined)
    return found.error === undefined ? (
      <Loading />
    ) : (
      <Failure error={found.error} onRetry={found.reload} />
    );
  return (
    <>
      <HostExamCard ev={ev} tz={session.timeZone} />
      <h2 className="sc-heading">{S.host.detail.list}</h2>
      <People view={view} ev={ev} tz={session.timeZone} />
      <a className="app-link" href="#/host/exams">
        {S.host.detail.back}
      </a>
    </>
  );
}
