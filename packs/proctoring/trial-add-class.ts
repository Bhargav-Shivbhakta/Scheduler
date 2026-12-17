import {
  IdentityError,
  notAuthorized,
  type Ctx,
  type IdentityDeps,
  type OrgDoc,
  type UnitDoc,
  type UnitRole,
  type Written,
} from '@scheduler/engine-identity';

export const MAX_TRIAL_CLASSES_PER_UNIT = 50;
const CODE = /^([A-Z]{1,5}) ?([0-9]{1,4}[A-Z]?)$/;
const TITLE = /^[A-Za-z0-9][A-Za-z0-9 &,.:'()/+-]{0,79}$/;
/** A title never carries a student ID (5 or more digits in a row) or says it names a student (L17-10). */
const NOT_A_TITLE = /\d{5,}|\b(student|redid|ssn)\b/i;
const ID = /^[A-Za-z0-9_-]{1,64}$/;
const unitPathOf = (o: string, u: string) => `orgs/${o}/units/${u}`;

export interface AddClassInput {
  readonly unitPath: unknown;
  readonly courseCode: unknown;
  readonly title: unknown;
  readonly termId: unknown;
  /** Only a unit admin may name another host; a host always becomes the host of their own class. */
  readonly hostId?: unknown;
}

const bad = (m: string) => new IdentityError('INVALID_INPUT', m);

function parse(input: AddClassInput, ctx: Ctx) {
  const m = /^orgs\/([A-Za-z0-9_-]{1,64})\/units\/([A-Za-z0-9_-]{1,64})$/.exec(
    String(input?.unitPath),
  );
  if (!m || m[1] !== ctx.orgId) throw bad('The unit path is not valid.');
  const code = typeof input.courseCode === 'string' ? CODE.exec(input.courseCode.trim()) : null;
  const title = typeof input.title === 'string' ? input.title.trim() : '';
  if (!code) throw bad('The course code is not valid.');
  if (!TITLE.test(title) || NOT_A_TITLE.test(title)) throw bad('The title is not valid.');
  if (typeof input.termId !== 'string' || !ID.test(input.termId))
    throw bad('The term is not valid.');
  return {
    unitId: m[2] as string,
    subject: code[1] as string,
    catalog: code[2] as string,
    title,
    termId: input.termId,
  };
}

/**
 * `trial.addClass`: a unit admin or host adds a class by hand, in a trial org only. The class
 * holds a course code and a title; there is no import and no student data. At most 50 per unit.
 */
// @rule R-EXM-040
export async function addTrialClass(
  ctx: Ctx,
  input: AddClassInput,
  deps: IdentityDeps,
): Promise<Written<{ offeringPath: string }>> {
  const org = await deps.tx.get<OrgDoc>(`orgs/${ctx.orgId}`);
  if (org?.kind !== 'trial') throw notAuthorized();
  const p = parse(input, ctx);
  const roles: readonly UnitRole[] = ctx.units[p.unitId] ?? [];
  const isAdmin = roles.includes('unit_admin');
  if (!isAdmin && !roles.includes('host')) throw notAuthorized();
  const unit = await deps.tx.get<UnitDoc>(unitPathOf(ctx.orgId, p.unitId));
  const term = await deps.tx.get<object>(`orgs/${ctx.orgId}/terms/${p.termId}`);
  if (unit?.status !== 'active' || !term) throw bad('That unit or term does not exist.');
  const hostId = await pickHost(ctx, input.hostId, isAdmin, p.unitId, deps);
  const meta = `${unitPathOf(ctx.orgId, p.unitId)}/trialMeta/classes`;
  const count = (await deps.tx.get<{ count: number }>(meta))?.count ?? 0;
  if (count >= MAX_TRIAL_CLASSES_PER_UNIT) throw bad('A unit has at most 50 classes.');
  return write(ctx, p, hostId, count, deps);
}

async function pickHost(
  ctx: Ctx,
  named: unknown,
  isAdmin: boolean,
  unitId: string,
  deps: IdentityDeps,
) {
  if (named === undefined) {
    if (isAdmin) return undefined;
    return ctx.pid;
  }
  if (!isAdmin || typeof named !== 'string' || !ID.test(named)) throw notAuthorized();
  const m = await deps.tx.get<{ active: boolean; roles: readonly UnitRole[] }>(
    `${unitPathOf(ctx.orgId, unitId)}/memberships/${named}`,
  );
  if (!m?.active || !m.roles.includes('host')) throw bad('That person is not a host in this unit.');
  return named;
}

/** What every hand-made class has in common: no fixed time, no room, no head count. */
const FIXED = {
  section: '01',
  classNbr: 'trial',
  component: 'LEC',
  pattern: [],
  noFixedTime: true,
  locationId: null,
  enrollment: 0,
  mode: 'in_person',
  noEvents: false,
} as const;

function write(
  ctx: Ctx,
  p: ReturnType<typeof parse>,
  hostId: string | undefined,
  count: number,
  deps: IdentityDeps,
): Written<{ offeringPath: string }> {
  const at = deps.now().toISOString();
  const path = `${unitPathOf(ctx.orgId, p.unitId)}/offerings/trial-${deps.newId()}`;
  deps.tx.set(path, {
    orgId: ctx.orgId,
    unitId: p.unitId,
    termId: p.termId,
    subject: p.subject,
    catalog: p.catalog,
    title: p.title,
    ...FIXED,
    hostIds: hostId === undefined ? [] : [hostId],
    hostsPending: hostId === undefined,
    updatedAt: at,
    updatedBy: ctx.pid,
  });
  deps.tx.set(`${unitPathOf(ctx.orgId, p.unitId)}/trialMeta/classes`, { count: count + 1 });
  const audit = {
    actorId: ctx.pid,
    action: 'trial.addClass',
    target: path,
    before: null,
    after: { unitId: p.unitId },
    at,
  };
  return { value: { offeringPath: path }, audit: [audit], events: [] };
}
