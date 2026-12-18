/** Proctoring pack: settings, rules, screens and copy for exam proctoring. Scaffold only. */
export const PACK_ID = 'proctoring';

export function describePack(): { id: string; status: 'scaffold' } {
  return { id: PACK_ID, status: 'scaffold' };
}
export { ATTENDANCE_COPY, PROCTORING_COPY } from './copy';

export {
  CSV_HANDLING_NOTICE,
  PRODUCT_NAME,
  PUNCH_NOTE_COPY_LINE,
  READY_PUSH,
  UPDATED_NOTICE,
  monthEndReminder,
  reminderDeadline,
  reminderMonth,
  notice,
  punchNote,
  readyEmail,
  reportCopy,
  summaryLink,
} from './reporting-copy';
export type { ReadyEmailInput } from './reporting-copy';
export { addTrialClass, MAX_TRIAL_CLASSES_PER_UNIT } from './trial-add-class';
export type { AddClassInput } from './trial-add-class';
export { engineReason } from './access-reasons';
