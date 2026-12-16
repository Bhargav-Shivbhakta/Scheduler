import type { WeekLedger } from '../rules';
import type { HoursTx } from './ports';
/**
 * The input shape Rules `checkEligibility` expects. Allocated minutes are the sum over every
 * active unit membership of the person: the week's stored allocation, else that membership's
 * default; a missing default fails closed (R-HRS-046). The memberships are loaded here, never
 * supplied by the caller. A missing ledger means an empty week. No personal attribute is read.
 */
export declare function ledgerView(tx: HoursTx, personPath: string, weekKey: string): Promise<WeekLedger>;
