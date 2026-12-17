import { useState } from 'react';
import {
  CONFIRMATION_TEXT_VERSION,
  OVER_CAP_REASONS,
  type OverCapConfirm,
  type OverCapNumbers,
  type OverCapReason,
} from '../api/types';
import { fmt, S } from '../copy';
import { Sheet } from '../app/Sheet';
import { Button, WarningBanner } from '../ds';
import { formatDateTime } from '../time';
import { Choice } from './Choice';
import { confirmText, overCapWarning } from './overcap-text';

interface Props {
  readonly title: string;
  readonly numbers: OverCapNumbers;
  readonly tz: string;
  readonly busy: boolean;
  readonly onSend: (confirm: OverCapConfirm) => void;
  readonly onCancel: () => void;
}

function AskStep(props: {
  readonly reason: OverCapReason | '';
  readonly job: 'yes' | 'no' | '';
  readonly onReason: (r: OverCapReason) => void;
  readonly onJob: (j: 'yes' | 'no') => void;
  readonly onNext: () => void;
}) {
  return (
    <>
      <Choice
        legend={S.overcap.reasonLegend}
        name="reason"
        value={props.reason}
        options={OVER_CAP_REASONS.map((r) => [r, S.overcap.reasons[r]] as const)}
        onChange={props.onReason}
      />
      <Choice
        legend={S.overcap.campusLegend}
        help={S.overcap.campusHelp}
        name="job"
        value={props.job}
        options={[
          ['yes', S.overcap.yes],
          ['no', S.overcap.no],
        ]}
        onChange={props.onJob}
      />
      <Button block disabled={props.reason === '' || props.job === ''} onClick={props.onNext}>
        {S.overcap.continue}
      </Button>
    </>
  );
}

function ConfirmStep(props: {
  readonly numbers: OverCapNumbers;
  readonly tz: string;
  readonly busy: boolean;
  readonly onSend: () => void;
}) {
  const [agreed, setAgreed] = useState(false);
  const expiry = formatDateTime(props.numbers.expiresAt, props.tz);
  return (
    <>
      <p className="app-muted">{fmt(S.overcap.expiry, { time: expiry })}</p>
      <WarningBanner
        checked={agreed}
        onChange={(e) => setAgreed(e.target.checked)}
        onConfirm={props.onSend}
        confirmLabel={S.overcap.confirmLabel}
        actionLabel={props.busy ? S.app.saving : S.overcap.send}
      >
        {confirmText(props.numbers, props.tz)}
      </WarningBanner>
    </>
  );
}

function confirmationOf(
  reasonCode: OverCapReason,
  otherCampusJob: 'yes' | 'no',
  numbers: OverCapNumbers,
): OverCapConfirm {
  return {
    reasonCode,
    otherCampusJob,
    confirmedMaxGradingMinutes: numbers.newGradingMaxMinutes,
    confirmationTextVersion: CONFIRMATION_TEXT_VERSION,
  };
}

export function OverCapFlow({ title, numbers, tz, busy, onSend, onCancel }: Props) {
  const [reason, setReason] = useState<OverCapReason | ''>('');
  const [job, setJob] = useState<'yes' | 'no' | ''>('');
  const [step, setStep] = useState<1 | 2>(1);
  const send = () => {
    if (reason === '' || job === '') return;
    onSend(confirmationOf(reason, job, numbers));
  };
  return (
    <Sheet title={`${S.overcap.title}: ${title}`} onClose={onCancel}>
      <p className="app-text">{overCapWarning(numbers)}</p>
      {step === 1 ? (
        <AskStep
          reason={reason}
          job={job}
          onReason={setReason}
          onJob={setJob}
          onNext={() => setStep(2)}
        />
      ) : (
        <ConfirmStep numbers={numbers} tz={tz} busy={busy} onSend={send} />
      )}
      <Button variant="secondary" block onClick={step === 2 ? () => setStep(1) : onCancel}>
        {step === 2 ? S.overcap.back : S.overcap.cancel}
      </Button>
    </Sheet>
  );
}
