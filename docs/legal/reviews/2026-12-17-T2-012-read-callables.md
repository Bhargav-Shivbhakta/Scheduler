# Legal build review — T2-012 Read callables (PR #18) — 2026-12-17

Reviewer: Legal and compliance team (Claude Opus, fresh session). **This is not legal advice.**
It spots issues and sets conditions for a human lawyer to confirm (decision T-14).

**Verdict: Cleared with conditions. No High open.** Four Medium items (LR12-1 to LR12-4) must be
fixed before the first tester other than the CEO is added (trial gate, pre-review §3). Low items
may follow.

## 1. Scope

Branch `phase2/t2-012-read-callables` at `babe8f7`, read in a fresh worktree; no code changed.
Read: pre-review `2026-12-17-T2-012-017-spec-prereview.md` (TR-n), decisions P-42, P-44, T-76,
and the code for `confirmEnrolment` / `requireEnrolConfirmation` (`engines/booking/enrol-confirm.ts`),
Firestore rules for the new collections, `notices.change` (`apps/functions/src/api-notices.ts`)
and `ChangeNotice.tsx`, `reports.myRecords` (`apps/functions/src/reports-my-records.ts`,
`engines/reporting/csv.ts`, `MyRecords.tsx`, `records-error.ts`), `prefs.update`
(`apps/functions/src/api-prefs.ts`, `engines/notifications/templates.ts`, `delivery.ts`), call
logging (`apps/functions/src/guard-with.ts` and the `onCall` wrappers), the audit list
(`engines/audit/list.ts`, `entry.ts`) and the new strings. The relevant tests were run:
8 files, 63 tests, all passed.

Risk: **H** blocks; **M** fix before the first non-CEO tester; **L** low.

## 2. Findings by area

### 2.1 P-42 "yes" (TR-11, TR-12, TR-13)

- **Education record: met.** Stored at `orgs/{o}/people/{p}/enrolmentConfirmations/{offering}__{term}`,
  yes only, with `textVersion: enrol-v1`. Firestore rules deny every client read and write
  (including collection-group queries, tested). No unit-admin, host or owner read path returns it.
  The write is audited once (`enrolment.confirmed`); a repeat writes nothing. It is in the records
  download, and that read is audited.
- **Retention category: met.** `category: 'enrolmentConfirmation'`, not `enrollment`. With no
  schedule set, the retention engine keeps it (R-PRV-010), so it can never be deleted before the
  booking records it supports. See LR12-6 for the paperwork.
- **The coordinator cannot see it: met for the department coordinator.** The audit entry carries no
  unit (its target is a person path), so a unit admin's audit list, which must name a unit, never
  returns it. **But an org admin's unfiltered audit list does** (LR12-3).

### 2.2 Change-notice page (TR-15, R2-7)

- **Who can see it: met.** Sign-in required; the address `#/notices/{unit}/{event}` holds no token
  or person; the server always uses the caller's own org. Allowed: a host of that exam, a worker
  holding a spot on it, or a worker the change released (server-only `releasedByChange` note).
  Everyone else, a bad path, an unknown event and a never-changed event all get the same
  `NOT_AUTHORIZED` and the same sentence. Unit admins are not shown it, which matches P-44 (notices
  go to the exam's professors and assigned ISAs only). The answer holds only course, title, old and
  new time and room, and the released flag.
- **Copy: matches §5.7 word for word** (title, body, released line, refused line). "Back to my
  shifts" is navigation and needs no Legal wording.

### 2.3 Records download (TR-14, §5.6)

- **Own records only: met.** Every read is under the caller's own person path, `readOwnCheckin`, and
  `ownRequests` (which re-checks `personId === pid`). Tested against a second worker's data.
- **Copy: matches §5.6** for the screen text, the notice row, the rate-limit line and the too-large
  line. The trial line's date does not (LR12-4).
- **Formula escaping: met.** `toCsv` prefixes `'` to every text cell starting with `= + - @`, tab
  or CR, then quotes per RFC 4180; numbers must be whole and non-negative. Tested.
- **Audited: met.** Each download writes one `self` disclosure (basis `own_record`, purpose
  `export`) in the same transaction as the export counter; a refused download writes nothing and
  no file. Link at most 15 minutes; the file is deleted at 24 hours with a destruction record (2-day
  bucket rule as backstop); storage rules deny every client.

### 2.4 Mute mapping — ruling (T-76 item 10)

- **`weeklySummary` → `weekly_summary`: confirmed.** It is the Monday summary, `mutable: true`,
  not required.
- **`examReminder` → `slot_claimed`: corrected** (LR12-1). `slot_claimed` is the claim
  confirmation, a different notice. No 24 h / 2 h exam-reminder kind exists yet (plan-and-spec,
  notification table), and nothing sends `slot_claimed` today, so no harm has been done. But the
  switch labelled "Reminders before my exams" would silently mute claim confirmations and would not
  mute reminders once they are built.
- **Required notices can never be muted: met, twice.** `prefsUpdateAny` accepts only the four
  names in `MUTED_KIND`, so any other name is refused; the engine's own shape refuses non-mutable
  kinds; and delivery ignores a mute on any kind that is not `mutable` (`delivery.ts`). Tested for
  every required kind by both shapes (R-API-017).

### 2.5 Call logging (T-76 item 9, R-API-010)

**Met.** Every T2-012 callable goes through `guardWith` with a name, and logs exactly
`{name, code, ms}`. `code` is the typed app code or the HttpsError code, never a message, path,
person, email or token. Errors are rethrown as `HttpsError`, so the Functions framework does not
log a stack. The older `console.error` calls in sweeper and import jobs are outside this PR.

## 3. Findings

| ID | Risk | Finding | Required change |
| --- | --- | --- | --- |
| LR12-1 | **M** | `examReminder` maps to `slot_claimed`, the claim confirmation. The switch says one thing and does another. | Add a personal, `mutable: true`, not-required kind `exam_reminder` to `TEMPLATES` (sent by the reminder task when built) and map `examReminder` to it. Do not map any screen switch to `slot_claimed`. Until reminders exist, the switch may stay, as it mutes nothing. Test: `[R-API-017] examReminder mutes exam_reminder and nothing else`. Record the ruling in the decisions log as a follow-up to T-76 (10). |
| LR12-2 | **M** | `slotReopened` ("A spot reopens") maps to `host_slot_reopened`, the professor's notice. An ISA's reopened-spot alert is `slot_reopened`, an urgent staffing alert that cannot be muted (plan-and-spec, notifications). An ISA who switches it off still gets every alert: the control is misleading. | Show the `slotReopened` switch only to people who hold `host`, with the label "A spot reopens on my exam". For workers, list "A spot reopens" under the notices that are always on, or leave it out. Test: a worker's prefs screen has no `slotReopened` switch. |
| LR12-3 | **M** | An org admin's unfiltered audit list returns `enrolment.confirmed` entries, whose target path names the offering and term. An org admin is a school official, but TR-11 and TR-13 say nobody but the person sees the confirmation. | Either (a) the audit list returns entries with category `enrolmentConfirmation` only with `target` and `after` removed (action, actor, time kept), or (b) the trial seed and every later org give the department coordinator `unit_admin` only and never `org_admin`, and this is written into T2-017. (a) is preferred, because it covers live orgs. Test for whichever is chosen. |
| LR12-4 | **M** | The CSV trial line prints `trialEndsAt.slice(0, 10)`, an ISO date taken from the UTC string. §5.6 asks for `{TRIAL_END_DATE}` in the org's zone (e.g. "Mar 31, 2027 (PDT)"). An end time late in the evening Pacific is stored as the next UTC day, so testers would be told the wrong deletion date. | Format `trialEndsAt` in the org time zone as "MMM d, yyyy (zone)", the same formatter as the trial notice. Test with an end time after 16:00 PDT. |
| LR12-5 | L | The records screen shows the "too large" line for any `INVALID_INPUT`. The server sends `INVALID_INPUT` both for too many rows and for a bad request. | Give the too-many-rows case its own code (e.g. `EXPORT_TOO_LARGE`) and map only that one to `records.tooLarge`. |
| LR12-6 | L | TR-12 asked for `enrolmentConfirmation` to be added to the retention schedule list in R-PRV-010's notes, with its rule "kept as long as the longest-kept booking record for that person, offering and term, or the term's end if there is none". Not done. The trial purge (T2-017) must also delete `enrolmentConfirmations`, `exportRate` and `releasedByChange`. | Add the note to R-PRV-010 in `rules.yaml`. Add the three collections to the T2-017 purge list and its test. |
| LR12-7 | L | The download includes `enrollment_match` rows (imported enrollment flags). T-46 keeps the enrollments collection unreadable by every client, but an audited server export of the person's own record matches FERPA's right to inspect. | None; acceptable. The privacy notice should name "enrollment matches" among what the download holds when the next draft is written. |
| LR12-8 | L | TR-13: the privacy notice draft still says the coordinator sees the confirmation. | Legal changes the row in the next draft: "Who can see it: You, in your records download. Nobody else in the app; only the server uses it." |

## 4. What this review does not cover

It does not cover T2-017 sign-in, the trial gate, or the Firebase sign-in and App Check wiring
(not built here). The lawyer questions in the pre-review (§6) stay open.

## 5. Round 2 re-check — 2026-12-17 (HEAD 907e72a)

**Verdict: Cleared. No High open. LR12-1 to LR12-4 closed.**

- **LR12-1 closed.** `examReminder` maps to a new mutable, not-required `event_reminder` kind.
  No switch maps to `slot_claimed`.
- **LR12-2 closed.** `slotReopened` is accepted only from a caller holding `host`. For a worker the
  web lists it under the notices that are always on, never as a switch.
- **LR12-3 closed.** An admin's audit list keeps who, what and when for an `enrolmentConfirmation`
  entry, but drops its target and values (`engines/audit/confirmation.ts`, R-API-020, tested).
- **LR12-4 closed.** The trial line is formatted in the org's zone as "Mar 31, 2027
  (America/Los_Angeles)". The IANA zone name is accepted in place of "(PDT)"; it is unambiguous.
- **Records-download copy (`records.intro`).** It now matches what the export holds: shifts, hours
  credit, check-ins and contests, over-20 requests, confirmations and enrollment matches. One phrase
  was unclear: "the courses you were matched to as enrolled, with a yes and never a roster". Legal
  replaced it. Final text, committed to `apps/web/src/strings.json` together with its word-for-word
  pin in `notice-records.test.ts`:

  > Get a file of your own records: your shifts, the hours credited to you, your check-ins
  > (including any you contested or that were corrected), your over-20-hour requests, your
  > "not enrolled" confirmations, and the courses our records show you as enrolled in. It lists
  > only your own courses, never a class list. The link works for 15 minutes, and the file is
  > deleted after 24 hours. You can do this once every 10 minutes.
