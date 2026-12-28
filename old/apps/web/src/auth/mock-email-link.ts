import type { EmailLinkPort, FinishResult } from './email-link';
import { SignInError, type Session } from './session';

/** Generated address of the one mock tester (never a real person). */
export const MOCK_TESTER = 'tester1@sdsu.edu';
export const MOCK_PHONE_CODE = '123456';

export interface MockLinkConfig {
  /** `used`: the link was already used. `expired`: past 60 minutes. Otherwise it works. */
  readonly link?: string;
  /** Ask for a phone code at sign-in. */
  readonly phone?: boolean;
  /** An address the send step answers with a typed refusal (RATE_LIMITED, WRONG_ACCOUNT, FAILED). */
  readonly sendFails?: 'RATE_LIMITED' | 'FAILED';
  /** Called when a phone factor has been set up (the mock server then gives the host role). */
  readonly onPhoneEnrolled?: () => void;
}

/** A stand-in for the email link, used in mock builds and the browser tests. */
export function createMockEmailLink(
  start: () => Session,
  config: MockLinkConfig = {},
): EmailLinkPort {
  const done = (): FinishResult => ({ kind: 'done', session: start() });
  return {
    send: () =>
      config.sendFails === undefined
        ? Promise.resolve()
        : Promise.reject(new SignInError(config.sendFails)),
    isFinishLink: (href) => href.includes('mockLink='),
    finish: async (email): Promise<FinishResult> => {
      if (config.link === 'used' || config.link === 'expired')
        throw new SignInError('LINK_EXPIRED');
      if (email !== MOCK_TESTER) throw new SignInError('ADDRESS_MISMATCH');
      if (config.phone !== true) return done();
      return {
        kind: 'phone',
        hint: '+1 *** *** 1234',
        sendCode: () => Promise.resolve(),
        confirm: async (code) => {
          if (code !== MOCK_PHONE_CODE) throw new SignInError('FAILED');
          return start();
        },
      };
    },
    phoneSetup: {
      sendCode: () => Promise.resolve(),
      confirm: async (code) => {
        if (code !== MOCK_PHONE_CODE) throw new SignInError('FAILED');
        config.onPhoneEnrolled?.();
      },
    },
  };
}
