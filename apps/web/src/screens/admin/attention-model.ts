import type { AttentionKind } from '../../api/types';
import { fmt, S } from '../../copy';
import { formatDate } from '../../time';

/** An item is labelled "Open since {date}" once it is older than this (T2-015). */
export const OPEN_SINCE_DAYS = 30;

type Label = keyof typeof S.admin.attention.kinds;
type Action = keyof typeof S.admin.attention.actions;

interface Shape {
  readonly label: Label;
  readonly action: Action;
  /** Where the decision is made: the real record's screen, never a button that clears the item. */
  readonly href: string;
}

/** Each health check's heading, Legal's action label and the screen that holds the record (T2-015, L3C-4). */
export const SHAPES: Readonly<Record<AttentionKind, Shape>> = {
  'H-13': { label: 'not_run', action: 'not_run', href: '#/admin/summary' },
  'H-14': { label: 'unconfirmed', action: 'not_run', href: '#/admin/summary' },
  'H-15': { label: 'contest', action: 'contest', href: '#/admin/summary' },
  'H-16': { label: 'over_limit', action: 'checkin_review', href: '#/admin/summary' },
  'H-17': { label: 'over_cap', action: 'mismatch', href: '#/admin/requests' },
  'H-18': { label: 'hosts_pending', action: 'hosts_pending', href: '#/admin/uploads' },
};

/** "Open since {date}" for an item older than 30 days; nothing for a newer one. */
// @rule R-UX-086
export function openSince(createdAt: string, now: number, tz: string): string | null {
  const age = now - Date.parse(createdAt);
  return age > OPEN_SINCE_DAYS * 86_400_000
    ? fmt(S.admin.attention.openSince, { date: formatDate(createdAt, tz) })
    : null;
}
