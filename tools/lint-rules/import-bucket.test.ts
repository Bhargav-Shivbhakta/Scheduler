import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { bucketProblems } from './import-bucket';
import type { BucketFacts } from './import-bucket';

const committed = JSON.parse(
  readFileSync(new URL('../../platform/firebase/import-bucket.json', import.meta.url), 'utf8'),
) as BucketFacts;

it('[R-IMP-014] the committed bucket config passes the deploy check', () => {
  expect(bucketProblems(committed)).toEqual([]);
});
it('[R-IMP-014] versioning on fails the check', () => {
  expect(bucketProblems({ ...committed, versioning: { enabled: true } })).toEqual([
    'object versioning must be off',
  ]);
  expect(bucketProblems({ ...committed, versioning: {} })).toHaveLength(1);
});
it('[R-IMP-014] soft delete above 0, or unknown, fails the check', () => {
  for (const seconds of ['604800', 1, undefined]) {
    const soft = seconds === undefined ? {} : { retentionDurationSeconds: seconds };
    expect(bucketProblems({ ...committed, softDeletePolicy: soft })).toEqual([
      'soft delete must be set to 0 seconds',
    ]);
  }
  expect(
    bucketProblems({ ...committed, softDeletePolicy: { retentionDurationSeconds: 0 } }),
  ).toEqual([]);
});
it('[R-IMP-014] a missing, slow or wrong lifecycle rule fails the check', () => {
  const rule = (type: string, age: number | undefined) => ({
    lifecycle: { rule: [{ action: { type }, condition: { age } }] },
  });
  expect(bucketProblems({ ...committed, lifecycle: {} })).toHaveLength(1);
  expect(bucketProblems({ ...committed, ...rule('Delete', 8) })).toHaveLength(1);
  expect(bucketProblems({ ...committed, ...rule('SetStorageClass', 1) })).toHaveLength(1);
  expect(bucketProblems({ ...committed, ...rule('Delete', undefined) })).toHaveLength(1);
  expect(bucketProblems({ ...committed, ...rule('Delete', 7) })).toEqual([]);
  expect(bucketProblems({ ...committed, lifecycle: { rule: [{}] } })).toHaveLength(1);
});
it('[R-IMP-014] open access fails the check', () => {
  expect(bucketProblems({ ...committed, iamConfiguration: {} })).toHaveLength(2);
});
