# Verification: T2-016 attendance changes

This task covers the check-in window, lateness as a record, "check-in not run", no-show minutes, the Mark present undo and walk-in substitutes.

- **Task spec:** `docs/tasks/T2-016-attendance-changes.md`, including its folded Legal section
- **Branch / PR:** `phase2/t2-016-attendance-changes`, PR #20
- **Builder:** Development team (Claude Sonnet)
- **Verifier:** Claude Opus, in fresh sessions that did not write the code. The review was treated as security-critical: check-in timing, attendance outcomes, hours and tenant isolation.
- **Legal:**
  - pre-review: `docs/legal/reviews/2026-12-17-T2-014-015-016-spec-prereview.md`
  - build review and re-checks: `docs/legal/reviews/2026-12-17-T2-016-attendance-changes.md` (no High open; confirm-page copy final in 8a575fd)
- **Decisions:** T-72, T-73, T-79 (as built, first numbered T-74), T-81 (round 2), T-82 (round 3 and the follow-ups)

## Round 1 (f98d4dd): CHANGES REQUIRED

`pnpm check` passed: 2717 tests, coverage gates held, rule-inspector reported 0 errors. Probe tests found these:

- **H1:** an undone Mark present still counted as "check-in ran". With no code shown, the other ISAs became no-shows and lost their minutes. This broke P-54 and P-57.
- **H2:** `hours.readUnitHours` added no-show minutes back into the coordinator's hours view (P-52).
- **Mediums:**
  - M3: an undo after the close, but before the close-out had run, went to `no_show` while the rest of the event was "not run".
  - M4: a contested no-show still counted its minutes in the summary.
  - M5: the 15 s delay on the Mark present notice started when the event was consumed, and nothing checked it again at send time.
  - M6: the "Walk-in not approved" record for the walk-in was not built.
  - M7: an original ISA recorded absent got the no-show notice, which offered correction routes that could not work.
- **Lows:**
  - L8: the walk-in access-window and P-42 checks were not built.
  - L9: one test title did not match what the test did.
  - L10: some walk-in assertions were weak.
  - L11: the fall-back DST case did not cross 02:00.
  - L12: after the close, a second extend returned `CHECKIN_CLOSED` instead of `ALREADY_EXTENDED`.

## Round 2 (63575e7): CHANGES REQUIRED

All of round 1's Highs and Mediums were fixed, each with a test (T-81). `pnpm check` passed: 2748 tests.

New findings:
- **Medium:** the worker's notice for a coordinator's `admin_confirm` was always dropped at send time. The event carries no confirmation ID, and the fake `stands` port hid the problem.
- **Medium:** `contestLate` had no unit role check, so a records-only session could write through it (R-ACC-038).
- **Medium:** the branch did not include T2-012, so `reports.myRecords` had no "Walk-in not approved" row.
- **Low:** coordinator copy told coordinators to contact themselves.
- **Low:** the close-out settling during the 12 s undo window was not tested.

## Round 3 (36b466e): APPROVE, with R-EXM-043 pending

- The `admin_confirm` notice now stands while the record is present by that method, with a false-case test.
- Records-only sessions may use only `contest` and `contestLate` (`ownRecordSession`, T-82). Both audit. Every other attendance callable refuses records-only.
- Main (T2-012 and T2-014) is merged in. `myRecords` shows "Walk-in not approved".
- Tests were added for the 12 s close-out race and for a mark after the close.
- `late_rejected` fails closed: while the privacy contact is unset or a placeholder, the notice waits and an ops alert fires.
- Legal's exact copy is in, including `walkin_amended_original`.
- **Lows carried to the follow-ups:**
  - the records-only test listed the handlers by hand;
  - the privacy contact is read from a different setting in functions than in the web gate.

## Follow-up 1 (8d18804): CHANGES REQUIRED

R-EXM-043 adds tests for the walk-in access window. R-EXM-044 makes approval wait for the walk-in's own P-42 yes.

Probes that passed:
- a yes for the wrong term or offering is refused, and a malformed one fails closed;
- a yes added between two approval attempts works;
- two coordinators approving at once: one wins and the other gets `ALREADY_DECIDED`, and the minutes are credited once;
- the records-only test now builds its list from every exported handler.

Findings:
- **High:** a walk-in had no way to give the yes. The only path was a claim.
- **Low:** every refused approval sent the walk-in another notice.

## Follow-up 2 (accb453): CHANGES REQUIRED

- `enrolment.confirm` fixes the High. It checks the org and the unit's worker role, requires the current term, refuses records-only sessions, and is idempotent.
- The confirm page reuses `EnrolmentSheet`.
- The notice is sent once per request.
- The return-after-sign-in link is safe. It is only written to `location.hash`, and the anchored pattern refused every crafted link tried.

Findings:
- **Medium (Legal):** the page never named the course.
- **Lows:**
  - no tests for crafted return links;
  - `enrolment.confirm` read the input before the session;
  - a walk-in on the last day of a term could never confirm.

## Final (7a85f70): APPROVE

- **`enrolment.status` (R-EXM-046):**
  - The course name comes from the server's offering record, never from the link.
  - A failed load shows an error ("This link is not valid…" for `INVALID_INPUT` or `NOT_AUTHORIZED`) and never generic course text.
  - The checks are the same as `enrolment.confirm` (`parseOfferingRef` and `loadCurrentOffering` are shared).
  - The read is logged as a `self` disclosure.
  - Legal's 8a575fd copy is in word for word.
- **Return links:** a tagged test covers the confirm link and crafted variants.
- **Session before input:** both enrolment callables now resolve the session first. A signed-out caller hears "sign in", not "invalid".
- **R-EXM-047 grace:** a yes is accepted for a term that ended less than 24 h ago, only while the caller is the walk-in on a pending request for that offering. Probes:

  | Attempt | Result |
  | --- | --- |
  | The offering with the pending request, in the just-ended term | accepted |
  | Another offering in the same just-ended term | refused |
  | An offering in an old term | refused |
  | The pending offering with another term ID | refused |
  | The pending request already decided | refused |
  | The pending request for another event | refused |
  | Term ended 2 days ago | refused |
  | Term not yet started | refused |

  It cannot be used for an arbitrary past term or offering.
- **`types.ts` split into `types-prefs.ts`:** a mechanical move.
- **Checks run:**
  - targeted vitest: 10 files, 76 tests passed;
  - Playwright `screens.a11y.spec.ts` on port 4189: 31 passed, including the confirm screen at every viewport, theme and 200% zoom;
  - CI on 7a85f70: all ten check-runs succeeded.

## Carried items

- **`lateAt` on the coordinator's summary rows** still has to be served end to end. T2-018 or a follow-up picks it up after merge.
- **Designed, not built:**
  - the coordinator's Needs attention items (R-CHK-042; T2-015 consumes `attendance.markOnlyRun`, `notHereReported` and `walkInRefused`);
  - the `#orig` credit for both people after an amend.
- **Low:** `termStateOf` finds the end of the term's last day to within 1 s (binary search), so the 24 h grace can run up to 1 s long.
- **Low:** the privacy contact is read from `PRIVACY_CONTACT` in functions and from `legal.privacyContact` in the web gate. Keep the two in step at deploy.
- When T2-015 builds Needs attention, Legal reviews the three coordinator notices again (Legal R2-5).
