# Engine: audit

## Purpose

Audit and retention: an append-only audit trail and domain-event log written inside the caller's transaction, audited reads of protected records, an admin-only audit listing, and a pure retention planner. General words only; nothing here knows what a use case is.

## Public interface

Only `index.ts` is public; nothing else in this folder may be imported from outside the engine. This engine imports only `engines/identity` (its `index.ts`, for `requireRole` and `Ctx`) and no platform code; the platform adapter implements its ports.

- `record(tx, orgId, entry, deps, id?)` writes `orgs/{o}/audit/{id}`. `entry` is `{ actorId, action, target, before?, after?, reason?, subjectIds?, categories? }`; there is no `at`. Actions are dotted (`slot.claimed`). `target` must be a full path inside `orgId` (no `.`, `..` or empty segment). The stored document also carries `unitId`: the unit in the target path, or null for organization-level targets. `before` and `after` must pass the caller's `deps.allowField(fieldPath)` (it must answer exactly `true`) and the deny-list. Plain JSON-like data only (depth 6, 500 values, 1000 characters a string).
- **Server clock (R-SEC-047).** `at` is always `deps.now()` as an ISO-8601 UTC string; an entry or event input that carries `at` (or any unknown field) is refused, and a missing or broken clock throws.
- **Deny-list (R-PRV-023, T-22).** A key is normalised (lower case, `_` and `-` removed) and refused when it CONTAINS one of: code, token, secret, hmac, password, employeeid, student, grade, visa, immigration, disability, accommodation, medical, diagnosis. So `checkInCode`, `accessToken`, `grades`, `visaStatus` and `accommodationNote` are refused, and so is `postalCode` (fail closed). It applies at any depth to `before`, `after` and event payloads. Values are not scanned: free text such as `reason` must never hold student, medical or disability information.
- `emit(tx, orgId, event, deps, id?)` writes `orgs/{o}/domainEvents/{id}` with `{ type, payload, at, processedBy: [] }`. Like `record`, it requires `deps.allowField`; payload keys must pass it and the deny-list.
- IDs come from the injected `deps.newId` unless a deterministic `id` is passed (retries, R-CODE-023). A deterministic ID that already exists throws ALREADY_EXISTS; the port's `create` also fails the commit if a document exists, so a write can never overwrite an entry or an event.
- **Disclosure records (R-PRV-025).** Every entry with action `read` is a structured disclosure and no other action may carry one. Its fields are stored flat: `subjectIds` (person IDs whose records were read; query with `array-contains` to answer "all disclosures of person p"), `recipient` (person ID), `recipientKind` (`school_official` | `external`), `basis` (`school_official_duty`, `eligible_student_request`, `consent`, `legal_process`, `health_safety_emergency`), `purpose` (`list`, `inspection`, `export`, `support`, `review`) and `categories` (retention categories of what was read). Enums are exported (`RECIPIENT_KINDS`, `DISCLOSURE_BASES`, `DISCLOSURE_PURPOSES`); there is no free text and no `reason` on a read.
- `recordRead(tx, ctx, target, disclosure, deps)` writes a disclosure entry (actor = `ctx.pid`, at least one subject). `withAuditedRead(tx, ctx, target, disclosure | (result) => disclosure, read, deps)` runs `read`, then writes the log entry, and returns the result only when the log write was accepted (fail closed). **Callers must hand the data on only after the transaction commits.** The write is buffered, and the store can still refuse it at commit (for example an existing ID). The `apps/functions` wrapper must therefore run the function inside `runInTransaction`, take the return value, and only then send it to the client; it must never stream or send the data from inside the transaction callback, and a retry of the callback must not leak the first attempt's data. Verifiers of Hours, Feedback and Booking check this.
- `list(ctx, filter, deps)` returns a `ListResult`: org admin, or the unit admin of the filtered unit (who must name the unit). Filters: `unitId`, `actorId`, `actionPrefix`, `from` (inclusive), `to` (exclusive), `pageSize` (1 to 100, default 50), `cursor`. Newest first. A successful call logs a disclosure (`purpose: list`, subjects and categories of the entries returned; `audit` when they declare none) in the same transaction (R-PRV-024, R-PRV-025). It also refuses a reader result that is too large or holds another unit's entries.
- **Refused `list` calls (R-SEC-048).** A caller without the role (wrong role, wrong unit, no unit named, no second factor, other organization) does not make `list` throw. `list` buffers a `list.denied` entry (actor, target `orgs/{o}[/units/{u}]/audit`) and RETURNS `{ ok: false, error }` with a PERMISSION_DENIED error. The calling function lets the transaction commit, which persists the denial entry, and only then calls `unwrapList(result)`, which throws the error. Throwing inside the transaction would roll the denial entry back. Malformed input (bad filter, malformed caller) still throws INVALID_INPUT and logs nothing.
- `planPurge(orgPolicy, now, candidates, holds)` is pure. `orgPolicy.retentionDays` maps a category to whole days (1 to 36500). It returns the IDs of records strictly older than their keep period. No schedule, or no entry for a category: nothing is purged (R-PRV-010). **Legal holds** `{ holdId, category?, subjectId? }` (at least one of the two) hold every record whose own or described category matches and/or whose subjects include the subject; a held record is never selected (R-PRV-026). **Described categories:** an audit or disclosure entry declares the retention categories of the records it describes in its `categories` field when it is written (required on a disclosure, optional on a change entry, at most 10, at most 50 on a disclosure). The retention job copies that field, with `subjectIds`, into each candidate. The keep period is the longest period among the entry's own category and every declared category; if any of them has no schedule, the entry is kept. Invalid input throws.
- Typed errors: `AuditError` with code `INVALID_INPUT`, `PERMISSION_DENIED` or `ALREADY_EXISTS`. Messages never contain entry contents, and the engine does not log.

Ports (`ports.ts`): `AuditTx { get, create }` (implemented by `FirestoreDocTx` in `platform/firebase`) and `AuditReader { query(orgId, query) }` (no adapter yet, see below).

## Events emitted

none (it writes the events other engines pass in)

## Data owned

`orgs/{o}/audit/{id}` (append-only; no client reads or writes it, admins read it through `list`), `orgs/{o}/domainEvents/{id}` (server only; consumers update `processedBy`, which is a later task).

## Invariants

- Entries and events are create-only; nothing in this engine updates or deletes either.
- Every function validates its input and throws a typed error; nothing is defaulted.
- `list` and `recordRead` check that the path's organization (and unit) match `ctx` before anything is read.
- Times are ISO-8601 UTC strings with milliseconds (`2026-01-05T10:00:00.000Z`).
- Dependency direction: engines import platform and other engines' `index.ts` only.

## Rule status

Implemented here, with tagged tests: R-SEC-031 (create-only entries and no client writes in unit and rules tests; direct reads are denied by the rules, admins read through `list`), R-SEC-046 (create-only writes), R-SEC-047 (server clock), R-SEC-048 (no client reads; refused `list` calls write a denial entry; rules tests and unit tests), R-PRV-023 (deny-list), R-PRV-024 (`list` is read-audited), R-PRV-025 (disclosure records), R-PRV-026 (holds and described categories), R-PRV-010 and R-PRV-018 (`planPurge`). R-PRV-010 has `verify_by: manual`; its tagged unit test shows no default period exists, and the Verifier should confirm that reading. R-PRV-023's rule text still names the original nine whole-key matches; the built rule is the wider substring list of T-22, which includes them.

Left `designed`, because they need other engines or a job that does not exist yet:

- R-ACC-014: "every admin action writes an audit entry" is a duty of each admin function in the other engines; this engine only supplies the create-only write (R-SEC-046). Removal by the retention job or `deleteOrg` only (T-23) is a later task.
- R-SEC-027: needs every state-changing function, and the outbox (Notifications), to use `record` and `emit` in one transaction. This engine supplies the transaction-bound calls only.
- R-PRV-006, R-SRV-034, R-HRS-031, R-HRS-032: the reads and decisions they name live in the Feedback, Hours and Booking engines, which call `recordRead` and `record`. R-HRS-032 also needs those engines' security rules.
- R-PRV-008: `exportOrg` and `deleteOrg` are a later task.
- R-PRV-009: the daily job that runs `planPurge` and deletes (`purgeExpired`) is a later task; only the pure planner exists. The job also needs the retention schedule stored in `orgs/{o}/policy/current`, whose shape is not designed yet (see below).
- R-PRV-019: expired export files; later task.
- R-SEC-018: the per-collection read table covers every collection; only `audit` and `domainEvents` are written so far.
- R-PRV-014: the deny-list (R-PRV-023) keeps those keys out of entries and events, but the rule covers all logs and error messages; it is checked repo-wide.
- R-CODE-009: engines talk through public interfaces and events; enforced by lint, proven across engines later.
- R-CODE-023: this engine supports deterministic IDs; the rule names outbox, surveys and check-ins, which belong to other engines.

## Not built here (follow-ups)

- A Firestore adapter for `AuditReader` and the composite indexes it needs (`audit` by `unitId`, `actorId`, `action`, each with `at` descending).
- The retention job, `exportOrg`, `deleteOrg`.
- The shape of the retention schedule in the org policy: `planPurge` assumes `retentionDays: { [category]: days }`.

Source: `docs/architecture/system-design-pack.md` (Engine interfaces, Firestore data model, Security rules model), `docs/tasks/T2-004-audit-engine.md`.
