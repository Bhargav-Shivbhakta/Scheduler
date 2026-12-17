import type {
  AlertCandidate,
  AudiencePort,
  DirectoryPort,
  EmailRequest,
  FactsPort,
  FeedItem,
  MailConfig,
  MessageRef,
  PushRequest,
  Recipient,
  RecipientPort,
  StaffingFacts,
} from './ports';
import type { SenderDeps } from './sender';
import { FakeStore } from './testing.store.fakes';
import type { OutboxDoc } from './types';

export const ORG = 'orgA';
export const UNIT = 'u1';
export const EVENT = 'e1';
export const EVENT_PATH = `orgs/${ORG}/units/${UNIT}/events/${EVENT}`;
export const SLOT_PATH = `${EVENT_PATH}/slots/s1`;
/** Wed 2027-03-10 18:00 UTC = 10:00 Pacific. */
export const START = Date.UTC(2027, 2, 10, 18, 0);
export const HOUR = 3_600_000;
export const CONFIG: MailConfig = {
  from: 'Scheduler <no-reply@scheduler.test>',
  replyTo: 'support@scheduler.test',
  privacyUrl: 'https://app.test/privacy',
  settingsUrl: 'https://app.test/settings',
  baseUrl: 'https://app.test',
};
export const FACTS: StaffingFacts = {
  course: 'CS 160',
  kind: 'final',
  day: 'Wed Mar 10',
  time: '10:00',
  room: 'GMCS 333',
  needed: 2,
};

export const ADDRESS = 'worker.one@university.test';
export const TOKEN = 'device-token-secret-1';
/** Values for the `{slots}` of the notice sentences. */
export const SLOTS: Readonly<Record<string, string>> = {
  what: 'CS 160, Wed, Mar 10',
  confirmBy: 'Thu, Mar 11, 11:00 AM',
  contestBy: 'Wed, Mar 31, 10:00 AM',
  unit: 'Computer Science',
  term: 'Spring 2027',
  date: 'Wed, Mar 10',
  shifts: 'Mar 12, Mar 19',
};

export const member = (extra: Partial<Recipient> = {}): Recipient => ({
  member: true,
  email: ADDRESS,
  pushTokens: [TOKEN],
  ...extra,
});

/** Starts Tue 14:00 Pacific (daytime), 20 hours before START. A mutable world with recording ports. */
export class World {
  readonly store = new FakeStore();
  clock = START - 20 * HOUR;
  n = 0;
  readonly people = new Map<string, Recipient>();
  readonly pushes: PushRequest[] = [];
  readonly emails: EmailRequest[] = [];
  readonly logs: [string, object][] = [];
  failEmail: Error | null = null;
  failPush: Error | null = null;
  readonly deadTokens = new Set<string>();
  staffing: StaffingFacts | undefined = FACTS;
  lines: string[] = ['Allocated: 10', 'Scheduled: 4'];
  slots: Record<string, string> = { ...SLOTS };
  hosts: string[] = ['ph1'];
  admins: string[] = ['pa1'];
  orgAdmins: string[] = ['po1'];
  startsAt: string | null = new Date(START).toISOString();
  workers: string[] = ['pw1', 'pw2', 'pw3'];
  candidates: AlertCandidate[] = [];

  constructor() {
    this.store.seed(`orgs/${ORG}/public/profile`, {
      name: 'Org A',
      timezone: 'America/Los_Angeles',
    });
    this.people.set('pw1', member());
  }

  now = (): Date => new Date(this.clock);
  log = (m: string, d: object): void => void this.logs.push([m, d]);
  newId = (): string => `id${String(++this.n).padStart(4, '0')}`;
  run: SenderDeps['run'] = (fn) => this.store.run(fn);

  readonly recipients: RecipientPort = {
    resolve: (_o, pid) =>
      Promise.resolve(this.people.get(pid) ?? { member: false, email: null, pushTokens: [] }),
  };
  readonly facts: FactsPort = {
    staffing: () => Promise.resolve(this.staffing),
    personal: () => Promise.resolve(this.lines),
    slots: () => Promise.resolve(this.slots),
  };
  readonly push = {
    send: (r: PushRequest) => {
      if (this.failPush) return Promise.reject(this.failPush);
      this.pushes.push(r);
      return Promise.resolve(
        this.deadTokens.has(r.token) ? ('invalid_token' as const) : ('sent' as const),
      );
    },
  };
  readonly email = {
    send: (r: EmailRequest) => {
      if (this.failEmail) return Promise.reject(this.failEmail);
      this.emails.push(r);
      return Promise.resolve();
    },
  };
  readonly directory: DirectoryPort = {
    hostsOf: () => Promise.resolve(this.hosts),
    adminsOf: () => Promise.resolve(this.admins),
    startOf: () => Promise.resolve(this.startsAt),
    orgAdminsOf: () => Promise.resolve(this.orgAdmins),
    emailOf: (_o, pid) => Promise.resolve(this.people.get(pid)?.email ?? null),
  };
  readonly audience: AudiencePort = {
    eligibleWorkers: (_o, _t, cursor, limit) => this.page(cursor, limit),
    activeWorkers: (_o, cursor, limit) => this.page(cursor, limit),
  };

  private page(cursor: string | null, limit: number) {
    const from = cursor === null ? 0 : Number(cursor);
    const personIds = this.workers.slice(from, from + limit);
    const next = from + limit < this.workers.length ? String(from + limit) : null;
    return Promise.resolve({ personIds, next });
  }

  readonly index = {
    listDue: (nowIso: string, limit: number): Promise<MessageRef[]> =>
      Promise.resolve(
        this.store
          .paths(`orgs/${ORG}/outbox/`)
          .filter((p) => {
            const d = this.store.at<OutboxDoc>(p) as OutboxDoc;
            return (d.status === 'queued' || d.status === 'sending') && d.sendAfter <= nowIso;
          })
          .slice(0, limit)
          .map((p) => ({ orgId: ORG, id: p.slice(`orgs/${ORG}/outbox/`.length) })),
      ),
  };

  readonly jobs = {
    listOpen: (limit: number): Promise<MessageRef[]> =>
      Promise.resolve(
        this.store
          .paths(`orgs/${ORG}/notificationJobs/`)
          .filter((p) => (this.store.at<{ done: boolean }>(p) as { done: boolean }).done === false)
          .slice(0, limit)
          .map((p) => ({ orgId: ORG, id: p.slice(`orgs/${ORG}/notificationJobs/`.length) })),
      ),
  };

  sender(): SenderDeps {
    return {
      now: this.now,
      newId: this.newId,
      run: this.run,
      index: this.index,
      recipients: this.recipients,
      facts: this.facts,
      push: this.push,
      email: this.email,
      config: CONFIG,
      log: (m, d) => void this.logs.push([m, d]),
    };
  }

  outbox(): OutboxDoc[] {
    return this.store
      .paths(`orgs/${ORG}/outbox/`)
      .map((p) => this.store.at<OutboxDoc>(p) as OutboxDoc);
  }
}

export const feedItem = (n: number): FeedItem => ({
  uid: `s${n}`,
  summary: 'CS 160 final',
  room: 'GMCS 333',
  startsAt: new Date(START + n * HOUR).toISOString(),
  endsAt: new Date(START + (n + 1) * HOUR).toISOString(),
});
