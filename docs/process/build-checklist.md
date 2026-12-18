# Build checklist: lessons from verification

Every item on this list cost at least one review round on T2-003 to T2-007. Builders must check every item **before** asking for verification, and must list in their report any item that does not apply. Verifiers start from this list too. Add a new item whenever a verifier or Legal finds a new kind of mistake.

## Input and failure handling
1. **Fail closed.** Validate every input field at the entry point. A missing, `undefined`, `null`, NaN, negative, fractional, oversized or wrong-type value must throw a typed error and never return "allowed". Comparisons against `undefined` or NaN are false; never let one pass a check. (T2-003 R1, T2-006 R1)
2. **Never default silently.** Time zones, policies, ceilings, allocations and default minutes must be present. Never fall back to the process time zone or to 0. (T2-003 R2, T2-006 H1)
3. **Read each input once.** Deep-copy the input before validating it, so a getter cannot make what you validate differ from what you store. (T2-004 R1)
4. **Range-check dates.** A safe integer can still be an invalid Date. ISO week keys must exist (2027-W53 does not). (T2-006 L2/L3)

## Transactions and fakes
5. **No same-transaction reads.** The platform buffers writes until commit, so a read never sees a write made earlier in the same transaction. Pass values forward as arguments instead. (T2-005 H1)
6. **Fakes are at least as strict as `FirestoreDocTx`.** A fake must buffer writes, refuse a second write to the same path (set plus create too), abort on stale reads, and look up memberships by the real fields. A permissive fake hides real bugs. (T2-005 H1, T2-006 M2, T2-007 L3)
7. **One transaction per state change.** The state, the audit entry, the domain event and the ledger change all go in the same transaction, and every Hours call happens exactly once.
8. **Idempotent retries.** A repeated call, a retried consumer or a sweep after a crash must change nothing twice. Use `consumerMarks` for consumers. (T2-007 H2)
9. **No stuck states.** Every state that blocks other work (for example `changing`) needs a retry plus a sweeper, and a path that always completes, even when it meets a record it cannot change. (T2-007 H1/H2)

## Rules and ordering
10. **Order of checks matters.** If a check stops at the first failure, a cheap check (caps) can hide a critical one (hour limits). Turn off checks that must not apply rather than skipping past them. (T2-007 N1)
11. **No order-dependent results.** Releasing, restoring or processing items in any order must give the same final state. Test every order of three stacked items. (T2-006 R2)
12. **Nothing happens after an event starts.** Changes, cancels and drops of started or checked-in events are refused. (T2-005 H2, T2-007 H1)
13. **Exact boundaries.** Test `==` at every threshold (lockAt == now, expiry, 48 h, 7 days) and make every caller use the same definition. (T2-005 M1)
14. **Keep the product promise.** Never change the behaviour the CEO set (for example strictly first come, first served) to make a test pass. (T2-007 R3)

## Privacy and audit
15. **Public documents never name a person.** `updatedBy` on documents that other members can read is `system`. (T2-007 H1/H3)
16. **Sensitive reads are audited.** Admins read FERPA records only through audited functions with structured disclosure records, never directly from the client. Log refused reads too. (T2-004, T2-007 M2)
17. **No free text.** Reasons are fixed codes. Free text can leak accommodations or health information. (Legal T2-004 M4)
18. **Audit entries carry only what is needed.** Minutes, codes and paths. Never busy times, never other units' details. (T2-005 Legal M1)

## Traceability
19. **No borrowed tags.** A rule ID goes on a test only if the rule's text describes exactly what that test proves. If a behaviour has no ID, report it to the CTO and do not tag it. (T2-003 R3–R5)
20. **Real assertions.** `expect(x).toBeDefined()` or `.not.toBe('OK')` proves nothing. Assert the exact code and state. (T2-007 M4)
21. **A rule is `implemented` only when it is fully decided here.** If part of the rule belongs to another engine, leave it `designed` and give the reason in the README. (T2-003 R1, T2-005 L1)
22. **The emulator proves correctness, not contention.** Contention numbers come from staging only. (T-38)

## Scale
23. **Bounded reads.** Every list has a limit and pages. Nothing reads a whole collection, and nothing in a claim transaction reads other people's documents. (T2-006 L7, T2-007 M4)
24. **Optional fields that a query filters on must be required in the type and the parser.** A query on a missing field skips the document (Firestore `==`, `!=` and ordering all do), so the document silently vanishes from the sweep. Make the field non-optional in the type, reject a document without it in the parser (fail closed), and set it in every writer. (T-50, T2-011)

## Isolation and upstream contracts
25. **One bad record never stops the others.** Every job, message, event, organization and device in a loop is caught on its own, counted, and reported with an ops alert that names no person; the scheduled functions that run side by side do not share one try block. Add a test with one poisoned item and the rest delivered. (T2-010 H2)
26. **Do not fake what the real emitter produces.** A test of a consumer feeds it the events the real upstream engine wrote (Booking, Calendar), not hand-written copies; a hand-faked event can hide a missing emit. Where the upstream engine is not built yet, say so in the report and state the assumed payload. (T2-010 H1)
27. **No secrets in URL paths.** A token in a path lands in platform request logs, which the app cannot redact. If it cannot be moved out of the path, say so in the rule text and keep the rule `designed` until the go-live rewrite. (T2-010 H3, Legal L10-5)
28. **Key a notice on what was lost, not on what is absent.** A notice keyed on "role X absent" fires for people who never had it; key it on "role X lost" (carry the previous roles on the event) and test every grant path. (T2-010 L10-10)
29. **Fan-out fairness spans pages.** Release every message of one fan-out together, after the last page is queued; a page that is sent before the next is queued gives the first recipients a head start. Test with more recipients than one page. (T2-010 L10-12)
30. **A shared event has one typed builder.** Every emit of an event that another engine keys on goes through one builder whose type requires the field the consumer decides on (for example `previousRoles`); the generic emitter refuses that event type, and the catalog lists the field as required. (T2-010 round 5, Legal L10-10)
31. **A retried run reports what it planned, not what it did last.** Save the plan in the first transaction and mark each step in the transaction that does it, so a retry after a failure part-way still reports the whole outcome and never a step that did not happen. Test a failure mid-run. (T2-010 round 5)
32. **A fact lookup for a required notice fails closed.** A missing or unreadable source never becomes "None" or an empty value; dead-letter it at consumption with an ops alert and throw at send time. (T2-010 round 5, L10-16)

## Queries
33. **A filter or list can reveal what a row would not.** Check that what a query selects on or filters by is allowed to be known by the caller: a list of "workers over the limit across all units" shows, by its membership alone, that a worker has hours elsewhere, even when every row shows only this unit's numbers. Select on this unit's own documents only. (T2-013 round 2, T-60)
34. **A helper that rebuilds a list must keep everything its source deliberately keeps; test the composed path, not each helper alone.** (T2-008 round 4)
35. **Before hiding a state from a role, list every way that role can observe it: fields, transitions, timing, absence.** (T2-008 round 5: a held slot was hidden in one field but a host could still read the public flag)

## Imports and storage
36. **Every error path deletes uploaded files.** Each error in a call that takes an upload deletes the file and writes a destruction record, including errors that leave no job. Test one per error. (Legal T2-009 L-1)
37. **Sweep queries filter before `limit`.** Filter on status and date in the query, with a composite index, so finished items cannot fill the page. Test with more finished items than the limit. (T2-009 H3)
38. **No per-process caches of matching data.** Faculty IDs, emails and similar data used for matching live only inside one request. (T2-009 H1)
39. **A storage lifecycle rule must not delete what a legal hold protects.** A bucket lifecycle rule ignores our holds: set a GCS temporary hold on every object a hold covers, keep it in step with an audited job, and test with a fake bucket as strict as the real one. (T2-009 H1)
40. **Queries for work must skip items that are deferred or blocked.** Store `deferredUntil` (backoff) or a blocked flag, filter on it in the query before `limit`, add the index, and test with more blocked items than the page size. (T2-009 M4)

## Screens (apps/web)
41. **Copy only from `strings.json`.** No sentence in a component. Every error code has its own fixed sentence and a test that the raw code never shows. (T3-001)
42. **Every screen, every viewport.** Add each new screen or state to `e2e/screens.ts` so the viewport, theme, zoom and touch-target tests cover it. (T3-001)
43. **No sensitive data in the browser.** Codes, calendar links and tokens stay in memory, never in the address, storage or console. Logs carry an event name and a typed code only. (T3-001)
44. **Disabled means a sentence.** A disabled button always has words nearby that say why. A visible button label must be part of its accessible name. (T3-001)
45. **Permissions on a tap.** Notifications, camera and install prompts start only from a tap, never on load. (T3-001)
46. **Same answer for every account.** A sign-in refusal says the same words and returns the same response for every account in that class, and never names or hints at anyone else; test two different accounts side by side. (T3-001 P-44)
47. **Generated assets stay generated.** App icons come from the `icons` script and the design system's source SVG; a test fails if a committed PNG differs from what the script produces. (T3-001 P-45)
48. **Placeholders are named.** Anything waiting for approved designs (course colours) uses a token whose name says placeholder, so nobody mistakes it for the final palette. (T3-001)
49. **No tokens in web storage.** The app never writes session tokens, codes or personal records to localStorage, sessionStorage or IndexedDB; Firebase Auth's own persistence is the only exception. (T3-001 M7)
50. **Use the design system, don't rebuild it.** Extend a component when it lacks a feature; never copy its markup into a new component. Glass surfaces use `GlassSurface` and the glass tokens. (T3-001 H1, M5)
51. **One-line labels.** Navigation and button labels never wrap at any width; assert it. (T3-001 H3)
52. **Approved copy is used word for word** from the strings file and the Legal review that approved it. (T3-001)
53. **A release gate lives in the deploy tool, not only in CI.** The check that blocks a bad release runs in `firebase.json`'s `predeploy`, so a deploy from a laptop meets it too; a stand-in value (a placeholder name, an empty variable) must fail the gate, never pass it. (T3-001 round 3)
54. **A time shown to a person names its zone, and time-sensitive checks use server time.** Show the organization's zone abbreviation, add a device-time line only when it differs, and never compare against the raw device clock. Test the DST days and a midnight crossing. (T3-001, P-56)
55. **A server time read by the browser needs its header exposed and its age checked.** A cross-origin page sees `Date` only when the server exposes it; ignore a cached answer (`Age` above 0) and clamp any correction. (T3-001 round 5)
56. **A limit the engine cannot read is passed in, and no limit means refuse.** When a ceiling depends on data from another part of the system (the current term's last day), the composition root reads it and hands it to the engine; a missing value refuses the action rather than allowing it. Test the last day itself, the day after, and the DST days. (T2-014, P-68)
57. **A job that lists work must not list its failures forever.** Remember what was seen in the run, count failures per item, block after a few with an alert that names no one, and let one bad record fail alone. (T2-014)
58. **A notice that reads dates reads them at send time.** The queued message carries IDs and counts only; the facts port reads the current record, so a notice that went stale shows the current dates, and a missing setting (privacy contact) fails closed. (T2-014)
59. **Never delete files with a loose pipe.** Remove generated files by exact path after checking `git status`; a pattern such as "d.ts" matches source names. (T2-014)
60. **Repeated-page sweeps need a cursor or a filter that excludes skipped and blocked rows.** A job that re-reads the first page each time stalls when that page fills with rows it cannot close; page with a cursor (ordering value, then full path) and test with more skipped and blocked rows than one page. (T2-014)
61. **A person-level write checks the records-only session.** A records-only session carries no units, so unit role checks refuse it, but a write keyed only to the person (preferences, calendar link, devices) must refuse `recordsOnly` itself (R-ACC-038). Check every new person-level callable after merging. (T2-014 merge with T2-012)
62. **Every reader of a derived total applies the same exclusions.** Every reader of a ledger, summary or unit-hours total (ledger, `readUnitHours`, own week, weekly summary, CSV) counts the same entries; add a test that reads one set of events through all of them and compares. (T2-016 verifier H2, P-52)
63. **A notice that reports an undoable fact is checked again when it is sent.** Hold it until the fact's own time plus the undo window and check at send time that the fact still stands, so the order in which events are consumed never matters. (T2-016, P-54)
64. **A notice never points to a screen that does not exist yet.** Until the list is built, the text says whom to contact; a test fails on the screen's name in the copy. (T2-016 Legal M4)
65. **A notice's idempotency key and its send-time check must agree for every sender of the event.** An event type with two senders (a host's confirmation has an id, a coordinator's has none) needs a test per sender that the notice passes its own stands check, and a check that fails when the fact is gone. A fake that always returns true proves nothing. (T2-016 verifier M1)
66. **A records-only allowance is explicit.** When a person-level call must work in the 30 days after access ends, it uses a named allowance, is audited, and a test gives the session every unit role to prove that every other call in the task still refuses it. (T2-016 M2, T-82)
67. **A notice that needs a deployment setting fails closed.** If the setting is unset or a placeholder, the message stays queued, an ops alert is raised and nothing is sent; the placeholder list is the one the web gate uses. (T2-016 Legal, T-82)

68. **A test that a set of callables refuses a session lists them by name from the module, not by hand.** Build the list from the module's exports and assert a minimum count, so a callable added later is covered; and check the session before validating the input, so the test proves the session guard and not a bad-input error. (T2-016 round 3)
69. **Every refusal that asks the person to do something must give them a way to do it.** If a server rule needs a fact only the person can supply (their own yes), check that a callable and a screen exist for that person in that situation, not only on the happy path where they would have supplied it already. (T2-016 verifier High, R-EXM-044)
70. **Blocking-function tests use the real event shape for every sign-in method.** Build the event the way firebase-functions does (`parseAuthEventContext` plus `parseAuthUserRecord`): the method is the suffix of `eventType` (`...beforeSignIn:emailLink`), and `credential` is null for an email link. Cover email link, Microsoft and password with fixtures copied from the SDK, never a hand-made shape that the real event cannot have. (T2-017 round 3)
71. **Every wiring builds the engine deps through the one function, and fakes use it too.** A wiring that forgets a field the engine reads (the owner pepper) fails closed in production but passes against a fake that always has it. Build real and fake deps with the same function and test the "field missing" case. (T2-017 T-83)
72. **A purge lists every place a file can be written.** When a handler writes objects under a new prefix, add that prefix to the purge and its test; a missing bucket name fails the purge instead of counting 0. (T2-017 T-83)
73. **No `a && b || c` fallback for a safety setting.** A tenant, project or org that a destructive tool uses comes from its own variable and refuses when empty or equal to the live one. (T2-017 T-83)
74. **A role stored on a membership needs everything the session reads for it.** The session drops a worker role with no readable access window; every writer of a worker membership (tester admin, imports) writes the window. (T2-017, merge with T2-014)

75. **A stored hash of a secret needs a canary.** Anything keyed by a secret (the owner list under the pepper) is written with an HMAC of a fixed string, checked before each use; a mismatch fails closed and alerts. A secret is bound only to the functions that use it. (T2-017 T-83)
76. **A mock server is checked against the real handlers.** When a screen routes on a server answer, the mock gives the same answers for the same cases, from one shared case table (`docs/contracts/`) that both sides run. (T2-017 T-86)
77. **"Every function that…" tests find the functions from the code**, not from a hand-kept list (the pepper test walks a call graph). (T2-017 T-86)
78. **A binding that must not be forgotten is a required, branded argument**, not a test that scans for it; a scan stays as a second guard and has a mutation test that removes the binding and expects failure.
79. **A deploy job gets the same variables as the build job its predeploy hook repeats**, and a lint test compares the two.
80. **A button whose accessible name differs from its visible text must start with the visible text.** `aria-label="Keep check-in open 10 more minutes"` on a "+10 min" button fails WCAG 2.5.3 (axe `label-content-name-mismatch`); use "+10 min: Keep check-in open 10 more minutes". (T3-002)
81. **Playwright reuses a running preview server.** A leftover `vite preview` on the test port serves an old build and hides app-code changes; stop your own server before a run that depends on new code. (T3-002)
