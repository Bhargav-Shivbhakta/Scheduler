import type { FileStore } from '@scheduler/engine-import';

/** The few Cloud Storage calls the import needs (satisfied by a `File` from the Admin SDK). */
export interface ObjectLike {
  getMetadata(): Promise<
    [{ size?: string | number; contentType?: string; temporaryHold?: boolean }, ...unknown[]]
  >;
  setMetadata(metadata: { temporaryHold: boolean }): Promise<unknown>;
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
export interface ListedObject {
  readonly name: string;
  readonly metadata: { timeCreated?: string; temporaryHold?: boolean };
}
export interface BucketLike {
  file(name: string): ObjectLike;
  getFiles(query: {
    autoPaginate: false;
    maxResults: number;
    pageToken?: string;
  }): Promise<[ListedObject[], ({ pageToken?: string } | null)?, ...unknown[]]>;
}

const isMissing = (e: unknown): boolean => (e as { code?: unknown } | null)?.code === 404;

async function statOf(bucket: () => BucketLike, ref: string): ReturnType<FileStore['stat']> {
  try {
    const [meta] = await bucket().file(ref).getMetadata();
    return {
      size: Number(meta.size ?? Number.NaN),
      contentType: meta.contentType ?? '',
      temporaryHold: meta.temporaryHold === true,
    };
  } catch (error) {
    if (isMissing(error)) return undefined;
    throw error;
  }
}

async function listOf(
  bucket: () => BucketLike,
  pageToken: string | null,
  limit: number,
): ReturnType<FileStore['list']> {
  const query = { autoPaginate: false as const, maxResults: limit };
  const [files, next] = await bucket().getFiles(
    pageToken === null ? query : { ...query, pageToken },
  );
  return {
    objects: files.map((f) => ({
      ref: f.name,
      createdAt: f.metadata.timeCreated ?? '',
      temporaryHold: f.metadata.temporaryHold === true,
    })),
    next: next?.pageToken ?? null,
  };
}

/**
 * The private import bucket (a dedicated one, never the default). `stat` answers before any
 * download so size and type can be checked first; `signUpload` makes a V4 PUT URL that fixes
 * the content type and the size range (T-54 (5)).
 */
export function fileStore(bucket: () => BucketLike, now: () => number = Date.now): FileStore {
  return {
    stat: (ref) => statOf(bucket, ref),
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
    async setHold(ref, on) {
      await bucket().file(ref).setMetadata({ temporaryHold: on });
    },
    list: (pageToken, limit) => listOf(bucket, pageToken, limit),
    async remove(ref) {
      await bucket().file(ref).delete({ ignoreNotFound: true });
    },
  };
}
