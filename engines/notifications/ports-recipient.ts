import type { Audience } from './templates';

/** Who a message goes to, as seen right now (Legal N10-2). Addresses never leave the sender. */
export interface Recipient {
  /** Active person who holds the role the template needs in the message's unit. */
  readonly member: boolean;
  /** The university address on record; null when there is none. */
  readonly email: string | null;
  readonly pushTokens: readonly string[];
  /** The organization is a trial: every notice carries the trial prefix and footer (R-PRV-034). */
  readonly trial?: boolean;
}

export interface RecipientPort {
  resolve(orgId: string, pid: string, role: Audience, unitId: string): Promise<Recipient>;
}
