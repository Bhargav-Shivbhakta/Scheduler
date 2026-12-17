import type { OpenExam } from '../api/types';
import { errorMessage } from '../api/errors';
import { courseTone } from '../course';
import { fmt, S } from '../copy';
import { SlotCard, type SlotCardAction } from '../ds';
import { DeviceTime } from './DeviceTime';
import { placeOf } from './place';
import { whenOf } from './claim-flow';

interface Props {
  readonly exam: OpenExam;
  readonly tz: string;
  readonly busy: boolean;
  readonly onClaim: (exam: OpenExam) => void;
  /** Present only while the survey switch is on and the worker has a survey to finish. */
  readonly onHold?: (exam: OpenExam) => void;
}

function actionsOf({ exam, busy, onClaim, onHold }: Props): SlotCardAction[] {
  const claim: SlotCardAction = {
    label: busy ? S.exams.claiming : S.exams.claim,
    ariaLabel: fmt(S.exams.claimLabel, { title: exam.title }),
    disabled: !exam.eligibility.ok || busy || exam.spotsLeft <= 0,
    onClick: () => onClaim(exam),
  };
  if (onHold === undefined || exam.holdSlotPath === null) return [claim];
  return [
    claim,
    { label: S.hold.button, variant: 'secondary', disabled: busy, onClick: () => onHold(exam) },
  ];
}

/** An open exam on the design system's SlotCard. The list only holds open exams, so no badge. */
export function ExamCard(props: Props) {
  const { exam, tz, onHold } = props;
  const reason = exam.eligibility.ok ? '' : errorMessage('NOT_ELIGIBLE', exam.eligibility.reason);
  const holdable = onHold !== undefined && exam.holdSlotPath !== null;
  return (
    <SlotCard
      name={exam.title}
      when={whenOf(exam, tz)}
      place={placeOf(exam.location)}
      slotsLeft={exam.spotsLeft}
      courseCode={exam.courseCode}
      courseTone={courseTone(exam.courseCode)}
      actions={actionsOf(props)}
    >
      <DeviceTime startsAt={exam.startsAt} endsAt={exam.endsAt} tz={tz} />
      {exam.eligibility.ok ? null : (
        <p className="sc-card__meta">{fmt(S.exams.ineligible, { reason })}</p>
      )}
      {holdable ? <p className="sc-card__meta">{S.hold.note}</p> : null}
    </SlotCard>
  );
}
