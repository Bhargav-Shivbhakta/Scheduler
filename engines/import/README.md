# Engine: import

## Purpose

Reads a unit's uploaded schedule, enrollment or worker-roster file (CSV or Excel), checks it, shows every problem for review, and only after an admin confirms writes offerings, people, enrollments and weekly busy time. Task spec: `docs/tasks/T2-009-import-engine.md`.

## Public interface

Only `index.ts` is public. Every function takes the caller's `Ctx`, full resource paths, and `ImportDeps` (`runtime`, `files`, `directory`, `identity`), and needs the `unit_admin` role.

- `startImport(ctx, input, deps)` reads the file, refuses it whole on a banned column or value (T-41), otherwise stages the checked rows.
- `listIssues`, `applyFix` (one-click fixes: `assign_instructor`, `mark_no_events`, `confirm_in_person`, `map_column`, `accept`).
- `commitImport` runs numbered steps, each its own transaction that also advances `job.commit.next`; calling it again resumes. Roster removals need `confirmRemovals: n` and, above 10% of active workers or 20 people, `confirmRemovalsAgain`.
- `previewRemovals`, `reinstateWorker` (undo within the term), `applyDueRemovals` (removals parked until the term starts), `sweepImports` (7-day abandonment, leftover files, stuck commits).

Ports implemented outside the engine: `ImportRuntime` (transactions), `FileStore` (private files), `FacultyDirectory` (ID to email, in memory only), `IdentityPort` (`identityPort` is the real wiring), `JobQuery`.

## Events emitted

`import.committed`, `import.workerRemoved`, `import.workerReinstated`, `ledger.allocationChanged` (when a grading default changes). Identity's own `person.added` and `membership.changed` are returned by Identity and recorded here in the same transaction.

## Data owned

`orgs/{o}/units/{u}/imports/{id}` (job, issues, counts, `commit.next`) and its `rows/{n}` staged chunks (no names of students, no IDs); `offerings/{id}`; `rosterSources/{term}/members/{emailKey}`; `removals`, `removalsDue`, `destructionRecords`; `orgs/{o}/people/{p}/enrollments` and `busyBlocks`. In `booking/{termId}` Import writes only `busyIntervals` and `enrolledOfferingIds`.

## Invariants

- The browser never writes; membership writes go only through Identity (checked by `tools/lint-rules/membership-writes.ts`).
- Only head counts are stored. A file with an immigration, student-ID, grade, demographic, academic-record or student-level column, or a visa-type value, is refused whole and deleted at once; only the category is recorded.
- Faculty IDs are read as text, matched in memory and never staged, stored or shown.
- Formulas are never evaluated; zip bombs, encrypted, ZIP64 and oversize files are refused.
- Re-importing a term updates in place (deterministic IDs) and never duplicates.

## Rules left `designed`

- R-IMP-001, R-IMP-002, R-IMP-011: `verify_by` lists `e2e`; the screens that an end-to-end test needs do not exist yet. The engine behaviour is tested.
- R-IMP-012: its text ("dropped and reported") conflicts with T-41 (the whole file is refused). The CTO must amend the rule text.
- R-IMP-014: private storage and size limits are partly platform (Storage rules, bucket settings), not in the repo yet.
- R-IMP-019: spec says every written record carries `unitId`, but the design pack gives people and booking documents none.

## Interfaces invented here (for the CTO)

`IdentityPort.setGradingDefault` and a role-scoped close are not in Identity; `identityPort.setGradingDefault` fails with `NOT_WIRED`. Import writes the booking record itself (Booking has no public create). `FacultyDirectory` has no real source; the app wiring matches nothing, so each instructor becomes an issue for the admin.

Source: `docs/architecture/system-design-pack.md`.
