import { READY_SCHEDULE } from '@scheduler/engine-reporting';
import { reportCopy } from '@scheduler/pack-proctoring';
import { defineString } from 'firebase-functions/params';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { onDocumentCreated } from 'firebase-functions/v2/firestore';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { createShiftSource } from './attendance-summary-source';
import {
  consumeForReports,
  reportsCallableCode,
  reportsCoverage,
  reportsForecast,
  reportsHours,
  reportsMySummary,
  reportsNoExams,
  reportsOverCap,
  reportsWeeklySummary,
  reportsWeeklySummaryCsv,
  runExportCleanup,
  runSummaryReady,
} from './reports-handlers';
import type { ReportRuntimes } from './reports-handlers';
import {
  bucketStore,
  firestoreEventLister,
  firestoreReadySource,
  newReportId,
  realReportRuntime,
} from './reports-wiring';
import { realRuntime } from './wiring';
import { UNBOUND } from './pepper-bound';
import { apiCallableCode } from './api-errors';
import { guardWith } from './guard-with';
import { reportsMyRecords } from './reports-my-records';
import { realApiRuntimes } from './api-wiring';

/** The private export bucket's name is a deployment setting, never in code. */
const REPORTS_BUCKET = defineString('REPORTS_BUCKET');
const options = { enforceAppCheck: true } as const;

async function report<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    const { code, message, appCode } = reportsCallableCode(error);
    throw new HttpsError(code, message, { appCode });
  }
}

function runtimes(): ReportRuntimes {
  const events = firestoreEventLister();
  return {
    identity: realRuntime(UNBOUND),
    report: realReportRuntime(),
    source: createShiftSource(events),
    events,
    store: bucketStore(REPORTS_BUCKET.value()),
    copy: reportCopy(),
    newId: newReportId,
  };
}

/** Deployed names: reports-weeklySummary, reports-weeklySummaryCsv, reports-mySummary, and so on. */
export const reports = {
  weeklySummary: onCall(options, (req) =>
    report(() => reportsWeeklySummary(req.auth?.rawToken, req.data, runtimes())),
  ),
  weeklySummaryCsv: onCall(options, (req) =>
    report(() => reportsWeeklySummaryCsv(req.auth?.rawToken, req.data, runtimes())),
  ),
  mySummary: onCall(options, (req) =>
    report(() => reportsMySummary(req.auth?.rawToken, req.data, runtimes())),
  ),
  myRecords: onCall(options, (req) =>
    guardWith(
      apiCallableCode,
      () =>
        reportsMyRecords(req.auth?.rawToken, req.data, {
          ...realApiRuntimes(),
          store: runtimes().store,
          newId: newReportId,
        }),
      'reports-myRecords',
    ),
  ),
  coverage: onCall(options, (req) =>
    report(() => reportsCoverage(req.auth?.rawToken, req.data, runtimes())),
  ),
  forecast: onCall(options, (req) =>
    report(() => reportsForecast(req.auth?.rawToken, req.data, runtimes())),
  ),
  hours: onCall(options, (req) =>
    report(() => reportsHours(req.auth?.rawToken, req.data, runtimes())),
  ),
  overCap: onCall(options, (req) =>
    report(() => reportsOverCap(req.auth?.rawToken, req.data, runtimes())),
  ),
  noExams: onCall(options, (req) =>
    report(() => reportsNoExams(req.auth?.rawToken, req.data, runtimes())),
  ),
};

/** Tells coordinators a summary is ready (period close + 24 h); only IDs travel (R-RPT-006). */
export const reportsReady = onSchedule(READY_SCHEDULE, async () => {
  await runSummaryReady(firestoreReadySource(), realReportRuntime(), () => new Date());
});

/** Deletes exports after 24 hours and writes a destruction record for each. */
export const reportsExportCleanup = onSchedule('every 60 minutes', async () => {
  await runExportCleanup(
    bucketStore(REPORTS_BUCKET.value()),
    realReportRuntime(),
    () => new Date(),
  );
});

/** Sends the one content-free "updated" notice when a closed part's check-in changes (R13-6 c). */
export const reportsConsumer = onDocumentCreated(
  { document: 'orgs/{orgId}/domainEvents/{id}', retry: true },
  async (event) => {
    const doc = event.data?.data();
    if (doc === undefined) return;
    await consumeForReports(event.params.orgId, doc, realReportRuntime(), () => new Date());
  },
);
