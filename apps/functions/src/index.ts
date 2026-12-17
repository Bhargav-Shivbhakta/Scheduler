import { HttpsError, onCall } from 'firebase-functions/v2/https';
import type { BlockingFunction } from 'firebase-functions/v1';
import type { FunctionsErrorCode } from 'firebase-functions/v2/https';
import { beforeUserSignedIn } from 'firebase-functions/v2/identity';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import {
  bookingCallableCode,
  consumeDomainEvent,
  slotsClaim,
  slotsClaimAny,
  eventAssignments,
  unitDrops,
  slotsDrop,
  slotsHold,
} from './booking-handlers';
import { SWEEP_SCHEDULE, sweepStuckChanges } from './booking-sweeper';
import { realBookingRuntime, realCalendarRuntime } from './booking-wiring';
import { realSweepSource } from './sweep-source';
import {
  LOCK_JOB_SCHEDULE,
  busyAdd,
  busyRemove,
  calendarCallableCode,
  eventsCancel,
  eventsCreate,
  eventsUpdate,
  lockDueEvents,
} from './calendar-handlers';
import {
  adminsAppoint,
  callableCode,
  orgAdminsGrant,
  orgAdminsRevoke,
  orgsActivate,
  signIn,
  unitsCreate,
} from './identity-handlers';
import {
  importCallableCode,
  importsCommit,
  importsFix,
  importsIssues,
  importsPreviewRemovals,
  importsReinstate,
  importsStart,
} from './import-handlers';
import { realImportDeps } from './import-wiring';
import { pingHandler } from './ping';
import { toSignInEvent } from './sign-in-event';
import { realRuntime } from './wiring';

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

export const units = {
  create: onCall(options, (req) =>
    guard(() => unitsCreate(req.auth?.rawToken, req.data, realRuntime())),
  ),
};

export const admins = {
  appoint: onCall(options, (req) =>
    guard(() => adminsAppoint(req.auth?.rawToken, req.data, realRuntime())),
  ),
};

export const orgs = {
  activate: onCall(options, (req) =>
    guard(() => orgsActivate(req.auth?.rawToken, req.data, realRuntime())),
  ),
};

export const orgAdmins = {
  grant: onCall(options, (req) =>
    guard(() => orgAdminsGrant(req.auth?.rawToken, req.data, realRuntime())),
  ),
  revoke: onCall(options, (req) =>
    guard(() => orgAdminsRevoke(req.auth?.rawToken, req.data, realRuntime())),
  ),
};

/** Blocking sign-in: denies anyone without an active roster record (R-ACC-010). */
export const beforeSignIn: BlockingFunction = beforeUserSignedIn(async (event) => {
  const info = event.additionalUserInfo;
  const raw = {
    tenantId: event.data?.tenantId,
    uid: event.data?.uid ?? '',
    signInProviderId: info?.providerId,
    providerData: event.data?.providerData?.map((p) => ({ providerId: p.providerId, uid: p.uid })),
    attributes: info?.profile as Record<string, unknown> | undefined,
  };
  const decision = await guard(() => signIn(toSignInEvent(raw), realRuntime()));
  return { sessionClaims: decision.claims };
});

/** Calendar and Booking callables report their own typed errors (appCode, and reason for Booking). */
async function guardWith<T>(
  map: (e: unknown) => {
    code: FunctionsErrorCode;
    message: string;
    appCode?: string;
    reason?: string;
  },
  work: () => Promise<T>,
): Promise<T> {
  try {
    return await work();
  } catch (error) {
    const { code, message, appCode, reason } = map(error);
    throw new HttpsError(code, message, { appCode, reason });
  }
}
const calendar = <T>(work: () => Promise<T>) => guardWith(calendarCallableCode, work);
const booking = <T>(work: () => Promise<T>) => guardWith(bookingCallableCode, work);
const bookingRuntimes = () => ({ identity: realRuntime(), booking: realBookingRuntime() });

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
};

export const busy = {
  add: onCall(options, (req) =>
    calendar(() => busyAdd(req.auth?.rawToken, req.data, realCalendarRuntime())),
  ),
  remove: onCall(options, (req) =>
    calendar(() => busyRemove(req.auth?.rawToken, req.data, realCalendarRuntime())),
  ),
};

export const slots = {
  claim: onCall(options, (req) =>
    booking(() => slotsClaim(req.auth?.rawToken, req.data, bookingRuntimes())),
  ),
  claimAny: onCall(options, (req) =>
    booking(() => slotsClaimAny(req.auth?.rawToken, req.data, bookingRuntimes())),
  ),
  assignments: onCall(options, (req) =>
    booking(() => eventAssignments(req.auth?.rawToken, req.data, bookingRuntimes())),
  ),
  drops: onCall(options, (req) =>
    booking(() => unitDrops(req.auth?.rawToken, req.data, bookingRuntimes())),
  ),
  drop: onCall(options, (req) =>
    booking(() => slotsDrop(req.auth?.rawToken, req.data, bookingRuntimes())),
  ),
  hold: onCall(options, (req) =>
    booking(() => slotsHold(req.auth?.rawToken, req.data, bookingRuntimes())),
  ),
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

/** Import callables report their own typed errors (appCode shows the right screen). */
const importing = <T>(work: () => Promise<T>) => guardWith(importCallableCode, work);
const importRuntimes = () => ({ identity: realRuntime(), imports: realImportDeps() });

export const imports = {
  start: onCall(options, (req) =>
    importing(() => importsStart(req.auth?.rawToken, req.data, importRuntimes())),
  ),
  issues: onCall(options, (req) =>
    importing(() => importsIssues(req.auth?.rawToken, req.data, importRuntimes())),
  ),
  fix: onCall(options, (req) =>
    importing(() => importsFix(req.auth?.rawToken, req.data, importRuntimes())),
  ),
  commit: onCall(options, (req) =>
    importing(() => importsCommit(req.auth?.rawToken, req.data, importRuntimes())),
  ),
  previewRemovals: onCall(options, (req) =>
    importing(() => importsPreviewRemovals(req.auth?.rawToken, req.data, importRuntimes())),
  ),
  reinstate: onCall(options, (req) =>
    importing(() => importsReinstate(req.auth?.rawToken, req.data, importRuntimes())),
  ),
};
