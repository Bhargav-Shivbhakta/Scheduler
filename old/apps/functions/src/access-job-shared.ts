import type { AccessRow } from './access-source';

export const PAGE = 100;
export const MAX_PAGES = 20;
/** The 7-day notice goes out from 09:00 org time (R-NOT-050). */
export const NOTICE_HOUR = 9;
export const DAY = 86_400_000;
/** The notice sweep pages through every due row; the cap only stops a runaway loop. */
export const NOTICE_PAGES = 1000;

export const orgOf = (r: AccessRow): string => r.unitPath.split('/')[1] as string;
export const unitOf = (r: AccessRow): string => r.unitPath.split('/')[3] as string;

/** The org-zone hour of an instant (0 to 23), by IANA rules, so a DST day has its real hours. */
export function hourIn(ms: number, zone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: zone,
    hour: 'numeric',
    hourCycle: 'h23',
  }).formatToParts(new Date(ms));
  return Number(parts.find((p) => p.type === 'hour')?.value);
}
