import { describe, expect, it } from 'vitest';
import { parseSdsuEmail, sendOutcome } from './trial-email';

describe('trial sign-in address', () => {
  it('[R-SEC-063] accepts only exactly @sdsu.edu after trimming and lowercasing', () => {
    expect(parseSdsuEmail('  Tester.One@SDSU.edu ')).toBe('tester.one@sdsu.edu');
    for (const bad of [
      'a@mail.sdsu.edu',
      'a@sdsu.edu.evil.test',
      'a@notsdsu.edu',
      'a@sdsu.edux',
      '@sdsu.edu',
      'a b@sdsu.edu',
      '',
    ])
      expect(parseSdsuEmail(bad)).toBeUndefined();
  });
  it('[R-SEC-063] an unlisted address looks exactly like a sent one, and unknown codes are FAILED', () => {
    expect(sendOutcome(undefined)).toBe('sent');
    expect(sendOutcome('NOT_ON_ROSTER')).toBe('sent');
    expect(sendOutcome('RATE_LIMITED')).toBe('RATE_LIMITED');
    expect(sendOutcome('WRONG_ACCOUNT')).toBe('WRONG_ACCOUNT');
    expect(sendOutcome('auth/internal-error')).toBe('FAILED');
  });
});
