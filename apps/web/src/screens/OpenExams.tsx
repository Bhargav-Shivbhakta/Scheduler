import type { ListOpenResult } from '../api/types';
import { Notice } from '../app/Notice';
import { useApp } from '../app/ctx';
import { useLoad } from '../app/hooks';
import { fmt, S } from '../copy';
import { useClaimFlow, type ClaimFlow, type Message } from './claim-flow';
import { ExamList, SimilarExams } from './ExamList';
import { useHold } from './hold';
import { OverCapFlow } from './OverCapFlow';

function Messages({ items }: { readonly items: readonly (Message | undefined)[] }) {
  return (
    <>
      {items.map((m) =>
        m === undefined ? null : (
          <Notice key={m.text} kind={m.kind}>
            {m.text}
          </Notice>
        ),
      )}
    </>
  );
}

function OverCapPanel({ flow, tz }: { readonly flow: ClaimFlow; readonly tz: string }) {
  const state = flow.overCap;
  if (state === undefined) return null;
  return (
    <OverCapFlow
      title={state.exam.title}
      numbers={state.numbers}
      tz={tz}
      busy={flow.busy !== null}
      onSend={(confirm) => void flow.claim(state.exam, confirm)}
      onCancel={flow.cancelOverCap}
    />
  );
}

const filterExams = (data: ListOpenResult | undefined, eventId: string | undefined) =>
  (data?.exams ?? []).filter(
    (e) => eventId === undefined || e.eventPath.endsWith(`/events/${eventId}`),
  );

/** Open exams, or one exam when the person arrives from a notification link (R-UX-002). */
export function OpenExams({ eventId }: { readonly eventId?: string }) {
  const { api, session } = useApp();
  const list = useLoad(api.listOpen);
  const flow = useClaimFlow(list.reload);
  const hold = useHold();
  const data = list.data;
  if (data === undefined && list.error === undefined)
    return <p className="app-text">{S.app.loading}</p>;
  const tz = session.timeZone;
  const surveyHold = data?.surveysEnabled === true && data.pendingSurveys > 0;
  const failed =
    list.error === undefined ? undefined : { kind: 'error' as const, text: list.error.message };
  return (
    <>
      <Messages items={[failed, flow.message, hold.message]} />
      {surveyHold ? (
        <Notice kind="info">{fmt(S.hold.pendingSurveys, { n: data.pendingSurveys })}</Notice>
      ) : null}
      <OverCapPanel flow={flow} tz={tz} />
      <ExamList
        exams={filterExams(data, eventId)}
        tz={tz}
        busyPath={flow.busy}
        deepLink={eventId !== undefined}
        onClaim={(x) => void flow.claim(x)}
        onHold={surveyHold ? (x) => void hold.hold(x) : undefined}
      />
      {flow.similar === undefined ? null : (
        <SimilarExams
          exams={flow.similar}
          tz={tz}
          busyPath={flow.busy}
          onClaim={(x) => void flow.claim(x)}
        />
      )}
    </>
  );
}
