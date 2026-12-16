import type { Ctx } from '../identity';
import type { Disclosure } from './disclosure';
import type { AuditEntry } from './entry';
import { record } from './record';
import type {
  AuditPage,
  AuditQuery,
  AuditReader,
  AuditRecord,
  AuditTx,
  ListDeps,
  RecordDeps,
} from './ports';

export const T0 = '2026-01-05T10:00:00.000Z';

/** In-memory documents with Firestore-like create semantics: writes are buffered until commit. */
export class FakeTx implements AuditTx {
  readonly docs = new Map<string, object>();
  private pending: [string, object][] = [];

  seed(path: string, data: object): void {
    this.docs.set(path, structuredClone(data));
  }

  get<T>(path: string): Promise<T | undefined> {
    const found = this.docs.get(path);
    return Promise.resolve(found ? (structuredClone(found) as T) : undefined);
  }

  create(path: string, data: object): void {
    this.pending.push([path, structuredClone(data)]);
  }

  /** Applies buffered creates; like the store, fails when a document already exists. */
  commit(): void {
    const staged = this.pending;
    this.pending = [];
    for (const [path] of staged) if (this.docs.has(path)) throw new Error('ALREADY_EXISTS');
    for (const [path, data] of staged) this.docs.set(path, data);
  }

  rollback(): void {
    this.pending = [];
  }

  at(path: string): Record<string, unknown> | undefined {
    return this.docs.get(path) as Record<string, unknown> | undefined;
  }
}

/** Reader over a list of records; cursors are offsets. Honors every filter, newest first. */
export class FakeReader implements AuditReader {
  readonly calls: { orgId: string; query: AuditQuery }[] = [];

  constructor(public records: AuditRecord[] = []) {}

  query(orgId: string, query: AuditQuery): Promise<AuditPage> {
    this.calls.push({ orgId, query });
    const hit = this.records
      .filter((r) => r.target.startsWith(`orgs/${orgId}/`))
      .filter((r) => query.unitId === undefined || r.unitId === query.unitId)
      .filter((r) => query.actorId === undefined || r.actorId === query.actorId)
      .filter((r) => query.actionPrefix === undefined || r.action.startsWith(query.actionPrefix))
      .filter((r) => query.from === undefined || r.at >= query.from)
      .filter((r) => query.to === undefined || r.at < query.to)
      .sort((a, b) => b.at.localeCompare(a.at) || b.id.localeCompare(a.id));
    const start = query.cursor === undefined ? 0 : Number(query.cursor);
    const items = hit.slice(start, start + query.limit);
    const next = start + query.limit;
    return Promise.resolve(next < hit.length ? { items, nextCursor: String(next) } : { items });
  }
}

export interface Harness {
  readonly tx: FakeTx;
  readonly reader: FakeReader;
  readonly deps: ListDeps & RecordDeps;
}

export function makeHarness(records: AuditRecord[] = []): Harness {
  const tx = new FakeTx();
  const reader = new FakeReader(records);
  let n = 0;
  const deps: ListDeps & RecordDeps = {
    tx,
    reader,
    allowField: () => true,
    newId: () => `id${String(++n).padStart(3, '0')}`,
    now: () => new Date(T0),
  };
  return { tx, reader, deps };
}

export const orgAdmin: Ctx = { orgId: 'orgA', pid: 'padmin', oa: true, units: {} };
export const unitAdmin: Ctx = {
  orgId: 'orgA',
  pid: 'pu1',
  oa: false,
  units: { u1: ['unit_admin'] },
};
export const worker: Ctx = { orgId: 'orgA', pid: 'pw1', oa: false, units: { u1: ['worker'] } };

export function rec(id: string, extra: Partial<AuditRecord> = {}): AuditRecord {
  return {
    id,
    actorId: 'pu1',
    action: 'slot.claimed',
    target: 'orgs/orgA/units/u1/events/e1',
    unitId: 'u1',
    at: T0,
    ...extra,
  };
}

/** The error code of a rejected promise, or `OK`. */
export async function codeOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code ?? 'UNTYPED';
  }
  return 'OK';
}

export const allowAll = (): boolean => true;

/** A valid audit entry; `extra` overrides or adds fields (tests pass bad values on purpose). */
export function entryOf(extra: Record<string, unknown> = {}): AuditEntry {
  return {
    actorId: 'pu1',
    action: 'slot.claimed',
    target: 'orgs/orgA/units/u1/events/e1',
    categories: ['slots'],
    ...extra,
  } as AuditEntry;
}

/** A harness plus a `run` that records an entry (any shape) for organization `orgA`. */
export function recordSetup(allowField: (path: string) => boolean = allowAll) {
  const h = makeHarness();
  const deps = { newId: h.deps.newId, now: h.deps.now, allowField };
  const run = (entry: unknown, id?: string) => record(h.tx, 'orgA', entry as AuditEntry, deps, id);
  return { h, run, deps };
}

/** A valid disclosure; `extra` overrides fields (tests pass bad values on purpose). */
export function disclosureOf(extra: Record<string, unknown> = {}): Disclosure {
  return {
    subjectIds: ['pw1'],
    recipient: 'pu1',
    recipientKind: 'school_official',
    basis: 'legitimate_educational_interest',
    purpose: 'review',
    categories: ['ratings'],
    ...extra,
  } as Disclosure;
}
