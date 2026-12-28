import { recordInvalid } from './errors';
import type { ReportScope } from './ports';

/** A person's display name, as the organization stores it; a missing name fails closed. */
export async function nameOf(scope: ReportScope, orgId: string, id: string): Promise<string> {
  const p = await scope.tx.get<{ displayName?: unknown }>(`orgs/${orgId}/people/${id}`);
  if (typeof p?.displayName !== 'string') throw recordInvalid('person');
  return p.displayName;
}
