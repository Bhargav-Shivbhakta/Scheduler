import { createHash } from 'node:crypto';

/** The item ID rule of the health engine, restated for the handler tests (check ID + hash of the target). */
export const itemId = (checkId: string, target: string): string =>
  `${checkId}_${createHash('sha256').update(target).digest('hex').slice(0, 20)}`;
