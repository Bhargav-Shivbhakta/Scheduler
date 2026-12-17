import { isAttendanceError } from '@scheduler/engine-attendance';
import { isHoursError } from '@scheduler/engine-hours';
import { isNotificationsError } from '@scheduler/engine-notifications';
import { isReportingError } from '@scheduler/engine-reporting';
import { attendanceCallableCode } from './attendance-handlers';
import { bookingCallableCode } from './booking-handlers';
import { notificationsCallableCode } from './notifications-handlers';
import { reportsCallableCode } from './reports-handlers';

/** Maps any engine error of this API to a callable error; unknown errors say nothing. */
export function apiCallableCode(error: unknown) {
  if (isAttendanceError(error)) return attendanceCallableCode(error);
  if (isNotificationsError(error)) return notificationsCallableCode(error);
  if (isReportingError(error)) return reportsCallableCode(error);
  if (isHoursError(error)) {
    const code = error.code === 'INVALID_INPUT' ? 'invalid-argument' : 'internal';
    const known = error.code === 'INVALID_INPUT';
    const message = known ? error.message : 'Something went wrong. Try again.';
    return { code, message, appCode: error.code } as const;
  }
  return bookingCallableCode(error);
}
