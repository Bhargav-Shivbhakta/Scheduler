import { deleteExpiredExports } from '@scheduler/engine-reporting';
import { expect, it } from 'vitest';
import { slotsClaim } from './api-claim';
import { MAX_RECORD_ROWS, NOTICE, reportsMyRecords } from './reports-my-records';
import type { RecordsRuntimes } from './reports-my-records';
import { EVENT_PATH, NOW, iso, ledgerOf, makeApi } from './api-world.fakes';
import type { ApiWorld } from './api-world.fakes';

function setup() {
  const w = makeApi();
  const files = new Map<string, string>();
  const rt: RecordsRuntimes = {
    ...w.rt,
    newId: () => 'file1',
    store: {
      put: (name: string, text: string) => Promise.resolve(void files.set(name, text)),
      signedUrl: (name: string, _f: string, at: number) =>
        Promise.resolve(`https://files.test/${name}?exp=${at}`),
      list: () => Promise.resolve({ objects: [], next: undefined }),
      remove: () => Promise.resolve(),
    } satisfies RecordsRuntimes['store'],
  };
  return { w, rt, files };
}
const failure = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as { code: string; message: string; details?: Record<string, number> };
  }
  throw new Error('expected failure');
};
const audits = (w: ApiWorld) =>
  w.store.paths('orgs/o1/audit/').map((p) => w.store.at(p) as Record<string, unknown>);

it('[R-API-019] [R-API-008] reports.myRecords: exports own records with the notice row, behind a link of at most 15 minutes', async () => {
  const { w, rt, files } = setup();
  await slotsClaim('tok', { eventPath: EVENT_PATH }, w.rt);
  const out = await reportsMyRecords('tok', {}, rt);
  expect(out.fileName).toBe('my-records.csv');
  expect(Date.parse(out.expiresAt) - Date.now()).toBeLessThanOrEqual(15 * 60_000);
  const csv = [...files.values()][0] as string;
  expect(csv).toContain(NOTICE.split(' {created}')[0] as string);
  expect(csv).toContain('Hours here are not official');
  expect(csv).toContain('not_enrolled_confirmation');
  expect(csv).toContain('shift');
  expect([...files.keys()][0]).toBe('exports/o1/u1/file1.csv');
});

it('[R-API-008] reports.myRecords: holds only the caller’s own rows, never another worker’s', async () => {
  const { w, rt, files } = setup();
  w.store.seed(ledgerOf('w2'), {
    allocatedByUnit: {},
    workMinutes: 60,
    entries: [{ slotPath: 'orgs/o1/units/u1/events/e1/slots/s9', unitId: 'u1', minutes: 60 }],
    version: 1,
  });
  await reportsMyRecords('tok', {}, rt);
  expect([...files.values()][0]).not.toContain('s9');
});

it('[R-API-008] reports.myRecords: logs one self disclosure with the export purpose', async () => {
  const { w, rt } = setup();
  await reportsMyRecords('tok', {}, rt);
  const reads = audits(w).filter((a) => JSON.stringify(a).includes('export'));
  expect(reads).toHaveLength(1);
  expect(JSON.stringify(reads[0])).toContain('enrolmentConfirmation');
});

it('[R-API-008] reports.myRecords: allows one export every 10 minutes per person', async () => {
  const { w, rt } = setup();
  await reportsMyRecords('tok', {}, rt);
  const e = await failure(reportsMyRecords('tok', {}, rt));
  expect(e.code).toBe('RATE_LIMITED');
  expect(e.details?.['retryAfterMs']).toBe(10 * 60_000);
  w.as('w2');
  await expect(reportsMyRecords('tok', {}, rt)).resolves.toBeDefined();
  w.as('w1');
  w.clock = NOW + 10 * 60_000;
  await expect(reportsMyRecords('tok', {}, rt)).resolves.toBeDefined();
});

it('[R-API-019] [R-API-008] reports.myRecords: neutralises formula cells so a spreadsheet never runs them', async () => {
  const { w, rt, files } = setup();
  w.store.seed(ledgerOf('w1'), {
    allocatedByUnit: {},
    workMinutes: 1,
    entries: [{ slotPath: 'orgs/o1/units/u1/events/e1/slots/s1', unitId: 'u1', minutes: 1 }],
    version: 1,
  });
  w.store.seed('orgs/o1/units/u1/overcapRequests/q1', {
    personId: 'w1',
    state: '=HYPERLINK("x")',
    createdAt: iso(NOW),
    expiresAt: '+1',
    requestedMinutes: 5,
  });
  await reportsMyRecords('tok', {}, rt);
  const csv = [...files.values()][0] as string;
  expect(csv).toContain("'=HYPERLINK");
  expect(csv).not.toMatch(/(^|,)=HYPERLINK/m);
});

it('[R-API-019] [R-API-008] reports.myRecords: adds the trial line in a trial organization, and fails closed without an end date', async () => {
  const { w, rt, files } = setup();
  w.store.seed('orgs/o1', {
    slug: 'a',
    status: 'active',
    kind: 'trial',
    trialEndsAt: '2027-05-02T00:30:00.000Z',
  });
  await reportsMyRecords('tok', {}, rt);
  expect([...files.values()][0]).toContain(
    'Trial data, deleted on May 1, 2027 (America/Los_Angeles).',
  );
  w.store.seed('orgs/o1', { slug: 'a', status: 'active', kind: 'trial' });
  w.as('w2');
  expect((await failure(reportsMyRecords('tok', {}, rt))).code).toBe('RECORD_INVALID');
});

it('[R-API-008] reports.myRecords: refuses a caller with no worker unit, fields, and a signed-out caller', async () => {
  const { w, rt } = setup();
  w.as('h1', 'host');
  expect((await failure(reportsMyRecords('tok', {}, rt))).code).toBe('NOT_AUTHORIZED');
  w.as('w1');
  expect((await failure(reportsMyRecords('tok', { a: 1 }, rt))).message).toBe(
    'The request is not valid.',
  );
  w.ctx = null;
  expect((await failure(reportsMyRecords('tok', {}, rt))).code).toBe('SESSION_EXPIRED');
});

it('[R-API-008] reports.myRecords: refuses more rows than the limit', async () => {
  const { w, rt } = setup();
  w.store.seed('orgs/o1/people/w1/booking/t1', {
    ...w.store.at('orgs/o1/people/w1/booking/t1'),
    enrolledOfferingIds: Array.from({ length: MAX_RECORD_ROWS + 1 }, (_, i) => `o${i}`),
  });
  expect((await failure(reportsMyRecords('tok', {}, rt))).code).toBe('EXPORT_TOO_LARGE');
});

it('[R-API-008] reports.myRecords: pages through every confirmation, not just the first 200', async () => {
  const { w, rt, files } = setup();
  for (let i = 0; i < 450; i++)
    w.store.seed(`orgs/o1/people/w1/enrolmentConfirmations/off${String(i).padStart(4, '0')}__t1`, {
      confirmedAt: 1000 + i,
    });
  await reportsMyRecords('tok', {}, rt);
  const csv = [...files.values()][0] as string;
  expect(csv.split('not_enrolled_confirmation').length - 1).toBe(451); // 450 here + the one the fixture already holds
  expect(csv).toContain('off0449__t1');
});

it('[R-API-008] reports.myRecords: refuses, with its own code, when the confirmations alone pass the limit', async () => {
  const { w, rt, files } = setup();
  for (let i = 0; i <= MAX_RECORD_ROWS; i++)
    w.store.seed(`orgs/o1/people/w1/enrolmentConfirmations/c${String(i).padStart(5, '0')}__t1`, {
      confirmedAt: 1,
    });
  const out = await failure(reportsMyRecords('tok', {}, rt));
  expect(out.code).toBe('EXPORT_TOO_LARGE');
  expect(files.size).toBe(0);
});

it('[R-API-009] the link lasts at most 15 minutes and the file is deleted after 24 hours with a destruction record', async () => {
  const { w, rt, files } = setup();
  const out = await reportsMyRecords('tok', {}, rt);
  expect(Date.parse(out.expiresAt) - Date.now()).toBeLessThanOrEqual(15 * 60_000);
  expect(out.url).toContain(`exp=${Date.parse(out.expiresAt)}`);
  const name = [...files.keys()][0] as string;
  const removed: string[] = [];
  const store = {
    ...rt.store,
    list: () =>
      Promise.resolve({
        objects: [{ name, createdAt: Date.now() - 25 * 3_600_000 }],
        next: undefined,
      }),
    remove: (n: string) => Promise.resolve(void removed.push(n)),
  };
  const result = await deleteExpiredExports(
    store,
    { transact: (fn) => w.rt.booking.transact(fn) },
    () => new Date(),
  );
  expect(result).toEqual({ deleted: 1, failed: 0 });
  expect(removed).toEqual([name]);
  expect(audits(w).some((a) => a['action'] === 'report.exportDeleted')).toBe(true);
});
