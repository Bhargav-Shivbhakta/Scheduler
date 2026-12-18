import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { buildGraph, functionBlocks, reaches } from './pepper-graph';

const files = readdirSync(__dirname).filter((f) => f.endsWith('.ts') && !f.includes('.test.'));
const text = (f: string) => readFileSync(`${__dirname}/${f}`, 'utf8');

it('[R-ACC-023] the pepper is never bound globally', () => {
  expect(files).not.toContain('global-options.ts');
  expect(files.filter((f) => text(f).includes('setGlobalOptions'))).toEqual([]);
});

/** Names of option objects that carry the pepper (`const grantOptions = { ..., secrets: [trialPepper] }`). */
function optionNames(): string[] {
  return files.flatMap((f) =>
    [...text(f).matchAll(/const (\w+) = \{[^}]*trialPepper/g)].map((m) => m[1] as string),
  );
}

it('[R-ACC-023] every function that can reach the owner check binds the pepper (found from the code, not a list)', () => {
  const graph = buildGraph();
  const blocks = functionBlocks();
  expect(blocks.length).toBeGreaterThan(40);
  const carriers = ['trialPepper', ...optionNames()];
  const bound = (b: { text: string }) => carriers.some((c) => b.text.includes(c));
  const reaching = blocks.filter((b) => reaches(graph, b.ids, 'requireNotOwnerRole'));
  // The graph must see the known granting functions, or it is not looking.
  for (const must of ['adminsAppoint', 'orgAdminsGrant', 'importsReinstate'])
    expect(
      reaching.some((b) => b.text.includes(must)),
      must,
    ).toBe(true);
  expect(reaching.filter((b) => !bound(b)).map((b) => `${b.file}: ${b.head.trim()}`)).toEqual([]);
});

it('[R-ACC-023] the import callables that write people and the sweep bind the pepper', () => {
  const t = text('import-callables.ts');
  expect(t).toMatch(/commit: onCall\(\{ \.\.\.options, secrets: \[trialPepper\]/);
  expect(t).toMatch(/reinstate: onCall\(\{ \.\.\.options, secrets: \[trialPepper\]/);
  expect(t).toMatch(/importSweep = onSchedule\(\s*\{[^}]*secrets: \[trialPepper\]/);
});
