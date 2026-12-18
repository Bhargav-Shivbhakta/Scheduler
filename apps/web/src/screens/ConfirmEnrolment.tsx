import { useState } from 'react';
import { Notice } from '../app/Notice';
import { useApp } from '../app/ctx';
import { useAction } from '../app/hooks';
import { useOnline } from '../app/online';
import { S } from '../copy';
import type { ConfirmTarget } from './confirm-model';
import { EnrolmentSheet } from './EnrolmentSheet';

type Done = 'saved' | 'already';

function Status({ done }: { readonly done: Done | undefined }) {
  if (done === undefined) return <p className="app-text">{S.enrolPage.taking}</p>;
  return (
    <p className="app-text" role="status">
      {done === 'saved' ? S.enrolPage.done : S.enrolPage.already}
    </p>
  );
}

/**
 * Where a walk-in's notice leads (R-EXM-045): the same "I'm not enrolled" question a claim asks,
 * for the course the notice names. The address holds the full offering path and the term, and
 * the server checks both. The answer is a yes only; offline and errors are said in words. A
 * signed-out visit comes back here after sign-in (R-UX-056).
 */
// @rule R-EXM-045
export function ConfirmEnrolment({ target }: { readonly target: ConfirmTarget }) {
  const { api } = useApp();
  const online = useOnline();
  const action = useAction();
  const [done, setDone] = useState<Done | undefined>(undefined);
  const leave = () => {
    window.location.hash = '#/exams';
  };
  const confirm = async () => {
    const out = await action.run(() => api.confirmEnrolment(target.offeringPath, target.termId));
    if (out !== undefined) setDone(out.existing ? 'already' : 'saved');
  };
  return (
    <section className="app-stack" aria-labelledby="enrol-h">
      <h2 className="sc-heading" id="enrol-h">
        {S.enrolPage.title}
      </h2>
      <Status done={done} />
      {online ? null : <Notice kind="error">{S.enrolPage.offline}</Notice>}
      <a className="app-link" href="#/exams">
        {S.enrolPage.back}
      </a>
      {done !== undefined ? null : (
        <EnrolmentSheet
          title={S.enrolPage.sheetTitle}
          confirmLabel={action.busy ? S.enrolPage.working : S.enrolPage.confirm}
          busy={action.busy || !online}
          {...(action.error === undefined ? {} : { error: action.error.message })}
          onConfirm={() => void confirm()}
          onCancel={leave}
        />
      )}
    </section>
  );
}
