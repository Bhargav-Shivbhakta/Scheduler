# T2-004 — Audit engine (audit log, read logging, domain events, retention planner)

Owner: CTO (spec) · Builder: Development team (Claude Sonnet) · Verifier: fresh session, **Claude Opus** (security-critical: append-only audit, FERPA read logging) · Legal: Legal team review · Status: specified (2026-12-15)

## Goal

One small engine that every state-changing function uses to write its audit entry and domain
events **inside the same transaction** (R-SEC-027), logs reads of FERPA records (R-PRV-006,
R-SRV-034), lets admins list the audit log, and plans retention deletes. Calendar and Booking
depend on it, so it comes before them.

## Sources

- `docs/architecture/system-design-pack.md`: Engine interfaces (Audit and retention row and the
  bullets under the table); Firestore data model (`orgs/{o}/audit/{id}`, `orgs/{o}/domainEvents/{id}`);
  Security rules model (who reads `audit`); Privacy and operations controls (R-PRV-014 logger).
- `docs/rules/rules.yaml`: R-ACC-014, R-SEC-027, R-SEC-031, R-PRV-006, R-SRV-034, R-HRS-031,
  R-HRS-032 (read part), R-PRV-009, R-PRV-010, R-PRV-018, R-CODE-009, R-CODE-023.
- `engines/identity/ports.ts` (the `DocTx` port pattern) and `platform/firebase/firestore-tx.ts`.

## Build (`engines/audit`, general words only)

1. **Types**: `AuditEntry { actorId, action, target (full path), before?, after?, at, reason? }`
   and `DomainEvent { type, payload, at }`. Actions are dotted strings (`slot.claimed`). Validate:
   target is a full path inside the actor's org; `before`/`after` pass a field allow-list
   checker the caller supplies, and a built-in deny-list (`code`, `token`, `secret`, `hmac`,
   `password`, `employeeId`, `studentName`, `studentId`, `grade`) throws INVALID_INPUT (R-PRV-014 spirit).
2. **`record(tx, orgId, entry)`** and **`emit(tx, orgId, event, id?)`**: buffered `tx.set` of a new
   document; IDs from an injected `newId` unless a deterministic ID is given (R-CODE-023).
   Create-only: use a port method `create(path, data)` that fails if the document exists, so a
   write can never overwrite an audit entry (append-only, R-ACC-014, R-SEC-031). Add `create` to
   the platform transaction adapter with an emulator test.
3. **`recordRead(tx, ctx, target, purpose)`**: writes a read-audit entry (`action: 'read'`) for
   reads of protected records. Export a `withAuditedRead` helper so a read and its log share one
   transaction; if the log write fails, the read result is not returned (fail closed).
4. **`list(ctx, filter, deps)`**: unit admin of that unit or org admin only (use
   `requireRole` from the identity engine's public `index.ts`); filter by unit, actor, action
   prefix, time range; page size ≤ 100 with a cursor; results newest first. The list call itself
   is read-audited.
5. **Retention planner `planPurge(orgPolicy, now, candidates)`**: pure. Returns IDs past the org's
   retention schedule. No default period hard-coded (R-PRV-010): a missing schedule means nothing
   is purged. Never selects records younger than the schedule (R-PRV-018). The job that runs it
   and `exportOrg`/`deleteOrg` are a later task (note this in the README; leave R-PRV-008/009
   `designed`).
6. **Firestore rules**: `audit` readable only by unit admin of that unit and org admin, writable by
   no client; `domainEvents` unreadable and unwritable by clients (R-SEC-018, R-SEC-031). Rules
   tests in `platform/firebase/rules-tests/audit.rules.test.ts`.
7. Typed errors (INVALID_INPUT, PERMISSION_DENIED, ALREADY_EXISTS); fail closed on any malformed
   input; no `console` logging of entry contents.

## Constraints

CLAUDE.md rules; engines import only `platform` and other engines' `index.ts`; no proctoring
words. Coverage 100% branches for `engines/audit` (add a vitest threshold). Branch
`phase2/t2-004-audit`, worktree `/home/claude/wt-t2-004`. Draft PR via the REST API.

## Definition of done

`pnpm check` and CI green; every rule above that this engine fully decides has a tagged passing
test and status `implemented` (rules needing other engines stay `designed`, with the reason in
the README); Opus verifier approves; legal review recorded.
