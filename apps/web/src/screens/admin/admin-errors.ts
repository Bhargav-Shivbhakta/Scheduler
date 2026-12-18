import type { ApiError } from '../../api/errors';
import { fmt, S } from '../../copy';
import { formatDateTime } from '../../time';

/** Where an error came from, for the few codes whose sentence depends on it (Legal L3 4.2). */
export type ErrorContext = 'add' | 'extend' | 'endEarly' | 'access' | 'overcap' | 'default';

export interface ErrorVars {
  readonly unit?: string;
  /** The request's expiry, for the walk-in that waits on the ISA's answer. */
  readonly decideBy?: string;
  readonly tz: string;
}

const dateContexts = ['add', 'extend', 'endEarly'];
const own = S.admin.errors as unknown as Readonly<Record<string, string>>;

/** The one fixed sentence for an error on a coordinator or admin screen; never the raw code (R-UX-083). */
export function adminMessage(e: ApiError, ctx: ErrorContext, vars: ErrorVars): string {
  const unit = vars.unit ?? '';
  switch (e.code) {
    case 'DATE_OUT_OF_RANGE':
      return (
        own[`DATE_OUT_OF_RANGE_${dateContexts.includes(ctx) ? ctx : ''}`] ??
        S.errors.DATE_OUT_OF_RANGE
      );
    case 'END_AFTER_TERM':
      return e.details.latest === undefined
        ? S.admin.errors.END_AFTER_TERM_none
        : fmt(S.errors.END_AFTER_TERM, { date: e.details.latest });
    case 'VERSION_CONFLICT':
      return ctx === 'access' ? S.admin.errors.VERSION_CONFLICT_access : e.message;
    case 'SELF_DECISION':
      return S.admin.overcap.ownRequest;
    case 'OVER_CAP_NOT_APPROVABLE':
      return ctx === 'overcap' ? S.admin.errors.OVER_CAP_NOT_APPROVABLE_overcap : e.message;
    case 'WALKIN_NOT_ELIGIBLE':
    case 'SUBSTITUTION_EXISTS':
      return S.errors[e.code];
    case 'RATE_LIMITED':
      return ctx === 'add' ? S.admin.errors.RATE_LIMITED_add : e.message;
    case 'REQUEST_NOT_PENDING':
      return ctx === 'overcap' ? S.admin.overcap.decided : e.message;
    case 'REQUEST_EXPIRED':
      return ctx === 'overcap' ? S.admin.overcap.expired : e.message;
    case 'DUPLICATE_MEMBER':
    case 'ALREADY_A_WORKER':
      return fmt(S.errors.ALREADY_A_WORKER, { unit });
    case 'IMPORT_IN_PROGRESS': {
      const at = e.details.startedAt;
      return fmt(S.errors.IMPORT_IN_PROGRESS, {
        time: at === undefined ? '' : formatDateTime(at, vars.tz),
      });
    }
    case 'ENROLMENT_CONFIRMATION_REQUIRED':
      return fmt(S.errors.ENROLMENT_CONFIRMATION_REQUIRED, {
        decideBy: vars.decideBy === undefined ? '' : formatDateTime(vars.decideBy, vars.tz),
      });
    default:
      return e.message;
  }
}
