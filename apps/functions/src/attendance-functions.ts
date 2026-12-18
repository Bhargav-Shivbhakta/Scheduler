import {
  CLOSE_OUT_SCHEDULE,
  EXPIRE_SCHEDULE,
  OPEN_SCHEDULE,
  expireSubstitutions,
  openCheckInWindows,
} from '@scheduler/engine-attendance';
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
import {
  attendanceConfirmNotRun,
  attendanceContestLate,
  attendanceDecideLate,
  attendanceAmendWalkIn,
  attendanceDecideSubstitution,
  attendanceExtend,
  attendanceRequestSubstitute,
  attendanceUnconfirm,
  attendanceWalkInCandidates,
  attendanceWindow,
} from './attendance-handlers-window';
import { secretKeyPort } from './attendance-keys';
import { realCloseOutSource, realOpenSource, realSubstitutionSource } from './attendance-source';
import { realWalkInDirectory } from './attendance-walkin-directory';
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
    const { code, message, appCode, details } = attendanceCallableCode(error);
    throw new HttpsError(code, message, { appCode, ...(details ? { details } : {}) });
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
  extend: onCall(plain, (req) =>
    attend(() => attendanceExtend(req.auth?.rawToken, req.data, runtimes())),
  ),
  window: onCall(plain, (req) =>
    attend(() => attendanceWindow(req.auth?.rawToken, req.data, runtimes())),
  ),
  unconfirm: onCall(plain, (req) =>
    attend(() => attendanceUnconfirm(req.auth?.rawToken, req.data, runtimes())),
  ),
  confirmNotRun: onCall(plain, (req) =>
    attend(() => attendanceConfirmNotRun(req.auth?.rawToken, req.data, runtimes())),
  ),
  contestLate: onCall(plain, (req) =>
    attend(() => attendanceContestLate(req.auth?.rawToken, req.data, runtimes())),
  ),
  decideLate: onCall(plain, (req) =>
    attend(() => attendanceDecideLate(req.auth?.rawToken, req.data, runtimes())),
  ),
  walkInCandidates: onCall(plain, (req) =>
    attend(() =>
      attendanceWalkInCandidates(req.auth?.rawToken, req.data, runtimes(), realWalkInDirectory()),
    ),
  ),
  requestSubstitute: onCall(plain, (req) =>
    attend(() => attendanceRequestSubstitute(req.auth?.rawToken, req.data, runtimes())),
  ),
  amendWalkIn: onCall(plain, (req) =>
    attend(() => attendanceAmendWalkIn(req.auth?.rawToken, req.data, runtimes())),
  ),
  decideSubstitution: onCall(plain, (req) =>
    attend(() => attendanceDecideSubstitution(req.auth?.rawToken, req.data, runtimes())),
  ),
};

/** Settles each event when its check-in window closes: no-shows, or "not run" (R-CHK-033). */
export const closeOutAttendance = onSchedule(CLOSE_OUT_SCHEDULE, async () => {
  await runCloseOut(realCloseOutSource(), realBookingRuntime(), new Date());
});

/** Opens check-in 15 minutes before an exam and tells its hosts once (R-CHK-032). */
export const openCheckIn = onSchedule(OPEN_SCHEDULE, async () => {
  await openCheckInWindows(realOpenSource(), realBookingRuntime(), new Date());
});

/** Closes walk-ins nobody decided within 24 hours (R-CHK-039). */
export const expireWalkIns = onSchedule(EXPIRE_SCHEDULE, async () => {
  await expireSubstitutions(realSubstitutionSource(), realBookingRuntime(), new Date());
});
