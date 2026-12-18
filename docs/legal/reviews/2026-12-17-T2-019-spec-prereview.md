# Legal pre-review: T2-019 host reads and host contract (spec), 2026-12-17

Reviewer: Legal team (Claude Opus, fresh session). **This is not legal advice.** It spots issues
and prepares questions for a human lawyer (decision T-14).

**Verdict: no High.** The build may start once the CTO folds in the Mediums (L19-1 to L19-11).
Items marked *trial* must be built and verified before any tester is invited (P-65). The Lows can
be folded now or in the build.

## 1. Scope

Spec `docs/tasks/T2-019-host-reads.md` on `phase2/t2-019-host-reads` at `0f816e5`. I read code and
documents only, changed no code and ran no tests.

I read `CLAUDE.md` (privacy rules), my earlier pre-review `2026-12-17-T3-002-003-spec-prereview.md`
(L3-3 audited host view, L3-8 lateness, L3-12 removed testers, L3-21 trial labels), the T3-002
build review `2026-12-17-T3-002-professor-screens.md` (on `phase3/t3-002-professor-screens`;
§3 P-70 conditions, L5), the T2-018 pre-review (on `phase2/t2-018…`; L18-2 disclosure standard,
L18-7 display-name fallback), `docs/legal/drafts/privacy-notice.md`, `docs/tasks/T2-017-trial-copy.md`
(the `trial-v2` notice, L17-18), and decisions P-57, P-66, T-22, T-69, T-79, T-81 on main. In the
code I read `engines/audit/disclosure.ts`, `engines/attendance/window-read.ts`,
`apps/functions/src/attendance-handlers-window.ts` and T3-002 `apps/web/src/api/types-host.ts`.
I did not re-check the law on the web today.

**Records not found.** **P-70 is not in `docs/decisions/README.md` on main**, and it is not on
this branch or on the T3-002 branch either. T-91, which the spec cites, is also not written. See
L19-1.

Risk levels: **H** High (blocks the build), **M** Medium (change the spec before the build), **L** Low.

## 2. Rulings on the six questions

1. **Is each read the minimum?** Mostly yes. `locations.list` and `offerings.listHosted` carry no
   personal data. `events.listHosted` carries only exam data and two counts (see 4). For
   `attendance.hostView`, the fields are those approved in the T3-002 build review, and they are
   the minimum a professor needs to supervise and to Mark present. Four gaps remain:
   - The status list does not cover every engine state (L19-4).
   - A professor whose host role has ended could still pass the check (L19-5).
   - After a cancel the answer could still return names (L19-6).
   - Nothing yet pins the answer to an exact key set (L19-9).

   `personId` is acceptable because the confirm and walk-in calls need it. It must be the
   internal random ID (L19-13).
2. **Is the audit enough?** Not yet. The labels the spec needs do not exist in the Audit engine:
   `RECIPIENT_KINDS` has no `trial_participant`, `DISCLOSURE_BASES` has no `trial_consent`,
   `BASIS_FOR_KIND` has no mapping between them, and `DISCLOSURE_PURPOSES` has no
   `exam_supervision`. The spec also drops three things L3-3 required: the purpose, the 15-minute
   coalescing, and the rule "no record, no data" (L19-2, L19-3).
3. **Is anything beyond `trial-v2`?** No. The notice says "A professor sees the names and
   check-ins of the ISAs on their own exams". It lists check-ins as "the time, and whether by code
   or marked by the professor", plus any "checked in after the exam started" note. `hostView`
   shows names, status, time and that note, for the caller's own exam only. A co-host's exam is
   also "their own exam". Walk-in status is shown only to the professor who made the request.
   Three conditions keep it inside the notice: the access gate must require the **current**
   version, `trial-v2` (L19-7); the reason codes and confirmer identity stay out (L19-9); and the
   general privacy notice still says professors' views are not logged, which has to be corrected
   (L19-15).
4. **Should `events.listHosted` carry filled and needed counts?** **Yes**, with conditions. A
   professor needs "2 of 3 ISAs" to know whether their exam is staffed. That is their own exam's
   staffing, and a slot count identifies no one. The conditions are in L19-8: slot counts only,
   no check-in counts, and an ordinary audit read entry rather than a disclosure record.
5. **May a second host see the first host's mark?** **Yes.** Every host listed on the event is a
   school official with the same legitimate educational interest in that exam. The privacy notice
   (§5, Check-ins: "the exam's professor(s) for their own exam") and `trial-v2` both already cover
   it. Four conditions apply:
   - The second host sees only the status and `at`. They do not see the first host's undo fields
     (as the spec already says), reason code or identity.
   - Each host's read writes its own disclosure record.
   - "Host" means listed in that event's `hostIds` with an active `host` role. Being a host of the
     offering is not enough (L19-5).
   - A host removed from the event loses access on the next call.
6. **Missing limits and Small behaviours.** These are listed in L19-10. The most important ones
   are: the status between the window end and the close-out job (L19-4 (a)), "Wasn't here", a
   walk-in after approval, a removed host, a removed tester, a failed disclosure write, and
   cursor tampering.

## 3. Findings and required changes

| # | Risk | Area | Finding | Exact spec change |
| --- | --- | --- | --- | --- |
| L19-1 | **M** | Decision records (CLAUDE.md) | P-70 (the CEO's approval for the host to see "No check-in recorded") is not on main or on any branch I read. T-91 is cited but not written. A read that exposes the most sensitive status rests on a decision that is not recorded. | Add to the spec under Why: "Depends on P-70 (CEO, 2026-12-17), which must be in `docs/decisions/README.md` on main before this task merges, worded as in T3-002 Legal review M3. `no_check_in` appears only in `attendance.hostView` and only under the five conditions of that review's §3." Write the T-91 row in this PR. |
| L19-2 | **M** *trial* | Audit labels (T-22, L3-3, L3-21, L18-2) | The spec says to add the trial labels "if missing". They are missing. `validate` would reject the trial record, and a builder might "fix" this by writing `school_official` in a trial org. The purpose is not named. | Replace the disclosure bullet in §2.4 with: "Each read writes one T-22 disclosure record: `subjectIds` = the person IDs of the assignees returned, `recipient` = the caller, `purpose: 'exam_supervision'`. In demo and live orgs `recipientKind: 'school_official'`, `basis: 'legitimate_educational_interest'`. In a `kind: 'trial'` org `recipientKind: 'trial_participant'`, `basis: 'trial_consent'`. Add `trial_participant` to `RECIPIENT_KINDS`, `trial_consent` to `DISCLOSURE_BASES`, `trial_participant → trial_consent` to `BASIS_FOR_KIND`, and `exam_supervision` to `DISCLOSURE_PURPOSES`, with its statement in the Audit README: 'A host of the exam viewed its assigned ISAs and their check-in status to supervise the exam and confirm attendance.' The engine refuses trial labels in a non-trial org and non-trial labels in a trial org (the org kind is passed in by the caller, never from client input). The record never contains display names, statuses, times or the exam title." Tests: one per label pair and one per mismatch. |
| L19-3 | **M** | Polling, and no unaudited read (L3-3, T-22) | The web polls about every 15 s. Without coalescing, one exam writes hundreds of records, which hides the real disclosures. Without an atomic write, an audit failure could still return the data. | Add to §2.4: "Repeat reads by the same host for the same event within 15 minutes with the same `subjectIds` set increment `views` and `lastAt` on that record instead of writing a new one. A different set writes a new record. The record is written in the same transaction as the read, or before the answer is returned. If it cannot be written, the call fails with `UNAVAILABLE` and returns no assignees. An answer with no assignees writes an ordinary audit read entry with no `subjectIds`." |
| L19-4 | **M** | Status accuracy (P-57, P-66 (1), T-81, 34 CFR 99.20) | The spec makes `attendance.window` say `closed` before the close-out job runs, but it does not say what `hostView` shows in that gap. If `hostView` computed `no_check_in` for an exam where check-in never ran, the professor would see a false absence. The 5-value status list also leaves out several states the engine has. | Add §2.4 "Status mapping (each row gets a test)": (a) **Between the window end and the close-out job**, the status follows the same rule close-out will apply: `no_check_in` only if check-in ran (a code was shown, or a Mark present stands); otherwise `not_run`. Never `no_check_in` for an exam whose check-in did not run, and the status never changes back and forth across the close-out. (b) "Wasn't here" (`confirmNotRun` outcome `not_present`) stays `not_run` until the coordinator decides; it is never shown as `no_check_in` because of the professor's answer alone. (c) A contested `no_check_in` stays `no_check_in` with no contest detail. After a correction, the host sees only the current status. (d) A walk-in that is approved: the walk-in appears as `checked_in` with the approval time. The original appears as `covered` ('Covered by another ISA') unless the coordinator chose 'Record as "No check-in recorded"'. Add `covered` to the status enum, with copy for Legal. (e) A walk-in that is declined or expired: the original keeps their prior status. The walk-in is not listed, because their 'worked, not approved' record is between them and the coordinator. (f) A released or dropped ISA is not listed. (g) An undone Mark present returns to the status it had before the mark (T-81 (1))." |
| L19-5 | **M** | Who is a host (least access) | "Host of the offering or event" is wider than the T3-002 rule ("a host of that event only"). The spec also does not say the role must still be active. | §2 rules: "For `attendance.hostView` and `attendance.window`, the caller must be in that event's `hostIds` **and** hold an active `host` role in the event's unit, in the caller's own org. This is checked on every call, with no cache. Being a host of the offering is enough only for `events.listHosted` and `offerings.listHosted`, and then only for that offering's events." |
| L19-6 | **M** | Cancelled exam | After a cancel, the shifts are released and the professor has nothing left to supervise. Returning names would be a disclosure with no purpose. | "`hostView` on a cancelled event returns `{assignees: [], window, cancelled: true}` and writes an audit read entry with no `subjectIds`." |
| L19-7 | **M** *trial* | Notice version (T2-017 L17-18) | "After the trial notice is acknowledged" could be met by a `trial-v1` acknowledgement. L17-18 requires `trial-v2` before host access. | "In a trial org every new read and the changed `attendance.window` require an acknowledgement of the **current** notice version (`trial-v2`), via `sessionWithTrialOff`. An older acknowledgement answers `TRIAL_NOTICE_REQUIRED`." Small behaviour: "a host who agreed to `trial-v1` only is refused". |
| L19-8 | **M** | `events.listHosted` counts (P-70 cond. 1, T-56) | The counts are acceptable (§2 Q4). But nothing stops the list from also carrying check-in tallies, which P-70 condition 1 forbids in any list across exams. | §2.1: "`filled` = slots held, `needed` = slots required (including extra ISAs). These are slot counts only. There is no count of check-ins, 'No check-in recorded', not-run, late or walk-ins, and no person ID, `hostIds` or display name. `checkin` is the person-free window only. Each page writes an ordinary audit read entry with no `subjectIds`." Test: the `HostEvent` key set is exact. |
| L19-9 | **M** | Exact answer shape (L3-3, T3-002 review) | "No email, ID, hours…" is a deny-list. A new field would slip through. The reason code and the identity of the host who marked are not mentioned. | "Each assignee has exactly the keys `personId, displayName, status`, plus `at`, `afterStart`, `checkinPath` and `confirmedAt` only where the rules allow. There is no method, reason code, confirmer, contest, correction, `lateContest`, hold, hours, score, email or other-exam field. A contract case and a server test assert the exact key set for every status. `afterStart` only for a check-in by the ISA's own code (P-66 (2), R-CHK-035). The answer keys are exactly `assignees, window, cancelled`." |
| L19-10 | **M** | Missing Small behaviours (CLAUDE.md, feature-details) | The list misses the cases above and several limits. | Add, each with a tagged test: (1) the window end before close-out on an exam where check-in ran and on one where it did not (L19-4 (a)); (2) "Wasn't here" pending; (3) a walk-in approved, declined and expired; (4) a contested and a corrected record; (5) a host removed from `hostIds`, and a host whose `host` role was ended, are refused on the next poll; (6) a removed trial tester shows 'Removed tester' (L3-12); two fallbacks that collide show 6 characters (L18-7); (7) a failed disclosure write returns no data (L19-3); (8) 3 polls in 15 minutes give one record with `views: 3`, and a changed roster gives a new record; (9) a tampered or foreign cursor is refused and never widens the host filter: the cursor is opaque, and the filter is applied again on every page; (10) `from`/`to` that are not valid times are refused; (11) `hostView` is rate-limited per caller (T2-012), and `RATE_LIMITED` carries `retryAfterMs`; (12) a refusal entry carries the requested path and the reason code, and no `subjectIds`; refusals for an exam of another offering and for a path that does not exist write the same entry; (13) cancelled (L19-6); (14) DST: `at` and `confirmBy` are UTC on the wire and shown in the org zone. |
| L19-11 | **M** | `attendance.window` stays person-free | Assignees also read `attendance.window`, and it writes no audit entry ("shows nothing about any person"). That is right only while it stays person-free. | §3: "The window answer carries no person ID, name, count of check-ins or per-person status, for hosts or assignees. It stays an unaudited read only on that basis; a contract case asserts its exact key set: `opensAt, closesAt, extended, state, confirmBy`, plus `firstCodeShownAt` once a code has been shown. `firstCodeShownAt` is the time the first code was shown, with no host ID." |
| L19-12 | L | Error details | `at` on `ALREADY_CHECKED_IN` must never tell a caller about someone else. | "`ALREADY_CHECKED_IN.at` is only the time for the person in that request, sent only to a host of the event or to that ISA." |
| L19-13 | L | `personId` and fallback | Restate L18-7. | "`personId` is the internal random Firestore ID, never derived from email, SSO subject, RedID or employee ID. `displayName` follows L18-7 exactly." |
| L19-14 | L | Client storage and logs | The trial purge promise fails if rosters persist on devices or in logs. | "`hostView` answers are held in memory only: not in localStorage, IndexedDB or a service-worker cache. Function logs never log an answer body or display names." |
| L19-15 | L | Privacy notice (T3-002 review L5, pre-review §8) | `privacy-notice.md` §7 still says professors' views are "not yet logged". | The Documentation team applies the pre-review §8 edits in this PR, so the notice matches the build. |
| L19-16 | L | Past exams | Professors may read a past exam's roster for as long as it exists. The T3-002 review accepted this for the confirmer. Least access suggests a limit once no action is possible. | CTO to decide (record it in T-91): either keep the full view, or after the 21-day contest period return only `checked_in` / `not listed`. Question 2 for the lawyer. |
| L19-17 | L | `locations.list` map URL | Map links can carry tracking parameters. | "`mapUrl` is a static URL stored by the admin, with no query parameters added by the app." |

## 4. Copy

There is one new string, for the status added by L19-4 (d): `host.status.covered` = "Covered by
another ISA". It uses the same neutral style as the other statuses. "This exam isn't one of
yours." stays as approved.

## 5. Questions for the human lawyer

1. Does a slot count ("2 of 3 ISAs") ever become personally identifiable when a professor can also
   see the names (for example `needed: 1`)? My view is that it adds nothing beyond `hostView`,
   which is itself logged.
2. How long does a professor's legitimate educational interest in a past exam's check-in roster
   last: until the confirm deadline, the 21-day contest period, or the end of the term?

## 6. Sources

34 CFR 99.3, 99.20, 99.31(a)(1), 99.32(d); decisions T-22, T-69, P-57, P-66, T-79, T-81 (main);
earlier reviews as listed in §1. Law was not re-checked on the web today.
