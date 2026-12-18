import { useState } from 'react';
import {
  CONFIRM_REASONS,
  type Assignee,
  type ConfirmReason,
  type HostEvent,
  type NotRunAnswer,
} from '../../api/types';
import { Notice } from '../../app/Notice';
import { Sheet } from '../../app/Sheet';
import { useApp } from '../../app/ctx';
import { useAction } from '../../app/hooks';
import { fmt, S } from '../../copy';
import { Button } from '../../ds';
import { Choice } from '../Choice';
import { dateTimeText } from './host-text';
import { HostError, YourTime } from './YourTime';

/** "Check-in not run" card (S6): shown only when nothing ever ran and nobody was marked present. */
// @rule R-UX-066
export function NotRunCard(props: {
  readonly ev: HostEvent;
  readonly tz: string;
  readonly offline: boolean;
  readonly onOpen: () => void;
}) {
  const when = dateTimeText(props.ev.checkin.confirmBy, props.tz);
  return (
    <div className="app-stack">
      <p className="app-text">
        {fmt(S.host.notRun.card, { when })}
        <YourTime iso={props.ev.checkin.confirmBy} tz={props.tz} inline />
      </p>
      <Button disabled={props.offline} onClick={props.onOpen}>
        {S.host.notRun.open}
      </Button>
      {props.offline ? <p className="app-muted">{S.host.notRun.offline}</p> : null}
    </div>
  );
}

type Answers = Readonly<Record<string, NotRunAnswer>>;

function useSave(ev: HostEvent, answers: Answers, reason: ConfirmReason | '', onSaved: () => void) {
  const { api } = useApp();
  const action = useAction();
  const [saved, setSaved] = useState(false);
  const chosen = Object.entries(answers).map(([personId, answer]) => ({ personId, answer }));
  const save = async () => {
    if (reason === '') return;
    const out = await action.run(() =>
      api.confirmNotRun({ eventPath: ev.eventPath, answers: chosen, reasonCode: reason }),
    );
    if (out === undefined) return;
    setSaved(true);
    onSaved();
  };
  return { action, saved, save, count: chosen.length };
}

function Questions(props: {
  readonly list: readonly Assignee[];
  readonly answers: Answers;
  readonly onChange: (a: Answers) => void;
}) {
  return (
    <>
      {props.list.map((p) => (
        <Choice
          key={p.personId}
          legend={fmt(S.host.notRun.legend, { name: p.displayName })}
          name={`notrun-${p.personId}`}
          value={props.answers[p.personId] ?? ''}
          options={[
            ['present', S.host.notRun.was],
            ['absent', S.host.notRun.wasnt],
          ]}
          onChange={(v) => props.onChange({ ...props.answers, [p.personId]: v })}
        />
      ))}
    </>
  );
}

/** Per ISA: "Was here" or "Wasn't here". "Wasn't here" changes nothing; the coordinator decides. */
export function ConfirmSheet(props: {
  readonly ev: HostEvent;
  readonly people: readonly Assignee[];
  readonly offline: boolean;
  readonly onClose: () => void;
  readonly onSaved: () => void;
}) {
  const { session } = useApp();
  const [answers, setAnswers] = useState<Answers>({});
  const [reason, setReason] = useState<ConfirmReason | ''>('');
  const { action, saved, save, count } = useSave(props.ev, answers, reason, props.onSaved);
  const list = props.people.filter((p) => p.status === 'not_run');
  return (
    <Sheet title={S.host.notRun.title} onClose={props.onClose}>
      <p className="app-text">{S.host.notRun.note}</p>
      <Questions list={list} answers={answers} onChange={setAnswers} />
      <Choice
        legend={S.host.notRun.reasonLegend}
        name="notrun-reason"
        value={reason}
        options={CONFIRM_REASONS.map((r) => [r, S.host.mark.reasons[r]] as const)}
        onChange={setReason}
      />
      {action.error === undefined ? null : <HostError error={action.error} tz={session.timeZone} />}
      {saved ? <Notice kind="ok">{S.host.notRun.saved}</Notice> : null}
      {count === 0 ? <p className="app-muted">{S.host.notRun.choose}</p> : null}
      {count > 0 && reason === '' ? (
        <p className="app-muted">{S.host.notRun.chooseReason}</p>
      ) : null}
      <Button
        block
        disabled={count === 0 || reason === '' || action.busy || props.offline || saved}
        onClick={() => void save()}
      >
        {action.busy ? S.app.saving : S.host.notRun.save}
      </Button>
      <Button variant="secondary" block onClick={props.onClose}>
        {saved ? S.host.walkin.done : S.host.mark.cancel}
      </Button>
    </Sheet>
  );
}
