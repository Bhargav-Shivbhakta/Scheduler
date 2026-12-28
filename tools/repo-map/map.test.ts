import { describe, expect, it } from 'vitest';
import { loadDesign, notOnMap, render } from './map';

const design = loadDesign(process.cwd());

describe('the map of the code', () => {
  it('has a file for every button, and no file twice', () => {
    const paths = design.files.map((f) => f.path.toLowerCase());
    expect(paths.filter((p) => p.startsWith('apps/functions/actions/'))).toHaveLength(103);
    expect(new Set(paths).size).toBe(paths.length);
  });
  it('notices code that nobody planned, but not tests and notes', () => {
    const real = ['engines/shifts/index.ts', 'engines/shifts/extra.ts', 'engines/shifts/rules.test.ts', 'engines/shifts/README.md', 'tools/x.ts'];
    expect(notOnMap(real, design.files)).toEqual(['engines/shifts/extra.ts']);
  });
  it('shows what is built', () => {
    const line = render(design, new Set(['apps/functions/actions/shifts/claim.ts'])).split('\n').find((l) => l.includes('`claim.ts`'));
    expect(line).toContain('Student worker: Exams');
    expect(line).toMatch(/\| yes \|$/);
  });
});
