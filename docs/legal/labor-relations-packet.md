# Labor-relations packet

For the university's labor relations office. The company does not bargain; this packet describes what the product does so the university can make its own judgment. Entries are added as features are built.

## T2-008: Over-20 requests (draft, under verification)

Source: `docs/legal/reviews/2026-12-16-T2-008-spec-prereview.md` row 11; decision P-40.

1. **What it is.** A worker whose grading allocation plus a new event slot would pass the 20-hour soft limit can ask the unit's coordinator to approve the slot. A unit admin (the department coordinator) approves or declines. Nothing is assigned until approval.
2. **Worker confirmation.** The worker sees their own numbers and a fixed text, and confirms the exact number of grading minutes they will be given for that week. Approval lowers that week's grading allocation in the slot's unit. The text is in the worker's first person and says that if they end up working more they will tell their coordinator so all their hours are recorded and paid (`worker-v2`). After approval the worker is told the new maximum and to report any extra hours.
3. **Restoration.** When the shift is released or moved, the lowered allocation is restored as far as the limits allow (T-31, T-33). After an admin change to the allocation, restoration is skipped and the coordinator is told (`restoreSkipped`).
4. **Held slots and expiry.** While a request waits, the slot is held and shows only a neutral marker. A worker makes at most one request per event; if it is withdrawn, declined or expires, a new one for that event is refused (an event move, cancellation, roster removal or switching the feature off does not use it up). The held slot looks the same to hosts and workers as an ordinary two-minute hold. A request expires at the earlier of 24 hours after it was made and 24 hours before the slot starts. No request is made when less than 60 minutes would remain. The worker sees the expiry time; a reminder goes out halfway.
5. **Admin moves.** When an admin move puts a kept worker over the limit, the worker keeps the slot and is asked to confirm or release. Release, expiry and withdrawal release the slot. None of these is a drop or a late drop.
6. **Cross-unit approvals.** Not supported. If the worker's other grading hours sit in another unit, the coordinator sees `ALLOCATION_TOO_LOW`, can decline, and approvals across units are not available.
7. **Who may approve.** A unit admin only. The university should appoint as approvers only staff whom HR authorises to approve hours. The coordinator confirms that total hours including other campus jobs stay within 20.
8. **No self-approval.** A person cannot decide their own request.
9. **What is recorded.** The request, fixed reason codes, the hour numbers shown, the worker's and coordinator's confirmations with text versions, and each decision with approver and time. No free text, student names, IDs or grades. The worker and unit admins read it only through audited functions; every read writes a disclosure record. Browsers cannot read or write requests. Retention follows the hours-records category.
10. **No use in evaluation.** Requests never feed a score, discipline, hiring or rehiring.
11. **Switch.** `overCapRequestsEnabled` is off by default and is set only by the platform owner on the university's written instruction recorded on the org (like P-30). While off, an over-limit claim is refused with `HOUR_CAP_SOFT` ("Ask your supervisor to lower your grading hours first") and an admin move releases the slot with `hours_limit`. Switching it off also ends every open request as `voided` (reason `switch_off`; not a decline, not a drop), the worker and the coordinators are told in Legal's fixed words, and approval is refused while off.

## T2-016: Check-in window, "after the exam started", no-show minutes and walk-ins (built, decision T-79)

Source: `docs/legal/reviews/2026-12-17-T2-014-015-016-spec-prereview.md` section 5; decisions P-52, P-55 to P-59, P-66. Item 2 is changed from Legal's text to match the CEO's decision P-66 (2), and the last sentence of item 3 is added for P-66 (1) (decision T-72).

1. **Window.** Check-in by the ISA's own code opens 15 minutes before the exam and closes 10 minutes after the start. The professor may extend it once by 10 minutes. The professor can still mark people present until 24 hours after the exam ends, and the ISA can ask for a correction for 21 days.
2. **"After the exam started".** When an ISA checks in by their own code after the start, and the professor's code was showing before the start, the record says so. It is a record only. It is shown to the ISA, to that exam's professor and to the department coordinator for her own department's exams, on that exam's row in the weekly summary. It is never counted, totalled or ranked, and changes no score, claim order, eligibility or limit; it is not used for discipline. A "Mark present" never creates it. The ISA can ask for it to be corrected. Their department coordinator decides, and the ISA is told the outcome either way. Any other use needs the university's written confirmation first.
3. **No check-in recorded.** The minutes leave the ISA's app week at once and come back if the record is corrected, even if that takes the week over 20 hours; the coordinator and the ISA are told. The app is not a timesheet. If check-in never ran, nobody is recorded as missing. If the professor marked anyone present, check-in counts as run: anyone not marked is recorded as "No check-in recorded", is told, and can still be marked present within 24 hours or ask for a correction within 21 days. A Mark present that the professor undoes within 10 seconds does not count.
4. **Walk-ins.** When someone comes in place of the assigned ISA, the professor checks a photo ID in person and the app records only that this was done. A department coordinator who is not involved approves or declines within 24 hours. The assigned ISA is recorded as "No check-in recorded" only if the coordinator says they were absent, and they can ask for a correction. Pay is decided by HR. A decline removes nothing from anyone's HR timesheet, and the walk-in keeps a record of the request ("Walk-in not approved" in their own summary).

## T2-014: Access end dates and temporary ISAs (spec, not built)

Source: same review, section 5.

Every ISA's app access has an end date set by the department. A coordinator may add an ISA whom HR has already hired, for at most 12 months. The app does not hire, and stores no HR details. An access end or early end is not discipline; the notice gives no reason. Records are kept under university retention.

## T2-015: Automatic corrections (spec, not built)

Source: same review, section 5.

A nightly check repairs only mechanical faults (for example a week total that does not match the shifts). Each change is logged with before and after, and the ISA is told and can see it. It never decides attendance, an over-20 request or eligibility.
