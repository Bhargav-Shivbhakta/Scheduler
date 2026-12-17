import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint({ cwd: process.cwd() });

async function ruleIds(filePath: string, code: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, { filePath });
  return (result?.messages ?? []).map((m) => m.ruleId ?? 'parse-error');
}

const bigFile = `${'export const a = 1;\n'.repeat(201)}`;
const longFn = `export function f() {\n${'  console.log(1);\n'.repeat(41)}}\n`;

describe('ESLint structure limits', () => {
  it('[R-CODE-001] rejects a file over 200 lines', async () => {
    expect(await ruleIds('tools/probe.ts', bigFile)).toContain('max-lines');
  });

  it('[R-CODE-002] rejects a function over 40 lines', async () => {
    expect(await ruleIds('tools/probe.ts', longFn)).toContain('max-lines-per-function');
  });

  it('[R-CODE-001] accepts small files and functions', async () => {
    expect(await ruleIds('tools/probe.ts', 'export const a = 1;\n')).toEqual([]);
  });
});

const restricted = 'import/no-restricted-paths';

describe('ESLint import zones', () => {
  it('[R-CODE-008] rejects reaching into an engine internal file from a pack', async () => {
    const code =
      "import { describeEngine } from '../../engines/booking/engine-info';\nvoid describeEngine;\n";
    expect(await ruleIds('packs/proctoring/probe.ts', code)).toContain(restricted);
  });

  it('[R-CODE-008] rejects reaching into another engine internal file', async () => {
    const code = "import { describeEngine } from '../booking/engine-info';\nvoid describeEngine;\n";
    expect(await ruleIds('engines/rules/probe.ts', code)).toContain(restricted);
  });

  it('[R-CODE-008] allows importing an engine through its index', async () => {
    const code = "import { describeEngine } from '../../engines/booking';\nvoid describeEngine;\n";
    expect(await ruleIds('packs/proctoring/probe.ts', code)).toEqual([]);
    const sibling = "import { describeEngine } from '../booking';\nvoid describeEngine;\n";
    expect(await ruleIds('engines/rules/probe.ts', sibling)).toEqual([]);
  });

  it('[R-CODE-007] rejects an engine importing a pack', async () => {
    const code = "import { PACK_ID } from '../../packs/proctoring';\nvoid PACK_ID;\n";
    expect(await ruleIds('engines/rules/probe.ts', code)).toContain(restricted);
  });

  it('[R-CODE-006] rejects platform importing an engine and a pack importing the app', async () => {
    const eng = "import { describeEngine } from '../../engines/booking';\nvoid describeEngine;\n";
    expect(await ruleIds('platform/firebase/probe.ts', eng)).toContain(restricted);
    const app = "import { App } from '../../apps/web/src/app/App';\nvoid App;\n";
    expect(await ruleIds('packs/proctoring/probe.ts', app)).toContain(restricted);
  });

  it('[R-CODE-006] allows packs importing engines and apps importing packs', async () => {
    const pack = "import { PACK_ID } from '../../packs/proctoring';\nvoid PACK_ID;\n";
    expect(await ruleIds('apps/web/src/probe.ts', pack)).toEqual([]);
  });
});

describe('ESLint composition-root zones', () => {
  it('[R-CODE-006] rejects a pack importing platform', async () => {
    const code = "import c from '../../platform/firebase/vitest.rules.config';\nvoid c;\n";
    expect(await ruleIds('packs/proctoring/probe.ts', code)).toContain(restricted);
  });

  it('[R-CODE-006] lets apps (composition roots) import engines, packs and platform', async () => {
    const code = [
      "import { describeEngine } from '../../../engines/booking';",
      "import { PACK_ID } from '../../../packs/proctoring';",
      "import c from '../../../platform/firebase/vitest.rules.config';",
      'void [describeEngine, PACK_ID, c];',
    ].join('\n');
    expect(await ruleIds('apps/functions/src/probe.ts', code)).toEqual([]);
  });
});

describe('ESLint package-name import rules', () => {
  const byName = 'no-restricted-imports';
  const imp = (name: string) => `import x from '${name}';\nvoid x;\n`;

  it('[R-CODE-007] rejects an engine importing a pack or app by package name', async () => {
    expect(await ruleIds('engines/rules/probe.ts', imp('@scheduler/pack-proctoring'))).toContain(
      byName,
    );
    expect(await ruleIds('engines/rules/probe.ts', imp('@scheduler/web'))).toContain(byName);
  });

  it('[R-CODE-008] rejects deep imports into an engine package from anywhere', async () => {
    const deep = imp('@scheduler/engine-booking/engine-info');
    expect(await ruleIds('packs/proctoring/probe.ts', deep)).toContain(byName);
    expect(await ruleIds('apps/web/src/probe.ts', deep)).toContain(byName);
    expect(await ruleIds('engines/rules/probe.ts', deep)).toContain(byName);
  });

  it('[R-CODE-006] rejects platform and pack imports against the direction, by package name', async () => {
    expect(await ruleIds('platform/firebase/probe.ts', imp('@scheduler/engine-booking'))).toContain(
      byName,
    );
    expect(
      await ruleIds('packs/proctoring/probe.ts', imp('@scheduler/platform-firebase')),
    ).toContain(byName);
    expect(await ruleIds('packs/proctoring/probe.ts', imp('@scheduler/functions'))).toContain(
      byName,
    );
  });

  it('[R-CODE-006] allows apps and packs to import engines through the package index', async () => {
    expect(await ruleIds('packs/proctoring/probe.ts', imp('@scheduler/engine-booking'))).toEqual(
      [],
    );
    expect(await ruleIds('apps/functions/src/probe.ts', imp('@scheduler/engine-booking'))).toEqual(
      [],
    );
  });
});
