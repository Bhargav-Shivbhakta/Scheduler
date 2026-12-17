import { describe, expect, it } from 'vitest';
import { globToRegExp } from './glob';

const matches = (glob: string, path: string) => globToRegExp(glob).test(path);

describe('globToRegExp', () => {
  it('matches a double-star prefix at any depth, including the repo root', () => {
    const glob = '**/*.emulator.load.test.ts';
    expect(matches(glob, 'apps/functions/src/slots.emulator.load.test.ts')).toBe(true);
    expect(matches(glob, 'slots.emulator.load.test.ts')).toBe(true);
  });

  it('does not match other test files or a name that only ends the same way', () => {
    const glob = '**/*.emulator.load.test.ts';
    expect(matches(glob, 'apps/functions/src/slots.emulator.test.ts')).toBe(false);
    expect(matches(glob, 'apps/functions/src/slots.emulator.load.test.tsx')).toBe(false);
    expect(matches(glob, 'apps/functions/src/xemulator.load.test.ts')).toBe(false);
  });

  it('keeps a single star inside one path segment', () => {
    expect(matches('apps/*.ts', 'apps/a.ts')).toBe(true);
    expect(matches('apps/*.ts', 'apps/x/a.ts')).toBe(false);
  });

  it('treats ? as one character inside a segment and escapes literal dots', () => {
    expect(matches('a?.ts', 'ab.ts')).toBe(true);
    expect(matches('a?.ts', 'a/.ts')).toBe(false);
    expect(matches('a.ts', 'abts')).toBe(false);
  });

  it('matches a double star that is not followed by a slash to any text', () => {
    expect(matches('engines/**', 'engines/booking/x/y.ts')).toBe(true);
  });
});
