import { expect, it } from 'vitest';
import { bucketNames, deleteOrgFiles, objectPrefixes } from './objects';

it('[R-PRV-033] the purge looks for export files, uploads and the org folder in both buckets', async () => {
  expect(objectPrefixes('sdsu-trial')).toEqual([
    'exports/sdsu-trial/',
    'orgs/sdsu-trial/',
    'sdsu-trial/',
  ]);
  const files: Record<string, string[]> = {
    'rep:exports/sdsu-trial/': ['a', 'b'],
    'imp:orgs/sdsu-trial/': ['c'],
    'rep:exports/other/': ['z'],
  };
  const deleted: string[] = [];
  const open = (bucket: string) => ({
    list: async (prefix: string) =>
      (files[`${bucket}:${prefix}`] ?? []).map((f) => ({
        delete: async () => void deleted.push(`${bucket}:${f}`),
      })),
  });
  expect(await deleteOrgFiles('sdsu-trial', ['rep', 'imp'], open)).toBe(3);
  expect(deleted.sort()).toEqual(['imp:c', 'rep:a', 'rep:b']);
});

it('[R-PRV-033] the purge fails when a bucket name is not set, instead of recording 0 files', () => {
  expect(() => bucketNames({ REPORTS_BUCKET: 'r' })).toThrow(/must both be set/);
  expect(() => bucketNames({ REPORTS_BUCKET: ' ', IMPORT_BUCKET: 'i' })).toThrow();
  expect(bucketNames({ REPORTS_BUCKET: 'r', IMPORT_BUCKET: 'i' })).toEqual(['r', 'i']);
});
