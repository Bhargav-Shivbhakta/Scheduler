import type { ListOpenResult } from '../api/types';
import { Notice } from '../app/Notice';
import { useApp } from '../app/ctx';
import { useLoad } from '../app/hooks';
import { fmt, S } from '../copy';
import { useClaimFlow, type ClaimFlow, type Message } from './claim-flow';
import { EnrolmentSheet } from './EnrolmentSheet';
import { ExamFilters } from './ExamFilters';
import { ExamList, SimilarExams } from './ExamList';
import { applyFilter, coursesIn, effectiveFilter, useFilter } from './filter';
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

function Panels({ flow, tz }: { readonly flow: ClaimFlow; readonly tz: string }) {
  const state = flow.overCap;
  return (
    <>
      {flow.enrolment === undefined ? null : (
        <EnrolmentSheet
          title={fmt(S.enrol.title, { course: flow.enrolment.courseCode })}
          confirmLabel={S.enrol.confirm}
          onConfirm={flow.confirmEnrolment}
          onCancel={flow.cancelEnrolment}
        />
      )}
      {state === undefined ? null : (
        <OverCapFlow
          title={state.exam.title}
          numbers={state.numbers}
          tz={tz}
          busy={flow.busy !== null}
          onSend={(confirm) => void flow.claim(state.exam, confirm)}
          onCancel={flow.cancelOverCap}
        />
      )}
    </>
  );
}

function SurveyNotice({ n }: { readonly n: number }) {
  const text = n === 1 ? S.hold.pendingSurveys_one : S.hold.pendingSurveys_other;
  return <Notice kind="info">{fmt(text, { n })}</Notice>;
}

interface BodyProps {
  readonly data: ListOpenResult | undefined;
  readonly eventId: string | undefined;
  readonly flow: ClaimFlow;
  readonly tz: string;
  readonly onHold: ((exam: ListOpenResult['exams'][number]) => void) | undefined;
}

function Body({ data, eventId, flow, tz, onHold }: BodyProps) {
  const [stored, setFilter] = useFilter();
  const all = data?.exams ?? [];
  const units = data?.units ?? [];
  const filter = effectiveFilter(stored, units, all);
  const deepLink = eventId !== undefined;
  const shown = deepLink
    ? all.filter((e) => e.eventPath.endsWith(`/events/${eventId}`))
    : applyFilter(all, filter);
  const nothingMatches = !deepLink && all.length > 0 && shown.length === 0;
  return (
    <>
      {deepLink || units.length === 0 ? null : (
        <ExamFilters
          units={units}
          courses={coursesIn(all, filter.unit)}
          filter={filter}
          onChange={setFilter}
        />
      )}
      {nothingMatches ? <p className="app-text">{S.filters.none}</p> : null}
      {nothingMatches ? null : (
        <ExamList
          exams={shown}
          tz={tz}
          busyPath={flow.busy}
          deepLink={deepLink}
          onClaim={(x) => void flow.claim(x)}
          onHold={onHold}
        />
      )}
    </>
  );
}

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
      {surveyHold ? <SurveyNotice n={data.pendingSurveys} /> : null}
      <Panels flow={flow} tz={tz} />
      <Body
        data={data}
        eventId={eventId}
        flow={flow}
        tz={tz}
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
