# Contract: `health.attention`

The coordinator's "Needs attention" list for one unit (T2-015, R-HLT-007). Deployed as the callable `health-attention`. The server tests and the coordinator screens' mock (T3-003) run the same case table, `docs/contracts/health-attention-cases.json`; if the two disagree, the table wins and this file is corrected.

## Request

```
{ unitPath: "orgs/{o}/units/{u}", page: 1 }
```

- `unitPath`: a unit path of the caller's own organization.
- `page`: a whole number from 1 to 20. A page holds 50 items. No other key is accepted.

## Who may call it

Only a `unit_admin` of that unit. Refused with `NOT_AUTHORIZED` (callable code `permission-denied`): another unit's admin, an organization admin who holds no role in the unit, a worker or host, a records-only session (R-ACC-038), and a unit of another organization. A caller who holds an admin role but has no second factor gets `MFA_REQUIRED` (`failed-precondition`). A request that is not valid gets `INVALID_INPUT` (`invalid-argument`). Every refusal writes a `read.denied` audit entry.

## Response

```
{
  items: [{
    id, kind, targetPath, createdAt, lastSeenAt, status: "open", category, info,
    people: [{ personId, displayName }],
    labels: { course?, exam?, ... },
    openSince: "YYYY-MM-DD" | null
  }],
  page, pageSize: 50, total, hasMore, capped
}
```

- `kind` is the check ID (`H-13` to `H-18`, or the T2-016 items listed below). The screen turns it into the approved title: H-13 "Confirm attendance for {course} {exam}", H-14 "Confirm attendance for {course} {exam} (walk-in not approved)", H-15 "Correction request past its decide-by date", H-16 "Over the weekly limit after a correction", H-17 "Over-20 request that no longer matches its exam", H-18 "Exams in the next 14 days with no professor linked", H-03 "Records that don't match". Other kinds that share this store (T2-016): "Check-in record to review", "Walk-in to approve" with "Not eligible for this shift", "Over-20 shift with no check-in recorded", "Week corrected by an automatic check".
- Items are ordered oldest first (`createdAt`, then `id`). Only open items are listed. An item resolves itself on the next nightly run once the condition has cleared; nothing in this call resolves anything.
- `info` is true for an information item (H-16, "Week corrected by an automatic check"); the screen shows it without an action.
- `openSince` is the organization-local date the item was first seen, and is set only when the item has been open for more than 30 days. The screen shows "Open since {date}". There is no due date.
- `labels` carry short display words (course, exam). They never hold hours, codes or free text.
- `people` carries the display names of the people the item is about, looked up at read time. Names are never stored on the item.
- `capped` is true when the unit reached 500 open items and more were not added. The screen says so; the list is never silently cut.
- A page past the end is an empty page, not an error. An empty first page shows "Nothing needs your attention."
- **A coordinator never gets an item about her own record.** Items whose people include the caller are left out of `items`, `total` and the disclosure.

## Audit

Each read writes a `school_official` disclosure (basis `legitimate_educational_interest`, purpose `review`) naming the people on the returned page. A page with nobody named writes a plain `health.attentionRead` entry. In a `kind: 'trial'` org the same disclosure is written for now; the `trial_participant` / `trial_consent` labels (L3-21) wait for the Audit change in T2-017.

## Daily notice

When new items appeared in a nightly run, each unit's admins get one required notice: "{n} items in {unit} need your attention." (n = 1: "1 item in {unit} needs your attention."). It names no one and shows no hours. The domain event is `health.attentionNew {unitPath, runDate}`; the Notifications consumer and copy are not built yet (see `docs/changes/T2-015.md`).

## Case table

`docs/contracts/health-attention-cases.json`: 24 cases (A = list, R = refusals, V = bad input). Each case gives the session, the stored items, the request and what to expect; `expect` lists only what the case checks.
