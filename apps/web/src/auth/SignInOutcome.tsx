import { S } from '../copy';
import { Button, GlassSurface, NavBar } from '../ds';
import type { SignInFailure } from './session';

interface Props {
  readonly failure: Extract<SignInFailure, 'NOT_ON_ROSTER' | 'WRONG_ACCOUNT'>;
  readonly busy: boolean;
  readonly onSignOut: () => void;
  readonly onSignInAgain: () => void;
}

/**
 * The two sign-in outcome screens (P-44). The words are fixed and the same for every account that
 * lands here: they never say who is or is not on a roster.
 */
// @rule R-UX-043
export function SignInOutcome({ failure, busy, onSignOut, onSignInAgain }: Props) {
  const registered = failure === 'NOT_ON_ROSTER';
  return (
    <>
      <NavBar title={S.signin.title} />
      <main id="main" className="sc-page">
        <div className="app-content">
          <GlassSurface
            as="section"
            strength="strong"
            className="app-pad app-stack"
            aria-labelledby="outcome-h"
          >
            <h2 className="sc-heading" id="outcome-h">
              {S.app.name}
            </h2>
            <p className="app-text" role="alert">
              {S.signin[failure]}
            </p>
            {registered ? (
              <Button variant="secondary" block onClick={onSignOut}>
                {S.signin.signOut}
              </Button>
            ) : (
              <Button block disabled={busy} onClick={onSignInAgain}>
                {S.signin.signInAgain}
              </Button>
            )}
          </GlassSurface>
        </div>
      </main>
    </>
  );
}
