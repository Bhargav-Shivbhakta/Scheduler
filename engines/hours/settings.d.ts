import type { OrgPolicy } from '../rules';
import type { HoursTx } from './ports';
export interface OrgHours {
    readonly timeZone: string;
    readonly policy: OrgPolicy;
    /** The platform ceiling for the hour limits, from the organization record (T-20). */
    readonly ceilingMinutes: number | undefined;
}
/**
 * The organization's time zone, hour limits and workweek start, read in the transaction. Nothing
 * is defaulted from the caller or the process: a missing organization, time zone or policy
 * throws INVALID_INPUT, and an invalid time zone or limit does too (R-CLM-027, T-20). Only the
 * platform ceiling may be absent on the organization record, which means the default (1200).
 */
export declare function loadOrgHours(tx: HoursTx, orgId: string): Promise<OrgHours>;
/** The ledger week an instant (epoch ms) falls in, by the organization's own week (R-HRS-041). */
export declare function weekKeyOf(settings: OrgHours, instant: number): string;
