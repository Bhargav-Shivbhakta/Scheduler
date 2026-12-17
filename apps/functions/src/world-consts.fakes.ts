import type { Ctx } from '@scheduler/engine-identity';

/** Wed 2027-03-10 18:00 UTC = 10:00 PST, ISO week 2027-W10. The event runs one hour. */
export const START = Date.UTC(2027, 2, 10, 18, 0);
export const END = START + 3_600_000;
export const DAY = 86_400_000;
/** Three days before the event: it locked four days ago, so it is locked and open to claims. */
export const NOW = START - 3 * DAY;
export const ORG = 'o1';
export const UNIT = 'u1';
export const UNIT_PATH = `orgs/${ORG}/units/${UNIT}`;
export const EVENT_PATH = `${UNIT_PATH}/events/e1`;
export const slotPath = (n: number, event = 'e1'): string =>
  `${UNIT_PATH}/events/${event}/slots/s${n}`;
export const assignmentOf = (n: number): string => `${slotPath(n)}/private/assignment`;
export const personOf = (pid: string): string => `orgs/${ORG}/people/${pid}`;
export const bookingOf = (pid: string, term = 't1'): string => `${personOf(pid)}/booking/${term}`;
export const ledgerOf = (pid: string, week = '2027-W10'): string =>
  `${personOf(pid)}/ledgers/${week}`;
export const iso = (ms: number): string => new Date(ms).toISOString();

export const ctxOf = (
  pid: string,
  role: 'worker' | 'host' | 'unit_admin' = 'worker',
  org = ORG,
): Ctx => ({
  orgId: org,
  pid,
  oa: false,
  units: { [UNIT]: [role] },
});
