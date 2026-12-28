import type { FakeStore } from './testing.store.fakes';

/** The error code of a rejected promise, or `OK`. */
export async function codeOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return (e as { code?: string }).code ?? 'UNTYPED';
  }
  return 'OK';
}

/** The error of a rejected promise (fails the test when it resolves). */
export async function errorOf(p: Promise<unknown>): Promise<{
  code: string;
  reason?: string;
  message: string;
  details?: Record<string, number | string>;
}> {
  try {
    await p;
  } catch (e) {
    return e as {
      code: string;
      reason?: string;
      message: string;
      details?: Record<string, number | string>;
    };
  }
  throw new Error('expected the call to fail');
}

/** The documents Booking, Hours and Audit wrote: audit entries and domain events. */
export function trailDocs(store: FakeStore): {
  audit: Record<string, unknown>[];
  events: Record<string, unknown>[];
} {
  const docs = (prefix: string) =>
    store.paths(prefix).map((p) => store.at(p) as Record<string, unknown>);
  return { audit: docs('orgs/o1/audit/'), events: docs('orgs/o1/domainEvents/') };
}

/** The ID of the first domain event of this type (the consumer's trigger passes it to Booking). */
export function domainEventId(store: FakeStore, type: string): string {
  const path = store.paths('orgs/o1/domainEvents/').find((p) => store.at(p)?.['type'] === type);
  if (path === undefined) throw new Error(`no ${type} event`);
  return path.split('/').pop() as string;
}
