import {
  getMultiFactorResolver,
  multiFactor,
  PhoneAuthProvider,
  PhoneMultiFactorGenerator,
  RecaptchaVerifier,
  type Auth,
  type MultiFactorError,
  type MultiFactorResolver,
} from 'firebase/auth';
import type { PhoneSetupPort, PhoneStep } from './email-link';
import { refuse } from './firebase-errors';
import { SignInError, type Session } from './session';

/** The invisible reCAPTCHA the phone code needs; its element is made once and kept off screen. */
function verifierOf(auth: Auth): RecaptchaVerifier {
  let box = document.getElementById('phone-code-check');
  if (box === null) {
    box = document.createElement('div');
    box.id = 'phone-code-check';
    document.body.appendChild(box);
  }
  return new RecaptchaVerifier(auth, box, { size: 'invisible' });
}

/** The second step of a sign-in whose account has a phone code (`auth/multi-factor-auth-required`). */
export function phoneStep(
  auth: Auth,
  error: MultiFactorError,
  done: () => Session,
): PhoneStep {
  const resolver: MultiFactorResolver = getMultiFactorResolver(auth, error);
  const hint = resolver.hints.find((h) => h.factorId === PhoneMultiFactorGenerator.FACTOR_ID);
  if (hint === undefined) throw new SignInError('FAILED');
  let verificationId = '';
  return {
    kind: 'phone',
    hint: 'phoneNumber' in hint ? String(hint.phoneNumber) : '',
    sendCode: async () => {
      const verifier = verifierOf(auth);
      try {
        verificationId = await new PhoneAuthProvider(auth).verifyPhoneNumber(
          { multiFactorHint: hint, session: resolver.session },
          verifier,
        );
      } catch (e) {
        return refuse(e);
      } finally {
        verifier.clear();
      }
    },
    confirm: async (code) => {
      try {
        const cred = PhoneAuthProvider.credential(verificationId, code);
        await resolver.resolveSignIn(PhoneMultiFactorGenerator.assertion(cred));
        return done();
      } catch (e) {
        return refuse(e);
      }
    },
  };
}

/** "Set up your phone code": adds the signed-in person's phone as a second factor (R-ACC-020). */
export function phoneSetup(auth: Auth): PhoneSetupPort {
  let verificationId = '';
  return {
    sendCode: async (phoneNumber) => {
      const user = auth.currentUser;
      if (user === null) throw new SignInError('FAILED');
      const verifier = verifierOf(auth);
      try {
        const session = await multiFactor(user).getSession();
        verificationId = await new PhoneAuthProvider(auth).verifyPhoneNumber(
          { phoneNumber, session },
          verifier,
        );
      } catch (e) {
        return refuse(e);
      } finally {
        verifier.clear();
      }
    },
    confirm: async (code) => {
      const user = auth.currentUser;
      if (user === null) throw new SignInError('FAILED');
      try {
        const cred = PhoneAuthProvider.credential(verificationId, code);
        await multiFactor(user).enroll(PhoneMultiFactorGenerator.assertion(cred), 'Phone');
      } catch (e) {
        return refuse(e);
      }
    },
  };
}
