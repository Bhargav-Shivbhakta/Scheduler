import { getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { accessAnswerEnrollment } from './access-enrollment';
import {
  accessAddTemporary,
  accessEndEarly,
  accessExtend,
  accessReopen,
  accessSetTermEnd,
} from './access-handlers';
import type { AccessRuntimes } from './access-handlers';
import {
  CLOSE_SCHEDULE,
  NOTICE_SCHEDULE,
  closeExpiredJob,
  endingNoticeJob,
  welcomeJob,
} from './access-jobs';
import { firestoreAccessSource } from './access-source-firestore';
import { accessApplyTermEnd } from './access-term-apply';
import { realBookingRuntime } from './booking-wiring';
import { callableCode } from './identity-handlers';
import { realRuntime } from './wiring';
import { UNBOUND } from './pepper-bound';

const options = { enforceAppCheck: true } as const;

function runtimes(): AccessRuntimes {
  if (getApps().length === 0) initializeApp();
  return {
    identity: realRuntime(UNBOUND),
    booking: realBookingRuntime(),
    source: firestoreAccessSource(getFirestore()),
  };
}

/** Maps an engine error to an HttpsError with the app code and the current dates, never a stack. */
async function guard<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    const { code, message, appCode, details } = callableCode(error);
    throw new HttpsError(code, message, { appCode, ...details });
  }
}

type Handler = (token: unknown, data: unknown, rt: AccessRuntimes) => Promise<unknown>;
const call = (handler: Handler) =>
  onCall(options, (req) => guard(() => handler(req.auth?.rawToken, req.data, runtimes())));

/** Deployed names: access-addTemporary, access-extend, access-endEarly, access-reopen, ... */
export const access = {
  addTemporary: call(accessAddTemporary),
  extend: call(accessExtend),
  endEarly: call(accessEndEarly),
  reopen: call(accessReopen),
  setTermEnd: call(accessSetTermEnd),
  applyTermEnd: call(accessApplyTermEnd),
  answerEnrollment: call(accessAnswerEnrollment),
};

/** Closes access that ended, every 15 minutes (P-49 (4)). */
export const accessCloseJob = onSchedule(CLOSE_SCHEDULE, async () => {
  const report = await closeExpiredJob(runtimes(), () => new Date());
  console.log(JSON.stringify({ message: 'access close', ...report }));
});

/** The 7-day notice and the welcome notice, hourly. */
export const accessNoticeJob = onSchedule(NOTICE_SCHEDULE, async () => {
  const rt = runtimes();
  const ending = await endingNoticeJob(rt, () => new Date());
  const welcome = await welcomeJob(rt, () => new Date());
  console.log(JSON.stringify({ message: 'access notices', ...ending, ...welcome }));
});
