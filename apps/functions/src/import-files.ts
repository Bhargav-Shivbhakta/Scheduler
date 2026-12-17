import type { FileStore } from '@scheduler/engine-import';

/** The few Cloud Storage calls the import needs (satisfied by a `File` from the Admin SDK). */
export interface ObjectLike {
  getMetadata(): Promise<[{ size?: string | number; contentType?: string }, ...unknown[]]>;
  download(): Promise<[Buffer, ...unknown[]]>;
  delete(options: { ignoreNotFound: boolean }): Promise<unknown>;
  getSignedUrl(config: {
    version: 'v4';
    action: 'write';
    expires: number;
    contentType: string;
    extensionHeaders: Record<string, string>;
  }): Promise<[string]>;
}
export interface BucketLike {
  file(name: string): ObjectLike;
}

const isMissing = (e: unknown): boolean => (e as { code?: unknown } | null)?.code === 404;

/**
 * The private import bucket (a dedicated one, never the default). `stat` answers before any
 * download so size and type can be checked first; `signUpload` makes a V4 PUT URL that fixes
 * the content type and the size range (T-54 (5)).
 */
export function fileStore(bucket: () => BucketLike, now: () => number = Date.now): FileStore {
  return {
    async stat(ref) {
      try {
        const [meta] = await bucket().file(ref).getMetadata();
        return { size: Number(meta.size ?? Number.NaN), contentType: meta.contentType ?? '' };
      } catch (error) {
        if (isMissing(error)) return undefined;
        throw error;
      }
    },
    async read(ref) {
      const [bytes] = await bucket().file(ref).download();
      return new Uint8Array(bytes);
    },
    async signUpload(ref, limits) {
      const [url] = await bucket()
        .file(ref)
        .getSignedUrl({
          version: 'v4',
          action: 'write',
          expires: now() + limits.expiresInSeconds * 1000,
          contentType: limits.contentType,
          extensionHeaders: { 'x-goog-content-length-range': `0,${limits.maxBytes}` },
        });
      return url;
    },
    async remove(ref) {
      await bucket().file(ref).delete({ ignoreNotFound: true });
    },
  };
}
