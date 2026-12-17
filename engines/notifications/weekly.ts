import { startFanOut } from './jobs';
import type { Clock, Log, OrgInfo, OrgSource, TxRunner } from './ports';
import { weekKeyFor } from '../rules';
import { invalidInput } from './errors';
import { ORG_WIDE } from './types';

export interface WeeklyDeps extends Clock {
  readonly run: TxRunner;
  readonly log: Log;
  readonly orgs: OrgSource;
}

/** Local weekday (1 Monday to 7 Sunday) and hour of an instant in a time zone. */
export function localWeekdayHour(at: Date, timeZone: string): { weekday: number; hour: number } {
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      weekday: 'short',
      hour: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(at);
  } catch {
    throw invalidInput('The organization time zone is not valid.');
  }
  const part = (type: string) => (parts.find((p) => p.type === type) as { value: string }).value;
  const weekday = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].indexOf(part('weekday')) + 1;
  return { weekday, hour: Number(part('hour')) };
}

/**
 * The weekly summary job (hourly): in each organization where it is Monday between 07:00 and
 * 07:59 local time, starts one fan-out to every active worker. The job ID is the week key, so a
 * repeated hourly run, or a retry, queues nothing twice (R-HRS-014). Returns the organizations
 * started.
 */
// @rule R-HRS-014
export async function runWeeklySummary(d: WeeklyDeps): Promise<readonly string[]> {
  const now = d.now();
  const started: string[] = [];
  for (const org of await d.orgs.activeOrgs()) {
    try {
      const { weekday, hour } = localWeekdayHour(now, org.timeZone);
      if (weekday !== 1 || hour !== 7) continue;
      if (await startWeekly(d, org, now)) started.push(org.orgId);
    } catch {
      // One organization with a bad record must not stop the others (R-NOT-027).
      d.log('ops alert: weekly summary failed for one organization', { orgs: 1 });
    }
  }
  return started;
}

async function startWeekly(d: WeeklyDeps, org: OrgInfo, now: Date): Promise<boolean> {
  const weekKey = weekKeyFor(now.getTime(), org.timeZone);
  const result = await d.run((tx) =>
    startFanOut(
      tx,
      org.orgId,
      {
        kind: 'weekly_summary',
        eventId: weekKey,
        unitId: ORG_WIDE,
        data: { weekKey },
        startsAt: null,
        audience: 'workers',
        target: org.orgId,
      },
      d,
    ),
  );
  return result === 'started';
}
