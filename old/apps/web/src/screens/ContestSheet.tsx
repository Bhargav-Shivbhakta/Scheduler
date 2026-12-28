import { useState } from 'react';
import { CONTEST_REASONS, type ContestReason } from '../api/types';
import { Sheet } from '../app/Sheet';
import { fmt, S } from '../copy';
import { Button } from '../ds';
import { Choice } from './Choice';

/**
 * Asks why a missing check-in should be corrected. Only the fixed reasons from Attendance, no
 * free text and no accommodation or health option (Legal C-10, checklist 17).
 */
// @rule R-UX-049
export function ContestSheet(props: {
  readonly title: string;
  readonly busy: boolean;
  readonly onSend: (reason: ContestReason) => void;
  readonly onCancel: () => void;
}) {
  const [reason, setReason] = useState<ContestReason | ''>('');
  return (
    <Sheet title={fmt(S.contest.title, { title: props.title })} onClose={props.onCancel}>
      <Choice
        legend={S.contest.legend}
        help={S.contest.help}
        name="contest-reason"
        value={reason}
        options={CONTEST_REASONS.map((r) => [r, S.contest.reasons[r]] as const)}
        onChange={setReason}
      />
      <Button
        block
        disabled={reason === '' || props.busy}
        onClick={() => reason !== '' && props.onSend(reason)}
      >
        {props.busy ? S.app.saving : S.contest.send}
      </Button>
      <Button variant="secondary" block onClick={props.onCancel}>
        {S.contest.cancel}
      </Button>
    </Sheet>
  );
}
