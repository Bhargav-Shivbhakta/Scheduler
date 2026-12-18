import { useState } from 'react';
import type { Member } from '../../api/types';
import { END_EARLY_REASONS, EXTEND_REASONS } from '../../api/types';
import { Notice } from '../../app/Notice';
import { Sheet } from '../../app/Sheet';
import { useApp } from '../../app/ctx';
import { useAction } from '../../app/hooks';
import { useOnline } from '../../app/online';
import { fmt, S } from '../../copy';
import { Button } from '../../ds';
import { formatDateTime } from '../../time';
import { adminMessage } from './admin-errors';
import { calendarDate } from './admin-model';
import { useAdmin } from './parts';
import { Choice } from '../Choice';
import { DateField } from './TempFields';
import { useTermEnd } from './TermLimit';
import type { ApiError } from '../../api/errors';

type Mode = 'extend' | 'endEarly';

interface ChangeProps {
  readonly mode: Mode;
  readonly member: Member;
  readonly unitPath: string;
  readonly onClose: () => void;
  readonly onDone: () => void;
}

function LimitNote({ limit }: { readonly limit: string | undefined }) {
  return (
    <p className="app-muted">
      {limit === undefined
        ? S.admin.temp.endsLimit
        : fmt(S.admin.temp.endsLimitDate, { date: calendarDate(limit) })}
    </p>
  );
}

/** What the other coordinator saved: the current dates, shown after a version conflict. */
function Current({ error }: { readonly error: ApiError | undefined }) {
  const { zone } = useAdmin();
  return (
    <p className="app-text">
      {formatDateTime(error?.details.currentStart ?? '', zone)} {'–'}{' '}
      {formatDateTime(error?.details.currentEnd ?? '', zone)}
    </p>
  );
}

function EndNote({ member, date }: { readonly member: Member; readonly date: string }) {
  const n = member.futureShifts ?? 0;
  return (
    <p className="app-text">
      {fmt(S.admin.temp.endEarlyConfirm, { name: member.displayName, date: calendarDate(date), n })}
    </p>
  );
}

function useChange(props: ChangeProps, date: string, reason: string) {
  const { api } = useApp();
  const act = useAction();
  const { member, mode } = props;
  const send = () =>
    void act.run(async () => {
      const input = {
        unitPath: props.unitPath,
        personId: member.personId,
        newEndsOn: date,
        reason,
        version: member.version,
      };
      await api.call(mode === 'extend' ? 'access.extend' : 'access.endEarly', input);
      props.onDone();
    });
  return { act, send };
}

function Reasons(props: {
  readonly mode: Mode;
  readonly value: string;
  readonly onChange: (v: string) => void;
}) {
  const extend = props.mode === 'extend';
  const reasons: readonly string[] = extend ? EXTEND_REASONS : END_EARLY_REASONS;
  const labels = (extend ? S.admin.temp.extendReasons : S.admin.temp.endReasons) as Readonly<
    Record<string, string>
  >;
  return (
    <Choice
      legend={S.admin.temp.reasonLegend}
      name="reason"
      value={props.value}
      options={reasons.map((r) => [r, labels[r] ?? r] as const)}
      onChange={props.onChange}
    />
  );
}

function Failure(props: { readonly error: ApiError | undefined; readonly mode: Mode }) {
  const { zone } = useAdmin();
  const e = props.error;
  if (e === undefined) return null;
  const ctx = e.code === 'VERSION_CONFLICT' ? 'access' : props.mode;
  return (
    <>
      <Notice kind="error">{adminMessage(e, ctx, { tz: zone })}</Notice>
      {e.code === 'VERSION_CONFLICT' && e.details.currentEnd !== undefined ? (
        <Current error={e} />
      ) : null}
    </>
  );
}

/** Extend or end early: a new end date and a fixed reason, never free text. The version guards against a second coordinator. */
export function TempChange(props: ChangeProps) {
  const { zone } = useAdmin();
  const online = useOnline();
  const { member, mode } = props;
  const [date, setDate] = useState('');
  const [reason, setReason] = useState('');
  const { act, send } = useChange(props, date, reason);
  const limit = useTermEnd(act.error?.details.latest);
  const conflict =
    act.error?.code === 'VERSION_CONFLICT' && act.error.details.currentEnd !== undefined;
  const ready = date !== '' && reason !== '' && !conflict;
  const title = mode === 'extend' ? S.admin.temp.extend : S.admin.temp.endEarly;
  return (
    <Sheet title={`${title}: ${member.displayName}`} onClose={props.onClose}>
      <p className="app-text">
        {member.endsAt === null ? '' : formatDateTime(member.endsAt, zone)}
      </p>
      <DateField
        label={S.admin.temp.newEnd}
        value={date}
        max={mode === 'extend' ? limit : undefined}
        onChange={setDate}
      />
      {mode === 'extend' ? <LimitNote limit={limit} /> : null}
      <Reasons mode={mode} value={reason} onChange={setReason} />
      {mode === 'endEarly' && date !== '' ? <EndNote member={member} date={date} /> : null}
      <Failure error={act.error} mode={mode} />
      <Button disabled={!ready || act.busy || !online} onClick={send}>
        {act.busy ? S.admin.state.saving : title}
      </Button>
      <Button variant="secondary" onClick={conflict ? props.onDone : props.onClose}>
        {S.admin.temp.cancel}
      </Button>
    </Sheet>
  );
}
