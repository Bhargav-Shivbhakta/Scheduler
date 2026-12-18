import { useState } from 'react';
import type { Api } from '../api/client';
import { useAction, useLoad } from '../app/hooks';
import { Notice } from '../app/Notice';
import { fmt, S } from '../copy';
import { Button, NavBar } from '../ds';
import { formatDate } from '../time';
import type { PhoneSetupPort } from '../auth/email-link';
import type { TesterRow } from '../api/types';
import { AddTester, GateDates } from './OwnerTrialAdd';
import { PhoneSetup } from './PhoneSetup';
import { formatTrialEnd } from './trial-notice-model';

interface Props {
  readonly api: Api;
  readonly phone: PhoneSetupPort | undefined;
  readonly onSignOut: () => void;
}

/** What a row shows about agreement: the date, or that the invite is still waiting (L3-2 (b)). */
export function agreementText(t: TesterRow, zone: string): string {
  return t.agreedAt === null
    ? S.trial.owner.invited
    : fmt(S.trial.owner.agreed, { date: formatDate(t.agreedAt, zone) });
}

function Row({
  t,
  zone,
  api,
  onChange,
}: {
  t: TesterRow;
  zone: string;
  api: Api;
  onChange: () => void;
}) {
  const [asking, setAsking] = useState(false);
  const act = useAction();
  const roles = t.roles.flatMap((r) => r.roles).join(', ');
  return (
    <li className="app-stack">
      <p className="app-text">
        {t.email} · {roles} · {agreementText(t, zone)}
      </p>
      {asking ? (
        <div
          className="app-stack"
          role="group"
          aria-label={fmt(S.trial.owner.removeLabel, { email: t.email })}
        >
          <p className="app-text">{fmt(S.trial.owner.removeConfirm, { email: t.email })}</p>
          <Button
            variant="destructive"
            disabled={act.busy}
            onClick={() => void act.run(() => api.trialRemove(t.email)).then(onChange)}
          >
            {S.trial.owner.removeYes}
          </Button>
          <Button variant="secondary" onClick={() => setAsking(false)}>
            {S.trial.owner.removeNo}
          </Button>
        </div>
      ) : (
        <Button
          variant="secondary"
          aria-label={fmt(S.trial.owner.removeLabel, { email: t.email })}
          onClick={() => setAsking(true)}
        >
          {S.trial.owner.remove}
        </Button>
      )}
      {act.error === undefined ? null : <Notice kind="error">{act.error.message}</Notice>}
    </li>
  );
}

/**
 * `#/owner/trial`: the platform owner's tester admin (T2-017 §3). It shows the trial end date, the
 * testers with their agreement state and nothing about hours, ratings or scores (P-37, TR-19).
 * The server checks the owner and the phone factor on every call (R-ACC-021).
 */
// @rule R-ACC-021
export function OwnerTrial({ api, phone, onSignOut }: Props) {
  const list = useLoad(() => api.trialList());
  const [setup, setSetup] = useState(false);
  if (setup) return <PhoneSetup port={phone} onSignOut={onSignOut} />;
  const zone = list.data?.timeZone ?? 'America/Los_Angeles';
  const ends =
    list.data?.trialEndsAt == null ? undefined : formatTrialEnd(list.data.trialEndsAt, zone);
  return (
    <>
      <NavBar title={S.trial.owner.title} />
      <main id="main" className="sc-page">
        <div className="app-content">
          {list.error === undefined ? null : (
            <>
              <Notice kind="error">{list.error.message}</Notice>
              <Button block variant="secondary" onClick={() => setSetup(true)}>
                {S.phone.title}
              </Button>
            </>
          )}
          {list.data === undefined ? null : (
            <>
              <p className="app-text">
                {ends === undefined
                  ? S.trial.owner.endsNone
                  : fmt(S.trial.owner.ends, { date: ends.replace(/ \(.*\)$/, ''), zone })}
              </p>
              {list.data.testers.length === 0 ? (
                <p className="app-text">{S.trial.ownerEmpty}</p>
              ) : (
                <ul className="app-stack app-plain" aria-label={S.trial.owner.listLabel}>
                  {list.data.testers.map((t) => (
                    <Row key={t.pid} t={t} zone={zone} api={api} onChange={list.reload} />
                  ))}
                </ul>
              )}
              <AddTester api={api} onDone={list.reload} />
              <GateDates api={api} />
            </>
          )}
          <Button block variant="secondary" onClick={onSignOut}>
            {S.trial.owner.signOut}
          </Button>
        </div>
      </main>
    </>
  );
}
