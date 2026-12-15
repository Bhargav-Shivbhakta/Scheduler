# Engine: booking

## Purpose

Booking: owns slots and claims; the per-person booking record is the single serialisation point for every claim, release and hold.

## Public interface

Only `index.ts` is public; nothing else in this folder may be imported from outside the engine.
Design pack functions (not yet implemented; this scaffold exposes only `describeEngine`):
`openSlots(eventPath)`, `claimSlot(ctx, slotPath, confirmation?)`, `releaseSlot(ctx, slotPath)`, `holdSlot(ctx, slotPath)`, `applyEventChange(eventPath)`, `releaseAllForPerson(personId, unitPath)`, `listOpenSlots(ctx)`.

## Events emitted

`slot.opened`, `slot.claimed`, `slot.released`, `slot.unfilled`

## Data owned

`orgs/{o}/people/{p}/booking/{termId}`, `.../slots/{s}`, `.../slots/{s}/private/assignment`, `orgs/{o}/units/{u}/drops/{id}`

## Invariants

- Every function takes full resource paths, checks that the path's organization and unit match `ctx`, then checks the role.
- Every function returns a result or a typed error, never an untyped exception.
- Functions that change state write their audit entry, domain events and outbox messages in the same transaction (`tx`).
- Other engines read this engine's data only through its public interface or its domain events.
- Durations are whole minutes and times are UTC.
- Dependency direction: apps (composition roots such as `apps/functions`) wire engines to `platform/` adapters; engines import `platform/` only; `platform/` imports nothing of ours.
- No engine imports a pack or the app shell; only general words (organization, unit, event, slot, worker, host) appear here.

Source: `docs/architecture/system-design-pack.md` (Engine interfaces, Firestore data model).
