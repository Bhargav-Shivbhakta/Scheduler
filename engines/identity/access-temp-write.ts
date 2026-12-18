import { accessError } from './errors';
import { MAX_ADDS_PER_DAY } from './access-limits';
import { ensureWorker, makeEvent, ensurePerson } from './people';
import { membershipChangedEvent } from './membership-event';
import { membershipPath, orgPath } from './paths';
import type { IdentityDeps } from './ports';
import type { AddedTemporary } from './access-temp';
import type { Ctx, MembershipDoc, WorkerAccess, Written } from './types';

/** The daily add counter of one coordinator in one unit (TP-11). */
async function countAdd(deps: IdentityDeps, unitPath: string, pid: string, today: string) {
  const path = `${unitPath}/accessAdds/${pid}_${today}`;
  const found = await deps.tx.get<{ count: number }>(path);
  const count = found?.count ?? 0;
  if (count >= MAX_ADDS_PER_DAY)
    throw accessError(
      'RATE_LIMITED',
      "You've added the most people allowed for today. Try again tomorrow.",
    );
  deps.tx.set(path, { count: count + 1, day: today });
}

export interface Wanted {
  readonly email: string;
  readonly startsOn: string;
  readonly endsOn: string;
  readonly minutes: number;
  readonly access: WorkerAccess;
}

function sameWindow(a: WorkerAccess | undefined, w: WorkerAccess): boolean {
  return a?.kind === 'temporary' && a.startsAt === w.startsAt && a.endsAt === w.endsAt;
}

interface At {
  readonly unitPath: string;
  readonly orgId: string;
  readonly unitId: string;
  readonly today: string;
}

/** The audit entry of an add: dates, unit, the HR yes and the grading minutes; never the email (L18-10). */
function addedEntry(ctx: Ctx, at: At, path: string, w: Wanted, deps: IdentityDeps) {
  const { startsAt, endsAt } = w.access;
  return {
    actorId: ctx.pid,
    action: 'access.temporaryAdded',
    target: path,
    before: null,
    after: {
      startsAt,
      endsAt,
      kind: 'temporary',
      unitId: at.unitId,
      hrAttested: true,
      gradingMinutesPerWeek: w.minutes,
    },
    at: deps.now().toISOString(),
  };
}

/** Writes the person, the membership, the audit entry and the events of one add. */
export async function writeTemporary(
  ctx: Ctx,
  at: At,
  w: Wanted,
  deps: IdentityDeps,
): Promise<Written<AddedTemporary>> {
  const who = { emailLower: w.email, displayName: w.email.split('@')[0] as string };
  const { pid, isNew } = await ensurePerson(deps, at.orgId, who, ctx.pid);
  const path = membershipPath(at.orgId, at.unitId, pid);
  const existing = await deps.tx.get<MembershipDoc>(path);
  if (existing?.active && existing.roles.includes('worker')) {
    if (!sameWindow(existing.workerAccess, w.access))
      throw accessError('ALREADY_A_WORKER', 'This person already has access in this unit.');
    const value = { personId: pid, membershipPath: path, version: existing.version ?? 0 };
    return { value: { ...value, created: false }, audit: [], events: [] };
  }
  await countAdd(deps, at.unitPath, ctx.pid, at.today);
  const extra = { defaultGradingMinutesPerWeek: w.minutes };
  const target = { orgId: at.orgId, pid };
  const done = await ensureWorker(deps, path, target, () => w.access, ctx.pid, extra);
  const changed = membershipChangedEvent(
    {
      orgPath: orgPath(at.orgId),
      unitId: at.unitId,
      personId: pid,
      roles: done.roles,
      previousRoles: existing?.active ? existing.roles : [],
    },
    deps,
  );
  const added = isNew ? [makeEvent(deps, 'person.added', { orgId: at.orgId, personId: pid })] : [];
  const version = (existing?.version ?? 0) + 1;
  return {
    value: { personId: pid, membershipPath: path, version, created: true },
    audit: [addedEntry(ctx, at, path, w, deps)],
    events: [...added, changed],
  };
}
