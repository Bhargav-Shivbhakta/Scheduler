# Reporting engine

Builds the weekly summary for a unit, the CSV export, the punch note, and the unit reports
(coverage, forecast, units without events, hours export, over-cap list). Every read of
person-level data goes through Audit `recordRead` and commits before any data is returned.

Public API: `index.ts` only. The engine uses general words; display text comes from the pack
through `ReportCopy`.

## Rules implemented

R-RPT-001..017 (see `docs/rules/rules.yaml`, decision T-59).

## Periods

Monday–Sunday weeks (from `workweekStartDay`) split at month end. A part is ready 24 hours
after it closes; a month-end part is ready no later than the end of the deadline day.
Ledger weeks are never split.

## Ports

- `ShiftSource`: shift facts for a unit or for one worker (adapter in `apps/functions`).
- `EventLister`: events by time range.
- `ExportStore`: private bucket with signed URLs of at most 15 minutes; files deleted after 24 hours.

## Not in the engine

Sending notices (Notifications), the ready job schedule and callables (`apps/functions`), and
all wording (pack).
