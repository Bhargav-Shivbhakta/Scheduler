import { expect, it } from 'vitest';
import { providerKey } from './hash';
import { doc, MINUTE, queue, sendOnce } from './sender.fakes';
import { processMessage } from './sender';
import { ADDRESS, EVENT_PATH, member, ORG, TOKEN, World } from './testing.ports.fakes';
import { TEMPLATES } from './templates';

const ref = (id: string) => ({ orgId: ORG, id });

it('[R-NOT-016] sends push and email once and marks the message sent', async () => {
  const w = new World();
  const path = await queue(w);
  const out = await sendOnce(w);
  expect(out).toMatchObject({ due: 1, sent: 1 });
  expect(doc(w, path)).toMatchObject({
    status: 'sent',
    delivered: ['email', 'push'],
    leaseUntil: null,
  });
  expect(w.emails).toHaveLength(1);
  expect(w.pushes).toHaveLength(1);
  expect(w.emails[0]).toMatchObject({
    to: ADDRESS,
    key: providerKey('e1_unfilled_72_pw1', 'email'),
  });
  expect(w.pushes[0]).toMatchObject({
    token: TOKEN,
    key: providerKey('e1_unfilled_72_pw1', 'push0'),
  });
  expect((await sendOnce(w)).due).toBe(0);
});

it('[R-NOT-016] the sender takes a 60 second lease and a second sender skips the message', async () => {
  const w = new World();
  const path = await queue(w);
  w.emails.length = 0;
  let second: string | undefined;
  const real = w.email.send;
  w.email.send = async (r) => {
    second = await processMessage(w.sender(), ref('e1_unfilled_72_pw1'));
    return real(r);
  };
  await sendOnce(w);
  expect(second).toBe('skipped');
  expect(w.emails).toHaveLength(1);
  expect(doc(w, path).attempts).toBe(1);
});

it('[R-NOT-016] a crashed sender lease expires and the message is sent again, once', async () => {
  const w = new World();
  const path = await queue(w);
  w.store.seed(path, {
    ...doc(w, path),
    status: 'sending',
    attempts: 1,
    leaseUntil: new Date(w.clock + MINUTE).toISOString(),
    sendAfter: new Date(w.clock + MINUTE).toISOString(),
  });
  expect((await sendOnce(w)).due).toBe(0);
  w.clock += MINUTE;
  expect(await sendOnce(w)).toMatchObject({ due: 1, sent: 1 });
  expect(doc(w, path)).toMatchObject({ status: 'sent', attempts: 2 });
});

it('[R-NOT-016] never leases a message that is still leased, sent or cancelled', async () => {
  const w = new World();
  const path = await queue(w);
  const base = doc(w, path);
  for (const status of ['sent', 'cancelled', 'failed', 'suppressed'])
    w.store.seed(path, { ...base, status });
  expect(await processMessage(w.sender(), ref('e1_unfilled_72_pw1'))).toBe('skipped');
  const later = new Date(w.clock + 5 * MINUTE).toISOString();
  w.store.seed(path, { ...base, status: 'sending', leaseUntil: later, sendAfter: later });
  expect(await processMessage(w.sender(), ref('e1_unfilled_72_pw1'))).toBe('skipped');
  w.store.seed(path, { ...base, sendAfter: later });
  expect(await processMessage(w.sender(), ref('e1_unfilled_72_pw1'))).toBe('skipped');
  expect(await processMessage(w.sender(), ref('missing_unfilled_72_pw1'))).toBe('skipped');
  expect(w.emails).toHaveLength(0);
});

it('[R-NOT-016] retries with back-off of 1, 2, 4 and 8 minutes, then fails after 5 attempts', async () => {
  const w = new World();
  const path = await queue(w);
  w.failEmail = new Error('provider down');
  const waits: number[] = [];
  for (let i = 0; i < 4; i += 1) {
    await sendOnce(w);
    expect(doc(w, path).status).toBe('queued');
    waits.push((Date.parse(doc(w, path).sendAfter) - w.clock) / MINUTE);
    w.clock = Date.parse(doc(w, path).sendAfter);
  }
  expect(waits).toEqual([1, 2, 4, 8]);
  expect(await sendOnce(w)).toMatchObject({ failed: 1 });
  expect(doc(w, path)).toMatchObject({ status: 'failed', attempts: 5 });
  const events = w.store
    .paths(`orgs/${ORG}/domainEvents/`)
    .map((p) => w.store.at<{ type: string }>(p)?.type);
  expect(events).toEqual(['message.failed']);
});

it('[R-NOT-016] fails a message whose last attempt crashed, and emits message.failed', async () => {
  const w = new World();
  const path = await queue(w);
  const past = new Date(w.clock - 1).toISOString();
  w.store.seed(path, {
    ...doc(w, path),
    status: 'sending',
    attempts: 5,
    leaseUntil: past,
    sendAfter: past,
  });
  await sendOnce(w);
  expect(doc(w, path).status).toBe('failed');
  expect(w.emails).toHaveLength(0);
  expect(w.store.paths(`orgs/${ORG}/domainEvents/`)).toHaveLength(1);
});

it('[R-NOT-016] a sender that lost its lease cannot overwrite the new owner', async () => {
  const w = new World();
  const path = await queue(w);
  const real = w.email.send;
  w.email.send = (r) => {
    w.store.seed(path, { ...doc(w, path), leaseUntil: 'taken-over' });
    return real(r);
  };
  expect(await processMessage(w.sender(), ref('e1_unfilled_72_pw1'))).toBe('skipped');
  expect(doc(w, path).leaseUntil).toBe('taken-over');
});

it('never writes an address or a token to a log, even when sending fails', async () => {
  const w = new World();
  await queue(w);
  w.failEmail = new Error(`rejected ${ADDRESS} ${TOKEN}`);
  await sendOnce(w);
  expect(w.logs).toEqual([['delivery failed', { kind: 'unfilled_72', channel: 'email' }]]);
  expect(JSON.stringify(w.logs)).not.toContain(ADDRESS);
  expect(JSON.stringify(w.logs)).not.toContain(TOKEN);
});

it('retries a push that fails, after the email was sent, without sending the email again', async () => {
  const w = new World();
  const path = await queue(w);
  w.failPush = new Error('push down');
  await sendOnce(w);
  expect(doc(w, path)).toMatchObject({ status: 'queued', delivered: ['email'] });
  w.failPush = null;
  w.clock += MINUTE;
  await sendOnce(w);
  expect(w.pushes).toHaveLength(1);
  expect(doc(w, path).status).toBe('sent');
});

it('sends at most 5 push devices', async () => {
  const w = new World();
  w.people.set('pw1', member({ pushTokens: ['t1', 't2', 't3', 't4', 't5', 't6', 't7'] }));
  await queue(w);
  await sendOnce(w);
  expect(w.pushes.map((p) => p.key)).toEqual(
    [0, 1, 2, 3, 4].map((n) => providerKey('e1_unfilled_72_pw1', `push${n}`)),
  );
  expect(new Set(w.pushes.map((p) => p.key)).size).toBe(5);
});

it('fails closed when the organization time zone is missing', async () => {
  const w = new World();
  const path = await queue(w);
  w.store.seed(`orgs/${ORG}/public/profile`, { name: 'x' });
  await sendOnce(w);
  expect(doc(w, path).status).toBe('queued');
  expect(w.emails).toHaveLength(0);
});

it('keeps a template list with a recipient role for every kind', () => {
  for (const t of Object.values(TEMPLATES))
    expect(['worker', 'host', 'unit_admin', 'org_admin']).toContain(t.audience);
  expect(EVENT_PATH).toContain('events');
});
