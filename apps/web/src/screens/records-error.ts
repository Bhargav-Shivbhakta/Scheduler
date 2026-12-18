import type { ApiError } from '../api/errors';
import { fmt, S } from '../copy';
import legal from '../legal-config.json';

/** The records page's own words for the two refusals Legal wrote copy for (TR §5.6). */
// @rule R-UX-058
export function recordsError(error: ApiError): string {
  if (error.code === 'RATE_LIMITED' && error.details.retryAfterMs !== undefined)
    return fmt(S.records.wait, {
      seconds: Math.max(1, Math.ceil(error.details.retryAfterMs / 1000)),
    });
  if (error.code === 'EXPORT_TOO_LARGE')
    return fmt(S.records.tooLarge, { privacyContact: legal.privacyContact });
  return error.message;
}
