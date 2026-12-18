import { record, recordRead } from '../audit';
import type { Disclosure } from '../audit';
import type { Ctx } from '../identity';
import { loadOrgFacts } from './claim';
import { localTime } from './clock';
import { recordInvalid } from './errors';
import { parseItem } from './item-doc';
import type { ItemDoc } from './item-doc';
import type { HealthScope } from './ports';
import { allowHealthField } from './trail';
import { ATTENTION_PAGE, MAX_OPEN_PER_UNIT, OLD_ITEM_DAYS, PAGE_SIZE } from './types';
import { checkCtx, checkInput, guard, refuse } from './read-guard';
import { asRecord } from './validate';

export interface AttentionItemView {
  readonly id: string;
  readonly kind: ItemDoc['kind'];
  readonly targetPath: string;
  readonly createdAt: string;
  readonly lastSeenAt: string;
  readonly status: 'open';
  readonly category: ItemDoc['category'];
  readonly info: boolean;
  readonly people: readonly { readonly personId: string; readonly displayName: string }[];
  readonly labels: Readonly<Record<string, string>>;
  /** The org-local date the item was first seen, set only when it has been open over 30 days. */
  readonly openSince: string | null;
}

export interface AttentionPage {
  readonly items: readonly AttentionItemView[];
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
  readonly hasMore: boolean;
  /** True when the unit reached 500 open items and more were not added. */
  readonly capped: boolean;
}

export type ReadResult<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: Error };

/** Call AFTER the transaction has committed: the value, or the refusal. */
export function unwrapRead<T>(r: ReadResult<T>): T {
  if (!r.ok) throw r.error;
  return r.value;
}

const DAY_MS = 24 * 3_600_000;

async function readOpen(
  scope: HealthScope,
  unitPath: string,
): Promise<{ id: string; item: ItemDoc }[]> {
  const out: { id: string; item: ItemDoc }[] = [];
  let after: string | undefined;
  for (;;) {
    const rows = await scope.tx.listPage<unknown>(`${unitPath}/attention`, {
      where: { field: 'status', equals: 'open' },
      limit: PAGE_SIZE,
      ...(after === undefined ? {} : { afterId: after }),
    });
    out.push(...rows.map((r) => ({ id: r.id, item: parseItem(r.data) })));
    const last = rows[rows.length - 1];
    if (rows.length < PAGE_SIZE || last === undefined) return out;
    if (out.length > MAX_OPEN_PER_UNIT + PAGE_SIZE) throw recordInvalid('attention list');
    after = last.id;
  }
}

async function viewOf(
  scope: HealthScope,
  orgId: string,
  timeZone: string,
  { id, item }: { id: string; item: ItemDoc },
): Promise<AttentionItemView> {
  const people = [];
  for (const pid of item.subjectIds)
    people.push({ personId: pid, displayName: await nameOf(scope, orgId, pid) });
  const created = Date.parse(item.createdAt);
  const old = scope.now().getTime() - created > OLD_ITEM_DAYS * DAY_MS;
  return {
    id,
    kind: item.kind,
    targetPath: item.targetPath,
    createdAt: item.createdAt,
    lastSeenAt: item.lastSeenAt,
    status: 'open',
    category: item.category,
    info: item.audience === 'info',
    people,
    labels: item.labels,
    openSince: old ? localTime(created, timeZone).date : null,
  };
}

async function nameOf(scope: HealthScope, orgId: string, id: string): Promise<string> {
  const p = await scope.tx.get<{ displayName?: unknown }>(`orgs/${orgId}/people/${id}`);
  if (typeof p?.displayName !== 'string') throw recordInvalid('person');
  return p.displayName;
}

const oldest = (a: { id: string; item: ItemDoc }, b: { id: string; item: ItemDoc }): number =>
  a.item.createdAt === b.item.createdAt
    ? a.id.localeCompare(b.id)
    : a.item.createdAt.localeCompare(b.item.createdAt);

/**
 * `health.attention(unitPath, page)`: the unit admin's list of items for that unit, 50 a page,
 * oldest first. Only a `unit_admin` of this unit may read it; a records-only session, another
 * unit's admin and an organization admin without that role are refused, and the refusal is
 * audited. A coordinator never gets an item about her own record: such items are left out of the
 * list, the total and the disclosure. Each read writes a `school_official` disclosure naming the people listed. Names are
 * looked up now and never stored on the item. The data leaves only after the commit.
 */
// @rule R-HLT-007
export async function attentionList(
  rawCtx: unknown,
  rawInput: unknown,
  scope: HealthScope,
): Promise<ReadResult<AttentionPage>> {
  const ctx = checkCtx(rawCtx);
  const { unitPath, page } = checkInput(rawInput);
  const denied = guard(ctx, unitPath);
  if (denied !== undefined) return refuse(scope, ctx, unitPath, denied);
  const org = await loadOrgFacts(scope.tx, ctx.orgId);
  const all = (await readOpen(scope, unitPath))
    .filter(({ item }) => !item.subjectIds.includes(ctx.pid))
    .sort(oldest);
  const meta = asRecord(await scope.tx.get<unknown>(`${unitPath}/attentionMeta/open`));
  const slice = all.slice((page - 1) * ATTENTION_PAGE, page * ATTENTION_PAGE);
  const items: AttentionItemView[] = [];
  for (const row of slice) items.push(await viewOf(scope, ctx.orgId, org.timeZone, row));
  await logRead(scope, ctx, unitPath, items);
  const value = {
    items,
    page,
    pageSize: ATTENTION_PAGE,
    total: all.length,
    hasMore: page * ATTENTION_PAGE < all.length,
    capped: meta?.['capped'] === true,
  };
  return { ok: true, value };
}

async function logRead(
  scope: HealthScope,
  ctx: Ctx,
  unitPath: string,
  items: readonly AttentionItemView[],
) {
  const subjects = [...new Set(items.flatMap((i) => i.people.map((p) => p.personId)))];
  const deps = { newId: scope.newId, now: scope.now, allowField: allowHealthField };
  if (subjects.length === 0) {
    const entry = {
      actorId: ctx.pid,
      action: 'health.attentionRead',
      target: unitPath,
      categories: ['attendance', 'hours'],
    };
    await record(scope.tx, ctx.orgId, entry, deps);
    return;
  }
  const disclosure: Disclosure = {
    subjectIds: subjects,
    recipient: ctx.pid,
    recipientKind: 'school_official',
    basis: 'legitimate_educational_interest',
    purpose: 'review',
    categories: ['attendance', 'hours'],
  };
  await recordRead(scope.tx, ctx, unitPath, disclosure, deps);
}
