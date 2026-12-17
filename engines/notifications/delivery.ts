import { pushHoldUntil } from './quiet';
import type { Recipient } from './ports';
import { TEMPLATES } from './templates';
import type { Channel } from './templates';
import type { OutboxDoc, PrefsDoc, QuietHours } from './types';

export interface PlanInput {
  readonly doc: OutboxDoc;
  readonly prefs: Omit<PrefsDoc, 'updatedAt'>;
  readonly org: QuietHours;
  readonly timeZone: string;
  readonly recipient: Recipient;
  readonly now: Date;
}

export interface Plan {
  /** Channels to deliver in this attempt. */
  readonly send: readonly Channel[];
  /** Channels that will never be delivered (muted, switched off, no address or device). */
  readonly skip: readonly Channel[];
  /** A push held by quiet hours waits until this time; null when nothing waits. */
  readonly waitUntil: Date | null;
}

export const pending = (doc: OutboxDoc): Channel[] =>
  doc.channels.filter((c) => !doc.delivered.includes(c) && !doc.skipped.includes(c));

/** Muted kinds and a switched-off digest skip everything; only mutable kinds can be muted (R-NOT-009). */
function isMuted(i: PlanInput): boolean {
  const t = TEMPLATES[i.doc.kind];
  const digestOff = i.doc.kind === 'weekly_summary' && i.prefs.digest === 'off';
  return t.mutable && (i.prefs.mutedKinds.includes(i.doc.kind) || digestOff);
}

/** When quiet hours end for this message, or null when nothing is held now (Legal N10-3, L10-4). */
function heldUntil(i: PlanInput): Date | null {
  return pushHoldUntil({
    template: TEMPLATES[i.doc.kind],
    personal: i.prefs.quietHours,
    org: i.org,
    timeZone: i.timeZone,
    now: i.now,
    startsAt: i.doc.startsAt === null ? null : new Date(i.doc.startsAt),
  });
}

/**
 * Decides what to do now for the channels still pending. Email is sent whenever the person has an
 * address and the message is not muted: urgent alerts and required notices ignore the email
 * preference (R-NOT-001, Legal N10-4). Push needs the person's push switch and a device. Within
 * the organization's quiet hours both channels of a competitive alert wait for the end of them,
 * unless the event starts within 24 hours (R-NOT-022); other email is never held.
 */
// @rule R-NOT-009
// @rule R-NOT-022
export function planDelivery(i: PlanInput): Plan {
  const left = pending(i.doc);
  if (isMuted(i)) return { send: [], skip: left, waitUntil: null };
  const t = TEMPLATES[i.doc.kind];
  const hold = heldUntil(i);
  const send: Channel[] = [];
  const skip: Channel[] = [];
  let waitUntil: Date | null = null;
  for (const c of left) {
    const wanted =
      c === 'email'
        ? i.recipient.email !== null && (!t.mutable || i.prefs.email)
        : i.prefs.push && i.recipient.pushTokens.length > 0;
    if (!wanted) skip.push(c);
    else if (hold !== null && (c === 'push' || t.competitive)) waitUntil = hold;
    else send.push(c);
  }
  return { send, skip, waitUntil };
}
