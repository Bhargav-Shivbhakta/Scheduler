/** Claim caps limit new claims only; a recheck or an approval of a kept slot turns them off (T-37). */
export const NO_CLAIM_CAPS = { weeklyClaimCap: 1_000_000, dailyShiftCap: 1_000_000 } as const;
