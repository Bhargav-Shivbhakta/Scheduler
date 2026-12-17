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

## Screens (apps/web)
24. **Copy only from `strings.json`.** No sentence in a component. Every error code has its own fixed sentence and a test that the raw code never shows. (T3-001)
25. **Every screen, every viewport.** Add each new screen or state to `e2e/screens.ts` so the viewport, theme, zoom and touch-target tests cover it. (T3-001)
26. **No sensitive data in the browser.** Codes, calendar links and tokens stay in memory, never in the address, storage or console. Logs carry an event name and a typed code only. (T3-001)
27. **Disabled means a sentence.** A disabled button always has words nearby that say why. A visible button label must be part of its accessible name. (T3-001)
28. **Permissions on a tap.** Notifications, camera and install prompts start only from a tap, never on load. (T3-001)
29. **Same answer for every account.** A sign-in refusal says the same words and returns the same response for every account in that class, and never names or hints at anyone else; test two different accounts side by side. (T3-001 P-44)
30. **Generated assets stay generated.** App icons come from the `icons` script and the design system's source SVG; a test fails if a committed PNG differs from what the script produces. (T3-001 P-45)
31. **Placeholders are named.** Anything waiting for approved designs (course colours) uses a token whose name says placeholder, so nobody mistakes it for the final palette. (T3-001)


## Screens
24. **No tokens in web storage.** The app never writes session tokens, codes or personal records to localStorage, sessionStorage or IndexedDB; Firebase Auth's own persistence is the only exception. (T3-001 M7)
25. **Use the design system, don't rebuild it.** Extend a component when it lacks a feature; never copy its markup into a new component. Glass surfaces use `GlassSurface` and the glass tokens. (T3-001 H1, M5)
26. **One-line labels.** Navigation and button labels never wrap at any width; assert it. (T3-001 H3)
27. **Approved copy is used word for word** from the strings file and the Legal review that approved it. (T3-001)
32. **Optional fields that a query filters on must be required in the type and the parser.** A query on a missing field skips the document (Firestore `==`, `!=` and ordering all do), so the document silently vanishes from the sweep. Make the field non-optional in the type, reject a document without it in the parser (fail closed), and set it in every writer. (T-50, T2-011)
