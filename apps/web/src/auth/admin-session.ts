import type { Call } from '../api/client';
import { isApiError } from '../api/errors';
import type { Session } from './session';

/**
 * Asks the server who the person is after sign-in (`session.me`): roles, departments, term and
 * trial end. A session the server cannot answer for stays a plain ISA session (R-UX-082).
 */
export async function withAdminSession(
  session: Session,
  api: { readonly call: Call },
): Promise<Session> {
  try {
    return { ...session, admin: await api.call('session.me', {}) };
  } catch (e) {
    if (isApiError(e) && (e.code === 'UNKNOWN' || e.code === 'NOT_AUTHORIZED')) return session;
    throw e;
  }
}
