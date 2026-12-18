import { useState } from 'react';
import { ApiError } from '../../api/errors';
import type { HostEvent, HostLocation, HostOffering } from '../../api/types';
import { Notice } from '../../app/Notice';
import { Sheet } from '../../app/Sheet';
import { useApp } from '../../app/ctx';
import { useAction } from '../../app/hooks';
import { useOnline } from '../../app/online';
import { fmt, S } from '../../copy';
import { Button } from '../../ds';
import { ExamFields } from './ExamFields';
import { initial, problem, type Values } from './exam-values';
import { hostErrorText } from './host-text';
import { instantsOf } from './prefill';

interface Props {
  readonly offering: HostOffering;
  readonly existing?: HostEvent;
  readonly rooms: readonly HostLocation[];
  readonly onClose: () => void;
  readonly onSaved: () => void;
}

const DAY = 86_400_000;

function useSaveExam(props: Props, v: Values) {
  const { api, session, now } = useApp();
  const [version, setVersion] = useState(props.existing?.version ?? 0);
  const [conflict, setConflict] = useState(false);
  const action = useAction();
  // A conflict reads the exam again for its new version; what was typed stays (R-UX-072).
  const reread = async () => {
    if (props.existing === undefined) return;
    const t = now();
    const { events } = await api.listHosted({
      from: new Date(t - DAY).toISOString(),
      to: new Date(t + 400 * DAY).toISOString(),
    });
    const fresh = events.find((e) => e.eventPath === props.existing?.eventPath);
    if (fresh !== undefined) setVersion(fresh.version);
    setConflict(true);
  };
  const save = async () => {
    const body = {
      kind: v.kind,
      ...instantsOf(v, session.timeZone),
      locationIds: [...v.rooms],
      inPerson: v.inPerson,
      requestedExtraSlots: Number(v.extra) || 0,
    };
    const send = () =>
      props.existing === undefined
        ? api.createEvent({ offeringPath: props.offering.offeringPath, ...body })
        : api.updateEvent({ eventPath: props.existing.eventPath, version, ...body });
    const out = await action.run(() =>
      send().catch(async (e: unknown) => {
        if (e instanceof ApiError && e.code === 'VERSION_CONFLICT') await reread();
        throw e;
      }),
    );
    if (out !== undefined) props.onSaved();
  };
  return { action, conflict, save };
}

/**
 * Post or change an exam (S8), pre-filled from the class meeting. The server decides whether it
 * can be changed; on VERSION_CONFLICT the exam is read again and what the professor typed stays
 * for review (R-UX-072). Times are entered and shown in the organization's zone.
 */
// @rule R-UX-072
export function ExamEditor(props: Props) {
  const { session, now } = useApp();
  const tz = session.timeZone;
  const online = useOnline();
  const [v, setV] = useState(() => initial(props.existing, props.offering, props.rooms, now(), tz));
  const { action, conflict, save } = useSaveExam(props, v);
  const bad = problem(v, tz);
  const set = <K extends keyof Values>(k: K, value: Values[K]) => setV({ ...v, [k]: value });
  const conflictNow = action.error?.code === 'VERSION_CONFLICT';
  return (
    <Sheet
      title={props.existing === undefined ? S.host.editor.titlePost : S.host.editor.titleChange}
      onClose={props.onClose}
    >
      {props.existing === undefined ? <p className="app-muted">{S.host.editor.prefilled}</p> : null}
      <p className="app-muted">{fmt(S.host.editor.zone, { zone: tz })}</p>
      <ExamFields v={v} set={set} bad={bad} rooms={props.rooms} offering={props.offering} />
      {conflict || conflictNow ? <Notice kind="error">{S.host.editor.conflict}</Notice> : null}
      {action.error === undefined || conflictNow ? null : (
        <Notice kind="error">{hostErrorText(action.error, tz)}</Notice>
      )}
      {session.trial ? <Notice kind="info">{S.trial.editorNote}</Notice> : null}
      {online ? null : <p className="app-muted">{S.host.state.offline}</p>}
      <Button
        block
        disabled={bad !== undefined || action.busy || !online}
        onClick={() => void save()}
      >
        {action.busy ? S.app.saving : S.host.editor.save}
      </Button>
      <Button variant="secondary" block onClick={props.onClose}>
        {S.host.editor.cancel}
      </Button>
    </Sheet>
  );
}
