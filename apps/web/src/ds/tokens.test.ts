import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
// @ts-expect-error plain JS helper without types
import { buildCss } from '../../scripts/make-tokens.mjs';

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), 'utf8');

it('tokens.css matches design-system/project/tokens.json (run `pnpm --filter @scheduler/web tokens`)', () => {
  const tokens = JSON.parse(read('../../../../design-system/project/tokens.json')) as unknown;
  expect(read('./tokens.css')).toBe((buildCss as (t: unknown) => string)(tokens));
});

it('defines every theme the design system names', () => {
  const css = read('./tokens.css');
  for (const id of ['light', 'dark', 'sdsu-light', 'sdsu-dark']) {
    expect(css).toContain(`[data-theme='${id}']`);
  }
});

it('app-*.css use tokens only: no literal colours, no gradients, no blur of its own', () => {
  const css = ['./app-base.css', './app-layout.css', './app-small.css'].map(read).join('\n');
  expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
  expect(css).not.toMatch(/\b(rgb|hsl)a?\(/i);
  expect(css).not.toMatch(/gradient|backdrop-filter/i);
});
