import { expect, it } from 'vitest';
import { FakeGcsBucket } from './import-gcs.fakes';
import { fileStore } from './import-files';

const REF = 'orgs/o1/imports/u1/f1';
const make = () => {
  const gcs = new FakeGcsBucket();
  return {
    gcs,
    store: fileStore(
      () => gcs,
      () => gcs.nowMs,
    ),
  };
};

it('[R-IMP-014] reports the size, type and hold before any download', async () => {
  const { gcs, store } = make();
  gcs.put(REF, 'a,b\n1,2\n');
  expect(await store.stat(REF)).toEqual({ size: 8, contentType: 'text/csv', temporaryHold: false });
});
it('[R-IMP-014] a missing object is undefined, any other failure is thrown', async () => {
  const { gcs, store } = make();
  expect(await store.stat(REF)).toBeUndefined();
  const broken = fileStore(() => ({
    ...gcs,
    file: () => ({ ...gcs.file(REF), getMetadata: () => Promise.reject(new Error('DOWN')) }),
    getFiles: gcs.getFiles.bind(gcs),
  }));
  await expect(broken.stat(REF)).rejects.toThrow('DOWN');
});
it('[R-IMP-014] odd metadata fails closed', async () => {
  const { gcs, store } = make();
  gcs.put(REF, 'x');
  const odd = fileStore(() => ({
    ...gcs,
    file: () => ({ ...gcs.file(REF), getMetadata: () => Promise.resolve([{}]) }),
    getFiles: gcs.getFiles.bind(gcs),
  }));
  const meta = await odd.stat(REF);
  expect(Number.isNaN(meta?.size)).toBe(true);
  expect(meta).toMatchObject({ contentType: '', temporaryHold: false });
  expect((await store.stat(REF))?.size).toBe(1);
});
it('[R-IMP-014] reads and removes through the dedicated bucket', async () => {
  const { gcs, store } = make();
  gcs.put(REF, 'abc');
  expect(new TextDecoder().decode(await store.read(REF))).toBe('abc');
  await store.remove(REF);
  await store.remove(REF);
  expect(gcs.objects.size).toBe(0);
});
it('[R-IMP-014] the signed upload address is a V4 PUT with a fixed type, a size range and a short life', async () => {
  const { gcs, store } = make();
  const url = await store.signUpload(REF, {
    maxBytes: 5_242_880,
    contentType: 'text/csv',
    expiresInSeconds: 600,
  });
  expect(url).toBe(`https://storage.test/${REF}?exp=${gcs.nowMs + 600_000}`);
});
it('[R-IMP-014] the default clock is the real one', async () => {
  const gcs = new FakeGcsBucket();
  gcs.nowMs = Date.now();
  const url = await fileStore(() => gcs).signUpload(REF, {
    maxBytes: 1,
    contentType: 'text/csv',
    expiresInSeconds: 60,
  });
  expect(url).toContain('exp=');
});

it('[R-IMP-019] an object under a temporary hold cannot be removed, and the lifecycle rule skips it', async () => {
  const { gcs, store } = make();
  const old = gcs.nowMs - 10 * 86_400_000;
  gcs.put(REF, 'a', 'text/csv', old);
  gcs.put('orgs/o1/imports/u1/f2', 'b', 'text/csv', old);
  await store.setHold(REF, true);
  expect((await store.stat(REF))?.temporaryHold).toBe(true);
  await expect(store.remove(REF)).rejects.toMatchObject({ code: 403 });
  expect(gcs.runLifecycle(gcs.nowMs, 7)).toEqual(['orgs/o1/imports/u1/f2']);
  await store.setHold(REF, false);
  expect(gcs.runLifecycle(gcs.nowMs, 7)).toEqual([REF]);
});
it('[R-IMP-019] setting a hold on an object that is not there fails, as it does in storage', async () => {
  const { store } = make();
  await expect(store.setHold(REF, true)).rejects.toMatchObject({ code: 404 });
});
it('[R-IMP-019] the object listing pages through every object with its age and hold', async () => {
  const { gcs, store } = make();
  for (const n of ['a', 'b', 'c']) gcs.put(`orgs/o1/imports/u1/${n}`, n);
  await store.setHold('orgs/o1/imports/u1/b', true);
  const one = await store.list(null, 2);
  expect(one.objects.map((o) => o.ref)).toEqual(['orgs/o1/imports/u1/a', 'orgs/o1/imports/u1/b']);
  expect(one.objects[1]?.temporaryHold).toBe(true);
  expect(one.objects[0]?.createdAt).toBe('2027-01-10T12:00:00.000Z');
  const two = await store.list(one.next, 2);
  expect(two.objects.map((o) => o.ref)).toEqual(['orgs/o1/imports/u1/c']);
  expect(two.next).toBeNull();
});
it('[R-IMP-014] the strict bucket refuses a signed link that is not a V4 PUT with a type and a size range', () => {
  const { gcs } = make();
  const file = gcs.file(REF);
  const ok = {
    version: 'v4' as const,
    action: 'write' as const,
    expires: gcs.nowMs + 1000,
    contentType: 'text/csv',
    extensionHeaders: { 'x-goog-content-length-range': '0,5' },
  };
  expect(() => file.getSignedUrl({ ...ok, contentType: '' })).toThrow();
  expect(() => file.getSignedUrl({ ...ok, extensionHeaders: {} })).toThrow();
  expect(() => file.getSignedUrl({ ...ok, expires: gcs.nowMs - 1 })).toThrow();
  expect(() => file.getSignedUrl({ ...ok, expires: gcs.nowMs + 8 * 86_400_000 })).toThrow();
  expect(() => file.getSignedUrl({ ...ok, action: 'read' as never })).toThrow();
});
