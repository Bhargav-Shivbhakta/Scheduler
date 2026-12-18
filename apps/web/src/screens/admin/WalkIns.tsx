import { useState } from 'react';
import type { WalkInDeclineReason, WalkInRow } from '../../api/types';
import type { ApiError } from '../../api/errors';
import { Notice } from '../../app/Notice';
import { useApp } from '../../app/ctx';
import { useAction, useLoad } from '../../app/hooks';
import { useOnline } from '../../app/online';
import { fmt, S } from '../../copy';
import { adminMessage } from './admin-errors';
import { dueText } from './admin-model';
import { LoadState, Pager, useAdmin } from './parts';
import { Approve, Decline, type Pick } from './WalkInChoices';

type Send = (decision: 'approve' | 'decline') => void;

function useSend(
  row: WalkInRow,
  done: (decision: 'approve' | 'decline') => void,
  pick: Pick | '',
  reason: WalkInDeclineReason | '',
) {
  const { api } = useApp();
  const act = useAction();
  const send: Send = (decision) =>
    void act.run(async () => {
      const reasonCode = decision === 'approve' ? 'approve_covered' : reason;
      if (reasonCode === '') return;
      try {
        await api.call('attendance.decideSubstitution', {
          subPath: row.subPath,
          decision,
          originalAbsent: decision === 'approve' && pick === 'mark',
          reasonCode,
        });
        done(decision);
      } catch (e) {
        done('decline');
        throw e;
      }
    });
  return { act, send };
}

/** The ISA has not answered the course question yet: shown as a wait, not a failure, with no retry (T2-016). */
const WAITING = 'ENROLMENT_CONFIRMATION_REQUIRED';

function Status({ row, error }: { readonly row: WalkInRow; readonly error: ApiError | undefined }) {
  const { zone } = useAdmin();
  return (
    <>
      {row.notEligible ? <p className="app-text">{S.admin.walkin.notEligible}</p> : null}
      {row.state === 'declined' ? (
        <>
          <p className="app-text">
            <strong>{S.admin.walkin.workedNotApproved}</strong>
          </p>
          <p className="app-text">
            {fmt(S.admin.walkin.declinedNote, { walkIn: row.walkInName, product: S.app.name })}
          </p>
        </>
      ) : null}
      {error === undefined ? null : (
        <Notice kind={error.code === WAITING ? 'info' : 'error'}>
          {adminMessage(error, 'default', { tz: zone, decideBy: row.dueAt })}
        </Notice>
      )}
    </>
  );
}

function Head({ row, names }: { readonly row: WalkInRow; readonly names: Record<string, string> }) {
  const { now } = useApp();
  const { zone } = useAdmin();
  return (
    <>
      <p className="app-text">{fmt(S.admin.walkin.body, names)}</p>
      <p className="app-muted">{S.admin.walkin.recordedBy}</p>
      <p className="app-text">{dueText(row.dueAt, now(), zone)}</p>
    </>
  );
}

function Row(props: {
  readonly row: WalkInRow;
  readonly onDone: (row: WalkInRow, decision: 'approve' | 'decline') => void;
}) {
  const { row } = props;
  const online = useOnline();
  const [outcome, setOutcome] = useState<Pick | ''>('');
  const [reason, setReason] = useState<WalkInDeclineReason | ''>('');
  const { act, send } = useSend(row, (d) => props.onDone(row, d), outcome, reason);
  const names = { absent: row.absentName, walkIn: row.walkInName, exam: row.examTitle };
  const declined = row.state === 'declined';
  const off = act.busy || !online;
  const waiting = act.error?.code === WAITING;
  return (
    <li className="app-card app-stack">
      <Head row={row} names={names} />
      <Status row={row} error={act.error} />
      {declined || row.notEligible ? null : (
        <Approve
          row={row}
          names={names}
          outcome={outcome}
          onOutcome={setOutcome}
          off={off || waiting}
          busy={act.busy}
          onSend={() => send('approve')}
        />
      )}
      {declined ? null : (
        <Decline
          path={row.subPath}
          reason={reason}
          onReason={setReason}
          off={off}
          onSend={() => send('decline')}
        />
      )}
    </li>
  );
}

/** A6: walk-ins waiting for the department's decision. Nothing is decided automatically (P-59, P-66). */
export function WalkIns({ unitPath }: { readonly unitPath: string }) {
  const { api } = useApp();
  const [page, setPage] = useState(0);
  const load = useLoad(() => api.call('walkIns.list', { unitPath, page }), `${unitPath}:${page}`);
  const [approved, setApproved] = useState<string | undefined>(undefined);
  const done = (row: WalkInRow, decision: 'approve' | 'decline') => {
    setApproved(decision === 'approve' ? row.walkInName : undefined);
    load.reload();
  };
  return (
    <section className="app-stack" aria-labelledby="wi-h">
      <h2 className="sc-heading" id="wi-h">
        {S.admin.walkin.section}
      </h2>
      {approved === undefined ? null : (
        <Notice kind="ok">
          {fmt(S.admin.walkin.approved, { walkIn: approved, product: S.app.name })}
        </Notice>
      )}
      <LoadState load={load} empty={(d) => (d.rows.length === 0 ? S.admin.walkin.empty : null)}>
        {(d) => (
          <>
            <ul className="app-stack app-plain">
              {d.rows.map((r) => (
                <Row key={r.subPath} row={r} onDone={done} />
              ))}
            </ul>
            <Pager page={page} next={d.nextPage} onPage={setPage} />
          </>
        )}
      </LoadState>
    </section>
  );
}
