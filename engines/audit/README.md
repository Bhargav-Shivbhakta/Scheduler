# Engine: audit

## Purpose

Audit and retention: an append-only audit trail and domain-event log written inside the caller's transaction, audited reads of protected records, an admin-only audit listing, and a pure retention planner. General words only; nothing here knows what a use case is.

## Public interface

Only `index.ts` is public; nothing else in this folder may be imported from outside the engine. This engine imports only `engines/identity` (its `index.ts`, for `requireRole` and `Ctx`) and no platform code; the platform adapter implements its ports.

- `record(tx, orgId, entry, deps, id?)` writes `orgs/{o}/audit/{id}`. `entry` is `{ actorId, action, target, before?, after?, at, reason? }`. Actions are dotted (`slot.claimed`). `target` must be a full path inside `orgId` (no `.`, `..` or empty segment). The stored document also carries `unitId`: the unit in the target path, or null for organization-level targets (Firestore rules read it). `before` and `after` must pass the caller's `deps.allowField(fieldPath)` (it must answer exactly `true`) and a built-in deny-list (`code`, `token`, `secret`, `hmac`, `password`, `employeeId`, `studentName`, `studentId`, `grade`, matched at any depth, ignoring letter case, `_` and `-`). Plain JSON-like data only (at most depth 6, 500 values, 1000 characters a string).
- `emit(tx, orgId, event, deps, id?)` writes `orgs/{o}/domainEvents/{id}` with `{ type, payload, at, processedBy: [] }`. The payload gets the deny-list (no allow-list).
- IDs come from the injected `deps.newId` unless a deterministic `id` is passed (retries, R-CODE-023). A deterministic ID that already exists throws ALREADY_EXISTS; the port's `create` also fails the commit if a document exists, so a write can never overwrite an entry or an event.
- `recordRead(tx, ctx, target, purpose, deps)` writes a `read` entry (actor = `ctx.pid`, reason = purpose). `withAuditedRead(tx, ctx, target, purpose, read, deps)` runs `read`, then writes the log entry, and returns the result only when the log write was accepted (fail closed). All writes are buffered in the caller's transaction: if the commit refuses the log, the whole call fails and no result leaves the function.
- `list(ctx, filter, deps)`: org admin, or the unit admin of the filtered unit (who must name the unit); everyone else PERMISSION_DENIED. Filters: `unitId`, `actorId`, `actionPrefix`, `from` (inclusive), `to` (exclusive), `pageSize` (1 to 100, default 50), `cursor`. Newest first. The call is itself logged as a read (`orgs/{o}/audit` or `orgs/{o}/units/{u}/audit`). It also refuses a reader result that is too large or holds another unit's entries.
- `planPurge(orgPolicy, now, candidates)` is pure. `orgPolicy.retentionDays` maps a category to whole days (1 to 36500). It returns the IDs of records strictly older than their category's days. No schedule or no entry for a category: nothing is purged (R-PRV-010). Invalid input throws.
- Typed errors: `AuditError` with code `INVALID_INPUT`, `PERMISSION_DENIED` or `ALREADY_EXISTS`. Messages never contain entry contents, and the engine does not log.

Ports (`ports.ts`): `AuditTx { get, create }` (implemented by `FirestoreDocTx` in `platform/firebase`) and `AuditReader { query(orgId, query) }` (no adapter yet, see below).

## Events emitted

none (it writes the events other engines pass in)

## Data owned

`orgs/{o}/audit/{id}` (append-only; clients may read it by the rules, never write it), `orgs/{o}/domainEvents/{id}` (server only; consumers update `processedBy`, which is a later task).

## Invariants

- Entries and events are create-only; nothing in this engine updates or deletes either.
- Every function validates its input and throws a typed error; nothing is defaulted.
- `list` and `recordRead` check that the path's organization (and unit) match `ctx` before anything is read.
- Times are ISO-8601 UTC strings with milliseconds (`2026-01-05T10:00:00.000Z`).
- Dependency direction: engines import platform and other engines' `index.ts` only.

## Rule status

Implemented here, with tagged tests: R-SEC-031 (create-only entries and the listing gate in unit tests; read and write permissions in `platform/firebase/rules-tests/audit.rules.test.ts`), R-PRV-010 and R-PRV-018 (`planPurge`). R-PRV-010 has `verify_by: manual`; its tagged unit test shows no default period exists, and the Verifier should confirm that reading.

Left `designed`, because they need other engines or a job that does not exist yet:

- R-ACC-014: "every admin action writes an audit entry" is a duty of each admin function in the other engines; this engine only supplies the create-only write (R-SEC-031).
- R-SEC-027: needs every state-changing function, and the outbox (Notifications), to use `record` and `emit` in one transaction. This engine supplies the transaction-bound calls only.
- R-PRV-006, R-SRV-034, R-HRS-031, R-HRS-032: the reads and decisions they name live in the Feedback, Hours and Booking engines, which call `recordRead` and `record`. R-HRS-032 also needs those engines' security rules.
- R-PRV-008: `exportOrg` and `deleteOrg` are a later task.
- R-PRV-009: the daily job that runs `planPurge` and deletes (`purgeExpired`) is a later task; only the pure planner exists. The job also needs the retention schedule stored in `orgs/{o}/policy/current`, whose shape is not designed yet (see below).
- R-PRV-019: expired export files; later task.
- R-SEC-018: the per-collection read table covers every collection; only `audit` and `domainEvents` are written so far.
- R-PRV-014: the deny-list keeps those keys out of entries and events, but the rule covers all logs and error messages; it is checked repo-wide.
- R-CODE-009: engines talk through public interfaces and events; enforced by lint, proven across engines later.
- R-CODE-023: this engine supports deterministic IDs; the rule names outbox, surveys and check-ins, which belong to other engines.

## Not built here (follow-ups)

- A Firestore adapter for `AuditReader` and the composite indexes it needs (`audit` by `unitId`, `actorId`, `action`, each with `at` descending).
- The retention job, `exportOrg`, `deleteOrg`.
- The shape of the retention schedule in the org policy: `planPurge` assumes `retentionDays: { [category]: days }`.

Source: `docs/architecture/system-design-pack.md` (Engine interfaces, Firestore data model, Security rules model), `docs/tasks/T2-004-audit-engine.md`.
