import { useState } from 'react';
import {
  CONFIRMATION_TEXT_VERSION,
  OVER_CAP_REASONS,
  type OverCapConfirm,
  type OverCapNumbers,
  type OverCapReason,
} from '../api/types';
import { fmt, S } from '../copy';
import { Button, GlassSurface, WarningBanner } from '../ds';
import { formatDateTime } from '../time';
import { confirmText, overCapWarning } from './overcap-text';

interface Props {
  readonly title: string;
  readonly numbers: OverCapNumbers;
  readonly tz: string;
  readonly busy: boolean;
  readonly onSend: (confirm: OverCapConfirm) => void;
  readonly onCancel: () => void;
}

function Choice<T extends string>(props: {
  readonly legend: string;
  readonly name: string;
  readonly value: T | '';
  readonly options: readonly (readonly [T, string])[];
  readonly help?: string;
  readonly onChange: (v: T) => void;
}) {
  return (
    <fieldset className="app-fieldset">
      <legend>{props.legend}</legend>
      {props.help === undefined ? null : <p className="app-muted">{props.help}</p>}
      {props.options.map(([value, label]) => (
        <label key={value} className="app-radio">
          <input
            type="radio"
            name={props.name}
            checked={props.value === value}
            onChange={() => props.onChange(value)}
          />
          <span>{label}</span>
        </label>
      ))}
    </fieldset>
  );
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
    <GlassSurface
      as="section"
      strength="strong"
      className="app-pad app-stack"
      aria-labelledby="overcap-h"
    >
      <h2 className="sc-heading" id="overcap-h">
        {S.overcap.title}: {title}
      </h2>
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
    </GlassSurface>
  );
}
