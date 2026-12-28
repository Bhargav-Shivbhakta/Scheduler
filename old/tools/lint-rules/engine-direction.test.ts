import { ESLint } from 'eslint';
import { expect, it } from 'vitest';

const eslint = new ESLint({ cwd: process.cwd() });

async function ruleIds(filePath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).map((m) => m.ruleId ?? 'parse-error');
}
const imp = (name: string) => `import x from '${name}';\nvoid x;\n`;

it('[R-NOT-033] rejects an engine that imports Notifications, by path and by package name', async () => {
  const path = imp('../notifications');
  const name = imp('@scheduler/engine-notifications');
  for (const engine of ['booking', 'attendance', 'calendar']) {
    expect(await ruleIds(`engines/${engine}/probe.ts`, path)).toContain(
      'import/no-restricted-paths',
    );
    expect(await ruleIds(`engines/${engine}/probe.ts`, name)).toContain('no-restricted-imports');
  }
  expect(await ruleIds('apps/functions/src/probe.ts', name)).toEqual([]);
});
