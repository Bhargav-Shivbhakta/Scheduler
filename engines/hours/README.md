# Engine: hours

## Purpose

Hours ledger: owns the weekly ledger of one person across all units (allocated minutes per unit, work entries) and is the ONLY code that writes it. Booking (T2-007) calls it inside its claim, drop and change transactions; unit admins set allocations through it. It uses Rules for the week key and the over-limit arithmetic, Identity for role checks and Audit for every audit entry, event and read log. General words only (organization, unit, event, slot, worker).

## Public interface

Only `index.ts` is public; nothing else in this folder may be imported from outside the engine. The engine imports only the `index.ts` of `identity`, `rules` and `audit`. Instants are epoch milliseconds (the Rules convention), durations are whole minutes, week keys look like `2027-W10`. Every input is validated and an invalid one throws `HoursError` (`INVALID_INPUT`); role failures throw Identity's `IdentityError` (`NOT_AUTHORIZED`, `MFA_REQUIRED`). Nothing is defaulted from the caller or the process.

| Function | Who | What |
| --- | --- | --- |
| `addWork(tx, personPath, slotPath, unitId, startsAt, minutes, deps)` | Booking (claim, approval) | Adds one slot's work to the ledger of the week the slot starts in. Idempotent by `slotPath`: same unit and minutes changes nothing (`changed: false`); the same slot with other values throws `LEDGER_CONFLICT`. The first write to a week snapshots every active unit's allocation (R-HRS-047) and audits it (`deps.actorId` acts). Does not check hour limits (Rules does that in Booking). |
| `removeWork(tx, personPath, slotPath, startsAt, deps)` / `restoreApprovalAllocation(...)` | Booking (drop, cancel, release) | Removes it; an absent slot (or a week with no document) changes and writes nothing. If an approval lowered the allocation for this slot, the unit's allocation goes up by that approval's own reduction in the same write: never past its prior value, never past the soft limit across all units (other units plus the work that remains), never below where it is now; the result is audited (`ledger.allocationRestored`). If a unit admin set that unit's allocation at or after the approval, nothing is restored and `ledger.restoreSkipped` is emitted for the coordinator. Later approvals on the unit have their prior value raised by what was restored, so stacked approvals give everything back in either release order (R-HRS-049). `restoreApprovalAllocation` is the flow 10 name for the same function: Booking calls one of them, once. |
| `moveWork(tx, personPath, slotPath, oldStartsAt, newStartsAt, newMinutes, deps)` | Booking (admin change, flow 8) | Moves the entry to the week of `newStartsAt` with `newMinutes`; both weeks are written in the same transaction (one write when the week stays). Leaving a week restores an approval's reduction exactly as `removeWork` does; the entry in the new week carries no approval record; a week opened by the move is snapshotted. A retry that finds it already moved changes nothing; an entry found nowhere throws `WORK_NOT_FOUND`. |
| `setAllocation(ctx, personPath, unitPath, weekKey, minutes, reason, deps)` | unit admin of that unit | Whole minutes; `reason` is one of `ALLOCATION_REASONS` (`planned_grading`, `workload_change`, `correction`). A decrease is always allowed. An increase that puts allocated (all units) plus work over the soft limit is refused with `HOUR_CAP_SOFT`, except a `correction`, which is allowed, flagged on the ledger (`overSoftLimit`) and reported with `ledger.overSoftLimit` (R-HRS-048). A past week changes only with a `correction` (`WEEK_IN_PAST`). The worker must be an active worker of the unit. The result and the audit entry carry the allocation before the change (the membership default when none was stored, even for a unit that joined after the week opened). The time of the change is kept so a later release restores nothing over it. Emits `ledger.allocationChanged`. |
| `allocationFor(tx, personPath, unitId, weekKey)` | any engine | The stored allocation, else the membership's `defaultGradingMinutesPerWeek` (R-HRS-011). An explicit 0 is not "unset". |
| `previewApproval(tx, ctx, personPath, unitPath, input, deps)` | Booking (over-20 request, approval screen) | Read-only: the worker's allocated, work (the slot's own entry excluded) and soft-limit minutes and the allocation an approval would leave, or the same typed refusal as approval. Writes nothing; a worker may preview only their own, otherwise a unit admin (R-HRS-050). |
| `lowerAllocationForApproval(tx, ctx, personPath, unitPath, input, deps)` | unit admin, from Booking's approval (flow 10) | Uses Rules `decideOverCap` to lower THIS unit's allocation so allocated plus work (the slot included) fits the soft limit, AND adds the slot's work in the same write. The entry records `{reducedByMinutes, priorMinutes, approvedAt}` and the audit entry names the slot (R-HRS-049). Never raises. Returns `{ ok: false, reason }` for `REQUEST_EXPIRED`, `HOUR_CAP_HARD` or `ALLOCATION_TOO_LOW`. A retry with the same minutes returns `changed: false`; the same slot with other minutes throws `LEDGER_CONFLICT`. |
| `ledgerView(tx, personPath, weekKey)` | Booking | `{ allocatedMinutes, workMinutes }`, the `WeekLedger` shape Rules `checkEligibility` takes. Allocated minutes are summed over every active unit membership the engine loads itself (`tx.listMemberships`): the week's stored allocation, else the membership default; a missing default fails closed (R-HRS-046). |
| `readOwnWeek(ctx, weekKey, deps)` | the worker | Their own full week. Logged as a `self` disclosure (purpose `inspection`, category `hours`). |
| `readUnitHours(ctx, unitPath, weekKey, deps)` | unit admin | Active workers of the unit: this unit's allocation (`set` or `default`) and this unit's work minutes, plus one `overSoftLimitAcrossUnits` flag. Never another unit's breakdown. Logged as a `school_official` disclosure (purpose `review`) naming every person returned; at most 500 workers. |

Ports (`ports.ts`): `HoursTx` = `get`, buffered `set` and `listMemberships(orgId, pid)` (the platform adapter has it); `HoursListTx` adds `list` (only `readUnitHours` needs it); `deps` = `{ tx, auditTx, now, newId }`; work writes take `WorkDeps` = `{ auditTx, now, newId, actorId }`; `lowerAllocationForApproval` takes `TrailDeps`.

## Data owned and read

Owned: `orgs/{o}/people/{p}/ledgers/{weekKey}` = `{ allocatedByUnit: {unitId: minutes}, workMinutes, entries: [{slotPath, unitId, minutes}], version }`. Nothing else is stored; unknown fields are refused. A missing document means an EMPTY week (version 0), never an error and never written until something changes. `version` is `previous + 1` on every write.

Read (never written): `orgs/{o}` (`hourCeilingMinutes`, optional, platform ceiling of T-20), `orgs/{o}/public/profile` (`timezone`, required), `orgs/{o}/policy/current` (`softWeeklyMinutes`, `hardWorkWeeklyMinutes`, `workweekStartDay`), `orgs/{o}/units/{u}/memberships/{p}` (`roles`, `active`, `defaultGradingMinutesPerWeek`). The engine never reads a person document: no personal attribute can influence an hours decision (R-HRS-036).

## Events emitted

`ledger.allocationChanged` (payload: `personId`, `unitId`, `weekKey`, `allocatedMinutes`, `previousMinutes?`, `reason`). Audit actions: `ledger.setAllocation`, `ledger.allocationLowered`, `read`. Category: `hours`. Entries carry minutes, IDs and the fixed reason code only; the allow-list is `allowHoursField` and the Audit deny-list also applies.

## Invariants

- `workMinutes` always equals the sum of `entries` (R-HRS-016 ledger side). Every write goes through `writeLedger`, which re-validates the whole document and throws `LEDGER_INVALID` otherwise; a stored document that breaks it (or any shape rule) also throws before anything is built on it.
- The week key comes from Rules `weekKeyFor` with the organization's own time zone and `workweekStartDay`, read in the transaction (R-HRS-041). A missing or invalid time zone, policy or organization throws `INVALID_INPUT`; no default, never from the caller.
- The platform buffers writes until commit, so a transaction never sees its own writes. The engine enforces this: a ledger path written in a transaction cannot be read or written again in it (`SAME_TRANSACTION`, keyed on the `tx` object, so a `tx` must not be shared across transactions). Booking must therefore call at most one ledger-writing function per person-week per transaction, which is why `lowerAllocationForApproval` also adds the work.
- Audit entries and events are written in the caller's transaction through Audit `record`/`emit` (create-only).
- Limits (fail closed): 50 entries and 50 allocated units per week, 10080 minutes per entry, 500 workers per unit read.

## Rule status

Implemented here, with tagged tests of every `verify_by` kind: R-HRS-011, R-HRS-036, R-HRS-041, R-HRS-042 (idempotent work, LEDGER_CONFLICT, moves), R-HRS-043 (allocation changes), R-HRS-044 (audited reads, unit-only view), R-HRS-045 (fail-closed input), R-HRS-046 (default allocations count), R-HRS-047 (first-write snapshot), R-HRS-048 (soft-limit and past-week refusals), R-HRS-049 (approval restore), R-HRS-050 (ALLOCATION_TOO_LOW), R-HRS-051 (memberships found without unit documents) and R-SEC-051 (ledgers closed to clients; rules test, CI-only).

Left `designed`, with reasons:

- R-HRS-001: the ledger (allocated plus work across all units) exists here, but the comparison with the 1200-minute soft cap happens at claim time in Rules and Booking.
- R-HRS-010: `verify_by` needs a load test of concurrent claims across departments (needs Booking); `ledgerView` supplies the per-person total.
- R-HRS-012: the engine does not compute "remaining" time (not in the T2-006 scope); Reporting or the app computes it from `ledgerView`.
- R-HRS-016: needs Booking's assignments: "ledger minutes equal the sum of the person's assignment credit minutes" can only be proven when both exist. This engine proves its own half (work minutes equal the sum of entries) but that is a narrower statement than the rule text.
- R-HRS-031: only the audit part for allocation changes is here; requests, reasons and decisions are Booking's (T2-008).
- R-HRS-032 and R-PRV-006 / R-SRV-034: over-20 requests, ratings and scores are not built here; only the hours reads are audited.
- R-HRS-013, R-HRS-014 (weekly summary job), R-HRS-017 (export), R-HRS-035 (coordinator lists): Notifications and Reporting.
- R-SEC-021 is already `implemented`; a further rules test (`platform/firebase/rules-tests/hours.rules.test.ts`) confirms the new ledger shape stays unreadable and unwritable by every client. It is CI-only (the emulator cannot be downloaded in some sandboxes).

## Known gaps for Booking (T2-007) and later

- Decision T-30 applies: allocated minutes count every active unit's stored allocation or else its membership default (R-HRS-046), and the first write to a week snapshots them (R-HRS-047), so a later default change never alters a written week.
- Decision T-31 applies. `ALLOCATION_TOO_LOW` (R-HRS-050) is a typed refusal (`ApprovalRefusal`), not an error: an approval changes only the slot's own unit allocation, so when that allocation is smaller than the reduction needed (the rest of the grading is allocated in another unit) the call returns `{ ok: false, reason: 'ALLOCATION_TOO_LOW' }` and writes nothing. For the coordinator, Booking shows: "This worker's other grading hours are allocated in another unit. Ask that unit's admin to lower them, then approve again." Cross-unit approval is not in release 1.
- Memberships for the 20-hour total come from `HoursTx.listMemberships(orgId, pid)` (decision T-32). The platform adapter runs one collection-group query on `memberships` where `orgId` and `personId` match (composite index in `firestore.indexes.json`); the Identity engine writes both fields on every membership it creates or updates. It never lists unit documents, so a missing unit document cannot drop a default (R-HRS-051), and it reads no one else's memberships, so claim transactions stay small. The test fake does the same. A membership counts only when its path agrees with its fields (`orgs/{orgId}/units/{u}/memberships/{personId}`); one without the fields, or with the wrong ones, is refused as `MEMBERSHIP_INVALID` wherever the engine reads it directly. **For the Import task:** every membership write must go through the Identity engine (`grantRole`, `appointAdmin`, removal), which writes `orgId` and `personId`; a membership written any other way is invisible to the 20-hour total.
- `readUnitHours` shows `allocationSource: 'set'` only when a unit admin or an approval set the value; a membership default, even one snapshotted into the week, is `default`. It reads the unit's memberships with a limit of 501 and refuses more than 500 rather than cutting the list off.
- `defaultGradingMinutesPerWeek` is required on an active worker membership; there is no hard-coded default. It is set at roster import from a unit-policy value the unit admin must enter (Import task). Until it is set, `ledgerView`, `allocationFor`, `readUnitHours`, the first write to a week and `setAllocation` fail closed with `MEMBERSHIP_INVALID`, so claims in that unit are refused.
- `addWork` cannot see the same slot in another week; use `moveWork` for an admin change.
- Stored field names are the general engine names (T-29): `hardWorkWeeklyMinutes`, `workMinutes`, `allocatedByUnit`, `entries`.
- `FirestoreDocTx.list` now exists in `platform/firebase` (unit test and emulator test); `apps/functions` wiring is Booking's.

Source: `docs/architecture/system-design-pack.md` (Firestore data model, flows 4, 5, 8 and 10, security rules), `docs/tasks/T2-006-hours-ledger-engine.md`, decisions P-07, P-25, T-17, T-19 to T-25, T-27, T-29 to T-33.

## T2-016 changes (decision T-79)

- A ledger entry may carry `excluded: 'no_show'`; `workMinutes` is the sum of the counted entries (R-HRS-070; R-HRS-016 retired). `excludeWork` and `includeWork` are idempotent; including ignores the limits, flags the week and emits `ledger.overLimitAfterCorrection {personId, unitId, weekKey, slotPath}` (R-HRS-071, R-HRS-074). Neither changes an allocation or an approval reduction (R-HRS-072).
