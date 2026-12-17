import { expect, it } from 'vitest';
import { fileStore } from './import-files';
import type { BucketLike, ObjectLike } from './import-files';

function bucketOf(over: Partial<ObjectLike> = {}, seen: string[] = []): BucketLike {
  return {
    file: (name) => {
      seen.push(name);
      return {
        getMetadata: () => Promise.resolve([{ size: '12', contentType: 'text/csv' }]),
        download: () => Promise.resolve([Buffer.from('abc')]),
        delete: () => Promise.resolve(),
        getSignedUrl: () => Promise.resolve(['https://signed.test/x']),
        ...over,
      };
    },
  };
}

it('[R-IMP-014] reports the size and type before any download', async () => {
  const store = fileStore(() => bucketOf());
  expect(await store.stat('a')).toEqual({ size: 12, contentType: 'text/csv' });
});
it('[R-IMP-014] a missing object is undefined, any other failure is thrown, odd metadata fails closed', async () => {
  const missing = bucketOf({ getMetadata: () => Promise.reject({ code: 404 }) });
  expect(await fileStore(() => missing).stat('a')).toBeUndefined();
  const down = bucketOf({ getMetadata: () => Promise.reject(new Error('DOWN')) });
  await expect(fileStore(() => down).stat('a')).rejects.toThrow('DOWN');
  const odd = bucketOf({ getMetadata: () => Promise.resolve([{}]) });
  const meta = await fileStore(() => odd).stat('a');
  expect(Number.isNaN(meta?.size)).toBe(true);
  expect(meta?.contentType).toBe('');
});
it('[R-IMP-014] reads and removes through the dedicated bucket', async () => {
  const seen: string[] = [];
  let deleted: unknown;
  const store = fileStore(() =>
    bucketOf({ delete: (o) => ((deleted = o), Promise.resolve()) }, seen),
  );
  expect(new TextDecoder().decode(await store.read('r'))).toBe('abc');
  await store.remove('d');
  expect(seen).toEqual(['r', 'd']);
  expect(deleted).toEqual({ ignoreNotFound: true });
});
it('[R-IMP-014] the signed upload address is a V4 PUT with a fixed type, a size range and a short life', async () => {
  let config: unknown;
  const store = fileStore(
    () => bucketOf({ getSignedUrl: (c) => ((config = c), Promise.resolve(['https://s.test/u'])) }),
    () => 1_000_000,
  );
  const url = await store.signUpload('f', {
    maxBytes: 5_242_880,
    contentType: 'text/csv',
    expiresInSeconds: 600,
  });
  expect(url).toBe('https://s.test/u');
  expect(config).toEqual({
    version: 'v4',
    action: 'write',
    expires: 1_000_000 + 600_000,
    contentType: 'text/csv',
    extensionHeaders: { 'x-goog-content-length-range': '0,5242880' },
  });
});
it('[R-IMP-014] the default clock is the real one', async () => {
  let expires = 0;
  const store = fileStore(() =>
    bucketOf({ getSignedUrl: (c) => ((expires = c.expires), Promise.resolve(['u'])) }),
  );
  await store.signUpload('f', { maxBytes: 1, contentType: 'text/csv', expiresInSeconds: 60 });
  expect(expires).toBeGreaterThan(Date.now());
});
