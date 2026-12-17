import type { BucketLike, ListedObject, ObjectLike } from './import-files';

type SignConfig = Parameters<ObjectLike['getSignedUrl']>[0];

interface Stored {
  bytes: Buffer;
  contentType: string;
  createdMs: number;
  temporaryHold: boolean;
}

const gcsError = (code: number, message: string): Error =>
  Object.assign(new Error(message), { code });

/**
 * An in-memory Cloud Storage bucket that refuses what the real one refuses: deleting an object
 * under a temporary hold (403), metadata calls on a missing object (404), a signed URL that is
 * not a V4 PUT with a content type and a size range, and lifecycle deletion of held objects.
 */
export class FakeGcsBucket implements BucketLike {
  readonly objects = new Map<string, Stored>();
  nowMs = Date.parse('2027-01-10T12:00:00.000Z');

  put(name: string, bytes: string, contentType = 'text/csv', createdMs = this.nowMs): void {
    this.objects.set(name, {
      bytes: Buffer.from(bytes),
      contentType,
      createdMs,
      temporaryHold: false,
    });
  }

  /** What a lifecycle `Delete` rule does: removes objects older than `ageDays`, never held ones. */
  runLifecycle(nowMs: number, ageDays: number): string[] {
    const gone: string[] = [];
    for (const [name, o] of this.objects)
      if (!o.temporaryHold && nowMs - o.createdMs > ageDays * 86_400_000) {
        this.objects.delete(name);
        gone.push(name);
      }
    return gone;
  }

  file(name: string): ObjectLike {
    const find = (): Stored => {
      const o = this.objects.get(name);
      if (o === undefined) throw gcsError(404, 'No such object');
      return o;
    };
    return {
      getMetadata: () => {
        const o = find();
        return Promise.resolve([
          {
            size: String(o.bytes.length),
            contentType: o.contentType,
            temporaryHold: o.temporaryHold,
            timeCreated: new Date(o.createdMs).toISOString(),
          },
        ]);
      },
      setMetadata: (m) => {
        const o = find();
        if (typeof m.temporaryHold !== 'boolean')
          throw gcsError(400, 'temporaryHold must be a boolean');
        o.temporaryHold = m.temporaryHold;
        return Promise.resolve([{}]);
      },
      download: () => Promise.resolve([find().bytes]),
      delete: (opts) => {
        const o = this.objects.get(name);
        if (o === undefined) {
          if (opts.ignoreNotFound) return Promise.resolve();
          throw gcsError(404, 'No such object');
        }
        if (o.temporaryHold) throw gcsError(403, 'Object is under a temporary hold');
        this.objects.delete(name);
        return Promise.resolve();
      },
      getSignedUrl: (c) => Promise.resolve([this.sign(name, c)]),
    };
  }

  private sign(name: string, c: SignConfig): string {
    if (c.version !== 'v4' || c.action !== 'write') throw gcsError(400, 'Only V4 PUT links');
    if (c.contentType === '') throw gcsError(400, 'A content type is required');
    if (!/^0,\d+$/.test(c.extensionHeaders['x-goog-content-length-range'] ?? ''))
      throw gcsError(400, 'A size range is required');
    if (c.expires <= this.nowMs || c.expires - this.nowMs > 7 * 86_400_000)
      throw gcsError(400, 'The expiry is not valid');
    return `https://storage.test/${name}?exp=${c.expires}`;
  }

  getFiles(q: { autoPaginate: false; maxResults: number; pageToken?: string }) {
    if (q.autoPaginate !== false || q.maxResults < 1) throw gcsError(400, 'Bad listing request');
    const names = [...this.objects.keys()]
      .sort()
      .filter((n) => q.pageToken === undefined || n > q.pageToken);
    const page = names.slice(0, q.maxResults);
    const files: ListedObject[] = page.map((name) => {
      const o = this.objects.get(name) as Stored;
      return {
        name,
        metadata: {
          timeCreated: new Date(o.createdMs).toISOString(),
          temporaryHold: o.temporaryHold,
        },
      };
    });
    const next =
      names.length > q.maxResults ? { pageToken: page[page.length - 1] as string } : null;
    return Promise.resolve([files, next] as [ListedObject[], ({ pageToken?: string } | null)?]);
  }
}
