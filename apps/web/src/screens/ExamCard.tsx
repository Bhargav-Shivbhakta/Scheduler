import { useId } from 'react';
import type { OpenExam } from '../api/types';
import { errorMessage } from '../api/errors';
import { fmt, S, spotsLeft } from '../copy';
import { Button, StatusBadge } from '../ds';
import { whenOf } from './claim-flow';

interface Props {
  readonly exam: OpenExam;
  readonly tz: string;
  readonly busy: boolean;
  readonly onClaim: (exam: OpenExam) => void;
  /** Present only while the survey switch is on and the worker has a survey to finish. */
  readonly onHold?: (exam: OpenExam) => void;
}

/** An open exam. Built from the design system's card classes; the label is "Claim a spot". */
export function ExamCard({ exam, tz, busy, onClaim, onHold }: Props) {
  const headId = useId();
  const eligible = exam.eligibility.ok;
  const reason = exam.eligibility.ok ? '' : errorMessage('NOT_ELIGIBLE', exam.eligibility.reason);
  return (
    <article className="sc-card" aria-labelledby={headId}>
      <div className="sc-card__head">
        <h3 className="sc-card__title" id={headId}>
          {exam.title}
        </h3>
        <StatusBadge status="open" />
      </div>
      <p className="sc-card__meta">{whenOf(exam, tz)}</p>
      <p className="sc-card__meta">
        {exam.room} · <strong>{spotsLeft(exam.spotsLeft)}</strong>
      </p>
      {eligible ? null : <p className="sc-card__meta">{fmt(S.exams.ineligible, { reason })}</p>}
      <Button
        block
        disabled={!eligible || busy || exam.spotsLeft <= 0}
        aria-label={fmt(S.exams.claimLabel, { title: exam.title })}
        onClick={() => onClaim(exam)}
      >
        {busy ? S.exams.claiming : S.exams.claim}
      </Button>
      {onHold === undefined || exam.holdSlotPath === null ? null : (
        <>
          <p className="sc-card__meta">{S.hold.note}</p>
          <Button variant="secondary" block disabled={busy} onClick={() => onHold(exam)}>
            {S.hold.button}
          </Button>
        </>
      )}
    </article>
  );
}
