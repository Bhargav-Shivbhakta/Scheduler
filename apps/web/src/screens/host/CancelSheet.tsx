import { useState } from 'react';
import { CANCEL_REASONS, type CancelReason, type HostEvent } from '../../api/types';
import { Notice } from '../../app/Notice';
import { Sheet } from '../../app/Sheet';
import { useApp } from '../../app/ctx';
import { useAction } from '../../app/hooks';
import { fmt, S } from '../../copy';
import { Button } from '../../ds';
import { Choice } from '../Choice';
import { hostErrorText } from './host-text';

export function CancelSheet(props: {
  readonly ev: HostEvent;
  readonly onClose: () => void;
  readonly onDone: () => void;
}) {
  const { api, session } = useApp();
  const [reason, setReason] = useState<CancelReason | ''>('');
  const action = useAction();
  const go = async () => {
    if (reason === '') return;
    const input = { eventPath: props.ev.eventPath, version: props.ev.version, reasonCode: reason };
    if ((await action.run(() => api.cancelEvent(input))) !== undefined) props.onDone();
  };
  return (
    <Sheet title={S.host.exams.cancel} onClose={props.onClose}>
      <p className="app-text">{fmt(S.host.exams.cancelBody, { exam: props.ev.title })}</p>
      <Choice
        legend={S.host.exams.cancelLegend}
        name="cancel-reason"
        value={reason}
        options={CANCEL_REASONS.map((r) => [r, S.host.exams.cancelReasons[r]] as const)}
        onChange={setReason}
      />
      {action.error === undefined ? null : (
        <Notice kind="error">{hostErrorText(action.error, session.timeZone)}</Notice>
      )}
      <Button
        variant="destructive"
        block
        disabled={reason === '' || action.busy}
        onClick={() => void go()}
      >
        {action.busy ? S.app.saving : S.host.exams.cancelConfirm}
      </Button>
      <Button variant="secondary" block onClick={props.onClose}>
        {S.host.exams.keep}
      </Button>
    </Sheet>
  );
}
