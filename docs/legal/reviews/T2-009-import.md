# Legal build review — T2-009 Import engine (PR #10) — 2026-12-16

Reviewer: Legal and compliance team (Claude Opus, fresh session). **This is not legal advice.**
It spots issues and prepares questions for a human lawyer (decision T-14).

**Verdict: Changes required.** One High (L-1, orphaned upload files) blocks the merge. The
Mediums must be fixed or tracked to a named task before any organization goes `active`.
B-1 still bars real data.

## 1. Scope

Code review of branch `phase2/t2-009-import` at `2658d3a` (PR #10), read in a clean worktree. No
code was changed. Read: `CLAUDE.md` (privacy rules), `docs/tasks/T2-009-import-engine.md` with its
Legal changes appendix, `docs/legal/reviews/2026-12-16-T2-009-010-011-spec-prereview.md` (I9-1 to
I9-10), decisions T-41, T-46 and P-49. Code read: `engines/import/*` (refuse, headers, columns,
table, run-analysis, analyze*, start*, stage, commit*, removal-plan, preview, reinstate, cleanup,
destroy, trail, preflight, limits, fixtures and fakes), `engines/identity/close-role.ts`,
`apps/functions/src/{faculty-directory,import-*}.ts`, `platform/firebase/{firestore,storage}.rules`.

Risk: **High** blocks the merge; **Medium** fix before any org goes `active` (or track to a named
task); **Low** advisory.

## 2. What the build gets right

- Whole-file refusal on a banned header or a visa-type value, the file deleted in the same call,
  only the category recorded (T-41). Unmapped columns are never staged.
- Removal is scoped (I9-1): candidates are only people recorded in `rosterSources` for **this
  term** who are missing from the new file; admin roles cannot be closed (`CLOSABLE` = worker,
  host); someone on another unfinished term's roster is skipped; future-term removals are parked
  until the term starts; typed count plus a second confirmation above 10% or 20 people.
- `reinstateWorker` with fixed reason `roster_error`, audited, within the term (I9-2).
- Faculty IDs: never staged, stored, logged or echoed; issues cite a column letter only (I9-4).
- Audit entries carry person IDs (`subjectIds`) for adds, removals and grading changes; events
  carry counts and IDs only; a field allow-list guards audit content (I9-6).
- Enrollments only for platform offerings; other sections become busy time with no course
  identity; enrollments deny-all to every client (I9-8). Agreement gate, domain allow-list,
  50 MB unzipped limit (I9-9, I9-10). All import collections and the bucket are deny-all.

## 3. Findings

| # | Area | Risk | Finding | Required change |
| --- | --- | --- | --- | --- |
| L-1 | Orphaned uploads (I9-5, T-41, B-1) | **High** | `begin()` runs inside a transaction and throws on `AGREEMENT_REQUIRED`, `DOMAINS_NOT_SET`, `TERM_OVERLAP`, `GRADING_DEFAULT_INVALID`, `BAD_FILE`, `FILE_TOO_LARGE`, `TOO_MANY_ROWS`, zip refusals, `TOO_MANY_ISSUES`, `TOO_MANY_REMOVALS` or any transaction failure. No job document survives, `startImport` does not delete the file, and `sweepImports` only finds files through job documents. The file stays in Storage forever, with no destruction record. This includes a file with banned columns that also breaks a parse limit (parsing runs before the refusal check), and a real file uploaded before the agreement is signed. The test `refuses until the organization data agreement is recorded` asserts that no job exists but never checks the file. | On every failure path of `startImport`, delete the file outside the failed transaction and write a destruction record (reason `failed`). As a backstop, add a bucket lifecycle rule that deletes objects older than 7 days, or keep an upload ledger when the upload callable is built. Add tagged tests for each error code that assert `files.removed`. |
| L-2 | Banned-column detection (I9-3, T-41, FERPA minimisation) | Medium | Header checks are exact matches after normalising, so "Student ID Number", "SDSU ID", "Letter Grade", "Midterm Grade" and "Date of Birth (MM/DD/YYYY)" pass. There is no value check for student-ID-shaped values (for example 9 digits) in unmapped roster columns. Such columns are ignored and not staged, but the file is accepted rather than rejected whole, and it stays in storage until commit or for 7 days. | Match on word tokens or substrings for the ID, grade, GPA and DOB families, with an allow-list for the known fields (`classNbr`, `facultyId`, …). Add a student-ID value-pattern check on unmapped roster columns. Add tests for each variant. |
| L-3 | Legal holds (I9-5, T-23) | Medium | (a) `held()` ignores any hold that has a `subjectId`, but the `ImportHold` comment says a hold names a unit. I9-5 requires a hold on `imports` **for that unit** to defer deletion, so a unit-scoped hold currently defers nothing. (b) The deletions after commit, after `hosts` loading and at refusal never check holds. | Treat a hold as applying when its category is `imports` or unset and its `subjectId` is unset or equals the unit. Check holds before the commit-time `destroyFile` and `purgeStaging`, and defer when one applies. Refused files: delete anyway unless the lawyer advises otherwise (question 1). Add tests. |
| L-4 | Stuck commits (I9-5) | Medium | Jobs left in `committing` are only counted. Their raw file and staged rows (ISA names and emails) are kept with no end date. `filesLeft` applies `limit` before filtering by status, so `review` jobs can starve committed jobs out of each sweep (functional). | Tell the unit admin and the org admin about a stuck commit. If it is still not resumed after 7 days, purge the staged rows and the file (subject to holds) and mark the job `abandoned`. Filter by status in the query. |
| L-5 | Storage soft delete and versioning (I9-5) | Medium | The settings are only a README note. `getStorage().bucket()` is the **default** bucket, so turning soft delete off there affects every other future file (for example hiring resumes). If someone forgets the setting, GCS keeps "deleted" files for 7 days by default. | Use a dedicated import bucket named in config. Add a deploy or CI check that fails when versioning is on or soft-delete retention is above 0. Record both in the runbook. |
| L-6 | Removal notice and revocation (I9-2, N10-4, N10-5, P-49 (4)) | Medium | `import.workerRemoved`, `membership.changed` and `person.removed` (with `orgPath`) are emitted correctly, but nothing yet sends the required notice or revokes devices and calendar feeds. T2-010 is not built; only Booking consumes `membership.changed`. Until then a removal is silent. | Track this in T2-010 with rule IDs and tests: send `import.workerRemoved` as a required, unmutable, content-free notice with no reason; on `person.removed` or loss of the last worker or host role, revoke push tokens and the feed token. No org goes active before this lands. |
| L-7 | Access after the term (FERPA least access, P-49) | Low | Removal correctly considers only this term's earlier roster, so a Fall ISA who is not on the Spring roster keeps the unit-wide `worker` role into Spring. This is correct under I9-1, but access outlives the semester. | Covered by P-49 access end dates (T2-014). Make T2-014 a precondition for `active`. |
| L-8 | Faculty directory (I9-4, CSU data classification) | Low | Assessment: acceptable. IDs live in process memory only, with a 1-hour TTL, per org. They are never staged, logged, audited or shown, and the `hosts` file is deleted as soon as it loads. Residual risks: (a) the map is keyed per org, not per unit, so one unit's schedule can resolve another unit's IDs (the admin learns only an email they could match anyway); (b) the IDs could appear in a heap or debug snapshot if one is ever enabled; (c) a failed `hosts` parse orphans the file (L-1). The cross-instance miss leaks nothing. | Key the map by org and unit. Never enable heap or debug snapshots on functions (runbook). If persistence is ever needed, use the I9-4 HMAC route only. |
| L-9 | Own enrollment record (FERPA 99.10, 99.20) | Low | Enrollment, an ISA's own education record, is minimised and unreadable even to the ISA. That is fine for least access, but the university must be able to produce or correct it on request. Enrollments and busy blocks of removed people have no retention category. | Add enrollment and busy blocks to the records-request export runbook. Give them retention category `imports` (or `enrollment`) for each term. |
| L-10 | Removal list shown (I9-1) | Low | `previewRemovals` returns only the first 100 names, while the admin confirms the full count. | Page the list, so the admin can see every name before typing the count. |
| L-11 | Fixtures (CLAUDE.md, I9-9) | Low | Clean. CSV and XLSX bytes are generated in code (`fixtures.fakes.ts`). Emails are on `.test` domains, IDs are synthetic (`0012345`, `123456789`), names are "Test One" and similar. No `.xlsx` or `.csv` file is tracked. | None. CEO still to confirm the B-2 purge in `HANDOFF.md`. |

## 4. Pre-review changes (I9)

| Item | Status |
| --- | --- |
| I9-1 term- and source-scoped removal, typed count, second confirmation | Done (L-10 Low) |
| I9-2 notice, reinstate, never a drop | Reinstate done; notice waits for T2-010 (L-6) |
| I9-3 values and headers checked, whole-file rejection, immediate delete | Done; detection gaps (L-2); deletion gap on error paths (L-1) |
| I9-4 faculty IDs in memory only, never in issues | Done (L-8) |
| I9-5 delete after commit, 7-day abandonment, holds, soft delete off, destruction records | Partly: L-1, L-3, L-4, L-5 |
| I9-6 person IDs in audit, counts-only event | Done |
| I9-7 grading default audited and announced | Done; a default above the soft limit is refused at start, which is stricter than asked |
| I9-8 busy-only time for courses outside the platform | Done |
| I9-9 agreement gate, generated fixtures | Done |
| I9-10 domain allow-list, 50 MB unzipped | Done |

## 5. Questions for the human lawyer

1. Under a legal hold, may a refused file that holds prohibited data (visa status, student IDs)
   still be deleted at once, or must it be preserved?
2. Is a raw SIS export a transitory record under CSU EO 1031, so that deleting it at commit with
   a destruction record is enough? (Carried over from the pre-review.)

## 6. Sources

As cited in the pre-review: 34 CFR 99.10, 99.20, 99.31; CSU EO 1031; CSU data classification
standard; T-23, T-41, T-46, P-49. These were not re-checked on the web today; verify them before
quoting.

## Round 3 re-check — 2026-12-16

Reviewer: Legal and compliance team (Claude Opus, fresh session). **This is not legal advice.**

**Verdict: No open High. Approved for merge from the legal side.** L-1 is fixed. L-2 to L-5 are
fixed. One new Medium (N-1, an ISA roster that is really a class roster) must be fixed, or tracked
to a named task, before any organization goes `active`. B-1 still bars real data.

### Scope

Branch `phase2/t2-009-import` at `b90baec` (PR #10), fetched explicitly and read in a fresh
detached worktree. No code was changed. Read: decision T-54; `engines/import/{start,start-begin,
start-input,uploads,upload-url,run-analysis,analyze-hosts,analyze-course,analyze-roster,hosts-preview,
refuse,headers,holds,cleanup,commit,commit-final,commit-roster,destroy,limits}.ts` and their tests;
`apps/functions/src/{import-files,import-wiring}.ts`; `platform/firebase/import-bucket.json`;
`tools/lint-rules/import-bucket{,-cli}.ts`; `.github/workflows/ci.yml`; the T2-010 and T2-013
task specs; the `phase2/t2-010-notifications` branch (for L-6). Ran
`vitest run engines/import apps/functions/src/import tools/lint-rules`: 44 files, 372 tests passed.
The integration and emulator tests were not run. `pnpm deploy:check-import-bucket --dry-run`: ok.

### Earlier findings

| # | Risk then | Status | Evidence and notes |
| --- | --- | --- | --- |
| L-1 Orphaned uploads | High | **Closed** | `startImport` wraps the whole run. Any error calls `discardUploads` on every upload path in the raw request that belongs to this unit (`fileRef`, `hostsFileRef`), each with a destruction record. A storage failure never hides the original error. The bucket has a 7-day lifecycle delete as a backstop, and CI checks the committed config. Tagged tests in `start-errors.test.ts` cover every error code listed in L-1. Files are read outside transactions (T-54 (10)). Residual risk (Low, N-4): a caller who is not a unit admin leaves their upload to the 7-day rule. This is acceptable, because only a unit admin can get an upload link. |
| L-2 Banned columns | Medium | **Closed** | Word-level families (`familyOf`) now catch every variant I listed, plus SSN and EmplID, for every file kind. Unread columns with more than 3 cells shaped like a 9-digit ID, an SSN or a 1930–2012 birth date refuse the whole file. Tests: `refuse-words.test.ts`. Gaps are Low (N-2, N-3). |
| L-3 Legal holds | Medium | **Closed** | `held()` now treats any hold on `imports`, or with no category, as deferring, whatever subject it names (fail closed, over-inclusive on purpose). Unreadable holds block deletion. Holds are paged, and an overflow throws. Commit-time `destroyFile` and `purgeStaging`, the stuck-commit give-up, the sweep, and the re-import enrollment delete (`dropStale`) all check holds. Refused files and start-error files are still deleted despite a hold, as I advised pending lawyer question 1. The matched faculty file is deleted the same way (see N-4). |
| L-4 Stuck commits | Medium | **Closed** | The sweep resumes a stuck `committing` job as the system. After 3 failed resumes the job is `failed`, its file and staged rows are deleted (unless held), and `import.commitFailed` plus an error log raise an ops alert. This bounds retention better than the notice I asked for. Sweep queries filter on status before `limit`. |
| L-5 Storage settings | Medium | **Closed for code; deploy gate open (N-6)** | A dedicated `IMPORT_BUCKET` is used, and wiring throws when it is unset. `import-bucket.json` sets versioning off, soft delete 0, a 7-day delete rule, uniform access and public access prevention. `bucketProblems` checks all five, in CI as a dry run and against a live bucket with `--bucket`. Signed V4 PUT links fix the object name, content type and a 0–5 MB size range, and expire in 10 minutes. Size and type are checked before download. |
| L-6 Removal notice and revocation | Medium | **Carried forward, tracked by decision only** | T-54 assigns it to T2-010. It is **not** in `docs/tasks/T2-010-notifications-engine.md`, there is no rule ID for the `import.workerRemoved` notice or for push-token revocation, and the T2-010 branch (PR #9) does not consume `import.workerRemoved` or `person.removed`. Only "stop the feed when the person is removed" is in the spec. The CTO should add both to the T2-010 spec and to `rules.yaml` (status `designed`) now, so the Rule Inspector holds them. This is still a precondition for `active`. |
| L-7 Access after the term | Low | **Carried forward, tracked** | P-49 names T2-014 (access end dates, revocation at end). There is no spec file yet. HANDOFF lists it as planned. It is still a precondition for `active`. |
| L-8 Faculty directory | Low | **Closed** | Redesigned per T-54 (1). There is no directory and no cache. The faculty file comes with the schedule or enrollment `start` call, is read in memory, and is deleted with a destruction record right after it is read, before the schedule is parsed. The ID-to-email map is a local in that one request. It is never staged, stored, hashed, logged or returned. `hostsFileRef` must sit under the importing unit's path, so cross-unit matching is gone. `previewHosts` returns email, name and section count only. A miss stays `INSTRUCTOR_UNMATCHED` and blocks the commit. A faculty file with a banned column is refused whole. The heap-snapshot item is not yet written in a runbook (see N-6). |
| L-9 Own enrollment record | Low | **Partly done; carried forward** | Enrollment documents carry `category: 'enrollment'`, and the roster commit audit entry adds the category. The re-import deletes stale enrollments unless held. Open: (a) no retention schedule defines `enrollment` yet, and no retention job exists (N-5); (b) roster busy blocks carry no category, and `writeBusy` deletes stale ones without a hold check (N-5); (c) the records-request export path is assigned to T2-013 by T-54, but the T2-013 spec has no such item. Add it there, or to a named records-request task, with a rule ID. |
| L-10 Removal list | Low | **Closed** | The removal preview pages through every name (T-54 (13), `preview-paging.test.ts`). |
| L-11 Fixtures | Low | **Closed** | Unchanged. All test data is generated in code. |

### The `Student Name` exemption (asked by the CTO)

**Acceptable, and narrow as written.** The exemption is the existing rule that the
`STUDENT_LEVEL` header set is refused for every kind except `roster`. Only `studentname` maps to a
roster field (`displayName`). `Student`, `First Name` and `Last Name` stay unmapped, so they are
never staged and are cell-scanned. `Student Email`, `Student ID`, `Student Number` and similar
headers are still refused in a roster, through `familyOf`. Schedule, enrollment and faculty files
still refuse `Student Name`. An ISA is a student employee, and R-IMP-013 needs their name. The
CLAUDE.md rule "never store student names" protects the students who sit exams (head counts
only), not the worker's own employee record. Record that reading in the plan.

What the exemption does **not** stop is N-1 below. That risk exists without the exemption too,
because a plain `Name` header gives the same result.

### New findings

| # | Area | Risk | Finding | Required change |
| --- | --- | --- | --- | --- |
| N-1 | Class roster uploaded as an ISA roster (FERPA minimisation, R-IMP-013) | Medium | A SIS class-list export with its ID column removed (or with no ID column) passes. Name plus `@sdsu.edu` email is all a roster needs, and students have the same domain as ISAs. Every row becomes a `worker` membership, which stores names and emails of students who are not employees and gives them access. The header and cell scans catch only exports that still hold IDs, grades or birth dates. Adds have no confirmation step, unlike removals. | Before `active`: (1) the commit takes an admin attestation ("everyone in this file is an ISA hired by this unit"), recorded in the audit entry; (2) a typed count confirmation when the commit adds more than 20 new people, or more than 50% of the unit's current workers, as removals already do; (3) a tagged test for each. Or track both to a named task with rule IDs. |
| N-2 | Excel date cells | Low | `xlsx.ts` returns a numeric cell's raw value, so a birth date stored as an Excel date reaches the scan as a serial number (for example `37000`) and is not caught. The header families still catch any labelled DOB column. | Read the date style (`numFmtId` 14–22, or a custom date format) and turn those cells into ISO dates before the scan, or treat 5-digit serials between 1930 and 2012 in an unread column as birth dates. Add a test. |
| N-3 | Scan scope | Low | The cell scan skips every mapped column, and the threshold is more than 3 cells. An admin could map an ID column to `classNbr` or `section`, and a file with 3 or fewer IDs passes. Both cases need misuse or a tiny file, and unread columns are never staged. | Also scan `classNbr` and `section` cells for the 9-digit or SSN shape (SDSU class numbers are shorter). Leave the threshold as is. |
| N-4 | Faculty file and destruction reasons | Low | The faculty file is deleted with reason `matched` even when it was refused, and it is deleted even under a legal hold. That is consistent with how refused files are treated, but a faculty file is not prohibited data. A `discardUploads` failure to write its destruction record (as opposed to the delete) throws and skips the rest of the list. | Use reason `refused` for a refused faculty file. Put the faculty-file-under-hold case into lawyer question 1. Wrap the destruction-record write the same way as the delete. |
| N-5 | `enrollment` retention | Low | The category label exists, but no organization retention schedule defines `enrollment`, and the retention job is not built, so nothing ever ages these records out. Busy blocks from the roster have no category, and their deletion ignores holds. | Add `enrollment` (applied to enrollments and roster busy blocks) to the policy retention schedule, with a default of the term end plus the org's period, and give it to the retention job's task. Gate the busy-block delete in `writeBusy` on `deletionBlocked`, as `dropStale` is gated. |
| N-6 | Deploy requirements: CORS, live bucket check, runbook | Low | The README says the bucket "needs a CORS rule for browser PUTs", but no CORS config is committed or checked. CI checks only the committed JSON. Nothing forces `--bucket` against the real staging or production bucket. There is no runbook file, so the L-5 settings, the CORS rule and the L-8 "never enable heap or debug snapshots on functions" item live only in a README. | Commit the CORS config in `import-bucket.json`: the app's own origins only (no `*`), method `PUT`, and the response headers needed for `Content-Type` and `x-goog-content-length-range`. Extend `bucketProblems` to fail on a wildcard origin or methods other than PUT. Make `deploy:check-import-bucket --bucket <live>` a required step in the staging and go-live checklist. Create the ops runbook with these items. Must be done before real data (B-1). |

### Questions for the human lawyer (updated)

1. Under a legal hold, may a refused file holding prohibited data (visa status, student IDs), or
   a faculty-ID file that was used only for matching, still be deleted at once, or must it be
   preserved?
2. Unchanged: is a raw SIS export a transitory record under CSU EO 1031?

### Sources

As before (34 CFR 99.10, 99.20, 99.31; CSU EO 1031; CSU data classification standard). They were
not re-checked on the web today.
