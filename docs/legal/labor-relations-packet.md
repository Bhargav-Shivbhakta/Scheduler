# Labor-relations packet

For the university's labor relations office. The company does not bargain; this packet describes what the product does so the university can make its own judgment. Entries are added as features are built.

## T2-008: Over-20 requests (draft, under verification)

Source: `docs/legal/reviews/2026-12-16-T2-008-spec-prereview.md` row 11; decision P-40.

1. **What it is.** A worker whose grading allocation plus a new event slot would pass the 20-hour soft limit can ask the unit's coordinator to approve the slot. A unit admin (the department coordinator) approves or declines. Nothing is assigned until approval.
2. **Worker confirmation.** The worker sees their own numbers and a fixed text, and confirms the exact number of grading minutes they will be given for that week. Approval lowers that week's grading allocation in the slot's unit. The text is in the worker's first person and says that if they end up working more they will tell their coordinator so all their hours are recorded and paid (`worker-v2`). After approval the worker is told the new maximum and to report any extra hours.
3. **Restoration.** When the shift is released or moved, the lowered allocation is restored as far as the limits allow (T-31, T-33). After an admin change to the allocation, restoration is skipped and the coordinator is told (`restoreSkipped`).
4. **Held slots and expiry.** While a request waits, the slot is held and shows only a neutral marker. A request expires at the earlier of 24 hours after it was made and 24 hours before the slot starts. No request is made when less than 60 minutes would remain. The worker sees the expiry time; a reminder goes out halfway.
5. **Admin moves.** When an admin move puts a kept worker over the limit, the worker keeps the slot and is asked to confirm or release. Release, expiry and withdrawal release the slot. None of these is a drop or a late drop.
6. **Cross-unit approvals.** Not supported. If the worker's other grading hours sit in another unit, the coordinator sees `ALLOCATION_TOO_LOW`, can decline, and approvals across units are not available.
7. **Who may approve.** A unit admin only. The university should appoint as approvers only staff whom HR authorises to approve hours. The coordinator confirms that total hours including other campus jobs stay within 20.
8. **No self-approval.** A person cannot decide their own request.
9. **What is recorded.** The request, fixed reason codes, the hour numbers shown, the worker's and coordinator's confirmations with text versions, and each decision with approver and time. No free text, student names, IDs or grades. The worker and unit admins read it only through audited functions; every read writes a disclosure record. Browsers cannot read or write requests. Retention follows the hours-records category.
10. **No use in evaluation.** Requests never feed a score, discipline, hiring or rehiring.
11. **Switch.** `overCapRequestsEnabled` is off by default and is set only by the platform owner on the university's written instruction recorded on the org (like P-30). While off, an over-limit claim is refused with `HOUR_CAP_SOFT` ("Ask your supervisor to lower your grading hours first") and an admin move releases the slot with `hours_limit`.
