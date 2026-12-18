import { useState } from 'react';
import type { AbsentOutcome, WalkInDeclineReason, WalkInRow } from '../../api/types';
import { WALKIN_DECLINE_REASONS } from '../../api/types';
import type { ApiError } from '../../api/errors';
import { Notice } from '../../app/Notice';
import { useApp } from '../../app/ctx';
import { useAction, useLoad } from '../../app/hooks';
import { useOnline } from '../../app/online';
import { fmt, S } from '../../copy';
import { Button } from '../../ds';
import { Choice } from '../Choice';
import { adminMessage } from './admin-errors';
import { dueText } from './admin-model';
import { LoadState, Pager, useAdmin } from './parts';

/** The two choices for the absent ISA; neither is preselected, and Approve waits for one (L3-7). */
function outcomeOptions(): readonly (readonly [AbsentOutcome, string])[] {
  return [
    ['record_missing', S.admin.walkin.recordAs],
    ['leave', S.admin.walkin.leave],
  ];
}

type Send = (decision: 'approve' | 'decline') => void;

function useSend(
  row: WalkInRow,
  reload: () => void,
  outcome: AbsentOutcome | '',
  reason: WalkInDeclineReason | '',
) {
  const { api } = useApp();
  const act = useAction();
  const send: Send = (decision) =>
    void act.run(async () => {
      try {
        await api.call('walkIns.decide', {
          walkInPath: row.walkInPath,
          decision,
          absentOutcome: decision === 'approve' && outcome !== '' ? outcome : 'leave',
          ...(decision === 'decline' && reason !== '' ? { reason } : {}),
          version: row.version,
        });
        reload();
      } catch (e) {
        reload();
        throw e;
      }
    });
  return { act, send };
}

function Approve(props: {
  readonly row: WalkInRow;
  readonly names: Readonly<Record<string, string>>;
  readonly outcome: AbsentOutcome | '';
  readonly onOutcome: (o: AbsentOutcome) => void;
  readonly off: boolean;
  readonly busy: boolean;
  readonly onSend: () => void;
}) {
  const { names, outcome } = props;
  return (
    <>
      <Choice
        legend={fmt(S.admin.walkin.legend, names)}
        name={`out-${props.row.walkInPath}`}
        value={outcome}
        options={outcomeOptions()}
        help={fmt(S.admin.walkin.help, names)}
        onChange={props.onOutcome}
      />
      {outcome === '' ? <p className="app-muted">{S.admin.walkin.chooseOne}</p> : null}
      <Button disabled={props.off || outcome === ''} onClick={props.onSend}>
        {props.busy ? S.admin.state.saving : S.admin.walkin.approve}
      </Button>
    </>
  );
}

function Decline(props: {
  readonly path: string;
  readonly reason: WalkInDeclineReason | '';
  readonly onReason: (r: WalkInDeclineReason) => void;
  readonly off: boolean;
  readonly onSend: () => void;
}) {
  return (
    <>
      <Choice
        legend={S.admin.walkin.declineLegend}
        name={`dec-${props.path}`}
        value={props.reason}
        options={WALKIN_DECLINE_REASONS.map((r) => [r, S.admin.walkin.declineReasons[r]] as const)}
        onChange={props.onReason}
      />
      <Button
        variant="secondary"
        disabled={props.off || props.reason === ''}
        onClick={props.onSend}
      >
        {S.admin.walkin.decline}
      </Button>
    </>
  );
}

/** The ISA has not answered the course question yet: shown as a wait, not a failure, with no retry (T2-016). */
const WAITING = 'ENROLMENT_CONFIRMATION_REQUIRED';

function Status({ row, error }: { readonly row: WalkInRow; readonly error: ApiError | undefined }) {
  const { zone } = useAdmin();
  return (
    <>
      {row.notEligible ? <p className="app-text">{S.admin.walkin.notEligible}</p> : null}
      {row.state === 'declined' ? (
        <p className="app-text">
          <strong>{S.admin.walkin.workedNotApproved}</strong>
        </p>
      ) : null}
      {error === undefined ? null : (
        <Notice kind={error.code === WAITING ? 'info' : 'error'}>
          {adminMessage(error, 'default', { tz: zone, decideBy: row.dueAt })}
        </Notice>
      )}
    </>
  );
}

function Row({ row, reload }: { readonly row: WalkInRow; readonly reload: () => void }) {
  const { now } = useApp();
  const { zone } = useAdmin();
  const online = useOnline();
  const [outcome, setOutcome] = useState<AbsentOutcome | ''>('');
  const [reason, setReason] = useState<WalkInDeclineReason | ''>('');
  const { act, send } = useSend(row, reload, outcome, reason);
  const names = { absent: row.absentName, walkIn: row.walkInName, exam: row.examTitle };
  const declined = row.state === 'declined';
  const off = act.busy || !online;
  const waiting = act.error?.code === WAITING;
  return (
    <li className="app-card app-stack">
      <p className="app-text">{fmt(S.admin.walkin.body, names)}</p>
      <p className="app-muted">{S.admin.walkin.recordedBy}</p>
      <p className="app-text">{dueText(row.dueAt, now(), zone)}</p>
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
          path={row.walkInPath}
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
  return (
    <section className="app-stack" aria-labelledby="wi-h">
      <h2 className="sc-heading" id="wi-h">
        {S.admin.walkin.section}
      </h2>
      <LoadState load={load} empty={(d) => (d.rows.length === 0 ? S.admin.walkin.empty : null)}>
        {(d) => (
          <>
            <ul className="app-stack app-plain">
              {d.rows.map((r) => (
                <Row key={r.walkInPath} row={r} reload={load.reload} />
              ))}
            </ul>
            <Pager page={page} next={d.nextPage} onPage={setPage} />
          </>
        )}
      </LoadState>
    </section>
  );
}
