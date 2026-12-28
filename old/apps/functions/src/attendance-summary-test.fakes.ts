import type { Ctx } from '@scheduler/engine-identity';
import type { ReportScope } from '@scheduler/engine-reporting';

export const ORG = 'o1';
export const UNIT = `orgs/${ORG}/units/u1`;
export const EVENT = `${UNIT}/events/e1`;
export const START = Date.UTC(2027, 3, 1, 17, 0);
export const END = START + 110 * 60_000;
export const iso = (ms: number) => new Date(ms).toISOString();
export const RANGE = { fromMs: START - 3_600_000, toMs: START + 3_600_000 };

export const slot = (state = 'assigned') => ({
  state,
  unitId: 'u1',
  eventId: 'e1',
  offeringId: 'off1',
  startsAt: iso(START),
  endsAt: iso(END),
  locationIds: ['r1'],
  held: false,
  creditMinutes: 150,
  closeOutBlocked: false,
  checkInClosesAt: iso(START + 10 * 60_000),
  version: 2,
  createdAt: iso(START - 1e9),
  updatedAt: iso(START - 1e9),
  updatedBy: 'system',
});
export const checkin = (pid: string, over: object = {}) => ({
  eventId: 'e1',
  personId: pid,
  unitId: 'u1',
  hostIds: ['h1'],
  status: 'present',
  method: 'code',
  at: iso(START - 600_000),
  hostConfirmedAt: null,
  confirmedBy: null,
  reasonCode: null,
  firstCodeShownAt: null,
  contest: null,
  correction: null,
  updatedAt: iso(START - 600_000),
  updatedBy: 'system',
  ...over,
});

function ownBooking(): object {
  return {
    assignments: [
      {
        slotPath: `${EVENT}/slots/s1`,
        unitId: 'u1',
        eventId: 'e1',
        startsAt: START,
        endsAt: END,
        minutes: 150,
        bufferMinutes: 0,
        eventVersion: 1,
      },
    ],
    busyIntervals: [],
    enrolledOfferingIds: [],
    pendingSurveyCount: 0,
    pending: [],
    activeHold: null,
    holdsDayKey: null,
    holdsToday: 0,
    version: 1,
    updatedAt: iso(START - 1e9),
    updatedBy: 'system',
  };
}

function seedDocs(docs: Map<string, object>): void {
  docs.set(EVENT, { offeringId: 'off1', kind: 'Midterm 2', status: 'locked' });
  docs.set(`${UNIT}/offerings/off1`, { subject: 'CS', catalog: '160', termId: 't1' });
  ['w1', 'w2', 'w3', 'w4'].forEach((w, i) => {
    const s = `${EVENT}/slots/s${i + 1}`;
    docs.set(s, slot(w === 'w4' ? 'open' : 'assigned'));
    docs.set(`${s}/private/assignment`, {
      assigneeId: w === 'w4' ? null : w,
      hostIds: ['h1'],
      claimedAt: iso(START - 1e9),
    });
  });
  docs.set(`${UNIT}/checkins/e1_w1`, checkin('w1'));
  docs.set(
    `${UNIT}/checkins/e1_w2`,
    checkin('w2', { status: 'no_check_in', method: null, at: null }),
  );
  docs.set(
    `${UNIT}/checkins/e1_w3`,
    checkin('w3', { method: 'host', confirmedBy: 'h1', hostConfirmedAt: iso(END + 3_600_000) }),
  );
  docs.set(`orgs/${ORG}/people/w1/booking/t1`, ownBooking());
}

export function world(): { scope: ReportScope; audit: object[]; docs: Map<string, object> } {
  const docs = new Map<string, object>();
  const audit: object[] = [];
  seedDocs(docs);
  const list = (col: string) =>
    [...docs.keys()]
      .filter((p) => p.startsWith(`${col}/`) && !p.slice(col.length + 1).includes('/'))
      .sort();
  const rows = (col: string, ids: string[]) =>
    ids.map((p) => ({ id: p.slice(col.length + 1), data: structuredClone(docs.get(p)) }));
  const tx = {
    get: (p: string) => Promise.resolve(structuredClone(docs.get(p))),
    list: (col: string) => Promise.resolve(rows(col, list(col))),
    listPage: (col: string, o: { where?: { field: string; equals: string }; limit: number }) =>
      Promise.resolve(
        rows(
          col,
          list(col)
            .filter(
              (p) =>
                !o.where ||
                (docs.get(p) as Record<string, unknown>)[o.where.field] === o.where.equals,
            )
            .slice(0, o.limit),
        ),
      ),
  };
  let n = 0;
  const scope = {
    tx,
    hoursTx: tx,
    auditTx: {
      get: () => Promise.resolve(undefined),
      create: (_p: string, d: object) => void audit.push(d),
    },
    now: () => new Date(START + 7_200_000),
    newId: () => `id${++n}`,
  } as unknown as ReportScope;
  return { scope, audit, docs };
}

export const admin: Ctx = { orgId: ORG, pid: 'a1', oa: false, units: { u1: ['unit_admin'] } };
export const lister = () => Promise.resolve({ ids: ['e1'] });
