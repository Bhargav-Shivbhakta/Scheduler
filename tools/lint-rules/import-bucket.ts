/**
 * Deploy check for the dedicated import bucket (T-54 (2), (5)). The bucket holds raw uploads, so
 * a deleted file must be really gone: no object versioning, no soft delete, and a lifecycle rule
 * that deletes anything older than 7 days (the backstop for an upload nobody used).
 * The input has the shape of Cloud Storage's bucket JSON, so the same check runs on the file
 * committed at `platform/firebase/import-bucket.json` (dry run, in CI) and on a live bucket.
 */
export interface BucketFacts {
  readonly versioning?: { readonly enabled?: boolean };
  readonly softDeletePolicy?: { readonly retentionDurationSeconds?: string | number };
  readonly lifecycle?: {
    readonly rule?: readonly {
      readonly action?: { readonly type?: string };
      readonly condition?: { readonly age?: number };
    }[];
  };
  readonly cors?: readonly {
    readonly origin?: readonly string[];
    readonly method?: readonly string[];
    readonly responseHeader?: readonly string[];
  }[];
  readonly iamConfiguration?: {
    readonly uniformBucketLevelAccess?: { readonly enabled?: boolean };
    readonly publicAccessPrevention?: string;
  };
}

export const MAX_LIFECYCLE_DAYS = 7;
const CORS_HEADERS = new Set(['content-type', 'x-goog-content-length-range']);

/** Browser uploads need CORS; it must name the app's own origins, allow PUT only, and no other headers (T-61). */
function corsProblems(cors: BucketFacts['cors']): string[] {
  if (cors === undefined || cors.length === 0)
    return ['a CORS rule for the app origins is required'];
  const problems: string[] = [];
  for (const rule of cors) {
    const origins = rule.origin ?? [];
    if (origins.length === 0 || origins.some((o) => !o.startsWith('https://') || o.includes('*')))
      problems.push("CORS origins must be the app's https origins, never a wildcard");
    const methods = rule.method ?? [];
    if (methods.length === 0 || methods.some((m) => m.toUpperCase() !== 'PUT'))
      problems.push('CORS methods must be PUT only');
    if ((rule.responseHeader ?? []).some((h) => !CORS_HEADERS.has(h.toLowerCase())))
      problems.push('CORS headers must be Content-Type and x-goog-content-length-range only');
  }
  return problems;
}

// @rule R-IMP-028
export function bucketProblems(bucket: BucketFacts): string[] {
  const problems: string[] = [];
  if (bucket.versioning?.enabled !== false) problems.push('object versioning must be off');
  const soft = bucket.softDeletePolicy?.retentionDurationSeconds;
  if (soft === undefined || Number(soft) !== 0)
    problems.push('soft delete must be set to 0 seconds');
  const rules = bucket.lifecycle?.rule ?? [];
  const backstop = rules.some(
    (r) =>
      r.action?.type === 'Delete' &&
      typeof r.condition?.age === 'number' &&
      r.condition.age <= MAX_LIFECYCLE_DAYS,
  );
  if (!backstop)
    problems.push(`a lifecycle rule must delete objects after ${MAX_LIFECYCLE_DAYS} days or less`);
  if (bucket.iamConfiguration?.uniformBucketLevelAccess?.enabled !== true)
    problems.push('uniform bucket-level access must be on');
  if (bucket.iamConfiguration?.publicAccessPrevention !== 'enforced')
    problems.push('public access prevention must be enforced');
  return [...problems, ...corsProblems(bucket.cors)];
}
