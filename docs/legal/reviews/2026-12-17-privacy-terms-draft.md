# Legal review note — privacy notice and terms of use drafts — 2026-12-17

Reviewer: Legal team (Claude Opus). **This is not legal advice.** A human lawyer decides
(decision T-14). Drafts: `docs/legal/drafts/privacy-notice.md`, `docs/legal/drafts/terms-of-use.md`.
Basis: CEO decision P-58. Read: `CLAUDE.md`, design pack (data model, security, retention),
`docs/rules/rules.yaml` (R-PRV, R-SEC), decisions P-21 … P-58, T-20, T-22, T-23, T-61, the
reviews in `docs/legal/reviews/`, and code on `main` at `75813ef` (engines, `apps/functions`,
`platform/firebase`).

## 1. What was drafted

- Privacy notice with a one-row-per-kind data table (what, whom, why, who sees, how long;
  location stated once for all rows), "never stored" list, FERPA section, rights, sub-processors,
  security summary, under-18, changes, contact, and the company-transfer clause.
- Terms of use: operator as individual, transfer clause, "not a replacement for any university
  process", HR timesheet as official record, rules of use, placeholders for liability and law.

**Status: not cleared.** P-58 requires lawyer review before any real data. No new High risk is
raised by the drafts themselves; the existing Highs (baseline rows 1–5) still block.

## 2. Facts checked against the code (and gaps found)

| Item | Finding |
| --- | --- |
| Hosting region | **TBD.** Not in the repo. `platform/firebase/.firebaserc` names only staging `scheduler-9f248`; no Firestore location in config; Cloud Functions set no region, so they default to `us-central1`. CTO to record the production Firestore location and set the Functions region explicitly (R-PRV-015). |
| Email provider | Not chosen. Code supports Resend or Postmark, text only, tracking off. DPA needed first. |
| Enrollment | Stored as `people/{p}/enrollments/{offeringId}` plus `enrolledOfferingIds`: a per-ISA, per-course flag; unreadable by every client, including the ISA (T2-009 L-9). Note R-PRV-012 says "readable by that person"; the code is stricter. CTO to align the rule text. |
| Lateness | Decided (P-55/P-56), not yet built; notice marks it "being built". |
| Not-enrolled confirmation (P-42) | Planned (T2-012); marked planned. |
| Records download | R-RPT-020 planned, required before any org goes active. |
| Host reads | Professors read their own exam's assignments and check-ins directly via security rules; these reads are **not** audited. Coordinator/admin reads are. The notice says so. |
| Rate-limit counters | Retention period not documented. CTO to state it. |
| Backups | "Daily backups" in the design pack; backup retention not set. Deleted records live on in backups until they expire. |

## 3. Open questions for the lawyer

**Operating as an individual (P-58)**
1. **Personal liability.** With no company, the founder is personally liable for breaches,
   contract claims and FERPA/IPA penalties. Should a company (LLC) be formed **before** any
   real data or signed agreement, rather than "eventually"? This is our top recommendation.
2. **Insurance.** CSU contracts usually require cyber and general liability cover. Can an
   individual get it, at what cost, and does CSU accept it?
3. **Contracting with the CSU.** Will SDSU/CSU contract with an individual (supplier set-up,
   CSU rider, HECVAT, IPA Article 10 treating contractor staff as agency employees)? Who signs?
4. **Transfer clause.** Is the drafted "move to a company, told first" clause enough, or must
   the university consent, and must users be re-notified or re-consent?

**Founder recusal (P-37)**
5. Gov. Code §1090 and the Political Reform Act while the founder is an SDSU teaching
   associate: can SDSU contract with him as an individual at all? An individual operator may
   make §1090 worse than a company would. Confirm what he must disclose and stay out of.
6. **Technical access.** The founder, as Google Cloud project owner, has console (IAM) access
   to the database, even though the app gives him no in-app access to hours or scores. How must
   this be described, and what controls (IAM restriction, Cloud Audit Logs, break-glass) are
   needed for the notice to be truthful?

**FERPA and privacy**
7. Professors' views of their own exam's roster and check-ins are not audited. Is that
   acceptable under "every read audited", or must it be logged?
8. Confirm the school-official basis, IPA duties (Civ. Code 1798.19), response time for
   inspection requests, and the rights list (Ed. Code 89546; Civ. Code 1798.30 onward).
9. Can enrollment flags stay invisible to the ISA in the app if they are produced on request?
10. Google request logs may hold IP addresses. Is the drafted disclosure enough?
11. Sub-processor change notice: period, and whether the university may object.
12. Breach notice wording (Civ. Code 1798.82 as amended; CSU rider).

**Employment**
13. Wording that the HR timesheet is the official record and the app replaces no process:
    confirm with HR and labor relations (UAW 4123). Liability if an ISA exceeds 20 hours.
14. Under-18 ISAs: the notice says "not for under 18", but CSU may employ them. What then?

**Terms**
15. Do individual users need terms at all, or only the university agreement? Liability cap,
    "as is", governing law, disputes (section 13, 15 of the terms are placeholders).

## 4. Needed from the CEO

- Exact operator wording for `{OPERATOR_NAME}` and the privacy contact `{PRIVACY_CONTACT}`.
- Service name (`{SERVICE_NAME}`) and effective date.
- Production Firebase project ID and its Firestore region (with the CTO).
- Email provider choice, so its DPA can be checked.
- Whether to form the company before the pilot (Q1).

## 5. CTO follow-ups (not legal sign-off items)

Set an explicit Functions region; record the Firestore location; document rate-limit and backup
retention; align R-PRV-012 text with the deny-all enrollment rule; decide whether host reads are
audited (Q7).
