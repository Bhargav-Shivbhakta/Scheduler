import { useState } from 'react';
import { EmailLinkSignIn } from '../auth/EmailLinkSignIn';
import type { LinkScope } from '../auth/email-link';
import { FinishSignIn } from '../auth/FinishSignIn';
import type { AuthPort, Session } from '../auth/session';
import type { EndNotice } from './session-guard';

interface Props {
  readonly auth: AuthPort;
  readonly scope: LinkScope;
  readonly now: () => number;
  readonly notice?: EndNotice;
  readonly onSession: (s: Session) => void;
}

/** The address bar after sign-in: the one-time code is gone, and the person lands on `hash`. */
export function leaveLink(hash: string): void {
  const { origin, pathname } = window.location;
  window.history.replaceState(null, '', `${origin}${pathname}${hash}`);
}

/**
 * Either the "send me a link" screen or, when this page was opened from a sign-in link (on this
 * device or another), the "confirm your email" screen (T2-017 §1 (a)). "Send a new link" goes back
 * to the first screen with the used link out of the address bar.
 */
export function EmailLinkEntry({ auth, scope, now, notice, onSession }: Props) {
  const here = window.location.href;
  const [href, setHref] = useState(() => (auth.emailLink?.isFinishLink(here) ? here : undefined));
  if (href === undefined)
    return <EmailLinkSignIn auth={auth} scope={scope} now={now} notice={notice} />;
  const landing = scope === 'owner' ? '#/owner/trial' : '#/exams';
  return (
    <FinishSignIn
      auth={auth}
      scope={scope}
      href={href}
      onSession={(s) => {
        leaveLink(landing);
        onSession(s);
      }}
      onRestart={() => {
        leaveLink(landing);
        setHref(undefined);
      }}
    />
  );
}
