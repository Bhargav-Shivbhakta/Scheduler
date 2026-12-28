import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadCatalog, parseCatalog } from './catalog';

const fixture = (name: string) =>
  readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8');

describe('rule catalog', () => {
  it('[R-CODE-025] parses the fixture catalog including a retired rule', () => {
    const rules = parseCatalog(fixture('rules.yaml'));
    expect(rules).toHaveLength(6);
    expect(rules[2]).toMatchObject({
      id: 'R-AAA-003',
      status: 'retired',
      supersededBy: 'R-AAA-004',
    });
  });

  it('[R-CODE-025] rejects duplicate ids, bad statuses and retired rules without a successor', () => {
    const one = (extra: string) =>
      `- id: R-AAA-001\n  severity: major\n  status: designed\n${extra}`;
    expect(() => parseCatalog(`${one('')}${one('')}`)).toThrow(/Duplicate/);
    expect(() => parseCatalog(one('').replace('designed', 'done'))).toThrow(/invalid status/);
    expect(() => parseCatalog(one('').replace('designed', 'retired'))).toThrow(/superseded_by/);
    expect(() => parseCatalog(one('').replace('major', 'huge'))).toThrow(/invalid severity/);
    expect(() => parseCatalog(one('  verify_by: [unit, magic]\n'))).toThrow(
      /unknown verify_by kind magic/,
    );
    expect(() => parseCatalog('- id: bad\n')).toThrow(/Invalid rule id/);
    expect(() => parseCatalog('id: x')).toThrow(/list/);
  });

  it('[R-CODE-025] loads the real catalog', () => {
    const rules = loadCatalog(new URL('../../docs/rules/rules.yaml', import.meta.url).pathname);
    expect(rules.length).toBeGreaterThan(300);
    expect(rules.some((r) => r.status === 'retired')).toBe(true);
  });
});
