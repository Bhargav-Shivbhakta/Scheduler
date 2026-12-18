import { useState } from 'react';
import type { DeclineReason, OverCapRow } from '../../api/types';
import { COORDINATOR_TEXT_VERSION, DECLINE_REASONS } from '../../api/types';
import { Notice } from '../../app/Notice';
import { Sheet } from '../../app/Sheet';
import { useApp } from '../../app/ctx';
import { useAction, useLoad } from '../../app/hooks';
import type { ApiError } from '../../api/errors';
import { useOnline } from '../../app/online';
import { fmt, S } from '../../copy';
import { Button } from '../../ds';
import { formatDateTime, formatHours } from '../../time';
import { Choice } from '../Choice';
import { adminMessage } from './admin-errors';
import { calendarDate, hoursNumber, useTick } from './admin-model';
import { ErrorView, Skeleton, useAdmin } from './parts';
import { addDays, mondayOfKey } from '../../api/week';

/** The department of a request, by name, taken from its path; never another department's. */
function useUnitName(row: OverCapRow): string {
  const { units } = useAdmin();
  return units.find((u) => row.requestPath.includes(`/units/${u.id}/`))?.name ?? '';
}

function Numbers({ row }: { readonly row: OverCapRow }) {
  const unit = useUnitName(row);
  const n = row.numbers;
  if (n === undefined) return <p className="app-text">{S.admin.overcap.noNumbers}</p>;
  return (
    <p className="app-text">
      {fmt(S.admin.overcap.numbers, {
        unit,
        name: row.displayName ?? S.admin.overcap.section,
        allocated: formatHours(n.allocatedMinutes),
        proctoring: formatHours(n.proctoringMinutes),
        limit: formatHours(n.limitMinutes),
      })}
    </p>
  );
}

/** The coordinator's confirmation, word for word, with the week's Monday as the date (coordinator-v1). */
function confirmation(row: OverCapRow): string {
  const n = row.numbers;
  const monday = mondayOfKey(row.weekKey) ?? addDays(row.weekKey.slice(0, 10), 0);
  return fmt(S.admin.coordinatorConfirmation, {
    date: calendarDate(monday),
    n: hoursNumber(n?.maxGradingMinutes ?? 0),
    limit: hoursNumber(n?.limitMinutes ?? 0),
  });
}

function useDecide(row: OverCapRow, onDone: () => void, reloadItem: () => void) {
  const { api, session } = useApp();
  const act = useAction();
  const decide = (
    decision: Parameters<typeof api.call<'overcap.decide'>>[1]['decision'],
    version: number,
  ) =>
    void act.run(async () => {
      try {
        await api.call('overcap.decide', { requestPath: row.requestPath, decision, version });
        onDone();
      } catch (e) {
        // A second coordinator's choice or a new version: reload, and keep this choice for review.
        reloadItem();
        throw e;
      }
    });
  return { act, decide, tz: session.timeZone };
}

type Decide = ReturnType<typeof useDecide>['decide'];

interface BlockProps {
  readonly row: OverCapRow;
  readonly decide: Decide;
  readonly disabled: boolean;
  readonly busy: boolean;
}

function Approve({ row, decide, disabled, busy }: BlockProps) {
  const { zone } = useAdmin();
  const [ticked, setTicked] = useState(false);
  // Without the numbers the confirmation would have blank values: no checkbox and no Approve at all.
  if (row.numbers === undefined) return null;
  if (row.numbers?.approvable === false) {
    const limit = hoursNumber(row.numbers.limitMinutes);
    const text = fmt(S.admin.tooLowCoordinator, { limit });
    return (
      <p className="app-text">
        {text.replace('{date, time}', formatDateTime(row.expiresAt, zone))}
      </p>
    );
  }
  const approve = {
    kind: 'approve',
    coordinatorConfirmed: true,
    textVersion: COORDINATOR_TEXT_VERSION,
  } as const;
  return (
    <>
      <label className="app-check">
        <input type="checkbox" checked={ticked} onChange={(e) => setTicked(e.target.checked)} />
        <span>{confirmation(row)}</span>
      </label>
      {ticked ? null : <p className="app-muted">{S.admin.overcap.approveDisabled}</p>}
      <Button disabled={disabled || !ticked} onClick={() => decide(approve, row.version)}>
        {busy ? S.admin.state.saving : S.admin.overcap.approve}
      </Button>
    </>
  );
}

function Decline({ row, decide, disabled }: BlockProps) {
  const [reason, setReason] = useState<DeclineReason | ''>('');
  return (
    <>
      <Choice
        legend={S.admin.overcap.declineLegend}
        name="decline"
        value={reason}
        options={DECLINE_REASONS.map((r) => [r, S.admin.overcap.declineReasons[r]] as const)}
        onChange={setReason}
      />
      {reason === '' ? <p className="app-muted">{S.admin.overcap.declineDisabled}</p> : null}
      <Button
        variant="secondary"
        disabled={disabled || reason === ''}
        onClick={() => reason !== '' && decide({ kind: 'decline', reason }, row.version)}
      >
        {S.admin.overcap.decline}
      </Button>
    </>
  );
}

function Problems(props: {
  readonly row: OverCapRow;
  readonly error: ApiError | undefined;
  readonly expired: boolean;
}) {
  const { zone } = useAdmin();
  const err = props.error;
  return (
    <>
      {props.row.otherCampusJob === 'yes' ? <p className="app-text">{S.admin.otherJob}</p> : null}
      {props.expired ? <Notice kind="error">{S.admin.overcap.expired}</Notice> : null}
      {err === undefined ? null : (
        <Notice kind="error">{adminMessage(err, 'overcap', { tz: zone })}</Notice>
      )}
      {err?.code === 'VERSION_CONFLICT' ? (
        <p className="app-muted">{S.admin.overcap.kept}</p>
      ) : null}
    </>
  );
}

/** A2: the numbers in a sentence; Approve needs the confirmation, Decline a fixed reason; never the coordinator's own request. */
export function DecisionSheet(props: {
  readonly row: OverCapRow;
  readonly onClose: () => void;
  readonly onDone: () => void;
}) {
  const { api, now } = useApp();
  const online = useOnline();
  useTick(5_000);
  const item = useLoad(
    () => api.call('overcap.get', { requestPath: props.row.requestPath }),
    props.row.id,
  );
  const row = item.data ?? props.row;
  const { act, decide } = useDecide(row, props.onDone, item.reload);
  const expired = row.state === 'expired' || now() >= Date.parse(row.expiresAt);
  const block = { row, decide, disabled: act.busy || !online || expired, busy: act.busy };
  return (
    <Sheet title={S.admin.overcap.sheetTitle} onClose={props.onClose}>
      {item.error === undefined || item.data !== undefined ? null : (
        <ErrorView error={item.error} onRetry={item.reload} ctx="overcap" />
      )}
      {item.loading && item.data === undefined ? <Skeleton /> : null}
      <Numbers row={row} />
      <Problems row={row} error={act.error} expired={expired} />
      {row.needsOtherCoordinator ? (
        <p className="app-text">{S.admin.overcap.ownRequest}</p>
      ) : (
        <>
          <Approve {...block} />
          <Decline {...block} />
        </>
      )}
      <Button variant="secondary" onClick={props.onClose}>
        {S.admin.overcap.cancel}
      </Button>
    </Sheet>
  );
}
