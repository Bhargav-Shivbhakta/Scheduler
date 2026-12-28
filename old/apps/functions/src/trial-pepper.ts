import { defineSecret } from 'firebase-functions/params';

/** `TRIAL_LINK_PEPPER` from Secret Manager: keys every HMAC of a tester's address (R-SEC-063). */
export const trialPepper: ReturnType<typeof defineSecret> = defineSecret('TRIAL_LINK_PEPPER');
