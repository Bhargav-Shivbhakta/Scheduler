import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { parseCatalog } from './catalog';
import { renderReport } from './report';
import type { TestRef } from './types';

const rules = parseCatalog(readFileSync(new URL('./fixtures/rules.yaml', import.meta.url), 'utf8'));
const test = (id: string, status: TestRef['status']): TestRef => ({
  id,
  file: 'engines/x/a.integration.test.ts',
  line: 7,
  kind: 'integration',
  status,
});

it('[R-CODE-027] renders one row per rule with code, tests and last result', () => {
  const md = renderReport(
    rules,
    [test('R-AAA-001', 'passed'), test('R-AAA-004', 'failed')],
    [{ id: 'R-AAA-001', file: 'engines/x/a.ts', line: 3 }],
  );
  expect(md).toContain(
    '| R-AAA-001 | critical | implemented | Thing.do | engines/x/a.ts:3 | engines/x/a.integration.test.ts:7 (integration) | passed |',
  );
  expect(md).toContain('| R-AAA-004 |');
  expect(md).toMatch(/\| R-AAA-004 .* \| failed \|/);
  expect(md).toContain('retired (R-AAA-004)');
  expect(md).toMatch(/\| R-AAA-002 .* \| - \| - \| - \|/);
  expect(md.startsWith('# Rule traceability report')).toBe(true);
});

it('[R-CODE-027] is deterministic and sorted by area then id', () => {
  const a = renderReport(rules, [], []);
  expect(renderReport([...rules].reverse(), [], [])).toBe(a);
  expect(a.indexOf('R-AAA-001')).toBeLessThan(a.indexOf('R-DOC-001'));
  expect(a.indexOf('R-DOC-001')).toBeLessThan(a.indexOf('R-UX-001'));
});
