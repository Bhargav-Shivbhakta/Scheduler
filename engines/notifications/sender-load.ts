import { needsSlots } from './render';
import { PUSH_COPY_KEYS } from './render-attendance';
import type { FactsPort, MessageRef, Recipient } from './ports';
import { TEMPLATES } from './templates';
import type { OutboxDoc } from './types';

/** What the text needs: slot facts for staffing messages, number lines for personal emails. */
export async function load(
  d: { readonly facts: FactsPort },
  ref: MessageRef,
  doc: OutboxDoc,
  wantsEmail: boolean,
  former: boolean,
) {
  const cls = TEMPLATES[doc.kind].cls;
  const staffing =
    cls === 'staffing'
      ? await d.facts.staffing(ref.orgId, String(doc.data['path']), doc.recipientId)
      : undefined;
  const lines =
    cls === 'personal' && wantsEmail
      ? await d.facts.personal(ref.orgId, doc.kind, doc.data, doc.recipientId)
      : [];
  const slots =
    cls !== 'staffing' && (wantsEmail || PUSH_COPY_KEYS.has(doc.kind)) && needsSlots(doc, former)
      ? await d.facts.slots(ref.orgId, doc.kind, doc.data, doc.recipientId)
      : undefined;
  return { staffing, lines, slots };
}

/**
 * A notice to a former member goes by email only, to the address saved when it was queued, since
 * a fully removed person's record no longer gives one (Legal L10-2).
 */
export function withSnapshot(found: Recipient, doc: OutboxDoc): Recipient {
  if (found.member || !TEMPLATES[doc.kind].allowInactive) return found;
  return { member: false, email: doc.emailSnapshot ?? null, pushTokens: [], trial: found.trial };
}
