# Health engine

The nightly check (T2-015, P-63). One run per organization per local date at 02:00 org time, with catch-up until 06:00. It applies only safe automatic fixes and lists everything else for a person.

Public API: `index.ts` only. General words only; it imports only Identity and Audit. Every check is a `CheckPort` built in `apps/functions` from the other engines' public functions.

## What the engine owns

- The registry of the 21 checks (`CHECKS`), the run (`tickOrg`, `runDueOrgs`, `executeRun`), the report document, the per-unit attention list (`upsertItem`, `attentionList`), the repeat counters and the person's correction record.
- The pure rules of the checks that decide something: `decideStart`, `decideCloseOut`, `decideRebuild`, `decideRequeue`, `mayDelete`.

## Documents

`healthRuns/{date}` (report, counts only), `healthState/last`, `healthFixes/{checkId}_{hash}`, `healthNights/{checkId}`, `units/{u}/attention/{checkId}_{hash}`, `units/{u}/attentionMeta/open`, `healthOps/items/...`, `people/{p}/corrections/{id}`.

## Rules

R-HLT-001 to R-HLT-013 (`docs/rules/rules.yaml`). R-HLT-003 to -006, -010, -012 and -013 stay `designed`: the decision functions are built and tested here, but the adapters that apply them belong to the composition root and are not built yet.

## Not in the engine

Sending notices (Notifications), the callable and the schedule (`apps/functions`), all wording (pack and screens).
