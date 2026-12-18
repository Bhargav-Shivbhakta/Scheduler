# Runbook: the nightly health check

Spec `docs/tasks/T2-015-health-check.md`, rules R-HLT-001 to R-HLT-013, decisions P-63 and T-90. Ops reads counts and codes only; no person, hours or code is ever in a report or an alert.

## 1. What runs, and when

- The function `healthCheckTick` runs every 15 minutes. For each organization it starts a run when local time is at or after 02:00 and before 06:00 and no run exists for the local date (`orgs/{o}/healthRuns/{YYYY-MM-DD}`).
- Spring-forward day: the run starts at 03:00 local. Fall-back day: one run only.
- A run is limited to 50 minutes. A check that is cut short reports `truncated`; the next night continues it.
- A run that crashed has a lease of 20 minutes; the next tick after that resumes it and skips the checks already reported.

## 2. Reading the report

Open `orgs/{o}/healthRuns/{date}` in the console. Fields: `status` (`running`, `finished`, `missed`, `skipped_inactive`), `startedAt`, `finishedAt`, and `checks.{H-nn}` with `state`, `checked`, `fixed`, `needsPerson`, `skippedHeld`, `failed`, `truncated`, `expired`. `fixAuditIds` lists the audit entries of the fixes (`health.fixed`, `health.swept`), each with `reason: health.{checkId}`.

`state` values: `ok`; `failed` (the check threw: look at the log line `health.checkFailed`); `not_wired` (no adapter is built for this check yet: nothing was checked); `skipped_holds` (a legal hold could not be read, so this deleting check did nothing); `pending` with `truncated` (not reached before the 50 minutes ended).

## 3. Alerts (log lines `{"alert": "health.*"}`)

| Alert | Meaning | What to do |
|---|---|---|
| `health.missed` | No run by 06:00 for the date | Check the function's logs and the platform status; run does not catch up after 06:00, the next night runs normally. |
| `health.checkFailed` | One check threw | Read the function log for that check ID; the other checks ran. Fix the cause; the next night re-runs it. |
| `health.orgFailed` | The org's run could not start or finish | Usually a missing `public/profile` `timezone` or an unreadable org record. |
| `health.repeatFix` | The same target was fixed twice in 7 days | A sweeper should have caught it first: this points to a bug. Find the cause; do not just clear the symptom. |
| `health.repeatCheck` | A check fixed something on 3 of the last 7 nights | Same: a recurring cause. |
| `health.truncated` | A check hit its page or time limit 2 nights running | Look at the volume; raise the limits only with the CTO. |
| `health.holdsUnreadable` | Legal holds could not be read | Every deleting check (H-07, H-08, H-21) was skipped for that org. Fix the hold read first; nothing is deleted until it works. |
| `health.attentionCap` | A unit has 500 open items | Ask the coordinator to work the list; the list shows that it is full. |
| `health.itemFailed` | One finding could not be stored | The rest were stored; check the finding's shape in the adapter. |

## 4. The checks and what ops does with each "needs a person (ops)" item

Ops items are in `orgs/{o}/healthOps/items` (`kind` = check ID, `targetPath`, `createdAt`, `lastSeenAt`, `status`). They clear themselves on the next run once the condition is gone.

| Check | Ops acts when | Action |
|---|---|---|
| H-03 | A slot is `closeOutBlocked`, or booking record and assignment disagree, or a row is more than 24 h past close | Open the slot, find which record is right, correct it through the normal admin function. Never edit by hand. |
| H-04 | The ledger's sources disagree | Decide with the coordinator which record is right, then correct it. The check rebuilds only when the sources agree. |
| H-06 | A required notice is dead-lettered or a fan-out is parked | Read the type and reason code in the item; fix the sender cause, then requeue through the notifications admin function. |
| H-10 | A removal plan is blocked after 3 failures | Look at the plan's unfreed slots; release them with the normal function. |
| H-19 | An import job failed or a unit is blocked for removals | Follow `docs/runbooks/import-bucket.md` and the import runbook. |
| H-20 | An org or unit policy is missing or invalid (time zone, check-in window, retention category, access end date) | Set the missing value. Nothing is defaulted. |

Coordinator items (H-13 to H-18) are read by the unit admin through `health.attention`; ops does not act on them.

## 5. Which checks are wired in this release

Wired: H-01 (lapsed holds), H-09 (stuck changes), H-11 (expired access), H-12 (expired substitutions). All other checks report `not_wired` until their adapters are built; see `docs/changes/T2-015.md`.
