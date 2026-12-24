# Legal pre-review — T2-018 coordinator and admin reads (spec) — 2026-12-17

Reviewer: Legal team (Claude Opus, fresh session). **This is not legal advice.** It finds issues
and lists questions for a human lawyer (decision T-14).

## 1. Scope

This review covers `docs/tasks/T2-018-coordinator-reads.md` at `505180b` on
`phase2/t2-018-coordinator-reads`, before the build. No code for T2-018 exists yet. Sources read:
the `CLAUDE.md` privacy rules; `docs/legal/drafts/privacy-notice.md`; `docs/tasks/T2-017-trial-copy.md`
(the trial notice, `trial-v1`); the T3-002/003 pre-review (L3-n); decisions T-22, T-35, T-37, T-69,
P-43 and P-49; rule R-HRS-044; checklist item 61. I also checked three things in the code, read
only: `engines/booking/overcap/reads.ts` (the current over-20 disclosures),
`engines/import/types.ts` (`JobDoc`, `RosterPerson`) and T3-003's `apps/web/src/api/types-admin.ts`
on PR #23 (`OverCapNumbers2`, `OverCapRow`, `AdminSession`). I did not re-check the law on the web
today.

Risk levels: **H** High blocks the build until the spec text changes. **M** Medium means change the
spec before the build. An item marked *trial* must be built and verified before any tester is
invited. **L** Low.

## 2. What the spec already gets right

- `session.me` is built only from the verified session. It applies `withheldRoles`, so a trial
  user has no host or unit_admin role until they enrol the phone factor.
- `members.list` returns no email, no employee ID and no hours.
- `events.listUnit` returns no worker names.
- `approvable` is computed with the same function `overcap.decide` uses, so the screen and the
  decision cannot disagree.
- A coordinator asking about another unit gets `NOT_AUTHORIZED` whether or not that unit exists
  (P-44).
- Responses are `no-store`, and the T2-012 read-rate limits apply.
- Every listed callable resolves the session first, then validates input.

## 3. Rulings on the five questions

1. **Minimum data.** This holds for `session.me` and `events.listUnit`. It does not hold for the
   over-20 numbers: a cross-unit total is more than the coordinator needs (L18-1). It does not
   hold for `futureShifts` while the count is not limited to this unit (L18-4), or for
   `imports.get` while it can return enrollment rows (L18-5).
2. **FERPA audit.** Not enough as written. Small behaviour 12 lowers the standard to "naming the
   unit", but T-22 requires structured disclosure records, and `overcap.list` does not appear in
   the audit behaviour at all (L18-2, L18-3).
3. **Trial notice.** The notice says the trial's department coordinator "sees the department's
   records". That covers names, roles, access windows and shift counts within the department. It
   does not cover other departments' hours. The over-20 flow, uploads and temporary proctors are
   off in a trial org (L3-1, L3-10, L3-14), but the spec does not repeat those refusals for the new
   callables (L18-6). With L18-1, L18-4 and L18-6 folded in, nothing goes beyond the notice.
4. **Fallback "ISA" plus 4 characters.** Acceptable, with the conditions in L18-7.
5. **Missing limits and small behaviours.** See L18-8 to L18-12.

## 4. Findings

| # | Risk | Area | Finding | Required spec change (exact wording) |
| --- | --- | --- | --- | --- |
| L18-1 | **H** | Over-20 numbers: cross-unit total (R-HRS-044, P-43, privacy notice §5 "Hours ledger") | Item 1 says the numbers cover "this unit and the cross-unit total". R-HRS-044 and the privacy notice let a coordinator see only their own unit's numbers plus a yes/no "over 20 across departments" flag. A total in minutes tells the coordinator, after one subtraction, how many hours the ISA works in other departments. The spec contradicts the rule, so under CLAUDE.md the build must not go ahead until this is fixed. The coordinator does not need the total to decide: `maxGradingMinutes`, `limitMinutes` and `approvable` are enough. | Replace the second sub-bullet of item 1 with: "**The numbers are this unit's only (R-HRS-044, P-43).** `allocatedMinutes` is this unit's grading allocation for the week. `proctoringMinutes` is this unit's proctoring minutes for the week, including the requested slot. No field carries a cross-unit total, another unit's minutes or a count of the ISA's other units. The only cross-unit facts are `approvable`, `needsOtherCoordinator` and `maxGradingMinutes`, which the approved `coordinator-v1` text needs. A test asserts that the keys of `numbers` are exactly `weekStart, allocatedMinutes, proctoringMinutes, limitMinutes, maxGradingMinutes, approvable`, and that with a fixture split across two units, `allocatedMinutes + proctoringMinutes` equals the first unit's minutes only." Add a matching small behaviour: "An ISA with hours in units A and B: A's coordinator gets A's minutes only, and no number equals the cross-unit total." |
| L18-2 | **M** | Audit standard (T-22, R-HRS-044) | Small behaviour 12 says each read writes "one audit read entry naming the unit". T-22 requires a disclosure record with `subjectIds`, `recipient`, `recipientKind`, `basis` and `purpose`, and `engines/booking/overcap/reads.ts` already writes one. If the builder follows the weaker wording, the existing records get downgraded. In a trial org the T3 pre-review requires trial labels (L3-3, L3-21), and the code has none yet (no `trial_participant` anywhere). | Replace small behaviour 12 with: "**Audit.** Each `overcap.list` page, each `overcap.get` and each `members.list` page writes one T-22 disclosure record. `subjectIds` lists the person IDs whose rows were returned (none for an empty page). `recipient` is the caller. `recipientKind: 'school_official'` and `basis: 'legitimate_educational_interest'` apply in demo and live orgs. In a `kind: 'trial'` org they are `'trial_participant'` and `'trial_consent'` (L3-3). `purpose: 'review'` is used for over-20 reads and `'staff_management'` for `members.list` (add it to the purpose enum). The record names the unit and never contains minutes, display names or exam titles. A refused call writes its own entry (T-22, T-37 (6)). `events.listUnit`, `imports.get` and `session.me` write an ordinary audit read entry, with no `subjectIds`." |
| L18-3 | **M** | `overcap.list` is missing from the audit behaviour | The list returns hours numbers for several ISAs at once, which makes it a larger disclosure than `get`. Only `get` is named in small behaviour 12. | Covered by the L18-2 wording ("each `overcap.list` page"). Add a test: "`[R-API-0xx]` an `overcap.list` page of 3 requests writes one disclosure with those 3 `subjectIds`." |
| L18-4 | **M** | `futureShifts` scope (P-43, privacy notice §5 "Claims") | The spec does not say which units the count covers. A count across all units would tell a coordinator about the ISA's work in other departments. | Item 3: "`futureShifts` counts only this unit's assigned shifts that start after now. It never counts or names shifts in other units. It is a number only, with no exam, date or room." Add a test with a worker holding shifts in two units. |
| L18-5 | **M** | `imports.get`: enrollment data and file references (privacy notice §5 "Enrollment match", R-IMP-011) | The phrase "the review rows the Import engine already keeps" could include staged `RosterPerson` rows from an `enrollment` job. Those are the ISA's own course sections, which the notice says nobody in the app sees, not even the ISA. `fileRef` and `mapping` are not needed either. | Item 5: "`imports.get` returns `kind`, `status`, `term`, `counts`, `commit`, `issues` (codes, rows, column letters and status only, R-IMP-011), `refusal`, `createdAt` and the destruction record (time and counts). It never returns staged rows of an `enrollment` job, any section or course a person is enrolled in, `fileRef`, `mapping` header text or cell values. Roster jobs may return the staged person's display name and email for review, as the existing `imports.*` callables do. A test for an enrollment job asserts that no staged-row field is present." |
| L18-6 | **M** *trial* | Trial-org refusals not repeated (R-PRV-032, L3-1, L3-10, L3-14) | T2-017 refuses every `imports.*` call and `members.addTemporary` in a trial org. The code's callable is named `access.addTemporary`, so a test written against the T2-017 name would miss it. The new `gradingMinutesPerWeek` field makes this matter more, because it would let a trial coordinator set a real ISA's grading hours. | Add under "What to build": "**Trial org (`kind: 'trial'`).** `imports.get` refuses with `NOT_AUTHORIZED` (R-PRV-032). `access.addTemporary` refuses with `NOT_AUTHORIZED` whatever the input. This is the callable T2-017 calls `members.addTemporary`, and the CTO is to fix the name in T2-017. `overcap.list` returns an empty page and `overcap.get` returns `NOT_AUTHORIZED`, because `overCapRequestsEnabled` is false (L3-10). `members.list` and `events.listUnit` work and are audited with the trial labels (L18-2)." Add three tagged tests, one for each refusal. |
| L18-7 | **M** | Fallback display name | The fallback is acceptable on these conditions: the opaque ID is the internal random person ID; it is never derived from an email, SSO subject, RedID or employee ID; and the coordinator can still tell two people apart. As written, a collision could lead a coordinator to approve the wrong person. A removed trial tester must show as "Removed tester" (L3-12). | Small behaviour 11: "An ISA with no display name shows 'ISA ' plus the last 4 characters of their internal person ID (a random Firestore ID, never derived from email, SSO subject or any university ID). If two rows in the same response would show the same fallback, both show 6 characters. A person removed from a trial shows 'Removed tester'. The fallback is never an email or part of an email, and a test asserts that no `@` appears in any `displayName`." |
| L18-8 | **M** | `session.me` for a records-only session (R-ACC-038, privacy notice §8) | "Refuses a records-only session" on every callable also blocks `session.me`. A person whose access has ended then cannot reach their own records, which they have a right to see. Checklist 61 is about writes, not this read. | First bullet list: "refuses a records-only session, **except `session.me`**". Item 2 adds: "For a records-only session `session.me` returns `recordsOnly: true`, `roles: []` and `units: []`, plus nothing else about the org but `orgId` and `orgKind`." Small behaviour 3 reads: "Records-only session: refused on every callable here except `session.me`, which answers as above." |
| L18-9 | **M** | Roles that must not see over-20 data (privacy notice §5 "Over-20-hour requests") | The notice says professors, org admins and the operator do not see over-20 requests. The spec states the rule but has no test for it. | Add small behaviour: "An `org_admin` without `unit_admin` of the unit, a `host` of the unit, and the platform owner without `unit_admin` all get `NOT_AUTHORIZED` from `overcap.list`, `overcap.get` and `members.list`, and each refusal is audited." |
| L18-10 | **M** | `gradingMinutesPerWeek` on temporary proctors | This value is an hours allocation, so it is a FERPA record. The add must be audited with the value, and it must not be visible to people outside the unit. | Item 6: "The `access.temporaryAdded` audit entry records `gradingMinutesPerWeek`. Only the unit's `unit_admin` and the worker see it. The value is a whole number from 0 to 1200; anything else gets `INVALID_ARGUMENT`. Refused in a trial org (L18-6)." |
| L18-11 | L | `members.list` fields | `setBy` could be read as an email address. Records-only members' names are fine within the retention period. | Item 3: "`setBy` is the setter's role and display name, never an email or ID. The list never includes drops, lateness, check-ins, claim history or busy times." |
| L18-12 | L | Missing limits | `events.listUnit` has no page size. A range with `from` after `to`, or a cursor from another unit, is not covered. | Add: "`events.listUnit` pages at most 50. `from` after `to` gets `INVALID_ARGUMENT`. A cursor issued for another unit or org gets `INVALID_ARGUMENT` and is audited as refused." |
| L18-13 | L | Own request (OC-17) | A coordinator who is also an ISA in the unit could see their own request in the coordinator list. | Add: "A coordinator's own request appears with `approvable: false` and is never decidable by them; it is logged as a self read (`recipientKind: 'self'`)." |

## 5. Privacy notice changes (Documentation team, after the build)

- In §5, "Hours ledger" row, "Who can see it": after "plus a yes/no 'over 20 across departments'
  flag", add: "and, for an over-20 request, the grading hours the department would need to lower
  to".
- **[LAWYER]** That figure lets a coordinator work out the ISA's combined hours in other
  departments (but not how they split). It was approved with `coordinator-v1` (T2-008). Confirm it
  is acceptable and that the wording discloses it.

## 6. Questions for the human lawyer

1. Is it a FERPA disclosure that needs logging when a coordinator can infer an ISA's combined
   other-department hours from `maxGradingMinutes`, or does the coordinator's legitimate
   educational interest in approving the request cover it?
2. Is a count of future shifts for a staff-management screen an education record that needs an
   audited read, or only an employment record? This review treats it as needing an audited read,
   to be safe.

## 7. Verdict

**Not ready to build.** There is one High, L18-1: the cross-unit total contradicts R-HRS-044 and
the privacy notice. Fixing it is a spec text change. Once the CTO folds in L18-1 and the Mediums
L18-2 to L18-10, the build may start. L18-6 (*trial*) must be built and verified before any tester
is invited. Legal reviews the build afterwards (spec "Done when").

## 8. Sources

34 CFR 99.3, 99.31(a)(1), 99.32(a) and (d); decisions T-22, T-35, T-37, T-69, P-43, P-49 and
P-65; rules R-HRS-044, R-ACC-038, R-IMP-011 and R-PRV-032; as cited in earlier reviews. Not
re-checked on the web today.
