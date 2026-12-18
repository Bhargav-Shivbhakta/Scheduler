import { CLOSE_OUT_SCHEDULE } from '@scheduler/engine-attendance';
import { defineSecret } from 'firebase-functions/params';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import {
  attendanceCallableCode,
  attendanceCheckIn,
  attendanceCheckins,
  attendanceCode,
  attendanceConfirm,
  attendanceContest,
  attendanceCorrect,
  runCloseOut,
} from './attendance-handlers';
import { secretKeyPort } from './attendance-keys';
import { realCloseOutSource } from './attendance-source';
import { realBookingRuntime } from './booking-wiring';
import { realRuntime } from './wiring';
import { UNBOUND } from './pepper-bound';

/** The check-in key lives in Secret Manager (R-CHK-009); only the functions that need it bind it. */
const CHECKIN_KEYS = defineSecret('CHECKIN_KEYS');
const plain = { enforceAppCheck: true };
const keyed = { enforceAppCheck: true, secrets: [CHECKIN_KEYS] };

async function attend<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    const { code, message, appCode } = attendanceCallableCode(error);
    throw new HttpsError(code, message, { appCode });
  }
}

const runtimes = () => ({
  identity: realRuntime(UNBOUND),
  booking: realBookingRuntime(),
  keys: secretKeyPort(() => CHECKIN_KEYS.value()),
});

/** Deployed names: attendance-code, attendance-checkIn, attendance-confirm, and so on. */
export const attendance = {
  code: onCall(keyed, (req) =>
    attend(() => attendanceCode(req.auth?.rawToken, req.data, runtimes())),
  ),
  checkIn: onCall(keyed, (req) =>
    attend(() => attendanceCheckIn(req.auth?.rawToken, req.data, runtimes())),
  ),
  confirm: onCall(plain, (req) =>
    attend(() => attendanceConfirm(req.auth?.rawToken, req.data, runtimes())),
  ),
  contest: onCall(plain, (req) =>
    attend(() => attendanceContest(req.auth?.rawToken, req.data, runtimes())),
  ),
  correct: onCall(plain, (req) =>
    attend(() => attendanceCorrect(req.auth?.rawToken, req.data, runtimes())),
  ),
  checkins: onCall(plain, (req) =>
    attend(() => attendanceCheckins(req.auth?.rawToken, req.data, runtimes())),
  ),
};

/** Records a missing check-in 15 minutes after an event ends (R-CHK-015). */
export const closeOutAttendance = onSchedule(CLOSE_OUT_SCHEDULE, async () => {
  await runCloseOut(realCloseOutSource(), realBookingRuntime(), new Date());
});
