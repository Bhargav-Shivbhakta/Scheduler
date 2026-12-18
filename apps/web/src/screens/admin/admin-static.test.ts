import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const dir = new URL('./', import.meta.url);
const read = (u: URL) => readFileSync(u, 'utf8');
const sources = readdirSync(dir)
  .filter((f) => /\.tsx?$/.test(f) && !f.endsWith('.test.ts'))
  .map((f) => [f, read(new URL(f, dir))] as const);

it('[R-UX-084] nothing of the admin screens is written to web storage, IndexedDB or the console', () => {
  for (const [file, text] of sources) {
    expect(text, file).not.toMatch(
      /localStorage|sessionStorage|indexedDB|document\.cookie|console\./,
    );
  }
});

it('[R-UX-084] no free-text field: no text area, and only email, date, number, file, check and radio inputs', () => {
  for (const [file, text] of sources) {
    expect(text, file).not.toMatch(/<textarea/i);
    for (const m of text.matchAll(/<input\b([^>]*)>/g)) {
      expect(m[1] ?? '', file).toMatch(/type="(date|checkbox|file|radio)"/);
    }
    for (const m of text.matchAll(/<TextField\b([^>]*?)(?:\/>|>)/gs)) {
      const attrs = m[1] ?? '';
      expect(attrs, file).toMatch(/type="email"|inputMode="numeric"/);
    }
  }
});

it('[R-UX-084] no sentence is written inside a component: every visible word comes from strings.json', () => {
  for (const [file, text] of sources) {
    expect(text, file).not.toMatch(/>\s*[A-Z][a-z]+ [a-z]+[^<{]*</);
  }
});

it('[R-UX-097] no mock fixture, seed or screenshot case holds a real university address', () => {
  const web = new URL('../../', import.meta.url);
  const files = [
    ...readdirSync(new URL('api/mock/', web)).map((f) => new URL(`api/mock/${f}`, web)),
    ...readdirSync(new URL('../e2e/', web)).map((f) => new URL(`../e2e/${f}`, web)),
  ].filter((u) => /\.(ts|json)$/.test(u.pathname));
  expect(files.length).toBeGreaterThan(20);
  for (const u of files) {
    const text = read(u);
    const hits = text.match(/[\w.+-]+@sdsu\.edu/g) ?? [];
    expect(hits, u.pathname).toEqual([]);
  }
});

it('[R-UX-084] each screen file stays within 200 lines', () => {
  for (const [file, text] of sources)
    expect(text.split('\n').length, file).toBeLessThanOrEqual(200);
});
