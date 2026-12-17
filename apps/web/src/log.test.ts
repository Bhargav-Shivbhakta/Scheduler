import { afterEach, expect, it, vi } from 'vitest';
import { logEvent } from './log';

afterEach(() => vi.restoreAllMocks());

it('records the event and a typed code, and drops anything else', () => {
  const spy = vi.spyOn(console, 'info').mockImplementation(() => undefined);
  logEvent('CLAIM_REFUSED', 'SLOT_TAKEN');
  logEvent('CLAIM_REFUSED', 'orgs/o1/units/u1 482913');
  logEvent('SIGNED_OUT');
  expect(spy.mock.calls).toEqual([['CLAIM_REFUSED SLOT_TAKEN'], ['CLAIM_REFUSED'], ['SIGNED_OUT']]);
});
