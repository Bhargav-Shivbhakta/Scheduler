# Engine: calendar

## Purpose

Calendar: owns events, their lifecycle (created, updated, locked, cancelled) and people's busy blocks.

## Public interface

Only `index.ts` is public; nothing else in this folder may be imported from outside the engine.
Design pack functions (not yet implemented; this scaffold exposes only `describeEngine`):
`createEvent(ctx, input)`, `updateEvent(ctx, eventPath, patch, version)`, `cancelEvent(ctx, eventPath, reason)`, `setBusyBlock(ctx, input)`, `removeBusyBlock(ctx, id)`, `listEvents(ctx, unitPath, range)`.

## Events emitted

`event.created`, `event.updated`, `event.locked`, `event.cancelled`

## Data owned

`orgs/{o}/units/{u}/events/{e}`, `orgs/{o}/people/{p}/busyBlocks/{id}`

## Invariants

- Every function takes full resource paths, checks that the path's organization and unit match `ctx`, then checks the role.
- Every function returns a result or a typed error, never an untyped exception.
- Functions that change state write their audit entry, domain events and outbox messages in the same transaction (`tx`).
- Other engines read this engine's data only through its public interface or its domain events.
- Durations are whole minutes and times are UTC.
- Dependency direction: apps (composition roots such as `apps/functions`) wire engines to `platform/` adapters; engines import `platform/` only; `platform/` imports nothing of ours.
- No engine imports a pack or the app shell; only general words (organization, unit, event, slot, worker, host) appear here.

Source: `docs/architecture/system-design-pack.md` (Engine interfaces, Firestore data model).
