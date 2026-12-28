import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { aggregate, parseResults } from './results';

const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8'));

describe('test result reports', () => {
  it('[R-CODE-024] reads a vitest report, mapping pending to skipped', () => {
    const out = parseResults(fixture('vitest-report.json'), '/repo');
    expect(out.map((r) => `${r.file}|${r.id}|${r.status}`)).toEqual([
      'engines/x/a.integration.test.ts|R-AAA-001|passed',
      'engines/x/a.integration.test.ts|R-AAA-001|failed',
      'engines/x/a.integration.test.ts|R-AAA-004|skipped',
    ]);
  });

  it('[R-CODE-024] aggregates duplicate tags with the worst outcome', () => {
    const out = aggregate(parseResults(fixture('vitest-report.json'), '/repo'));
    expect(out).toHaveLength(2);
    expect(out.find((r) => r.id === 'R-AAA-001')?.status).toBe('failed');
  });

  it('[R-CODE-024] reads a Playwright report, joining parent suite titles', () => {
    const out = parseResults(fixture('playwright-report.json'), '/repo');
    expect(out).toEqual([
      { file: 'apps/web/e2e/page.a11y.spec.ts', id: 'R-UX-001', status: 'passed' },
      { file: 'apps/web/e2e/page.a11y.spec.ts', id: 'R-AAA-002', status: 'failed' },
    ]);
  });

  it('[R-CODE-024] rejects unknown report formats', () => {
    expect(() => parseResults({ nope: true }, '/repo')).toThrow(/Unrecognised/);
  });
});
