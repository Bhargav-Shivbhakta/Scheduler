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
