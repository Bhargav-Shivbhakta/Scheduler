import type { Api } from '../api/client';
import type { AuthPort, Session } from '../auth/session';
import { S } from '../copy';
import legal from '../legal-config.json';
import { noticeVars } from '../screens/trial-notice-model';
import { Screen } from './routes';
import { Shell } from './Shell';
import { TrialGate } from './TrialGate';
import { endNotice, RECORDS_DOWNLOAD_LIVE, type EndNotice } from './trial-end';

/** The signed-in app. In a trial org the notice and phone gate come first (R-ACC-020). */
export function TrialArea(props: {
  readonly session: Session;
  readonly api: Api;
  readonly auth: AuthPort;
  readonly now: () => number;
  readonly path: string;
  readonly onSignOut: () => void;
}) {
  const { session, api, auth, now, path } = props;
  const shell = (end?: EndNotice) => (
    <Shell path={path} org={session.orgName} trial={session.trial === true} end={end}>
      <Screen path={path} />
    </Shell>
  );
  if (session.trial !== true) return shell();
  const env = import.meta.env as Record<string, unknown>;
  const vars = noticeVars({
    product: S.app.name,
    operator: legal.operator,
    privacyContact: legal.privacyContact,
    placeholders: legal.placeholders,
    env,
    timeZone: session.timeZone,
  });
  const end = endNotice({
    endsAtIso: String(env['VITE_TRIAL_ENDS'] ?? ''),
    now: now(),
    providerLive: env['VITE_MAIL_LIVE'] === '1',
    downloadLive: RECORDS_DOWNLOAD_LIVE,
    timeZone: session.timeZone,
  });
  return (
    <TrialGate api={api} vars={vars} phone={auth.emailLink?.phoneSetup} onSignOut={props.onSignOut}>
      {shell(end)}
    </TrialGate>
  );
}
