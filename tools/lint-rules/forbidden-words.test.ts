import { describe, expect, it } from 'vitest';
import { findForbiddenWords } from './forbidden-words';

const file = (path: string, text: string | null) => ({ path, text });

describe('forbidden words in engines', () => {
  it('[R-CODE-011] flags each proctoring word, case-insensitively, with its line', () => {
    const text = ['const ok = 1;', 'const Exam = 1; // professor', 'proctoring ISA'].join('\n');
    const hits = findForbiddenWords(file('engines/booking/x.ts', text));
    expect(hits.map((h) => h.line)).toEqual([2, 2, 3, 3]);
    expect(hits[0]?.check).toBe('forbidden-words');
  });

  it('[R-CODE-011] does not flag look-alike words', () => {
    const text = 'example examine visa isabel professional proctorial';
    expect(findForbiddenWords(file('engines/booking/x.ts', text))).toEqual([]);
  });

  it('[R-CODE-011] ignores packs, apps and binary files', () => {
    expect(findForbiddenWords(file('packs/proctoring/x.ts', 'exam'))).toEqual([]);
    expect(findForbiddenWords(file('engines/booking/x.png', null))).toEqual([]);
  });

  it('[R-CODE-011] catches words inside camelCase, PascalCase, snake_case, kebab-case and digits', () => {
    const names = ['examId', 'isaHours', 'professorName', 'exam_room', 'ProctorSlot', 'ISAHours'];
    for (const name of [...names, 'exam-room', 'exam2', 'EXAM_ROOM', 'getIsas']) {
      const hits = findForbiddenWords(file('engines/booking/x.ts', `const ${name} = 1;`));
      expect(hits, name).toHaveLength(1);
    }
  });

  it('[R-CODE-011] still allows look-alike identifiers', () => {
    const text =
      'const exampleId = 1; examineThis(); examples_list; visaStatus; isAvailable; Isabel';
    expect(findForbiddenWords(file('engines/booking/x.ts', text))).toEqual([]);
  });
});
