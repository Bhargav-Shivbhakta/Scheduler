import legal from '../legal-config.json';
import { S } from '../copy';
import { noticeVars, type NoticeVars } from '../screens/trial-notice-model';

/** The trial deploy sets these from repository variables; the committed legal file is the fallback. */
function fromEnv(env: Record<string, unknown>, key: string, fallback: string): string {
  const value = String(env[key] ?? '').trim();
  return value === '' ? fallback : value;
}

/** The words that fill the trial notice, or undefined while any is missing or a placeholder. */
export function trialNoticeVars(timeZone?: string): NoticeVars | undefined {
  const env = import.meta.env as Record<string, unknown>;
  return noticeVars({
    product: S.app.name,
    operator: fromEnv(env, 'VITE_OPERATOR_NAME', legal.operator),
    privacyContact: fromEnv(env, 'VITE_PRIVACY_CONTACT', legal.privacyContact),
    placeholders: legal.placeholders,
    env,
    timeZone: timeZone ?? (String(env['VITE_ORG_TIMEZONE'] ?? '') || 'America/Los_Angeles'),
  });
}
