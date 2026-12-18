import { pushAll } from './sender-push';
import { gateWait } from './sender-gate';
import { leaseOne, settle, type Outcome } from './lease';
import { pending, planDelivery, type Plan } from './delivery';
import { providerKey } from './hash';
import { render, type Rendered } from './render';
import { load } from './sender-load';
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
import { BATCH_SIZE } from './types';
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

/**
 * A notice to a former member goes by email only, to the address saved when it was queued, since
 * a fully removed person's record no longer gives one (Legal L10-2).
 */
function withSnapshot(found: Recipient, doc: OutboxDoc): Recipient {
  if (found.member || !TEMPLATES[doc.kind].allowInactive) return found;
  return { member: false, email: doc.emailSnapshot ?? null, pushTokens: [] };
}

/** Everything read outside the lease: preferences, quiet hours, time zone and the recipient. */
async function contextFor(d: SenderDeps, ref: MessageRef, doc: OutboxDoc): Promise<Context> {
  const found = await d.recipients.resolve(
    ref.orgId,
    doc.recipientId,
    TEMPLATES[doc.kind].audience,
    doc.unitId,
  );
  const recipient = withSnapshot(found, doc);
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

/** Only a Mark present notice rests on a fact that can be undone (R-CHK-047). */
const standsNow = async (d: SenderDeps, ref: MessageRef, doc: OutboxDoc): Promise<boolean> =>
  doc.kind !== 'checkin_by_host' || d.facts.stands(ref.orgId, doc.kind, doc.data, doc.recipientId);

/** A notice that needs a setting nobody has made yet is waited on, never sent (Legal: `late_rejected`). */
const HELD_RECHECK_MS = 60 * 60_000;
// @rule R-CHK-041
async function heldUntil(d: SenderDeps, ref: MessageRef, doc: OutboxDoc): Promise<Date | null> {
  if (!(await d.facts.held(ref.orgId, doc.kind))) return null;
  d.log('ops alert: notice held, a deployment setting is missing', { kind: doc.kind });
  return new Date(d.now().getTime() + HELD_RECHECK_MS);
}

/** One attempt on a leased message. Any throw becomes a retry; nothing is logged but the kind. */
async function attempt(d: SenderDeps, ref: MessageRef, doc: OutboxDoc): Promise<Outcome> {
  const gate = await gateWait(d, ref.orgId, doc);
  if (gate !== null) return { kind: 'wait', delivered: [], skipped: [], until: gate };
  const held = await heldUntil(d, ref, doc);
  if (held !== null) return { kind: 'wait', delivered: [], skipped: [], until: held };
  const { recipient, plan } = await contextFor(d, ref, doc);
  const suppress: Outcome = { kind: 'done', delivered: [], skipped: pending(doc) };
  if (!recipient.member && !TEMPLATES[doc.kind].allowInactive) return suppress;
  if (!(await standsNow(d, ref, doc))) return suppress;
  const { staffing, lines, slots } = await load(
    d,
    ref,
    doc,
    plan.send.includes('email'),
    !recipient.member,
  );
  if (TEMPLATES[doc.kind].cls === 'staffing' && staffing === undefined) return suppress;
  const r = render({ doc, config: d.config, staffing, lines, slots, former: !recipient.member });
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

/** One message that cannot even be leased or settled never stops the others (R-NOT-027). */
async function processGuarded(d: SenderDeps, ref: MessageRef): Promise<Result> {
  try {
    return await processMessage(d, ref);
  } catch {
    d.log('ops alert: message could not be processed', { messages: 1 });
    return 'failed';
  }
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
    for (const r of await Promise.all(part.map((ref) => processGuarded(d, ref)))) count[r] += 1;
  }
  return { due: due.length, ...count, retried: count.queued };
}
