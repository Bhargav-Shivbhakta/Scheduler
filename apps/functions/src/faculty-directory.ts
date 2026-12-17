import type { FacultyDirectory } from '@scheduler/engine-import';

/** An uploaded faculty file stays usable for this long; then the IDs are forgotten. */
export const DIRECTORY_TTL_MS = 60 * 60 * 1000;

interface Entry {
  readonly email: string;
  readonly until: number;
}

/**
 * Faculty ID to email, in this process's memory only (R-IMP-011): no database, no log, no file.
 * Pairs expire after an hour. A schedule import that finds no match makes an "unmatched
 * instructor" issue the admin settles by choosing a person, so a forgotten ID costs a click and
 * leaks nothing.
 */
export function createMemoryDirectory(now: () => number = Date.now): FacultyDirectory {
  const byOrg = new Map<string, Map<string, Entry>>();
  const live = (orgId: string): Map<string, Entry> => {
    const map = byOrg.get(orgId) ?? new Map<string, Entry>();
    for (const [id, e] of map) if (e.until <= now()) map.delete(id);
    if (map.size === 0) byOrg.delete(orgId);
    else byOrg.set(orgId, map);
    return map;
  };
  return {
    emailsFor(orgId, ids) {
      const map = live(orgId);
      const out = new Map<string, string>();
      for (const id of ids) {
        const found = map.get(id);
        if (found !== undefined) out.set(id, found.email);
      }
      return Promise.resolve(out);
    },
    register(orgId, pairs) {
      const map = live(orgId);
      const until = now() + DIRECTORY_TTL_MS;
      for (const p of pairs) map.set(p.facultyId, { email: p.email, until });
      byOrg.set(orgId, map);
      return Promise.resolve();
    },
  };
}
