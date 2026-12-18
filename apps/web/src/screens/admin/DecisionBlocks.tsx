import { useState } from 'react';
import type { DeclineReason, OverCapDecision, OverCapRow } from '../../api/types';
import { COORDINATOR_TEXT_VERSION, DECLINE_REASONS } from '../../api/types';
import { addDays, mondayOfKey } from '../../api/week';
import { fmt, S } from '../../copy';
import { Button } from '../../ds';
import { formatDateTime, formatHours } from '../../time';
import { Choice } from '../Choice';
import { calendarDate, hoursNumber } from './admin-model';
import { useAdmin } from './parts';

/** The department of a request, by name, taken from its path; never another department's. */
function useUnitName(row: OverCapRow): string {
  const { units } = useAdmin();
  return units.find((u) => row.requestPath.includes(`/units/${u.id}/`))?.name ?? '';
}

export function Numbers({ row }: { readonly row: OverCapRow }) {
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

export type Decide = (decision: OverCapDecision, version: number) => void;

export interface BlockProps {
  readonly row: OverCapRow;
  readonly decide: Decide;
  readonly disabled: boolean;
  readonly busy: boolean;
}

export function Approve({ row, decide, disabled, busy }: BlockProps) {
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

export function Decline({ row, decide, disabled }: BlockProps) {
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
