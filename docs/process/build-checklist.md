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
25. **Every error path deletes uploaded files.** Each error in a call that takes an upload deletes the file and writes a destruction record, including errors that leave no job. Test one per error. (Legal T2-009 L-1)
26. **Sweep queries filter before `limit`.** Filter on status and date in the query, with a composite index, so finished items cannot fill the page. Test with more finished items than the limit. (T2-009 H3)
27. **No per-process caches of matching data.** Faculty IDs, emails and similar data used for matching live only inside one request. (T2-009 H1)
28. **A storage lifecycle rule must not delete what a legal hold protects.** A bucket lifecycle rule ignores our holds: set a GCS temporary hold on every object a hold covers, keep it in step with an audited job, and test with a fake bucket as strict as the real one. (T2-009 H1)
29. **Queries for work must skip items that are deferred or blocked.** Store `deferredUntil` (backoff) or a blocked flag, filter on it in the query before `limit`, add the index, and test with more blocked items than the page size. (T2-009 M4)
