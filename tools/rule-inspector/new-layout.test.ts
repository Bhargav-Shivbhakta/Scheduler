import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';
import { kindOf, scanRepo } from './scan';

const put = (root: string, path: string, body: string) => {
  mkdirSync(join(root, path, '..'), { recursive: true });
  writeFileSync(join(root, path), body);
};

it('old/ is skipped, .sql "-- @rule" is read, .db.test is a database test', () => {
  const root = mkdtempSync(join(tmpdir(), 'ri-'));
  put(root, 'old/a.test.ts', "it('\x5bR-AAA-001] a', f);");
  put(root, 'platform/postgres/tables/a.sql', '-- @rule R-AAA-001\n');
  const out = scanRepo(root);
  expect(out.testTags).toEqual([]);
  expect(out.codeTags.map((t) => t.file)).toEqual(['platform/postgres/tables/a.sql']);
  expect(kindOf('engines/x/a.db.test.ts')).toBe('db');
});

it('a folder named reports or docs inside the code is scanned', () => {
  const root = mkdtempSync(join(tmpdir(), 'ri-'));
  put(root, 'apps/web/coord/reports/a.test.ts', "it('\x5bR-AAA-001] a', f);");
  put(root, 'apps/functions/actions/docs/a.ts', '// @rule R-AAA-001\n');
  const out = scanRepo(root);
  expect([out.testTags.length, out.codeTags.length]).toEqual([1, 1]);
});
