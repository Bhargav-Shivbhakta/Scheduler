# Engine: audit

## Purpose

Audit and retention: an append-only audit trail and domain-event log written inside the caller's transaction, audited reads of protected records, an admin-only audit listing, and a pure retention planner. General words only; nothing here knows what a use case is.

## Public interface

Only `index.ts` is public; nothing else in this folder may be imported from outside the engine. This engine imports only `engines/identity` (its `index.ts`, for `requireRole` and `Ctx`) and no platform code; the platform adapter implements its ports.

- `record(tx, orgId, entry, deps, id?)` writes `orgs/{o}/audit/{id}`. `entry` is `{ actorId, action, target, before?, after?, reason?, subjectIds?, categories }`; `categories` (1 to 10 retention categories the entry describes) is required on every change entry (R-PRV-028); there is no `at`. Actions are dotted (`slot.claimed`). `target` must be `orgs/{orgId}` or a full path inside it (no `.`, `..` or empty segment). The stored document also carries `unitId`: the unit in the target path, or null for organization-level targets. `before` and `after` must pass the caller's `deps.allowField(fieldPath)` (it must answer exactly `true`) and the deny-list. Plain JSON-like data only (depth 6, 500 values, 1000 characters a string, keys at most 128 characters); a stored entry or event is at most 64 KB. **Every input is copied once before it is validated** (each getter runs once), so what is validated is what is stored.
- **Server clock (R-SEC-047).** `at` is always `deps.now()` as an ISO-8601 UTC string; an entry or event input that carries `at` (or any unknown field) is refused, and a missing or broken clock throws.
- **Deny-list (R-PRV-023, T-22).** A key is normalised (lower case, `_` and `-` removed) and refused when it CONTAINS one of: code, token, secret, hmac, password, employeeid, student, grade, visa, immigration, disability, accommodation, medical, diagnosis. So `checkInCode`, `accessToken`, `grades`, `visaStatus` and `accommodationNote` are refused, and so is `postalCode` (fail closed). It applies at any depth to `before`, `after` and event payloads. Values are not scanned: free text such as `reason` must never hold student, medical or disability information.
- `emit(tx, orgId, event, deps, id?)` writes `orgs/{o}/domainEvents/{id}` with `{ type, payload, at }`. Events are never updated. Like `record`, it requires `deps.allowField`; payload keys must pass it and the deny-list.
- IDs come from the injected `deps.newId` unless a deterministic `id` is passed (retries, R-CODE-023). A deterministic ID that already exists throws ALREADY_EXISTS; the port's `create` also fails the commit if a document exists, so a write can never overwrite an entry or an event.
- **Disclosure records (R-PRV-025, R-PRV-027).** Every entry with action `read` is a structured disclosure and no other action may carry one. Fields are stored flat: `subjectIds` (person IDs whose records were read; query with `array-contains` to answer "all disclosures of person p"), `recipient` (person ID), `recipientKind`, `basis`, `purpose`, `categories` (retention categories of what was read) and, for contractors only, `supportGrantId`. Release 1 records no external disclosures (T-24): the university discloses outside the platform.

  | `recipientKind` | Who | Only allowed `basis` | Extra |
  | --- | --- | --- | --- |
  | `school_official` | an organization member acting in their role | `legitimate_educational_interest` | none |
  | `trial_participant` | a person in a `kind: 'trial'` organization acting in their role, who agreed to the trial notice (T2-019, Legal L19-2) | `trial_consent` | none; the caller passes the organization kind, never the client |
  | `self` | a worker viewing their own records | `own_record` | every subject must be the recipient |
  | `contractor` | platform support acting as a school official under the data agreement | `contractor_school_official` | `supportGrantId` required (the approved support access of R-SEC-040); refused on the other kinds. **Refused with NOT_SUPPORTED_YET until the R-SEC-040 grant check exists**; the shape is kept |

  Each `purpose` stands for one written legitimate-interest statement:

  | `purpose` | Legitimate-interest statement |
  | --- | --- |
  | `list` | An administrator reads the audit log to oversee actions taken on records in their own unit or organization. |
  | `review` | A person with a role in the unit reads one record to carry out the duty of that role (for example scheduling, approving or resolving a dispute). |
  | `inspection` | Records about one person are gathered so that person, or the administrator acting for them, can inspect their own records. |
  | `export` | An administrator exports records that their role already lets them read, for the organization's own reporting duty. |
  | `support` | Platform support reads a record to fix a problem the organization reported, within the time-limited, approved support access. |
  | `exam_supervision` | A host of the exam viewed its assigned ISAs and their check-in status to supervise the exam and confirm attendance (T2-019, Legal L19-2). |
  | `timesheet_review` | A unit admin compares a worker's scheduled shifts and check-in records with the worker's HR timesheet, for the pay period being approved (T2-013, Legal R13-3). |

  The enums are exported (`RECIPIENT_KINDS`, `DISCLOSURE_BASES`, `BASIS_FOR_KIND`, `DISCLOSURE_PURPOSES`); there is no free text and no `reason` on a read. A basis that does not match the kind is refused. For every kind the `recipient` must equal the person who reads (`ctx.pid`): in-app reads are logged as the reader.
- `recordRead(tx, ctx, target, disclosure, deps)` writes a disclosure entry (actor = `ctx.pid`, at least one subject). `withAuditedRead(tx, ctx, target, disclosure | (result) => disclosure, read, deps)` runs `read`, then writes the log entry, and returns the result only when the log write was accepted (fail closed). `withAuditedRead` validates the caller, the target, the clock and (when it is a fixed value) the disclosure BEFORE it calls `read()`, so a bad call never reads; a disclosure computed from the result can only be checked after the read, and then the result is withheld. **Callers must hand the data on only after the transaction commits.** The write is buffered, and the store can still refuse it at commit (for example an existing ID). The `apps/functions` wrapper must therefore run the function inside `runInTransaction`, take the return value, and only then send it to the client; it must never stream or send the data from inside the transaction callback, and a retry of the callback must not leak the first attempt's data. Verifiers of Hours, Feedback and Booking check this.
- `list(ctx, filter, deps)` returns a `ListResult`: org admin, or the unit admin of the filtered unit (who must name the unit). Filters: `unitId`, `actorId`, `actionPrefix`, `from` (inclusive), `to` (exclusive), `pageSize` (1 to 100, default 50), `cursor`. Newest first. The engine rechecks each returned entry against the unit, actor, prefix and time range and refuses the page otherwise. A successful call logs a disclosure (`purpose: list`, subjects and categories of the entries returned; `audit` when they declare none) in the same transaction (R-PRV-024, R-PRV-025). 
- **Refused `list` calls (R-SEC-048).** A caller without the role (wrong role, wrong unit, no unit named, no second factor, other organization) does not make `list` throw. `list` buffers a `list.denied` entry (actor, target `orgs/{o}[/units/{u}]/audit`, category `audit`) and RETURNS `{ ok: false, error }` with a PERMISSION_DENIED error. The calling function lets the transaction commit, which persists the denial entry, and only then calls `unwrapList(result)`, which throws the error. Throwing inside the transaction would roll the denial entry back. Malformed input (bad filter, malformed caller) still throws INVALID_INPUT and logs nothing.
- `planPurge(orgPolicy, now, candidates, holds)` is pure. `orgPolicy.retentionDays` maps a category to whole days (1 to 36500). It returns the IDs of records strictly older than their keep period. No schedule, or no entry for a category: nothing is purged (R-PRV-010). **Legal holds** `{ holdId, category?, subjectId? }` (at least one of the two) hold every record whose own or described category matches and/or whose subjects include the subject (a subject hold also holds every audit entry that names no subjects); a held record is never selected (R-PRV-026). **Described categories:** an audit or disclosure entry declares the retention categories of the records it describes in its `categories` field when it is written (required on every entry: 1 to 10 on a change entry, up to 1000 on a list disclosure). The retention job copies that field, with `subjectIds`, into each candidate. The keep period is the longest period among the entry's own category and every declared category; if any of them has no schedule, the entry is kept. An audit entry (category `audit`) that declares no categories is never selected (R-PRV-028). Candidates are identified by full `path` (not a bare ID); the function returns the full paths of the records to delete and refuses two candidates with the same path. Invalid input throws.
- `markProcessed(tx, orgId, consumer, eventId, deps)` (R-SEC-050): a consumer records that it handled an event in the create-only document `orgs/{o}/consumerMarks/{consumer}/events/{eventId}`. The event must exist; a second mark throws ALREADY_EXISTS, which tells the consumer to skip. Events are never updated, so the old `processedBy` field is gone.
- Typed errors: `AuditError` with code `INVALID_INPUT`, `PERMISSION_DENIED` or `ALREADY_EXISTS`. Messages never contain entry contents, and the engine does not log.

Ports (`ports.ts`): `AuditTx { get, create }` (implemented by `FirestoreDocTx` in `platform/firebase`) and `AuditReader { query(orgId, query) }` (no adapter yet, see below).

## Events emitted

none (it writes the events other engines pass in)

## Data owned

`orgs/{o}/audit/{id}` (append-only; no client reads or writes it, admins read it through `list`), `orgs/{o}/domainEvents/{id}` (server only, immutable), `orgs/{o}/consumerMarks/{consumer}/events/{eventId}` (server only, create-only; each segment is its own ID so pairs cannot collide).

## Invariants

- Entries and events are create-only; nothing in this engine updates or deletes either.
- Every function validates its input and throws a typed error; nothing is defaulted.
- `list` and `recordRead` check that the path's organization (and unit) match `ctx` before anything is read.
- Times are ISO-8601 UTC strings with milliseconds (`2026-01-05T10:00:00.000Z`).
- Dependency direction: engines import platform and other engines' `index.ts` only.

## Cursor rules for the future reader adapter

`AuditReader.query` returns `nextCursor`, and the caller sends it back in the next `list` call. The adapter must make the cursor safe, because `list` treats it as opaque:

- **Bound to the organization and the query.** The cursor encodes the org ID and a hash of the whole query (unit, actor, prefix, from, to, page size) plus the position (the last `at` and document ID).
- **Signed or rechecked.** Either sign the cursor (HMAC with a server secret held in Secret Manager) and reject any cursor whose signature, org or query hash does not match, or never trust its content: decode only the last document ID and re-read that document, then check that it belongs to this org and satisfies this query before continuing after it.
- A cursor from another org, another unit or another filter fails with INVALID_INPUT and returns nothing. `list` itself repeats the filter checks on every returned entry as a second guard.

## Identity categories (apps/functions)

The identity handlers declare these categories on every entry they write (R-PRV-028): `identity` (people, roster and membership changes, organization-admin grants, sign-in binding) and `organization` (unit creation and organization activation). An organization's retention schedule needs a period for each, and for `audit`, or those entries are kept. The handlers' allow-list is `apps/functions/src/audit-trail.ts`.

## Rule status

Implemented here, with tagged tests: R-SEC-046 (create-only writes), R-SEC-047 (server clock), R-SEC-048 (no client reads; refused `list` calls write a denial entry; rules tests and unit tests), R-SEC-049 (every write goes through `record` and `emit`; the platform `set` refuses the audit paths; identity handlers moved onto the engine), R-SEC-050 (`consumerMarks`), R-PRV-027 (recipient kinds and bases), R-PRV-028 (every change entry declares a category). R-SEC-031 is retired (superseded by R-SEC-046 and R-SEC-048), R-PRV-023 (deny-list), R-PRV-024 (`list` is read-audited), R-PRV-025 (disclosure records), R-PRV-026 (holds and described categories), R-PRV-028, R-PRV-010 and R-PRV-018 (`planPurge`). R-PRV-010 has `verify_by: manual`; its tagged unit test shows no default period exists, and the Verifier should confirm that reading. R-PRV-023's rule text still names the original nine whole-key matches; the built rule is the wider substring list of T-22, which includes them.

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
