import type { ExportStore, StoredPage } from './index';
import { NOW } from './testing.fakes';

export class FakeBucket implements ExportStore {
  readonly objects = new Map<string, { text: string; createdAt: number }>();
  readonly links: { name: string; fileName: string; expiresAtMs: number }[] = [];
  now = NOW;
  failRemove = new Set<string>();
  put(name: string, text: string) {
    this.objects.set(name, { text, createdAt: this.now });
    return Promise.resolve();
  }
  signedUrl(name: string, fileName: string, expiresAtMs: number) {
    this.links.push({ name, fileName, expiresAtMs });
    return Promise.resolve(`https://files.example/${name}?exp=${expiresAtMs}`);
  }
  readonly pageSizes: number[] = [];
  list(prefix: string, limit: number, after?: string): Promise<StoredPage> {
    if (!Number.isSafeInteger(limit) || limit < 1 || limit > 1000)
      return Promise.reject(new Error('INVALID_LIMIT'));
    const all = [...this.objects]
      .filter(([n]) => n.startsWith(prefix) && (after === undefined || n > after))
      .map(([name, o]) => ({ name, createdAt: o.createdAt }))
      .sort((x, y) => (x.name < y.name ? -1 : 1));
    const objects = all.slice(0, limit);
    this.pageSizes.push(objects.length);
    const last = objects[objects.length - 1];
    return Promise.resolve({ objects, next: all.length > limit && last ? last.name : undefined });
  }
  remove(name: string) {
    if (this.failRemove.has(name)) return Promise.reject(new Error('down'));
    this.objects.delete(name);
    return Promise.resolve();
  }
}
