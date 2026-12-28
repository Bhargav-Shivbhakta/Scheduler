# Engine: identity

## Purpose

Identity and tenancy: resolves a verified sign-in into a session context, and owns organizations' people, units, memberships and roles.

## Public interface

Only `index.ts` is public; nothing else in this folder may be imported from outside the engine.
`resolveSession(idToken, deps)` and `resolveSessionChecked` (adds the auth provider's revocation check), `requireRole(ctx, path, role)`, `requireHostOf(ctx, { path, hostIds })`, `compactClaims(identity, memberships)`, `beforeSignIn(event, deps)`, `upsertPeopleFromRoster(ctx, unitPath, rows, deps)`, `deriveHostsFromSchedule(ctx, unitPath, rows, deps)`, `releaseOnRemoval(ctx, unitPath, personId, deps)`, `createUnit(ctx, input, deps)`, `appointAdmin(ctx, unitPath, personId, deps)`.
Also (T-46, for Import): `setGradingDefault(ctx, unitPath, personId, minutes, deps)` sets a worker's default weekly grading minutes (audited before and after; no write when unchanged); `closeMembership(ctx, unitPath, personId, { role, termId }, deps)` takes only `worker` or `host` from a person for one term, closing the membership and person only when it was the last role.
Changes return `{ value, audit, events }`; the caller records the audit entries and domain events in the same transaction. Errors are `IdentityError` with code `NOT_AUTHORIZED` or `INVALID_INPUT`. Ports (`DocTx`, `AuthPort`) are implemented by `platform/firebase` and wired in `apps/functions`.
Token claims: `{ orgId, pid, oa, u }`, `u` maps unit ID to role flags (unit_admin 1, host 2, worker 4) and is left out above 15 memberships.

## Events emitted

`person.added`, `person.removed`, `membership.changed`

## Data owned

`orgs/{o}/people/{p}` (including `orgAdmin` and `authUid`), `orgs/{o}/units/{u}`, `orgs/{o}/units/{u}/memberships/{p}`

## Invariants

- Every function takes full resource paths, checks that the path's organization and unit match `ctx`, then checks the role.
- Every function returns a result or a typed error, never an untyped exception.
- Functions that change state write their audit entry, domain events and outbox messages in the same transaction (`tx`).
- Other engines read this engine's data only through its public interface or its domain events.
- Durations are whole minutes and times are UTC.
- Dependency direction: apps (composition roots such as `apps/functions`) wire engines to `platform/` adapters; engines import `platform/` only; `platform/` imports nothing of ours.
- No engine imports a pack or the app shell; only general words (organization, unit, event, slot, worker, host) appear here.

Source: `docs/architecture/system-design-pack.md` (Engine interfaces, Firestore data model).
