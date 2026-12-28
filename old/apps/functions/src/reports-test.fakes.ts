import type { Ctx } from '@scheduler/engine-identity';
import type { ExportStore, ReportScope, ShiftFact, ShiftSource } from '@scheduler/engine-reporting';
import { reportCopy } from '@scheduler/pack-proctoring';
import type { ReportRuntime, ReportRuntimes } from './reports-handlers';

export const UNIT = 'orgs/o1/units/u1';
export const NOW = Date.UTC(2027, 3, 1, 19, 0);

/** Committed documents, and a `transact` that applies the audit creates only if the work succeeds. */
export class MiniStore {
  readonly docs = new Map<string, object>();
  readonly audit: object[] = [];
  failCommit = false;
  transactions = 0;

  constructor() {
    this.docs.set('orgs/o1', { status: 'active' });
    this.docs.set('orgs/o1/public/profile', { timezone: 'America/Los_Angeles' });
    this.docs.set('orgs/o1/policy/current', {
      softWeeklyMinutes: 1200,
      hardWorkWeeklyMinutes: 1200,
      workweekStartDay: 1,
    });
    this.docs.set(UNIT, { name: 'Computer Science' });
    this.docs.set('orgs/o1/people/w1', { displayName: 'Avery Quinn' });
  }

  runtime(): ReportRuntime {
    return {
      snapshot: (fn) =>
        fn({ get: <D>(p: string) => Promise.resolve(this.docs.get(p) as D | undefined) }),
      transact: async (fn) => {
        this.transactions += 1;
        const creates: object[] = [];
        const get = <D>(p: string) => Promise.resolve(this.docs.get(p) as D | undefined);
        const scope = {
          tx: { get },
          hoursTx: { get },
          auditTx: { get, create: (_p: string, d: object) => void creates.push(d) },
          now: () => new Date(NOW),
          newId: () => `id${creates.length}`,
        } as unknown as ReportScope;
        const result = await fn(scope);
        if (this.failCommit) throw new Error('ABORTED');
        this.audit.push(...creates);
        return result;
      },
    };
  }
}

export const unitAdmin: Ctx = { orgId: 'o1', pid: 'a1', oa: false, units: { u1: ['unit_admin'] } };

export const shift = (over: Partial<ShiftFact> = {}): ShiftFact => ({
  personId: 'w1',
  eventId: 'e1',
  slotPath: `${UNIT}/events/e1/slots/s1`,
  course: 'CS 160',
  title: 'Midterm 2',
  startsAt: Date.UTC(2027, 3, 1, 17, 0),
  endsAt: Date.UTC(2027, 3, 1, 18, 50),
  creditMinutes: 150,
  status: 'present',
  method: 'code',
  checkedInAt: Date.UTC(2027, 3, 1, 16, 50),
  confirmedByRole: null,
  changeableUntil: null,
  changedAt: null,
  contestRef: null,
  ...over,
});

export function runtimesOf(store: MiniStore, ctx: Ctx = unitAdmin) {
  const puts: string[] = [];
  const bucket: ExportStore = {
    put: (name) => Promise.resolve(void puts.push(name)),
    signedUrl: (name, _f, at) => Promise.resolve(`https://files.example/${name}?exp=${at}`),
    list: () => Promise.resolve({ objects: [], next: undefined }),
    remove: () => Promise.resolve(),
  };
  const source: ShiftSource = {
    unitShifts: () => Promise.resolve({ facts: [shift()], truncated: false }),
    ownShifts: () => Promise.resolve({ facts: [shift()], truncated: false }),
  };
  const rt: ReportRuntimes = {
    identity: { transact: () => Promise.resolve(ctx) } as never,
    report: store.runtime(),
    source,
    events: () => Promise.resolve({ ids: [] }),
    store: bucket,
    copy: reportCopy(),
    newId: () => 'file1',
  };
  return { rt, puts };
}
