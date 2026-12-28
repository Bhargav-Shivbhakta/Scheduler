# T2-002 — Identity & tenancy engine

Owner: CTO (spec) · Builder: Development team (Claude Sonnet) · Verifier: fresh session, **Claude Opus** (security-critical: sign-in, tenant isolation) · Legal: Legal team review (touches FERPA records) · Status: in progress (2026-12-15)

## Goal

The engine that answers "who is calling, in which organization and unit, with which roles", keeps
universities apart, and gates sign-in to people on a roster. Every later engine depends on it.

## Sources

- `docs/architecture/system-design-pack.md`: Domain model; Firestore data model (`orgs/{o}`,
  `orgs/{o}/public/profile`, `people/{p}`, `units/{u}/memberships/{p}`); Engine interfaces
  (Identity and tenancy row and the bullets under the table); Security rules model (Sign-in and
  claims; read table); Threat model (cross-tenant access, privilege escalation, removed user).
- `docs/rules/rules.yaml`: every rule in areas **ACC** and **SEC** whose design points at the
  sections above, plus the PRV rules about the people collection. Tag every proving test with the
  rule ID; mark implementing functions with `// @rule`.

## Build

1. `engines/identity`: pure TypeScript domain logic with no Firebase imports except through
   `platform/firebase` adapters:
   - `resolveSession(idToken, deps)` → `ctx` built from verified token **and** membership documents
     (source of truth), with `orgId`, `pid`, `oa`, unit→roles. Revocation-checked variant for
     sensitive calls.
   - `requireRole(ctx, unitPath, role)`, `requireHostOf(ctx, eventLike)`: typed errors
     `NOT_AUTHORIZED`; path's org/unit must equal ctx's.
   - `compactClaims(memberships)` → custom-claims object ≤ 1000 bytes (bit flags; drop the unit
     map above 15 memberships).
   - `beforeSignIn(event, deps)` blocking-function logic: stable SSO subject match (persistent
     NameID / eduPersonPrincipalName), tenant → org check, deny if no active roster record.
   - `upsertPeopleFromRoster(unitPath, rows, deps)`, `deriveHostsFromSchedule(unitPath, rows, deps)`
     (idempotent on natural keys: emailLower), `releaseOnRemoval` emits `person.removed` /
     `membership.changed` domain events (the Booking consumer comes later).
   - `createUnit`, `appointAdmin` (org_admin only).
   Writes return the audit entry + domain events for the caller's transaction (Audit engine comes
   in T2-005; define the entry shape now in a shared type).
2. `platform/firebase`: thin adapters (Firestore get/set inside a transaction, Auth verify/revoke,
   custom claims) behind interfaces so engines are unit-testable with fakes.
3. `apps/functions`: wire `beforeUserSignedIn` blocking function and callables `units.create`,
   `admins.appoint` (schema-validated input, typed errors).
4. `platform/firebase/firestore.rules`: rules for `orgs/{o}` (deny), `public/profile`,
   `people/{p}` (+ subcollections: `pid == p`), `memberships/{p}` (self, unit_admin) per the read
   table; default deny remains.
5. Tests: unit tests with fakes for every function and error path; **rules tests** on the
   emulator for every collection from the wrong org, unit, role and person (CI-only here);
   cross-tenant attempts for every callable.

## Constraints

CLAUDE.md code rules (≤ 200 lines/file, ≤ 40 lines/function, one-way dependencies, general words
only in engines), no real data (generated test data only), no secrets. Branch
`phase2/t2-002-identity` in worktree `/home/claude/wt-t2-002`.

## Definition of done

`pnpm check` passes; every ACC/SEC rule designed for this engine has status `implemented` (or
`tested` when its test passes) with tagged tests; Opus verifier approves; Legal review recorded.
