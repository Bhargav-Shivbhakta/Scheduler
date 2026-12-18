import type { AdminSession } from '../types';
import { ORG_ID, TERM_END, TERM_ID } from './admin-state';
import type { MockState } from './state';

/** `session.me` (T2-018): exactly the fields the server sends, for whoever the mock signed in. */
export function me(s: MockState): AdminSession {
  const who = s.admin.who;
  if (who === undefined)
    return {
      orgId: ORG_ID,
      orgKind: 'live',
      roles: ['worker'],
      units: [],
      termEndsOn: TERM_END,
      termId: TERM_ID,
    };
  if (who.recordsOnly === true)
    return {
      orgId: who.orgId,
      orgKind: who.orgKind,
      roles: [],
      units: [],
      recordsOnly: true,
      termId: TERM_ID,
    };
  return { ...who, termEndsOn: who.termEndsOn ?? TERM_END, termId: who.termId ?? TERM_ID };
}
