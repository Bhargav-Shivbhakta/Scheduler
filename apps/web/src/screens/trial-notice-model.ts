import { zoneAbbr } from '../time';

/** The version of the trial notice a person agrees to; the server asks again when it changes. */
export const TRIAL_NOTICE_VERSION = 'trial-v1';
/** Backup copies expire within this many days (TR-5), part of the notice text. */
export const BACKUP_DAYS = 30;

type Env = Readonly<Record<string, unknown>>;

export interface NoticeVars {
  readonly product: string;
  readonly OPERATOR_NAME: string;
  readonly PRIVACY_CONTACT: string;
  readonly trialEndDate: string;
  readonly backupDays: number;
}

export interface NoticeInput {
  readonly product: string;
  readonly operator: string;
  readonly privacyContact: string;
  readonly placeholders: readonly string[];
  readonly env: Env;
  /** The organization's time zone for the end date. */
  readonly timeZone: string;
}

/** "Mar 31, 2027 (PDT)": the day the trial ends, in the organization's zone (L3 copy). */
export function formatTrialEnd(iso: string, timeZone: string): string | undefined {
  const at = new Date(iso);
  if (iso === '' || Number.isNaN(at.getTime())) return undefined;
  const day = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone,
  }).format(at);
  return `${day} (${zoneAbbr(iso, timeZone)})`;
}

const filled = (value: string, placeholders: readonly string[]): boolean =>
  value.trim() !== '' && !placeholders.includes(value.trim());

/**
 * The words that fill the notice, or undefined when any is missing: the app never shows the notice
 * with an unfilled operator name, privacy contact or end date (copy file, "Placeholders").
 */
// @rule R-PRV-034
export function noticeVars(input: NoticeInput): NoticeVars | undefined {
  const { operator, privacyContact, placeholders } = input;
  const ends = formatTrialEnd(String(input.env['VITE_TRIAL_ENDS'] ?? ''), input.timeZone);
  if (
    ends === undefined ||
    !filled(operator, placeholders) ||
    !filled(privacyContact, placeholders)
  )
    return undefined;
  return {
    product: input.product,
    OPERATOR_NAME: operator.trim(),
    PRIVACY_CONTACT: privacyContact.trim(),
    trialEndDate: ends,
    backupDays: BACKUP_DAYS,
  };
}
