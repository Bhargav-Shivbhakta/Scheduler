import { describe, expect, it } from 'vitest';
import { codeOf, entryOf, recordSetup } from './testing.fakes';

describe('record: allow-list', () => {
  it('passes every key path to the allow-list and refuses a field it does not allow', async () => {
    const seen: string[] = [];
    const only = new Set(['state', 'roles', 'roles.owner', 'roles.owner.name']);
    const { run, h } = recordSetup((p) => (seen.push(p), only.has(p)));
    await run(entryOf({ after: { state: 'x', roles: [{ owner: { name: 'n' } }, 'a'] } }));
    expect(seen).toEqual(['state', 'roles', 'roles.owner', 'roles.owner.name']);
    h.tx.rollback();
    expect(await codeOf(run(entryOf({ after: { state: 'x', extra: 1 } })))).toBe('INVALID_INPUT');
    const nested = { roles: [{ owner: { nick: 'n' } }] };
    expect(await codeOf(run(entryOf({ before: nested })))).toBe('INVALID_INPUT');
  });

  it('fails closed when the allow-list answers anything but true', async () => {
    const { run } = recordSetup(() => 1 as unknown as boolean);
    expect(await codeOf(run(entryOf({ after: { a: 1 } })))).toBe('INVALID_INPUT');
  });
});

describe('record: deny-list', () => {
  const stems = ['code', 'token', 'secret', 'hmac', 'password', 'employeeId', 'student', 'grade'];
  const more = ['visa', 'immigration', 'disability', 'accommodation', 'medical', 'diagnosis'];

  it.each([...stems, ...more])(
    '[R-PRV-023] never records a key holding %s, at any depth or in any letter case',
    async (key) => {
      const { run } = recordSetup();
      for (const k of [key, key.toUpperCase(), `x_${key.slice(0, 1)}-${key.slice(1)}_y`]) {
        expect(await codeOf(run(entryOf({ after: { [k]: 'x' } })))).toBe('INVALID_INPUT');
        const deep = { before: { a: [{ b: { [k]: 1 } }] } };
        expect(await codeOf(run(entryOf(deep)))).toBe('INVALID_INPUT');
      }
    },
  );

  it.each(['checkInCode', 'accessToken', 'grades', 'visaStatus', 'accommodationNote'])(
    '[R-PRV-023] refuses the legal probe key %s',
    async (key) => {
      const { run } = recordSetup();
      expect(await codeOf(run(entryOf({ after: { [key]: 'x' } })))).toBe('INVALID_INPUT');
    },
  );

  it('[R-PRV-023] accepts keys with no denied stem', async () => {
    const { run } = recordSetup();
    const after = { state: 'open', minutes: 30, slotId: 's1', owner_id: 'p1' };
    expect(await codeOf(run(entryOf({ after })))).toBe('OK');
  });
});
