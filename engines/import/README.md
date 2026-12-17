# Engine: import

## Purpose

Reads a unit's uploaded schedule, enrollment or worker-roster file (CSV or Excel), checks it, shows every problem for review, and only after an admin confirms writes offerings, people, enrollments and weekly busy time. Task spec: `docs/tasks/T2-009-import-engine.md`.

## Public interface

Only `index.ts` is public. Every function takes the caller's `Ctx`, full resource paths, and `ImportDeps` (`runtime`, `files`, `holds`, `identity`), and needs the `unit_admin` role.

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

`schedule`, `enrollment` and `roster`. A schedule or enrollment `start` call also takes `hostsFileRef`, the faculty file (faculty ID plus university email). It is read in memory in that request, its IDs are matched to emails, and both files are then deleted with destruction records. No ID is ever staged, stored, hashed, cached, logged or shown. A miss is an `INSTRUCTOR_UNMATCHED` issue that blocks the commit until the admin chooses a person (`assign_instructor` with `personId`). `previewHosts` shows matched hosts by email or name. A `map_column` fix that must re-match sends `hostsFileRef` again.

## Scheduled jobs and holds

`sweepImports` (abandoned after 7 days, left-over raw files, stuck commits) and `applyDueRemovals` run as scheduled jobs in `apps/functions` with a system context (a unit admin of exactly the unit they work on). Stuck `committing` jobs are resumed as the system; after 3 failed resumes the job is `failed`, its file and staged rows are deleted and `import.commitFailed` is raised. Legal holds come from `deps.holds(orgId, unitId)` (paged; more than 5 000 throws). A hold with no category or with category `imports`, on any subject, defers deletion; holds that cannot be read also defer it.

## Deployment settings (not in code)

Uploads go to a dedicated bucket (`IMPORT_BUCKET`) through `imports.uploadUrl`. It needs object versioning OFF, soft delete 0 and a 7-day delete lifecycle rule (`platform/firebase/import-bucket.json`; `pnpm deploy:check-import-bucket --bucket NAME` checks a live bucket, `--dry-run` checks the file in CI). The sweep queries need the composite indexes in `firestore.indexes.json`. The bucket also needs a CORS rule for browser PUTs.

## Behaviours without a rule ID

7-day abandonment and legal-hold deferral; zero-retention raw files and destruction records; commit steps that resume after a crash; removals parked until a term starts and the typed confirmation, second confirmation above 10% or 20 people, and `reinstateWorker` undo; term-overlap and domain checks; Import never builds membership paths (a CI check); the `hosts` kind; choosing a person for an unmatched instructor; the scheduled jobs and system context.

Source: `docs/architecture/system-design-pack.md`.

## Round 4 (T-61)

- `syncObjectHolds` (hourly, `importObjectHolds` in `apps/functions`) sets and releases GCS temporary holds to match legal holds, audits each change, and deletes unheld objects at 6 days with a destruction record. `startImport` holds a new file at once when a hold covers it.
- A roster commit needs `attestStudentEmployees`, and `confirmAdditions` (the typed number) when it adds more than 25 people or more than 50% of the current roster.
- Jobs carry `deferredUntil` (1 hour, doubling to 24 hours); a unit whose due removals fail 3 times is blocked (`removalState`) until ops clears it. See `docs/runbooks/import-bucket.md`.
- An offering committed with an unmatched instructor has `hostsPending: true`; Calendar must not create an event for it until a host is set.
- Rule IDs for the round-4 behaviours: R-IMP-020 to R-IMP-029 and R-ACC-017 (decision T-64). `hostsPending` is set here but enforced by Calendar later (R-IMP-025, designed).
