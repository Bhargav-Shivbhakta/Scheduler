# T3-003 round 2: the verifier's and Legal's changes (CTO rulings T-89)

Inputs:
- the verifier's review of c54c896 (CHANGES REQUIRED), summarised below;
- Legal's review `docs/legal/reviews/2026-12-17-T3-003-admin-screens.md` (no open High), which gives the exact copy;
- the process in `docs/process/faster-delivery.md` (P-69). Put the changelog line, decision rows and status line in `docs/changes/T3-003.md`.

Mark each item as done in this file when it is finished.

## Highs
1. **`imports.start`** matches the server: — DONE
   - sends `termId` from `session.me`;
   - has no `'hosts'` kind; the faculty file goes as `hostsFileRef` on a schedule import;
   - handles `status:'refused'`;
   - includes the A9 column-mapping step;
   - its mock refuses a missing `termId` and the `'hosts'` kind;
   - has a test of the exact payload.
2. **`overcap.decide` codes:** `STALE_VERSION` → VERSION_CONFLICT ("kept your choice"); `SELF_DECISION` → the own-request sentence; `ALLOCATION_TOO_LOW` → OVER_CAP_NOT_APPROVABLE. The mock follows the engine's order (version, then state) and uses its codes. Add a transport test for each code. Check every wired callable's codes against apps/functions and the engines. — DONE
3. **Trial refusals** for `imports.*`, over-20 and the CSV are enforced on the server by T2-017. Never claim they are enforced before T2-017 merges. — DONE (no screen or comment claims server enforcement; the mock refuses as T2-017 will)

## Mediums
4. **`Session.admin`** comes from `session.me` (T2-018): `orgId`, `orgKind`, `roles`, `units`, `trialEndsOn`, `termEndsOn`, `termId`, `recordsOnly`. A records-only session gets `roles:[]`. — DONE
5. **Access `endsAt` is exclusive.** Show the last day as `endsAt − 1 ms` in the org zone. Fix `daysLeft` and `endDateOf`. The mock stores exclusive ends. Add a DST-day test. — DONE
6. **Over-20 numbers:** — DONE
   - With no numbers, hide the checkbox and Approve, and show `admin.overcap.noNumbers`.
   - Sort with the soonest expiry first. Each row's heading is its exam title.
   - The numbers are this unit's only. There is no cross-unit total anywhere (L18-1, L3C-3).
   - Use Legal's `admin.overcap.numbers` with `{unit}`.
7. **Align with the real contracts:** — DONE against T2-016 on main and T2-018/T2-017 as built; remaining server gaps are rulings 1, 2, 4 in `docs/changes/T3-003.md`
   - walk-ins match T2-016 on main (`originalAbsent: boolean`, the real path, reason, codes and labels);
   - Needs attention matches T2-015 (`health.attention(unitPath, page)`, 50 per page, no resolve, "Open since", L3C-4);
   - `trialAdmin` matches T2-017 (NOT_AUTHORIZED plus the text, `existing:true`, the gate checklist, no hard-coded unit);
   - `members.list`, `events.listUnit` and `imports.get` match `docs/tasks/T2-018-coordinator-reads.md`.
8. **Stale lists:** clear the list or mark it stale when the key changes, drop answers that arrive late, and add a slow-first-answer test. — DONE
9. **Untested Small behaviours:** add tagged tests for: — DONE (tests tagged; e2e walk-in for both `originalAbsent` values; screenshots of every screen in five states, three sizes, light and dark, in `docs/screens/t3-003/`)
   - expiry while a sheet is open;
   - loading states;
   - double taps;
   - DST weeks of 167 h and 169 h, and a device in another time zone;
   - the three races;
   - import limits of 5 MB and 20,000 rows;
   - e2e walk-in with each `originalAbsent` value.

   Also take screenshots of every screen in all 5 states, at 3 sizes, in light and dark.
10. **Access VERSION_CONFLICT:** reload the member and keep the chosen date and reason. — DONE

## Lows (all DONE)
- Plurals use Legal's singular strings.
- `UnitTotals` uses the org zone and "for the part".
- `{zone}` shows the abbreviation.
- The owner view appears only in trial orgs.
- "Late" shows only when the server sends `lateAt`.

## Legal copy and rulings (all DONE)
- Apply the review's full table word for word. `legal.accessibilityText` uses `{product}`, not "Scheduler". The product is Quarters (P-62).
- **R-UX-100:** if a department has fewer than 3 ISAs in the period, org-admin totals show "Fewer than 3".
- In a trial org show only `trial.banner`, never `legal.draftBanner`.
