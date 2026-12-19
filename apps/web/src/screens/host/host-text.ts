import type { ApiError } from '../../api/errors';
import { fmt, S } from '../../copy';
import { deviceClock, formatDateTime, formatTime } from '../../time';

export interface Names {
  readonly walkIn?: string;
  readonly absent?: string;
}

/**
 * The one sentence for a refusal on a host screen (R-UX-069). The raw code never shows, a
 * refusal about a walk-in carries no reason, and a missing time drops its clause instead of
 * leaving a blank.
 */
export function hostErrorText(
  error: ApiError,
  tz: string,
  context: 'search' | 'other' = 'other',
  names: Names = {},
): string {
  const at = error.details.at;
  switch (error.code) {
    case 'NOT_AUTHORIZED':
      return S.host.errors.NOT_AUTHORIZED;
    case 'WINDOW_CLOSED':
      return S.host.errors.WINDOW_CLOSED;
    case 'EVENT_CHANGING':
      return S.host.errors.EVENT_CHANGING;
    case 'RATE_LIMITED':
      return context === 'search' ? S.host.errors.RATE_LIMITED_SEARCH : error.message;
    case 'CHECKIN_NOT_OPEN':
      return at === undefined
        ? S.errors.CHECKIN_NOT_OPEN.replace(' It opens at {time}.', '')
        : fmt(S.errors.CHECKIN_NOT_OPEN, { time: formatTime(at, tz) });
    case 'CHECKIN_CLOSED':
      return at === undefined
        ? S.errors.CHECKIN_CLOSED.replace(' You can still mark people present until {when}.', '')
        : fmt(S.errors.CHECKIN_CLOSED, { when: formatDateTime(at, tz) });
    case 'WALKIN_NOT_ELIGIBLE':
      return fmt(S.errors.WALKIN_NOT_ELIGIBLE, {
        walkIn: names.walkIn ?? '',
        absent: names.absent ?? '',
      });
    default:
      return error.message;
  }
}

/** A time in the organization's zone with its name, plus the device's own clock when it differs. */
export function timeLines(
  iso: string,
  tz: string,
): { readonly main: string; readonly device?: string } {
  const device = deviceClock(iso, tz);
  return {
    main: formatTime(iso, tz),
    ...(device === undefined ? {} : { device: fmt(S.time.yourTime, { when: device }) }),
  };
}

/** "Tue, Dec 16, 10:00 AM PST" for the dates that matter, such as the 24-hour deadline. */
export const dateTimeText = (iso: string, tz: string): string => formatDateTime(iso, tz);

export const eventIdOf = (eventPath: string): string => eventPath.split('/').pop() ?? '';
