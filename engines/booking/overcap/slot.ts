import type { SlotDoc } from '../types';

/** The slot without its request-hold marker (a document is rewritten whole, never patched). */
export function withoutMarker(slot: SlotDoc): SlotDoc {
  const copy: Record<string, unknown> = { ...slot };
  delete copy['heldRequestId'];
  return copy as unknown as SlotDoc;
}
