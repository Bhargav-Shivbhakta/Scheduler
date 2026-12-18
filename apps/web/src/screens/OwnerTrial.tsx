import { useState } from 'react';
import type { Api } from '../api/client';
import { useAction, useLoad } from '../app/hooks';
import { Notice } from '../app/Notice';
import { fmt, S } from '../copy';
import { Button, NavBar } from '../ds';
import { formatDate } from '../time';
import type { PhoneSetupPort } from '../auth/email-link';
import type { TesterRow, TrialList } from '../api/types';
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

function RemoveAsk(p: {
  readonly email: string;
  readonly busy: boolean;
  readonly onYes: () => void;
  readonly onNo: () => void;
}) {
  return (
    <div
      className="app-stack"
      role="group"
      aria-label={fmt(S.trial.owner.removeLabel, { email: p.email })}
    >
      <p className="app-text">{fmt(S.trial.owner.removeConfirm, { email: p.email })}</p>
      <Button variant="destructive" disabled={p.busy} onClick={p.onYes}>
        {S.trial.owner.removeYes}
      </Button>
      <Button variant="secondary" onClick={p.onNo}>
        {S.trial.owner.removeNo}
      </Button>
    </div>
  );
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
  const yes = () => void act.run(() => api.trialRemove(t.email)).then(onChange);
  return (
    <li className="app-stack">
      <p className="app-text">
        {t.email} · {roles} · {agreementText(t, zone)}
      </p>
      {asking ? (
        <RemoveAsk email={t.email} busy={act.busy} onYes={yes} onNo={() => setAsking(false)} />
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

function Loaded({ data, api, reload }: { data: TrialList; api: Api; reload: () => void }) {
  const zone = data.timeZone ?? 'America/Los_Angeles';
  const ends = data.trialEndsAt == null ? undefined : formatTrialEnd(data.trialEndsAt, zone);
  return (
    <>
      <p className="app-text">
        {ends === undefined
          ? S.trial.owner.endsNone
          : fmt(S.trial.owner.ends, { date: ends.replace(/ \(.*\)$/, ''), zone })}
      </p>
      {data.testers.length === 0 ? (
        <p className="app-text">{S.trial.ownerEmpty}</p>
      ) : (
        <ul className="app-stack app-plain" aria-label={S.trial.owner.listLabel}>
          {data.testers.map((t) => (
            <Row key={t.pid} t={t} zone={zone} api={api} onChange={reload} />
          ))}
        </ul>
      )}
      <AddTester api={api} onDone={reload} />
      <GateDates api={api} />
    </>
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
            <Loaded data={list.data} api={api} reload={list.reload} />
          )}
          <Button block variant="secondary" onClick={onSignOut}>
            {S.trial.owner.signOut}
          </Button>
        </div>
      </main>
    </>
  );
}
