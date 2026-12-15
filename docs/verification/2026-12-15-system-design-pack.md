# Verification — System Design Pack (Phase 1), 2026-12-15

Subject: `docs/architecture/system-design-pack.md` (live doc rev 16 → rev 42).
Process: two independent verifiers in fresh sessions (they did not write the pack), read only.
Outcome: **Approved by Verifier A in round 3 after one fix (applied).** Waiting for CEO approval.

| Round | Verifier | Model | Scope | Result |
| --- | --- | --- | --- | --- |
| 1 | A | Claude Opus | Architecture, security, Firestore feasibility, races, FERPA | 18 findings: 5 critical, 9 major, 4 minor. "Needs rework" |
| 1 | B | Claude Sonnet | Every Plan & Spec rule vs the design | 18 missing, 5 contradictions. "Not ready" |
| 2 | A | Claude Opus | Re-check of round-1 fixes | 8 resolved, 3 partly, 1 not; 8 new issues (4 major). "Needs rework (limited)" |
| 3 | A | Claude Opus | Re-check of round-2 fixes | All 10 resolved; 1 new major (short-notice grace path). "Approve after minor fixes" |
| — | CTO | Claude Opus | Applied the last fix and two minor notes | Done (rev 37) |

## Round 1 — Verifier A (architecture and security)

**Critical**

1. Claim transaction could not enforce caps and conflicts: a person's slots were spread across
   units and not queryable by week inside a transaction; concurrent claims could double-book.
   → Per-person booking record per term, read/written by every claim (decision T-09).
2. 20-hour limits counted per department, not per person.
   → Ledger under the person; org-level soft and hard limits; ISO week in org time zone.
3. Read rules not expressible in Firestore (field-level visibility, no person ID in token,
   multi-hop host lookups).
   → Split documents by reader, `pid` claim, `hostIds` copied onto records (T-10).
4. Functions trusted browser IDs and only checked roles, not ownership.
   → Full resource paths on every call; `requireHostOf` ownership check.
5. Survey hold could bypass the survey gate and be used to block others.
   → Hold never lifts the gate; one hold at a time, 3 a day, exams within 72 h only.

**Major**

6. "After commit" side effects not durable. → Audit, domain events, outbox in the same transaction.
7. Scheduled jobs check-then-act, not idempotent. → Markers, deterministic IDs, outbox leases,
   hourly per-time-zone weekly summary.
8. "Enrolled in the offering" had no data; busy blocks per unit. → `people/{p}/enrollments`,
   busy blocks under the person.
9. Pending surveys not modelled. → `surveys/{e}_{rater}_{ratee}` + pending count on the booking record.
10. Shared check-in code could be texted. → Later replaced by CEO decision P-21 (personal code per ISA).
11. Revocation, stale claims, 1000-byte custom-claims limit. → Compact claims, SSO stable
    subject, revocation in functions.
12. Exam changes after lock didn't update assignments. → Flow 8 (see round 2).
13. FERPA/privacy gaps (rater identity, enrollment names, read audit, retention, exports).
    → Feedback view without rater ID, counts only, `recordRead`, retention job, signed URLs.
14. Drop rules incomplete. → Drops only before start; reminders cancelled; drop history kept.

**Minor** 15. Missing read rules and busy-block API. 16. Notification fan-out and indexes.
17. Claim-race wording. 18. Confirmation and idempotency semantics. All fixed.

## Round 1 — Verifier B (spec consistency)

**Missing in design (all added):** professor extra ISAs; short-notice flag; admin change after
lock; roster removal; ISA blocked times API; grading allocation input; exam and survey reminder
jobs; mute rules; .ics feed; drop history; disputes; admin over-20 list; courses-with-no-exams
report and no-exams flag; full import checks (Class Nbr, ARR, components, column mapping,
faculty-ID matching, host derivation); admin MFA and session expiry; university-admin functions;
retention and FERPA export/delete; scale targets.

**Contradictions (all resolved):** short-notice exams open immediately; survey-gate exception
aligned to "after the ISA's last exam of the term"; check-in code valid for its 60-second
window plus 10 s grace; survey hold only for urgent (≤ 72 h) slots and the survey submit
completes the claim; check-in ends when the exam ends.

**Design additions accepted:** buffer, rounding and late-drop window are configurable
(defaults match the spec); rate limits on check-in and claims; idempotent retries.

## Round 2 — Verifier A, new issues (all fixed)

1. Ledger admin read rule not expressible → ledgers self-only; admins via reporting functions.
2. Import rebuild could overwrite concurrent claims → transaction replaces only
   `busyIntervals` and `enrolledOfferingIds`; patterns not expanded; < 100 KB per record.
3. `tokensValidAfter` rule check costly → revoke refresh tokens, check in functions, ≤ 1 h rule
   window, targeted check only on feedback, responses, ledgers.
4. Survey-submit auto-claim → runs the same claim checks; keeps the hold if more is needed.
5. Partial state on event change → `changing` status, `event.changed` domain event,
   idempotent per-assignee consumer, `EVENT_CHANGING` refusals.
6. Short-notice details → domain event for digests, thresholds only ahead, reject past starts,
   15-minute host grace.
7. `ledger.setAllocation` limited to unit admin.
8. Busy block overlapping a held slot → saved with a warning.

## Round 3 — Verifier A

All round-2 items resolved. One major: the 15-minute grace edit needed a defined path → it now
goes through the flow-8 change path. Minor notes applied: cancel ends in `cancelled`; alert if an
exam stays `changing` > 10 minutes.
