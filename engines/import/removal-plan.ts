import { ImportError } from './errors';
import { MAX_REMOVALS } from './limits';
import { sourcesOf } from './paths';
import type { ImportScope } from './ports';
import type { RosterPerson, Staged } from './types';

export const MAX_SOURCES = 5_000;

export interface SourceDoc {
  readonly orgId: string;
  readonly unitId: string;
  readonly termId: string;
  readonly emailLower: string;
}

/**
 * Keys of people who were on this term's previous roster and are not in the new file. Only
 * people recorded as coming from a roster for THIS term are ever candidates (I9-1): admins,
 * hosts and other terms are never listed.
 */
export async function planRemovals(
  s: ImportScope,
  at: { orgId: string; unitId: string; termId: string },
  staged: readonly Staged[],
): Promise<{ keys: string[]; previous: number; added: number }> {
  const present = new Set((staged as readonly RosterPerson[]).map((p) => p.emailLower));
  const members = await s.tx.list<SourceDoc>(
    sourcesOf(at.orgId, at.unitId, at.termId),
    MAX_SOURCES + 1,
  );
  if (members.length > MAX_SOURCES)
    throw new ImportError('TOO_MANY_REMOVALS', 'The roster is too large to compare.');
  const keys = members.filter((m) => !present.has(m.data.emailLower)).map((m) => m.id);
  if (keys.length > MAX_REMOVALS)
    throw new ImportError('TOO_MANY_REMOVALS', 'Too many people would be removed.');
  const known = new Set(members.map((m) => m.data.emailLower));
  const added = (staged as readonly RosterPerson[]).filter(
    (p) => !p.skipped && !known.has(p.emailLower),
  ).length;
  return { keys, previous: members.length, added };
}
