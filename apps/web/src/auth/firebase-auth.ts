import { initializeApp } from 'firebase/app';
import { initializeAppCheck, getToken, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import {
  getAuth,
  inMemoryPersistence,
  isSignInWithEmailLink,
  sendSignInLinkToEmail,
  setPersistence,
  signInWithEmailLink,
  signOut,
  type Auth,
  type MultiFactorError,
} from 'firebase/auth';
import type { EmailLinkPort, FinishResult, LinkScope } from './email-link';
import { FINISH_HASH, OWNER_HASH } from './email-link';
import { refuse } from './firebase-errors';
import type { FirebaseWebConfig } from './firebase-config';
import { phoneSetup, phoneStep } from './firebase-phone';
import { sessionOf } from './firebase-session';
import { SignInError, type AuthPort, type Session } from './session';
import type { AppCheckProvider } from './seam';

const isSecondFactor = (e: unknown): e is MultiFactorError =>
  typeof e === 'object' &&
  e !== null &&
  (e as { code?: unknown }).code === 'auth/multi-factor-auth-required';

/** The continue address of a link: this page, at the finish route (or the owner page). */
export function linkUrl(scope: LinkScope, here: Pick<Location, 'origin' | 'pathname'>): string {
  return `${here.origin}${here.pathname}${scope === 'owner' ? OWNER_HASH : FINISH_HASH}`;
}

/**
 * The real sign-in: Firebase Auth email link (T2-017 §1), Identity Platform tenant for testers and
 * no tenant for the platform owner. Nothing is kept in web storage (checklist 42); a reload signs
 * out. The server decides who may do anything; this only gets the person an ID token.
 */
export function createFirebaseAuth(config: FirebaseWebConfig, now: () => number = Date.now) {
  const app = initializeApp({
    apiKey: config.apiKey,
    authDomain: config.authDomain,
    projectId: config.projectId,
  });
  const check = initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(config.appCheckSiteKey),
    isTokenAutoRefreshEnabled: true,
  });
  const sdk: Auth = getAuth(app);
  const ready = setPersistence(sdk, inMemoryPersistence);
  let session: Session | null = null;
  const tenant = (scope: LinkScope) => {
    sdk.tenantId = scope === 'tester' ? config.tenantId : null;
  };
  const start = (): Session => {
    session = sessionOf({ authTime: Math.floor(now() / 1000) }, config, now());
    return session;
  };
  const emailLink: EmailLinkPort = {
    send: async (email, scope) => {
      await ready;
      tenant(scope);
      const url = linkUrl(scope, window.location);
      await sendSignInLinkToEmail(sdk, email, { url, handleCodeInApp: true }).catch(refuse);
    },
    isFinishLink: (href) => isSignInWithEmailLink(sdk, href),
    finish: async (email, href, scope): Promise<FinishResult> => {
      await ready;
      tenant(scope);
      try {
        await signInWithEmailLink(sdk, email, href);
        return { kind: 'done', session: start() };
      } catch (e) {
        if (isSecondFactor(e)) return phoneStep(sdk, e, start);
        return refuse(e);
      }
    },
    phoneSetup: phoneSetup(sdk),
  };
  const auth: AuthPort = {
    emailLink,
    current: () => session,
    signIn: () => Promise.reject(new SignInError('FAILED')),
    signOut: () => {
      session = null;
      void signOut(sdk);
    },
    touch: (at) => {
      if (session !== null) session = { ...session, lastActiveAt: at };
    },
    token: async () => {
      const user = sdk.currentUser;
      if (user === null) throw new SignInError('FAILED');
      return user.getIdToken();
    },
  };
  const appCheck: AppCheckProvider = () =>
    getToken(check).then(
      (r) => r.token,
      () => undefined,
    );
  return { auth, appCheck };
}
