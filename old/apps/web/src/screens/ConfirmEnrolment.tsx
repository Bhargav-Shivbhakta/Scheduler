import { useState } from 'react';
import { Notice } from '../app/Notice';
import { useApp } from '../app/ctx';
import { useAction, useLoad } from '../app/hooks';
import { useOnline } from '../app/online';
import { fmt, S } from '../copy';
import { failureText, pageWords } from './confirm-model';
import type { Answered, ConfirmTarget } from './confirm-model';
import { EnrolmentSheet } from './EnrolmentSheet';

const Back = () => (
  <a className="app-link" href="#/exams">
    {S.enrolPage.back}
  </a>
);

function Body(props: {
  readonly target: ConfirmTarget;
  readonly course: string;
  readonly confirmed: boolean;
}) {
  const { api } = useApp();
  const online = useOnline();
  const action = useAction();
  const [answered, setAnswered] = useState<Answered>(undefined);
  const { target, course } = props;
  const words = pageWords(course, props.confirmed, answered);
  const confirm = async () => {
    const out = await action.run(() => api.confirmEnrolment(target.offeringPath, target.termId));
    if (out !== undefined) setAnswered('saved');
  };
  return (
    <section className="app-stack" aria-labelledby="enrol-h">
      <h2 className="sc-heading" id="enrol-h">
        {words.title}
      </h2>
      <p className="app-text" role={words.asking ? undefined : 'status'}>
        {words.text}
      </p>
      {online ? null : <Notice kind="error">{S.enrolPage.offline}</Notice>}
      <Back />
      {!words.asking ? null : (
        <EnrolmentSheet
          title={fmt(S.enrolPage.sheetTitle, { course })}
          confirmLabel={action.busy ? S.enrolPage.working : fmt(S.enrolPage.confirm, { course })}
          busy={action.busy || !online}
          {...(action.error === undefined ? {} : { error: action.error.message })}
          onConfirm={() => void confirm()}
          onCancel={() => {
            window.location.hash = '#/exams';
          }}
        />
      )}
    </section>
  );
}

/**
 * Where a walk-in's notice leads (R-EXM-045, R-EXM-046): the "I'm not enrolled" question for the
 * course the server names. The address holds the full offering path and the term, and the server
 * checks both; a failure to load is an error, never a guess at the course. The answer is a yes
 * only; offline and errors are said in words. A signed-out visit comes back here after sign-in.
 */
// @rule R-EXM-045
export function ConfirmEnrolment({ target }: { readonly target: ConfirmTarget }) {
  const { api } = useApp();
  const status = useLoad(() => api.enrolmentStatus(target.offeringPath, target.termId));
  if (status.loading) return <p className="app-text">{S.app.loading}</p>;
  if (status.error !== undefined || status.data === undefined)
    return (
      <section className="app-stack">
        <Notice kind="error">
          {failureText(status.error?.code ?? '', status.error?.message ?? S.enrolPage.bad)}
        </Notice>
        <Back />
      </section>
    );
  return <Body target={target} course={status.data.course} confirmed={status.data.confirmed} />;
}
