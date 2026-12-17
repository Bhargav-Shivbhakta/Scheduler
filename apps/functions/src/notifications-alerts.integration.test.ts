import { expect, it } from 'vitest';
import type { EmailRequest, PushRequest } from '@scheduler/engine-notifications';
import { holdEndedEvent } from '@scheduler/engine-booking';
import { createAlertSource } from './notifications-alert-source';
import { createAudiencePort } from './notifications-audience';
import { createDirectoryPort, createRecipientPort } from './notifications-adapters';
import { createFactsPort } from './notifications-facts';
import { alertsJob, notificationsConsumer, senderJob } from './notifications-handlers';
import { makeRuntime } from './notifications-runtime.fakes';
import { MemoryFirestore } from './memory-firestore.fakes';
import { EVENT_PATH, HOUR, ORG, SLOT_PATH, START, seedWorld } from './notifications-world.fakes';

type OutboxRow = { kind: string; recipientId: string; status: string };

const rowsOf = (docs: Map<string, object>, prefix: string): [string, Record<string, unknown>][] =>
  [...docs]
    .filter(([p]) => p.startsWith(prefix))
    .map(([p, d]) => [p, d as Record<string, unknown>]);
const idOf = (path: string) => path.split('/').at(-1) as string;

/** The real eligibility, alert-source, facts and recipient adapters over one in-memory database. */
function world() {
  const made = makeRuntime();
  const db = new MemoryFirestore(made.docs);
  seedWorld(db);
  const state = { clock: START - 72 * HOUR };
  const emails: EmailRequest[] = [];
  const pushes: PushRequest[] = [];
  let n = 0;
  const fs = db.asFirestore();
  const now = () => new Date(state.clock);
  const outbox = () => rowsOf(made.docs, `orgs/${ORG}/outbox/`).map(([, d]) => d as OutboxRow);
  const due = () =>
    rowsOf(made.docs, `orgs/${ORG}/outbox/`)
      .filter(([, d]) => d['status'] === 'queued')
      .map(([p]) => ({ orgId: ORG, id: idOf(p) }));
  const open = () =>
    rowsOf(made.docs, `orgs/${ORG}/notificationJobs/`)
      .filter(([, d]) => d['done'] === false)
      .map(([p]) => ({ orgId: ORG, id: idOf(p) }));
  const rt = {
    ...made.rt,
    now,
    newId: () => `id${String(++n).padStart(4, '0')}`,
    recipients: createRecipientPort(fs, now),
    facts: createFactsPort(fs),
    audience: createAudiencePort(fs),
    alerts: createAlertSource(fs),
    directory: createDirectoryPort(fs),
    index: { listDue: () => Promise.resolve(due()) },
    jobs: { listOpen: () => Promise.resolve(open()) },
    push: { send: (r: PushRequest) => (pushes.push(r), Promise.resolve('sent' as const)) },
    email: { send: (r: EmailRequest) => (emails.push(r), Promise.resolve()) },
  };
  return { rt, db, docs: made.docs, state, emails, pushes, outbox };
}
const told = (w: ReturnType<typeof world>, kind: string) =>
  w
    .outbox()
    .filter((m) => m.kind === kind)
    .map((m) => m.recipientId)
    .sort();
const run = async (w: ReturnType<typeof world>) => {
  await alertsJob(w.rt);
  await senderJob(w.rt);
  w.state.clock += 30_000; // a competitive fan-out is released 30 s after its last page (R-NOT-026)
  await senderJob(w.rt);
};

it('[R-ALR-001] [R-ALR-007] at 72 hours only the workers Rules says could claim are alerted, by push and email', async () => {
  const w = world();
  await run(w);
  // w2 is busy at that time and is not told; the host and admin are not workers.
  expect(told(w, 'unfilled_72')).toEqual(['w1', 'w3']);
  expect(w.emails.map((e) => e.to).sort()).toEqual(['w1@u.test', 'w3@u.test']);
  expect(w.pushes).toHaveLength(1);
  const mail = w.emails[0] as EmailRequest;
  expect(mail.subject).toBe('Slots still need people: CS 160 final');
  expect(mail.text).toContain('GMCS 333');
  expect(mail.text).toContain('2 still needed');
});

it('[R-ALR-005] [R-ALR-011] a repeated run sends nothing twice and each threshold is recorded once', async () => {
  const w = world();
  await run(w);
  await run(w);
  expect(w.outbox()).toHaveLength(2);
  expect(w.emails).toHaveLength(2);
  const marks = [...w.docs.keys()].filter((p) => p.includes('/alertMarks/'));
  expect(marks).toEqual([`orgs/${ORG}/alertMarks/e1_t72`]);
});

it('[R-ALR-002] [R-ALR-011] at 48 hours it repeats, and a threshold Calendar already passed is never sent', async () => {
  const w = world();
  await run(w);
  w.state.clock = START - 48 * HOUR;
  await run(w);
  expect([...new Set(w.outbox().map((m) => m.kind))].sort()).toEqual([
    'unfilled_48',
    'unfilled_72',
  ]);
  w.state.clock = START - 25 * HOUR;
  w.db.seed(EVENT_PATH, { ...(w.docs.get(EVENT_PATH) as object), alertsSent: [72, 48, 24] });
  await run(w);
  expect(told(w, 'unfilled_24')).toEqual([]);
  expect(w.docs.has(`orgs/${ORG}/alertMarks/e1_t24`)).toBe(false);
});

it('[R-ALR-011] the 24 hour alert also tells the host and the unit admin by email only', async () => {
  const w = world();
  w.state.clock = START - 24 * HOUR;
  await run(w);
  expect(told(w, 'host_unfilled_24')).toEqual(['h1']);
  expect(told(w, 'admin_unfilled_24')).toEqual(['a1']);
  expect(w.emails.map((e) => e.to)).toEqual(expect.arrayContaining(['h1@u.test', 'a1@u.test']));
});

it('[R-ALR-004] no alert goes out once every slot is taken', async () => {
  const w = world();
  for (const n of [1, 2]) {
    const path = `${EVENT_PATH}/slots/s${n}`;
    w.db.seed(path, { ...(w.docs.get(path) as object), state: 'assigned' });
  }
  await run(w);
  expect(w.outbox()).toEqual([]);
});

it('[R-NOT-003] [R-CLM-001] a locked event opens its slots to eligible workers only, not host or admin', async () => {
  const w = world();
  w.state.clock = START - 7 * 24 * HOUR;
  w.db.seed(`orgs/${ORG}/domainEvents/ev1`, {
    type: 'event.locked',
    payload: { path: EVENT_PATH },
    at: 'x',
  });
  expect(await notificationsConsumer(ORG, 'ev1', w.rt)).toBe('applied');
  await senderJob(w.rt);
  w.state.clock += 30_000;
  await senderJob(w.rt);
  expect(told(w, 'slots_open')).toEqual(['w1', 'w3']);
  expect(w.emails.every((e) => e.to !== 'h1@u.test' && e.to !== 'a1@u.test')).toBe(true);
  expect(w.pushes).toHaveLength(1);
});

// the event Booking builds when an over-20 hold ends, read by the real handler (R-NOT-040, T-63)
it('[R-NOT-040] [R-HRS-029] a slot whose over-20 hold ended is re-offered to the eligible workers only, and no host or admin is told', async () => {
  const w = world();
  const event = holdEndedEvent(SLOT_PATH, 'withdrawn');
  w.db.seed(`orgs/${ORG}/domainEvents/ev2`, { ...event, at: 'x' });
  expect(await notificationsConsumer(ORG, 'ev2', w.rt)).toBe('applied');
  await senderJob(w.rt);
  w.state.clock += 30_000;
  await senderJob(w.rt);
  expect(told(w, 'slot_reopened')).toEqual(['w1', 'w3']);
  expect(w.outbox().every((m) => !m.kind.startsWith('host_') && !m.kind.startsWith('admin_'))).toBe(
    true,
  );
});
