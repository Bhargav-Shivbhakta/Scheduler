import { forgetDevice } from './devices';
import { leaseOne, settle, type Outcome } from './lease';
import { pending, planDelivery, type Plan } from './delivery';
import { providerKey } from './hash';
import { render, type Rendered } from './render';
import { profilePathOf } from './paths';
import { readOrgQuiet, readPrefs } from './prefs';
import { recordInvalid } from './errors';
import type { Channel } from './templates';
import type {
  Clock,
  EmailPort,
  FactsPort,
  Log,
  MailConfig,
  MessageRef,
  OutboxIndex,
  PushPort,
  Recipient,
  RecipientPort,
  TxRunner,
} from './ports';
import { TEMPLATES } from './templates';
import { BATCH_SIZE, MAX_DEVICES } from './types';
import type { OutboxDoc } from './types';

export interface SenderDeps extends Clock {
  readonly run: TxRunner;
  readonly index: OutboxIndex;
  readonly recipients: RecipientPort;
  readonly facts: FactsPort;
  readonly push: PushPort;
  readonly email: EmailPort;
  readonly config: MailConfig;
  readonly log: Log;
}

export interface SenderSummary {
  readonly due: number;
  readonly sent: number;
  readonly suppressed: number;
  readonly failed: number;
  readonly retried: number;
  readonly skipped: number;
}

const CONCURRENCY = 10;

interface Context {
  readonly recipient: Recipient;
  readonly plan: Plan;
}

/** Everything read outside the lease: preferences, quiet hours, time zone and the recipient. */
async function contextFor(d: SenderDeps, ref: MessageRef, doc: OutboxDoc): Promise<Context> {
  const recipient = await d.recipients.resolve(
    ref.orgId,
    doc.recipientId,
    TEMPLATES[doc.kind].audience,
    doc.unitId,
  );
  const read = await d.run(async (tx) => ({
    prefs: await readPrefs(tx, ref.orgId, doc.recipientId),
    org: await readOrgQuiet(tx, ref.orgId),
    profile: await tx.get<{ timezone?: unknown }>(profilePathOf(ref.orgId)),
  }));
  const timeZone = read.profile?.timezone;
  if (typeof timeZone !== 'string' || timeZone === '')
    throw recordInvalid('The organization time zone is missing.');
  const plan = planDelivery({ doc, ...read, timeZone, recipient, now: d.now() });
  return { recipient, plan };
}

/** What the text needs: slot facts for staffing messages, number lines for personal emails. */
async function load(d: SenderDeps, ref: MessageRef, doc: OutboxDoc, wantsEmail: boolean) {
  const cls = TEMPLATES[doc.kind].cls;
  const staffing =
    cls === 'staffing'
      ? await d.facts.staffing(ref.orgId, String(doc.data['path']), doc.recipientId)
      : undefined;
  const lines =
    cls === 'personal' && wantsEmail
      ? await d.facts.personal(ref.orgId, doc.kind, doc.data, doc.recipientId)
      : [];
  return { staffing, lines };
}

/** Tries every channel on its own, so one failing channel never loses the other's progress. */
async function deliver(
  d: SenderDeps,
  ref: MessageRef,
  doc: OutboxDoc,
  r: Rendered,
  plan: Plan,
  rec: Recipient,
): Promise<{ delivered: Channel[]; failed: boolean }> {
  const delivered: Channel[] = [];
  let failed = false;
  const attempt = async (channel: Channel, send: () => Promise<void>) => {
    try {
      await send();
      delivered.push(channel);
    } catch {
      failed = true;
      d.log('delivery failed', { kind: doc.kind, channel });
    }
  };
  if (plan.send.includes('email') && rec.email !== null) {
    // Email goes only to the address on record; the message ID is the idempotency key (R-NOT-016).
    const { from, replyTo } = d.config;
    const email = { to: rec.email, from, replyTo, subject: r.subject, text: r.text };
    await attempt('email', () => d.email.send({ ...email, key: providerKey(ref.id, 'email') }));
  }
  if (plan.send.includes('push')) await attempt('push', () => pushAll(d, ref, r, doc, rec));
  return { delivered, failed };
}

/** Pushes to each device; a token the push service calls dead is forgotten (Legal N10-7). */
async function pushAll(
  d: SenderDeps,
  ref: MessageRef,
  r: Rendered,
  doc: OutboxDoc,
  rec: Recipient,
) {
  for (const [n, token] of rec.pushTokens.slice(0, MAX_DEVICES).entries()) {
    const key = providerKey(ref.id, `push${n}`);
    const result = await d.push.send({
      token,
      title: r.pushTitle,
      body: r.pushBody,
      link: r.link,
      key,
    });
    if (result === 'invalid_token') await forget(d, ref.orgId, doc.recipientId, token);
  }
}

async function forget(d: SenderDeps, orgId: string, pid: string, token: string): Promise<void> {
  try {
    await d.run((tx) => forgetDevice(tx, orgId, pid, token));
  } catch {
    d.log('device cleanup failed', { kind: 'push' });
  }
}

/** One attempt on a leased message. Any throw becomes a retry; nothing is logged but the kind. */
async function attempt(d: SenderDeps, ref: MessageRef, doc: OutboxDoc): Promise<Outcome> {
  const { recipient, plan } = await contextFor(d, ref, doc);
  const suppress: Outcome = { kind: 'done', delivered: [], skipped: pending(doc) };
  if (!recipient.member && !TEMPLATES[doc.kind].allowInactive) return suppress;
  const { staffing, lines } = await load(d, ref, doc, plan.send.includes('email'));
  if (TEMPLATES[doc.kind].cls === 'staffing' && staffing === undefined) return suppress;
  const r = render({ doc, config: d.config, staffing, lines });
  const { delivered, failed } = await deliver(d, ref, doc, r, plan, recipient);
  if (failed) return { kind: 'error', delivered };
  if (plan.waitUntil !== null)
    return { kind: 'wait', delivered, skipped: plan.skip, until: plan.waitUntil };
  return { kind: 'done', delivered, skipped: plan.skip };
}

type Result = 'sent' | 'suppressed' | 'failed' | 'queued' | 'skipped';

/** Leases, delivers and settles one message. */
export async function processMessage(d: SenderDeps, ref: MessageRef): Promise<Result> {
  const doc = await leaseOne(d.run, d, ref);
  if (doc === null) return 'skipped';
  let outcome: Outcome;
  try {
    outcome = await attempt(d, ref, doc);
  } catch {
    d.log('message attempt failed', { kind: doc.kind, attempt: doc.attempts });
    outcome = { kind: 'error', delivered: [] };
  }
  return (await settle(d.run, d, ref, doc, outcome)) ?? 'skipped';
}

/**
 * The outbox sender job (every minute): up to 500 due messages, ten at a time. Each is leased
 * first, so overlapping runs never send one message twice.
 */
// @rule R-NOT-016
export async function runSender(d: SenderDeps): Promise<SenderSummary> {
  const due = await d.index.listDue(d.now().toISOString(), BATCH_SIZE);
  const count = { sent: 0, suppressed: 0, failed: 0, queued: 0, skipped: 0 };
  for (let i = 0; i < due.length; i += CONCURRENCY) {
    const part = due.slice(i, i + CONCURRENCY);
    for (const r of await Promise.all(part.map((ref) => processMessage(d, ref)))) count[r] += 1;
  }
  return { due: due.length, ...count, retried: count.queued };
}
