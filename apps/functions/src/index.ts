import { HttpsError, onCall } from 'firebase-functions/v2/https';
import type { BlockingFunction } from 'firebase-functions/v1';
import { guardWith } from './guard-with';
import { beforeUserSignedIn } from 'firebase-functions/v2/identity';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { bookingCallableCode, consumeDomainEvent } from './booking-handlers';
import { overcapCallables } from './overcap-callables';
import { SWEEP_SCHEDULE, sweepStuckChanges } from './booking-sweeper';
import { realBookingRuntime, realCalendarRuntime } from './booking-wiring';
import { realSweepSource } from './sweep-source';
import {
  LOCK_JOB_SCHEDULE,
  calendarCallableCode,
  eventsCancel,
  eventsCreate,
  eventsUpdate,
  lockDueEvents,
} from './calendar-handlers';
import { coordReads } from './coord-functions';
import {
  adminsAppoint,
  callableCode,
  orgAdminsGrant,
  orgAdminsRevoke,
  orgsActivate,
  signIn,
  unitsCreate,
} from './identity-handlers';
export { attendance, closeOutAttendance, expireWalkIns, openCheckIn } from './attendance-functions';
export { beforeEmail, trial, trialAdmin, trialDaily } from './trial-functions';
export { busy, enrolment, hours, notices } from './api-functions';
export { members, session } from './coord-functions';
export { slots } from './slots-functions';
export { reports, reportsConsumer, reportsExportCleanup, reportsReady } from './reports-functions';
import { pingHandler } from './ping';
import { rawSignInOf, toSignInEvent } from './sign-in-event';
import { realRuntime } from './wiring';
import { UNBOUND, withOwnerPepper } from './pepper-bound';
import { ownerSignInClaims, trialSignInClaims } from './trial-functions';

export const ping = onCall(() => pingHandler());

/** Maps an engine error to an HttpsError; the message is a plain sentence, never a token. */
async function guard<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    const { code, message, appCode } = callableCode(error);
    throw new HttpsError(code, message, { appCode });
  }
}

// Callables require App Check (R-SEC-016). Deployed names: units-create, admins-appoint.
const options = { enforceAppCheck: true } as const;
/** Only the functions that grant a role bind the pepper: they check the owner list (R-ACC-023). */
const grant = withOwnerPepper(options);

export const units = {
  create: onCall(options, (req) =>
    guard(() => unitsCreate(req.auth?.rawToken, req.data, realRuntime(UNBOUND))),
  ),
};

export const admins = {
  appoint: onCall(grant.options, (req) =>
    guard(() => adminsAppoint(req.auth?.rawToken, req.data, realRuntime(grant.bound))),
  ),
};

export const orgs = {
  activate: onCall(options, (req) =>
    guard(() => orgsActivate(req.auth?.rawToken, req.data, realRuntime(UNBOUND))),
  ),
};

export const orgAdmins = {
  grant: onCall(grant.options, (req) =>
    guard(() => orgAdminsGrant(req.auth?.rawToken, req.data, realRuntime(grant.bound))),
  ),
  revoke: onCall(grant.options, (req) =>
    guard(() => orgAdminsRevoke(req.auth?.rawToken, req.data, realRuntime(grant.bound))),
  ),
};

/** Blocking sign-in: denies anyone without an active roster record (R-ACC-010). */
const signInBinding = withOwnerPepper({});
export const beforeSignIn: BlockingFunction = beforeUserSignedIn(
  signInBinding.options,
  async (event) => {
    const trialClaims = await guard(() => trialSignInClaims(event));
    if (trialClaims !== undefined) return { sessionClaims: trialClaims };
    const ownerClaims = await guard(() => ownerSignInClaims(event));
    if (ownerClaims !== undefined) return { sessionClaims: ownerClaims };
    const decision = await guard(() =>
      signIn(toSignInEvent(rawSignInOf(event)), realRuntime(signInBinding.bound)),
    );
    return { sessionClaims: decision.claims };
  },
);

const calendar = <T>(work: () => Promise<T>) => guardWith(calendarCallableCode, work);
const booking = <T>(work: () => Promise<T>) => guardWith(bookingCallableCode, work);
const bookingRuntimes = () => ({ identity: realRuntime(UNBOUND), booking: realBookingRuntime() });

export const events = {
  create: onCall(options, (req) =>
    calendar(() => eventsCreate(req.auth?.rawToken, req.data, realCalendarRuntime())),
  ),
  update: onCall(options, (req) =>
    calendar(() => eventsUpdate(req.auth?.rawToken, req.data, realCalendarRuntime())),
  ),
  cancel: onCall(options, (req) =>
    calendar(() => eventsCancel(req.auth?.rawToken, req.data, realCalendarRuntime())),
  ),
  listUnit: coordReads.eventsListUnit,
};

/** Locks due events and opens their slots every 5 minutes (R-EXM-004). */
export const lockEvents = onSchedule(LOCK_JOB_SCHEDULE, async () => {
  await lockDueEvents(realCalendarRuntime());
});

/** The Booking consumer: event changes and cancellations, and people leaving a unit. */
export const bookingConsumer = onDocumentCreated(
  { document: 'orgs/{orgId}/domainEvents/{id}', retry: true },
  async (event) => {
    const doc = event.data?.data();
    if (doc === undefined) return;
    await consumeDomainEvent(event.params.orgId, event.params.id, doc, realBookingRuntime());
  },
);

/** Retries event changes that stayed `changing` for over 2 minutes (R-EXM-038). */
export const sweepChanges = onSchedule(SWEEP_SCHEDULE, async () => {
  await sweepStuckChanges(realSweepSource(), realBookingRuntime(), new Date());
});

export const overcap = {
  ...overcapCallables(options, booking, bookingRuntimes),
  get: coordReads.overcapGet,
  list: coordReads.overcapList,
};

export { sweepLapsedHoldsJob, sweepOverCapJob } from './overcap-jobs';

export { imports, importSweep, importDueRemovals, importObjectHolds } from './import-callables';
// Notifications (T2-010): preferences, calendar feed, event consumer and the scheduled jobs.
export { access, accessCloseJob, accessNoticeJob } from './access-callables';
export * from './notifications-functions';
