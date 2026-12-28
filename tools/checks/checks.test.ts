import { describe, expect, it } from 'vitest';
import { findOpenRules } from './blocks';
import { checkFile } from './cli';

const names = (path: string, text: string | null): string[] => checkFile({ path, text }).map((v) => v.check);
const lines = (n: number): string => Array.from({ length: n }, () => '// x').join('\n');

describe('size', () => {
  it('400 lines pass, 401 are stopped', () => {
    expect(names('engines/shifts/a.ts', lines(400))).toEqual([]);
    expect(names('engines/shifts/a.ts', lines(401))).toEqual(['size']);
  });
  it('a function of 40 lines passes, 41 is stopped, also an arrow function', () => {
    const f = (n: number): string => `const f = () => {\n${lines(n - 2)}\n};`;
    expect(names('tools/x.ts', f(40))).toEqual([]);
    expect(names('tools/x.ts', f(41))).toEqual(['size']);
  });
});

describe('borders', () => {
  it.each([
    ['engines/shifts/a.ts', "import { x } from '../hours/index';"],
    ['engines/shifts/a.ts', "import { x } from '../../old/engines/rules/zone';"],
    ['engines/shifts/a.ts', "const x = await import('../../apps/functions/gate/gate');"],
    ['engines/shifts/a.ts', "export * from '@quarters/engines/hours/index';"],
    ['apps/functions/actions/shifts/claim.ts', "import { x } from '../../../../engines/shifts/rules';"],
    ['apps/web/src/screens/student/Exams.tsx', "import { x } from '../../../../../engines/shifts/index';"],
    ['platform/postgres/connect.ts', "import { x } from '../../engines/shifts/index';"],
    ['tools/x.ts', "const x = require('../old/tools/a');"],
  ])('%s is stopped: %s', (path, text) => {
    expect(names(path, text)).toEqual(['borders']);
  });
  it('the allowed ways pass', () => {
    expect(names('apps/functions/actions/shifts/claim.ts', "import { save } from '../../../../engines/shifts/index';")).toEqual([]);
    expect(names('engines/shifts/a.ts', "import { x } from './rules';\nimport { q } from '../../platform/postgres/connect';")).toEqual([]);
    expect(names('engines/shifts/a.ts', "import { z } from 'zod';")).toEqual([]);
  });
});

describe('secrets and real data', () => {
  it.each(['.env', 'apps/.env.local', 'a/service-account-x.json', 'x.pem', 'backup.dump', 'people.xlsx', 'people.xlsx.txt', 'list.csv'])('%s is stopped', (path) => {
    expect(names(path, 'x')).toContain('secrets');
  });
  it('.env.example and invented test lists pass', () => {
    expect(names('.env.example', 'PORT=1')).toEqual([]);
    expect(names('tools/testdata/people.csv', 'Alex,alex@demo.edu')).toEqual([]);
  });
  it.each(['postgresql://app:' + 'Xy7kQ@db.host.com/q', 'AI' + 'za' + 'A'.repeat(35), 'gh' + 'p_' + 'a'.repeat(36), '-----BEGIN RSA PRIVATE' + ' KEY-----', 'mail jane' + '@cs.stateuni.edu'])('a line is stopped: %s', (text) => {
    expect(names('docs/a.md', text)).toEqual(['secrets']);
  });
  it('invented people and the test database pass', () => {
    expect(names('docs/a.md', 'alex@demo.edu, sam@cs.demo.edu, postgres://app:test@localhost/q')).toEqual([]);
  });
});

describe('school words', () => {
  it.each(['const examId = 1;', 'function forTAs() {}', '// the student', 'create table isa(id int)'])('stopped in an engine: %s', (text) => {
    expect(names('engines/shifts/a.ts', text)).toEqual(['words']);
  });
  it('words that only look alike pass, and packs may use them', () => {
    expect(names('engines/shifts/a.ts', 'const total = data.metadata + state; // visa, stage')).toEqual([]);
    expect(names('packs/proctoring/words.ts', "const w = 'exam';")).toEqual([]);
  });
});

describe('finished blocks', () => {
  const rule = (status: string, blocks: string): string => `- id: R-CLM-001\n  status: ${status}\n  blocks: ${blocks}\n`;
  it('a rule without proof in a finished block is stopped', () => {
    expect(findOpenRules(rule('designed', '[9]'), '{"9":"done"}')).toHaveLength(1);
    expect(findOpenRules(rule('implemented', '[9]'), '{"9":"done"}')).toEqual([]);
    expect(findOpenRules(rule('designed', '[9, 14]'), '{"9":"done","14":"next"}')).toEqual([]);
  });
});
