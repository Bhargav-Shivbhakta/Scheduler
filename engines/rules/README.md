# Engine: rules

## Purpose

Rules: pure policy functions (required slot count, eligibility, lock time) with no storage of their own.

## Public interface

Only `index.ts` is public; nothing else in this folder may be imported from outside the engine.
Design pack functions (not yet implemented; this scaffold exposes only `describeEngine`):
`getPolicy(unitPath)`, `requiredSlots(headcount, rooms, extra)`, `checkEligibility(booking, slot, policy)`, `lockTimeFor(event, now)`.

## Events emitted

`policy.changed`

## Data owned

`orgs/{o}/policy/current`, `orgs/{o}/units/{u}/policies/current` (policy documents; the engine only reads them)

## Invariants

- Every function takes full resource paths, checks that the path's organization and unit match `ctx`, then checks the role.
- Every function returns a result or a typed error, never an untyped exception.
- Functions that change state write their audit entry, domain events and outbox messages in the same transaction (`tx`).
- Other engines read this engine's data only through its public interface or its domain events.
- Durations are whole minutes and times are UTC.
- Dependency direction: apps (composition roots such as `apps/functions`) wire engines to `platform/` adapters; engines import `platform/` only; `platform/` imports nothing of ours.
- No engine imports a pack or the app shell; only general words (organization, unit, event, slot, worker, host) appear here.

Source: `docs/architecture/system-design-pack.md` (Engine interfaces, Firestore data model).
