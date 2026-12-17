import { needsSlots } from './render';
import type { FactsPort, MessageRef } from './ports';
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
    cls === 'personal' && wantsEmail && needsSlots(doc, former)
      ? await d.facts.slots(ref.orgId, doc.kind, doc.data, doc.recipientId)
      : undefined;
  return { staffing, lines, slots };
}
