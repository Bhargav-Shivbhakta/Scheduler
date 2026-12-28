import type { MailConfig } from './ports';
import type { OutboxDoc } from './types';

/** Where a message's link goes: the walk-in's confirm page, else the event the notice is about. */
export function linkFor(doc: OutboxDoc, c: MailConfig): string {
  // The walk-in's "confirm you're not enrolled" page, by the full offering path (R-EXM-045).
  const { offeringPath, termId } = doc.data;
  if (typeof offeringPath === 'string' && typeof termId === 'string')
    return `${c.baseUrl}/#/confirm/${offeringPath}/${termId}`;
  const path = doc.data['path'];
  return typeof path === 'string' ? `${c.baseUrl}/go?path=${encodeURIComponent(path)}` : c.baseUrl;
}
