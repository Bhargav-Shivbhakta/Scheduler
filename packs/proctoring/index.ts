/** Proctoring pack: settings, rules, screens and copy for exam proctoring. Scaffold only. */
export const PACK_ID = 'proctoring';

export function describePack(): { id: string; status: 'scaffold' } {
  return { id: PACK_ID, status: 'scaffold' };
}
export { PROCTORING_COPY } from './copy';
