import { expect, it } from 'vitest';
import { enqueue } from './enqueue';
import { providerKey } from './hash';
import { updatePrefs } from './prefs';
import { doc, queue, sendOnce } from './sender.fakes';
import { ADDRESS, EVENT_PATH, member, ORG, TOKEN, World } from './testing.ports.fakes';
import { TEMPLATES, type TemplateKind } from './templates';

const message = {
  eventId: 'e1',
  kind: 'unfilled_72',
  recipientId: 'pw1',
  unitId: 'u1',
  data: { path: EVENT_PATH },
};
const ID = `orgs/${ORG}/outbox/e1_unfilled_72_pw1`;
const ctx = { orgId: ORG, pid: 'pw1', oa: false, units: {} };

it('[R-NOT-015] the message commits with the change that caused it, or not at all', async () => {
  const w = new World();
  await expect(
    w.run(async (tx) => {
      tx.set(`orgs/${ORG}/units/u1/events/e1`, { status: 'locked' });
      await enqueue(tx, ORG, message, w);
      throw new Error('the change failed');
    }),
  ).rejects.toThrow('the change failed');
  expect(w.store.at(ID)).toBeUndefined();
  expect(w.store.at(`orgs/${ORG}/units/u1/events/e1`)).toBeUndefined();
  await w.run(async (tx) => {
    tx.set(`orgs/${ORG}/units/u1/events/e1`, { status: 'locked' });
    await enqueue(tx, ORG, message, w);
  });
  expect(w.store.at(ID)).toMatchObject({ status: 'queued' });
});

it('[R-NOT-015] a transaction that is retried after contention queues one message', async () => {
  const w = new World();
  w.store.seed(`orgs/${ORG}/units/u1/state`, { n: 0 });
  let attempts = 0;
  w.store.onBeforeCommit = () => w.store.seed(`orgs/${ORG}/units/u1/state`, { n: 1 });
  await w.run(async (tx) => {
    attempts += 1;
    await tx.get(`orgs/${ORG}/units/u1/state`);
    await enqueue(tx, ORG, message, w);
  });
  expect(attempts).toBe(2);
  expect(w.outbox()).toHaveLength(1);
});

it('[R-NOT-016] two senders running at once deliver each message once', async () => {
  const w = new World();
  for (const who of ['pw1', 'pw2', 'pw3']) {
    w.people.set(who, member());
    await queue(w, 'unfilled_72', {}, who);
  }
  const [a, b] = await Promise.all([sendOnce(w), sendOnce(w)]);
  expect(a.sent + b.sent).toBe(3);
  const expected = ['pw1', 'pw2', 'pw3'].map((p) => providerKey(`e1_unfilled_72_${p}`, 'email'));
  expect(w.emails.map((e) => e.key).sort()).toEqual(expected.sort());
  expect(new Set(w.emails.map((e) => e.key)).size).toBe(3);
  expect(w.pushes).toHaveLength(3);
});

it('[R-NOT-016] a run leases at most 500 messages and the rest wait for the next run', async () => {
  const w = new World();
  for (let i = 0; i < 502; i += 1) {
    w.people.set(`p${i}`, member({ pushTokens: [] }));
    w.store.seed(`orgs/${ORG}/outbox/e1_removal_notice_p${i}`, {
      eventId: 'e1',
      kind: 'removal_notice',
      recipientId: `p${i}`,
      unitId: 'u1',
      data: { unitId: 'u1' },
      startsAt: null,
      channels: ['email'],
      delivered: [],
      skipped: [],
      status: 'queued',
      sendAfter: new Date(w.clock - i).toISOString(),
      leaseUntil: null,
      attempts: 0,
      createdAt: '',
      updatedAt: '',
    });
  }
  const first = await sendOnce(w);
  expect(first).toMatchObject({ due: 500, sent: 500 });
  expect(await sendOnce(w)).toMatchObject({ due: 2, sent: 2 });
});

it('[R-NOT-001] every message goes by email, and by push as well when the person has a device', async () => {
  const w = new World();
  w.people.set('pw2', member({ pushTokens: [] }));
  await queue(w, 'unfilled_72', {}, 'pw1');
  await queue(w, 'unfilled_72', {}, 'pw2');
  await sendOnce(w);
  expect(w.emails).toHaveLength(2);
  expect(w.pushes.map((p) => p.key)).toEqual([providerKey('e1_unfilled_72_pw1', 'push0')]);
});

it('[R-NOT-009] a person mutes a non-urgent kind and the sender skips it; urgent ones still arrive', async () => {
  const w = new World();
  const prefs = {
    push: true,
    email: true,
    quietHours: null,
    mutedKinds: ['slots_open'],
    digest: 'weekly',
  };
  await w.run((tx) => updatePrefs(ctx, prefs as never, tx, w));
  await queue(w, 'slots_open', { data: { path: EVENT_PATH } });
  await queue(w, 'unfilled_72');
  await sendOnce(w);
  expect(doc(w, `orgs/${ORG}/outbox/e1_slots_open_pw1`).status).toBe('suppressed');
  expect(doc(w, ID).status).toBe('sent');
  expect(w.emails).toHaveLength(1);
});

it('[R-NOT-017] no message sent to anyone carries a name, an address or another person detail', async () => {
  const w = new World();
  w.lines = ['Allocated: 10'];
  for (const kind of Object.keys(TEMPLATES) as TemplateKind[]) {
    const data = Object.fromEntries(
      TEMPLATES[kind].fields.map((f) => [
        f,
        f === 'path' ? EVENT_PATH : f === 'outcome' ? 'present' : 'u1',
      ]),
    );
    await queue(w, kind, { data });
  }
  await sendOnce(w);
  const out = JSON.stringify([w.emails, w.pushes]);
  expect(w.emails).toHaveLength(Object.keys(TEMPLATES).length);
  expect(out).not.toContain('pw1');
  expect(out).not.toContain('e1_');
  expect(out.match(/@/g)).toHaveLength(Object.keys(TEMPLATES).length * 3); // To, From and Reply-To only
  expect(out).not.toContain('Lovelace');
});

it('[R-ALR-008] alert messages come from the platform address and name no other worker', async () => {
  const w = new World();
  await queue(w);
  await sendOnce(w);
  expect(w.emails[0]?.from).toBe('Scheduler <no-reply@scheduler.test>');
  expect(w.emails[0]?.to).toBe(ADDRESS);
  expect(w.emails[0]?.text).not.toMatch(/pw[0-9]|@university/);
  expect(w.pushes[0]?.token).toBe(TOKEN);
  expect(JSON.stringify(w.pushes[0]?.body)).not.toContain('pw');
});
