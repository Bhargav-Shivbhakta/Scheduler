import { validateBusyBlock } from '../rules';
import type { BusyBlock } from '../rules';
import type { Meeting } from './types';

/** A weekly pattern in the T-17 shape, checked by the Rules engine's own validator. */
// @rule R-IMP-016
export function weekly(m: Meeting): BusyBlock {
  return validateBusyBlock({ kind: 'weekly', ...m });
}
