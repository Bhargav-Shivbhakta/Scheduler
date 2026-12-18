import { useEffect, useRef, useState } from 'react';
import type { Assignee, HostEvent } from '../../api/types';
import { Notice } from '../../app/Notice';
import { Sheet } from '../../app/Sheet';
import { useApp } from '../../app/ctx';
import { useAction } from '../../app/hooks';
import { fmt, S } from '../../copy';
import { Button } from '../../ds';
import { Choice } from '../Choice';
import { hostErrorText } from './host-text';
import { HostError } from './YourTime';
import { markable } from './window-model';
import { Step2, Step3, type Person } from './WalkInSteps';

interface Props {
  readonly ev: HostEvent;
  readonly assignees: readonly Assignee[];
  readonly offline: boolean;
  readonly onClose: () => void;
  readonly onSent: () => void;
}

function useWalkIn(props: Props) {
  const { api } = useApp();
  const candidates = props.assignees.filter(markable);
  const [step, setStep] = useState(1);
  const [absent, setAbsent] = useState('');
  const [walkIn, setWalkIn] = useState<Person | undefined>(undefined);
  const [sent, setSent] = useState(false);
  const action = useAction();
  const away = candidates.find((c) => c.personId === absent);
  // A step change moves focus to the sheet title, so the keyboard is never left on a button that
  // has gone and a screen reader hears the new step.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else document.querySelector<HTMLElement>('[role="dialog"] h2')?.focus();
  }, [step, sent]);
  const send = async () => {
    if (away === undefined || walkIn === undefined) return;
    const input = {
      eventPath: props.ev.eventPath,
      absentPersonId: away.personId,
      walkInPersonId: walkIn.personId,
    };
    if ((await action.run(() => api.walkIn(input))) === undefined) return;
    setSent(true);
    props.onSent();
  };
  return {
    candidates,
    step,
    setStep,
    absent,
    setAbsent,
    walkIn,
    setWalkIn,
    sent,
    action,
    away,
    send,
  };
}

type Walk = ReturnType<typeof useWalkIn>;

function Steps({ w, props }: { readonly w: Walk; readonly props: Props }) {
  if (w.sent) return null;
  if (w.step === 1)
    return (
      <>
        <Choice
          legend={S.host.walkin.step1}
          name="walkin-absent"
          value={w.absent}
          options={w.candidates.map((c) => [c.personId, c.displayName] as const)}
          onChange={w.setAbsent}
        />
        <Button block disabled={w.away === undefined} onClick={() => w.setStep(2)}>
          {S.host.walkin.next}
        </Button>
      </>
    );
  if (w.step === 2)
    return (
      <Step2 ev={props.ev} offline={props.offline} onPick={(p) => (w.setWalkIn(p), w.setStep(3))} />
    );
  if (w.away === undefined || w.walkIn === undefined) return null;
  return (
    <Step3
      absent={w.away}
      walkIn={w.walkIn}
      busy={w.action.busy}
      offline={props.offline}
      onConfirm={() => void w.send()}
    />
  );
}

/**
 * "Someone else is here" (S5, P-59, P-66 (4)): which ISA is not here, who came instead, the
 * photo-ID tick. The request carries exactly four values; the server refuses without the tick.
 */
// @rule R-UX-065
export function WalkInSheet(props: Props) {
  const { session } = useApp();
  const w = useWalkIn(props);
  const names = { walkIn: w.walkIn?.displayName ?? '', absent: w.away?.displayName ?? '' };
  return (
    <Sheet title={S.host.walkin.title} onClose={props.onClose}>
      <p className="app-muted">{fmt(S.host.walkin.stepOf, { n: w.sent ? 3 : w.step })}</p>
      {w.sent ? <Notice kind="ok">{fmt(S.host.walkin.sent, names)}</Notice> : null}
      {w.action.error === undefined ? null : (
        <HostError
          error={w.action.error}
          tz={session.timeZone}
          text={hostErrorText(w.action.error, session.timeZone, 'other', names)}
        />
      )}
      {props.offline && !w.sent ? <p className="app-muted">{S.host.walkin.offline}</p> : null}
      <Steps w={w} props={props} />
      {w.sent || w.step === 1 ? null : (
        <Button variant="secondary" block onClick={() => w.setStep(w.step - 1)}>
          {S.host.walkin.back}
        </Button>
      )}
      <Button variant="secondary" block onClick={props.onClose}>
        {w.sent ? S.host.walkin.done : S.host.walkin.cancel}
      </Button>
    </Sheet>
  );
}
