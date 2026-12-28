# T2-009: Import engine (semester roster, schedule, enrollment)

- **Owner:** CTO (spec)
- **Builder:** Development team (Claude Sonnet)
- **Verifier:** fresh Opus session. This is security-critical: it handles roster, tenant data and FERPA enrollment data.
- **Legal:** Legal pre-review of this spec, then a full review.
- **Status:** specified 2026-12-16, built in parallel with T2-008, T2-010 and T2-011.

## Goal

A unit admin uploads the department's spreadsheet files. The engine maps the columns, checks every row, and shows each issue with a code. The admin fixes or accepts each issue, then commits. Commit writes offerings, locations, host and worker memberships (through Identity only), per-person enrollments, busy blocks and booking records. A transaction per person replaces only `busyIntervals` and `enrolledOfferingIds`, so an in-flight claim is never overwritten.

## Sources

- Design pack:
  - flow 1 (Semester import)
  - data model rows for imports, offerings, terms, locations, enrollments, busyBlocks and booking records
  - engine interfaces (the Import row)
  - privacy controls (the visa and immigration column refusal; faculty IDs used only for matching)
- `docs/data/spring-2027-enrollment-analysis.md`: the real SDSU file shape, using generated test data only.
- Decisions: T-17 (busy-pattern schema), T-29 (`defaultGradingMinutesPerWeek`), T-32 and T-33 (membership `orgId`/`personId`; membership writes go through Identity only), T-34 (a booking record per person per term), T-36 (4) (terms never overlap), P-38.
- Rules: area **R-IMP**, plus R-PRV-004, R-HRS-018, R-PRV-014 and every rule whose `design` names Import.
- `docs/process/build-checklist.md`, every item.

## Build (`engines/import`, general words only)

1. **`startImport(ctx, kind, file)`.**
   - Unit admin only.
   - Kinds: `schedule`, `enrollment`, `roster`.
   - Files are stored privately in Cloud Storage under the org's prefix and are never readable by clients.
   - XLSX and CSV are parsed on the server, with these limits: 5 MB per file and 20 000 rows. Formulas are ignored and only cell values are read.
   - Every cell is read as text. Times are text, "ARR" means no fixed time, and IDs are text.
2. **Checks.** Each check has a fixed code and is a pure function with tests. The checks are those in flow 1 step 2, plus:
   - Refuse any header matching visa, immigration, citizenship, residency or national-origin terms (R-PRV-004).
   - Refuse student name, student ID and grade columns. Only head counts are imported.
   - Faculty IDs are used only to match people to emails and are never stored or shown.
   - Terms must not overlap.
   - Each unit's default grading minutes must be present and within the org limits.
3. **`listIssues`, `applyFix`, `commitImport`.**
   - `commitImport` is idempotent: it uses a deterministic batch ID and resumes after a crash.
   - Membership writes call Identity (`ensureRole`/`closeMembership`) and never write documents directly. Add a lint rule that allows membership writes only inside Identity.
   - Commit creates a booking record per person per term.
   - Commit writes an audit entry with counts only, and emits `import.committed`.
   - People missing from a new roster have their membership closed through Identity, which triggers Booking `releaseAllForPerson`.
4. **Security rules and tests.** Imports, enrollments and stored files are unreadable by every client.

## Constraints

Follow CLAUDE.md. Fixtures must be generated test data; never commit a real file. Coverage is 100% on `engines/import`. Branch `phase2/t2-009-import`, worktree `/home/claude/wt-t2-009`.

## Done when

`pnpm check` and CI are green, every rule is proven with tagged tests and none are borrowed, the Opus verifier approves, and the legal review is recorded.

## Required changes from the Legal pre-review (these override the sections above)

Every Import finding in `docs/legal/reviews/2026-12-16-T2-009-010-011-spec-prereview.md` is binding. The main ones:

1. **(High) Removal is scoped to the roster's own term.** A roster import closes only worker roles that came from a roster for that term. It never touches admin roles or other terms.
   - Before commit, show the removal list and require the admin to type the count.
   - If more than 10% of the roster or more than 20 people would be removed, ask for a second confirmation.
2. **Removed people get a required notice that gives no reason.** Admins get a reinstate action. A removal is never a drop.
3. **Check values as well as headers.** Visa and immigration checks look at cell values (for example "F-1") as well as headers. If any banned roster column is present (student ID or RedID, GPA, date of birth, and the others listed in the review), the whole file is rejected (T-41) and deleted at once.
4. **Faculty IDs** are matched in memory only, or stored only as an HMAC. They never appear in issues.
5. **Raw files** are deleted after commit. Abandoned imports are deleted after 7 days unless a legal hold applies. Cloud Storage soft delete and versioning are off for this bucket. Every deletion writes a destruction record with no personal data.
6. **Audit entries** list the person IDs affected. A changed grading default sends a notice.
7. **Courses outside the platform** are stored only as busy time.
8. **Imports are blocked until the org's data agreement is recorded.** Accept only emails on the org's allow-listed domains. Unzipped size is limited to 50 MB.
