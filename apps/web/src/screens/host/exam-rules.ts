import type { HostEvent } from '../../api/types';
import { S } from '../../copy';

/**
 * Why an exam cannot be changed, as the sentence the professor reads. The server's `canEdit` is
 * the only answer to "can I change it"; the state only chooses the words (P-44, R-UX-064).
 */
// @rule R-UX-064
export function noEditText(ev: HostEvent): string | undefined {
  if (ev.canEdit) return undefined;
  if (ev.state === 'locked') return S.host.exams.locked;
  if (ev.state === 'checkin_open') return S.host.exams.frozen;
  return undefined;
}

/** Posted close to the exam: fewer than 7 days out and nobody assigned yet (short notice). */
export const shortNotice = (ev: HostEvent): boolean =>
  ev.state === 'locked' && ev.filled < ev.needed;
