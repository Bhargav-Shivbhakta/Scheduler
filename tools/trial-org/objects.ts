/** The two private buckets the purge empties; both must be named (a missing one fails the purge). */
export function bucketNames(env: Readonly<Record<string, string | undefined>>): string[] {
  const names = [env['REPORTS_BUCKET'], env['IMPORT_BUCKET']];
  if (names.some((n) => n === undefined || n.trim() === ''))
    throw new Error(
      'REPORTS_BUCKET and IMPORT_BUCKET must both be set: the purge cannot count files it cannot see',
    );
  return names as string[];
}

/** Where an org's files are: its exports (`exports/{org}/…`), its uploads and its own folder. */
export const objectPrefixes = (orgId: string): string[] => [
  `exports/${orgId}/`,
  `orgs/${orgId}/`,
  `${orgId}/`,
];

/** What a bucket lets the purge do: list files under a prefix and delete them. */
export interface BucketPort {
  list(prefix: string): Promise<{ delete(): Promise<unknown> }[]>;
}

/** Deletes every file of the org in every bucket; returns how many. */
// @rule R-PRV-033
export async function deleteOrgFiles(
  orgId: string,
  names: readonly string[],
  open: (name: string) => BucketPort,
): Promise<number> {
  let n = 0;
  for (const name of names) {
    for (const prefix of objectPrefixes(orgId)) {
      const files = await open(name).list(prefix);
      await Promise.all(files.map((f) => f.delete()));
      n += files.length;
    }
  }
  return n;
}
