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

- R-IMP-001, R-IMP-002, R-IMP-011: `verify_by` lists `e2e`; the screens an end-to-end test needs do not exist yet. The engine behaviour is tested.

## How it uses other engines (T-46)

Import never writes another engine's documents. Identity: `upsertPeopleFromRoster`, `deriveHostsFromSchedule`, `setGradingDefault`, `closeMembership` (removes the `worker` role only, for one term; other roles stay). Booking: `createBookingRecord`. Rules: `validateBusyBlock`. Audit: `record` / `emit`. All through each engine's `index.ts`.

## Import kinds

`schedule`, `enrollment`, `roster`, and `hosts` (faculty ID plus university email). A `hosts` file is read in memory, its pairs go to `FacultyDirectory.register` and nowhere else, and the job keeps counts only. IDs are matched in memory, never staged, stored, logged or shown. An instructor with no match is an issue; the admin settles it by choosing a person (`assign_instructor` with `personId`).

## Scheduled jobs and holds

`sweepImports` (abandoned after 7 days, left-over raw files, stuck commits) and `applyDueRemovals` run as scheduled jobs in `apps/functions` with a system context (a unit admin of exactly the unit they work on). Legal holds are read per organization from `orgs/{o}/legalHolds`; none means no holds; if they cannot be read, that organization is skipped. A hold with no category or with category `imports` defers deletion.

## Deployment settings (not in code)

The upload bucket needs object versioning OFF and soft delete set to 0 days, so a deleted file is gone (I9-5). `platform/firebase/storage.rules` denies every client read and write. The sweep queries need the collection-group field overrides in `firestore.indexes.json`.

## Known limits

The faculty directory is process memory with a one-hour life, so a faculty file uploaded to one function instance may not serve a schedule import handled by another; that costs the admin a click on an "unmatched instructor" issue and leaks nothing.

## Behaviours without a rule ID

7-day abandonment and legal-hold deferral; zero-retention raw files and destruction records; commit steps that resume after a crash; removals parked until a term starts and the typed confirmation, second confirmation above 10% or 20 people, and `reinstateWorker` undo; term-overlap and domain checks; Import never builds membership paths (a CI check); the `hosts` kind; choosing a person for an unmatched instructor; the scheduled jobs and system context.

Source: `docs/architecture/system-design-pack.md`.
