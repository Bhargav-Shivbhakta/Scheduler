import { expect, it } from 'vitest';
import { ERROR_CODES } from '../../api/types';
import { S } from '../../copy';

it('[R-UX-069] every error code the host callables can send has a sentence in strings.json', () => {
  for (const code of ERROR_CODES)
    expect((S.errors as Record<string, unknown>)[code], code).toEqual(expect.any(String));
});
