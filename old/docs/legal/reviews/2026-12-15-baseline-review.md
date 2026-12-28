# Legal and compliance baseline review — 2026-12-15

Reviewer: Legal and compliance team (Claude Opus, fresh session). **This is not legal advice.**
It spots issues and prepares questions for a human lawyer, who makes the final call (decision
T-14). Scope: every feature in `docs/product/plan-and-spec.md`, the design in
`docs/architecture/system-design-pack.md`, decisions in `docs/decisions/README.md`,
`docs/legal/third-party-ip.md`, `CLAUDE.md`, and the design system README (artifact
335ffefb…, `project/README.md`). Law and guidance were checked on the web on 2026-12-15; sources
are listed at the end. Items marked "verify" were not fully confirmed from a primary source.

## 1. Summary verdict

**Not cleared to ship with real people's data. Four High risks are open; under T-14 they block
the features they touch.** The architecture is privacy-respecting (no student data, server-only
writes, tenant isolation, audited reads, no immigration status), and most findings can be fixed
in product or contract. The High items are:

1. **No real ISA or SDSU data before a signed agreement.** FERPA's school-official exception
   needs a contract that puts us under the university's direct control. This applies to the
   free pilot too. The spec also says import checks were "learned from SDSU's Spring 2027
   enrollment file", so a real university file has already been handled outside a contract.
2. **Founder conflict of interest and IP ownership.** The founder has a university affiliation
   with the first customer. California Gov. Code §1090
   can void a contract an employee helped make, and SDSU/CSU policies may claim IP or restrict
   use of university data and resources.
3. **Proctor Score, mandatory surveys and the survey gate change the working conditions of
   unionised employees.** ISAs are in CSU bargaining Unit 11 (UAW Local 4123). Evaluations,
   conditions for getting work, and the 10 + 10 duty split are likely matters CSU must bargain
   over before launch (HEERA). "HR approves" (spec, fairness rule 6) is not enough.
4. **The hours ledger and the 20-hour flow.** The warn-not-block design and its copy create
   documented employer knowledge of possible violations of CSU's 20-hour combined limit (and,
   for F-1 students, an immigration-status condition). Mandatory survey time is likely paid work
   time that is not counted.

Medium items are mostly contract terms, retention (FEHA's 4-year ADS record rule vs. deletion),
FERPA inspection and amendment mechanics, accessibility accommodations for first-come claiming,
free-text fields that could capture student PII, and self-hosting the Geist font.

## 2. Feature review table

Risk: **H** High (blocks the feature), **M** Medium (fix before the first paid contract or real
data), **L** Low (fix when convenient or confirm), **None**.

| # | Feature | Law / area | Risk | Finding | Required change |
| --- | --- | --- | --- | --- | --- |
| 1 | Whole platform, pilot included | FERPA school-official exception (34 CFR 99.31(a)(1)(i)(B)), redisclosure (99.33) | **H** | ISA hours, ratings, scores, check-ins, drops, enrolled courses and busy times are education records, because the ISAs are employed because they are students (34 CFR 99.3, "education records" (b)(3)(ii)). A vendor qualifies as a school official only if it does an institutional function, is under the school's direct control for use and maintenance of the records, uses PII only for the purpose and follows the redisclosure limits, and meets the criteria in the school's annual FERPA notice. A free pilot without a contract does not meet this. | **Product:** no real data in any environment until a signed pilot agreement or DPA names us a school official. **Ask lawyer:** does SDSU's annual FERPA notice cover contractors? |
| 2 | Import engine (schedule, enrollment, roster) | FERPA; CSU data policies; CLAUDE.md privacy rules | **H** | The spec says import checks were "learned from SDSU's Spring 2027 enrollment file", which contains faculty IDs. If the company (not SDSU in its official role) holds that file, university data has been used outside any agreement. | **Product:** delete any real SDSU files from company systems, chats and drives; keep only the lessons in synthetic test data; confirm in `HANDOFF.md`. **Ask lawyer** how to document this. |
| 3 | Company / founder | Gov. Code §1090; Political Reform Act; CSU conflict-of-interest code and outside-employment rules; SDSU/CSU IP policy | **H** | The founder has a university affiliation with the first customer. §1090 covers state employees; "making" a contract includes planning and preliminary talks, and a violating contract is void even if fair. Separately, SDSU or the SDSU Research Foundation may claim IP built in the course of employment or with university resources. | **Ask lawyer before any SDSU contract talks**: is the CEO barred from SDSU deals; is a disclosure, a waiver or a different signatory enough; who owns the code. **Product:** the CEO keeps out of SDSU's purchasing decision until advised; build on personal equipment and accounts only. |
| 4 | Proctor Score, professor survey, mandatory ISA survey, survey gate, 10 + 10 duty split | HEERA (Gov. Code 3560+), CSU–UAW Unit 11 CBA, PERB unilateral-change test | **H** | UAW 4123 represents CSU Instructional Student Assistants, Teaching Associates and Graduate Assistants (Unit 11), and SDSU lists ISA job codes 1150–1153 as a "represented classification". New evaluations, a score, blocking access to paid shifts until a survey is done, and changing duties are likely within scope of representation. PERB rescinds changes made without notice and an opportunity to bargain. | **Product:** ship the Proctor Score, both surveys and the survey gate behind a per-organization flag, **off by default**, and enable each only after the university confirms in writing that labor relations has cleared it (record this in the decision log). Until then, attendance and hours only. **Ask lawyer** and CSU labor relations. |
| 5 | Hours ledger, 20-hour warning and confirmation | CSU systemwide student-employment limit; F-1 on-campus limit (8 CFR 214.2(f)(9)); FLSA "suffer or permit" | **H** | SDSU: student employees with multiple appointments cannot exceed 20 h/week combined in the academic year; no overtime. F-1 students: at most 20 h/week across all on-campus jobs while school is in session. Letting a claim go through after a warning means the employer's own system records that it knew the limit could be exceeded. The ISA confirmation moves the burden onto the student, but the employer stays responsible. The copy "Only claim this if you won't actually work your full grading hours" tells a student to work less than their assigned duties, which is a supervisor's decision. The platform also cannot see other campus jobs. | **Product:** (a) add an organization setting `overCapMode: block / warn`, **default `block`** for CSU customers; `warn` only when the university chooses it in writing. (b) Rewrite the copy: "This would bring you to 22 hours this week (14 grading + 8 proctoring). The limit is 20. Ask your supervisor to lower your grading hours first." (c) State on the ledger screen that it does not include other campus jobs and is not the official timesheet. (d) The limit text comes from the organization's settings, not "SDSU's limit". **Ask lawyer** whether `warn` is ever acceptable. |
| 6 | Mandatory ISA survey; professor survey | FLSA hours worked (29 CFR 785); California wage law | **M** | A survey the employer requires, about the job, is likely compensable work time. The ISA survey is required and blocks future work. About 30 seconds is small, but it is required and repeats every exam. Same for check-in waiting time before the exam. | **Product:** state in the spec that the 15-minute post-exam buffer in the credit includes the survey, and that the survey opens in that window. **Ask lawyer** whether that is enough or whether survey time must be recorded separately. |
| 7 | Credit minutes, hours export | FLSA recordkeeping; Cal. Labor Code §1174; official time records | **M** | Credit is scheduled time (exam + 30 min, rounded up), not hours worked. If a department pays from our export, a no-show still in the export, an exam that ran over, or an admin change could make pay records wrong. Rounding up favours the employee, which is safer than rounding down, but payment must follow actual hours. | **Product:** label exports "scheduled proctoring credit, not a timesheet"; add columns for check-in status and time; exclude no-shows from credited totals; keep the university's timekeeping system as the record. Add an organization setting for the workweek start (FLSA workweek is defined by the employer; we use ISO weeks). |
| 8 | Proctor Score (automated 30% reliability, weighted ratings) | California FEHA automated-decision-system regulations (effective 2025-10-01); SB 947 "No Robo Bosses" (effective 2027-07-01, verify coverage of public employers); CCPA ADMT rules (from 2027-04-01) | **M** | The score is an ADS if used to decide an employment benefit. The FEHA rules treat vendors that perform employer functions as possible agents, require 4 years of ADS input and output data, and treat anti-bias testing as relevant to defences. SB 947 requires human corroboration and notice when an ADS is primarily relied on for discipline or termination. CCPA ADMT rules apply to "businesses", which CSU is not and we likely are not yet (revenue and volume thresholds). The open question "should the score affect claiming" would make it an ADS allocating paid work. | **Product:** (a) the score is a record only: it never changes claim order, eligibility, discipline or reappointment (close the open question as "no" unless a lawyer clears it). (b) Show, next to the score, how it is computed. (c) Any adverse action must cite human review. (d) Log score inputs and versions so they can be kept 4 years if the customer requires it. **Ask lawyer** on FEHA agent status and SB 947 coverage of CSU. |
| 9 | Reliability inputs (on-time check-in, no-shows, late drops) | Fairness; Ed. Code §89546 (records used for personnel decisions) | **M** | Check-in time depends on when the professor taps the ISA's name, so a professor's delay counts against the ISA. Admin cancellations or emergency drops could count as late drops. Only ratings can be disputed today, not reliability events. | **Product:** let ISAs dispute any score input (check-in, no-show, late drop), not only ratings. Measure "on time" against the ISA's arrival at the check-in window, with a tolerance; never count drops caused by an admin change or exam move. |
| 10 | Feedback view hides rater ID | FERPA right to inspect (34 CFR 99.10, 99.12); Ed. Code §89546(a) | **M** | Under FERPA a school may withhold only information about other students, not the identity of a school official who wrote a record about the student. Ed. Code §89546 gives CSU employees a right to inspect all records about them. The rater is shown to the ISA indirectly anyway (single-host exams, as the threat model notes). | **Product:** keep the hidden-rater default in the app, but give the unit admin a "full record for inspection request" export that includes rater identity and raw answers. **Ask lawyer** whether hiding the rater by default is acceptable. |
| 11 | Disputes | FERPA amendment and hearing (34 CFR 99.20–99.22); Ed. Code §89546(c)–(d) | **M** | FERPA requires a decision within a reasonable time, a hearing if amendment is refused, and keeping the student's statement with the contested record for as long as the record is kept or disclosed. Ed. Code §89546 requires a reply within 21 days. The design has dispute and resolution only. | **Product:** add a due date on disputes (default 21 days, organization setting) with reminders; a "request a hearing" step after refusal; an ISA statement field that is always shown and exported with the rating; retention never deletes a statement before its rating. |
| 12 | Retention job ("to be decided") | FERPA 99.10(e) (no destruction with an outstanding request), 99.32 (record of disclosures); FEHA ADS 4-year records; CSU records retention schedules; Cal. IPA | **M** | A fixed purge can destroy records under an open inspection request, a dispute, a grievance or litigation. FEHA ADS data must be kept 4 years. CSU campuses have their own schedules for student-employment and personnel records. | **Product:** add a per-organization and per-person legal hold that stops the retention job; keep disclosure and export logs as long as the records; the retention schedule must be set by the university in the contract, not by us. **Ask lawyer** for defaults. |
| 13 | Incident reports with seat numbers; notes on the exam card; free-text survey comments | FERPA "personally identifiable information" (34 CFR 99.3): indirect identifiers | **M** | A seat number plus exam, room and date can be linked to a student with the professor's seating chart, so it may be student PII. Free-text notes and comments can capture student names or grades despite the "no student data" rule. | **Product:** no incident-report field in v1; route integrity issues to the university's own process with a link. Free-text fields carry a visible line "Do not enter student names, IDs, seat numbers or grades" and a length limit; consider a simple name/ID pattern check. Update the privacy rule in the spec to say this. |
| 14 | ISA enrolled courses and busy blocks | FERPA minimisation; CSU data classification (Level 2) | **L** | Needed for conflict checks; readable only by the ISA. | Keep as designed; never expose to professors or admins in the UI; include in DPA data inventory. |
| 15 | Professor sees names of assigned ISAs; directory-information opt-outs | FERPA directory information (99.37); school officials | **L** | Professors are school officials with a legitimate interest; a directory-information hold does not stop disclosure to them. Other ISAs never see who holds a slot. | None, beyond keeping slot assignee private (already split by reader). Confirm in DPA. |
| 16 | Faculty IDs | CSU data classification; IPA | **L** | Used only for matching. Raw import files are stored (`fileRef`) and still contain the IDs. | **Product:** delete raw import files and any faculty ID values after commit (or within 7 days); store only the matched email. |
| 17 | Visa / immigration status | F-1 rules; privacy | **None** | Not stored, by design. Good. The 20 h block (row 5) protects F-1 students without the platform knowing their status. | Keep. Never add a field, filter or report that would reveal it. |
| 18 | Sub-processors (Firebase/Google Cloud, email provider, Google Fonts) | FERPA redisclosure; CSU Data Privacy and Security Rider (sub-contractor flow-down); CSU 8040.S001 | **M** | Every service that receives PII must be listed and bound by equal terms. The design system loads Geist from Google Fonts, which sends every user's IP address and page context to Google, a party not needed for the service. | **Product:** self-host Geist (the OFL allows this); keep a public sub-processor list; choose an email provider that signs a DPA and does not track opens/clicks by default (or turn tracking off). |
| 19 | CCPA / CPRA (consumer privacy) | Cal. Civ. Code 1798.100+ | **L** | CCPA generally does not apply to government agencies or nonprofits, so CSU and most private universities are not covered. We are a "business" only above the thresholds ($26.625M revenue, or 100,000+ California consumers). Employee data is covered once we qualify. | Write the privacy notice now as if covered (purpose limits, no sale/share, no ads). Re-check thresholds yearly. |
| 20 | California student-privacy statutes | SOPIPA (Bus. & Prof. 22584); Ed. Code 49073.1 | **None** | SOPIPA covers operators of K-12 services only; Ed. Code 49073.1 covers contracts with local educational agencies (K-12). Neither applies to a university-only product. | Do not market to K-12 without a new review. |
| 21 | State agency contract | California Information Practices Act, Civ. Code 1798.19 | **M** | When a state agency (CSU) contracts out record keeping, it must apply the IPA to those records, and for Article 10 the contractor's staff are treated as agency employees (penalties for wrongful disclosure). | Comply with IPA disclosure limits and accounting of disclosures (our audit and `recordRead` logs). **Ask lawyer** which IPA duties fall on us. |
| 22 | Breach response | Civ. Code 1798.82 (as amended by SB 446, effective 2026-01-01); CSU 8040.S001; CSU rider (24 h for lost devices) | **M** | 1798.82 now requires notice to residents within 30 days and to the Attorney General within 15 days of notifying 500+ residents; a holder that does not own the data must notify the owner, who then has 30 days. Our data mostly falls outside 1798.82's "personal information" list (we hold no SSNs, financial data or passwords), but contracts will be stricter: CSU 8040.S001 requires immediate notice for Level 1 data and contract-set periods otherwise. | **Product:** an incident plan that notifies the university within 24 hours of discovery, with a template and contacts per organization; log incidents. **Ask lawyer** for the contract clause. |
| 23 | Public-records requests | California Public Records Act (Gov. Code 7920.000+) | **L** | Records the university owns or controls can be requested even if we hold them. FERPA-protected items are exempt by federal law (7927.705); personnel items only if disclosure is an unwarranted invasion of privacy (7927.700). ISA pay-like data (hours) may be disclosable. Our contract and pricing are public records. | **Product:** the org export already lets the university answer requests. DPA: requests sent to us go to the university. Mark trade secrets in proposals. |
| 24 | Accessibility of every screen | ADA Title II web rule (28 CFR 35.200), WCAG 2.1 AA; Section 504; CSU Accessible Technology Initiative (Section 508, VPAT) | **M** | The rule covers content a public entity provides "through contractual, licensing, or other arrangements", so our app is in scope for CSU. DOJ's interim final rule (2026-04-20) moved the date from 2026-04-24 to **2027-04-26** for entities of 50,000+ and 2028-04-26 for smaller ones; WCAG 2.1 AA is unchanged. The Spring 2027 pilot ends after that date. CSU campuses ask for a VPAT (Section 508), an accessibility roadmap and a demo. | Keep WCAG 2.1 AA and automated checks; add manual screen-reader testing (NVDA/JAWS, VoiceOver) before the pilot; produce a VPAT (508 + WCAG 2.1 AA) and a roadmap template before selling. |
| 25 | First-come, first-served claiming; 2-minute survey hold; 60-second check-in code | ADA / Section 504 / FEHA reasonable accommodation for employees; WCAG 2.2.1 Timing Adjustable | **M** | An ISA who uses assistive technology is slower in a race for slots, which can deny equal access to paid work. Timed holds and codes need an accommodation path; the code itself likely falls under WCAG's real-time/security exceptions because a fresh code is always available. | **Product:** add an admin action "assign this slot to an ISA" (with audit entry and reason "accommodation" or "staffing"), so an ISA with an accommodation can get shifts without racing; an organization setting for a longer hold time; the check-in code screen keeps "Mark present" as a non-timed path. |
| 26 | Glass design | WCAG 2.1 AA (1.4.3, 1.4.11) | **L** | Contrast was computed against worst-case backdrops; opaque fallbacks exist; check-in code stays solid. The design README says both "no glass" (Radius and shadow) and defines Glass; this is a doc contradiction, not a legal issue. | Design team: fix the README contradiction. Test text on glass at 200% zoom. |
| 27 | Email notifications (slot alerts, reminders, weekly summary) | CAN-SPAM (15 USC 7701+; 16 CFR 316) | **L** | Messages about the recipient's job and shifts are transactional/relationship messages ("information about employment"), exempt from most CAN-SPAM rules except accurate routing. Any message that promotes our product (upgrades, new features to professors) is commercial and needs opt-out, postal address and ad labelling. | **Product:** keep staffing emails free of promotional content; send any product marketing from a separate stream with unsubscribe. |
| 28 | Unmutable urgent alerts; repeated 72/48/24 h blasts | Employment practice; union | **L** | Lawful, but repeated off-hours alerts to student workers are a likely bargaining or complaint topic. | **Product:** quiet hours setting per organization (urgent alerts delayed until morning except under 24 h). Mention in the labor-relations packet (row 4). |
| 29 | Web push | Browser/OS consent; FERPA content minimisation | **L** | Push needs the user's browser permission, which is consent. Lock-screen text can be read by others. | Push text never includes ratings, scores or hours; only "You have an open slot" style content. |
| 30 | Calendar feed (.ics token URL) | Security / FERPA | **L** | Anyone with the URL sees that ISA's schedule. Rotation exists. | Feed shows course and room only, no ratings or hours; mention rotation in the UI. |
| 31 | Check-in by personal code | Workplace surveillance (Cal. AB 1331 as enacted: bathrooms; AB 1883: emotion/neural inference — verify final text) | **L** | Attendance only, no location, camera, biometrics or continuous monitoring. Proportionate. | Never add geolocation, photos or device fingerprinting without a new review. Disclose in the ISA privacy notice what is recorded. |
| 32 | Minors (ISA under 18) | California child labor law (work permits, hour and night limits) | **L** | CSU has some under-18 students; an under-18 ISA would have lower hour limits and need a work permit. Student exam-takers: we store no data about them, so no minors issue there. | **Product:** add an optional per-person weekly cap override the admin can set without saying why (no birth date stored). **Ask lawyer** whether the DPA should put this on the university. |
| 33 | Apple look, fonts, icons, marks | Apple font and SF Symbols licences; Apple trademark guidelines | **L** | `docs/legal/third-party-ip.md` and the design README follow Apple's rules: system font stack only, no SF files, no SF Symbols on web, no Apple logos, referential word marks only, own name "Glass". | Keep. Add the trademark attribution line when any Apple mark first appears in the UI. |
| 34 | Open-source licences: Geist (SIL OFL 1.1), Lucide (ISC; Feather-derived icons MIT), React (MIT) | Copyright licences | **L** | All permit commercial use. OFL: the font may not be sold by itself and the licence must ship with it. ISC and MIT need the copyright and permission notices in copies. Some inlined Lucide icons (e.g. alert-circle family) come from Feather (MIT). | **Product:** add an "Open-source licences" page and ship `LICENSE` texts with the bundle; add an automated licence scan to CI (no GPL/AGPL in the web bundle without review). |
| 35 | SDSU colours, name and logo | SDSU trademark policy (Aztec Shops approves trademark use); decision P-22 | **L** | No logo is used (good). "SDSU" itself is a trademark; using it in marketing ("used by SDSU") or as the theme name in sales material needs approval. Colours alone are low risk in a theme the university chose. | Use the SDSU name in marketing only with written approval; keep the theme referential and inside SDSU's own tenant. |
| 36 | Product name (not chosen; README uses "Scheduler") | Trademark (Lanham Act) | **L** | "Scheduler" is generic and cannot be protected; a distinctive name needs a clearance search before contracts. | **Ask lawyer** for a clearance search once 2–3 names are shortlisted; register the company before signing. |
| 37 | Security questionnaire / procurement | HECVAT 4 (EDUCAUSE); CSU Data Privacy and Security Rider; CSU Information Security Policy (ICSUAM 8000, 8040.S001) | **M** | HECVAT 4 (Feb 2025) merges Full, Lite and On-Prem and adds privacy and AI sections. The CSU rider asks for a SOC 2 Type 2 report on request, annual risk assessments, audit rights on 14 days' notice, sub-contractor notice and flow-down, and secure destruction on request. | Complete HECVAT 4 (answer the AI section: no AI processing of customer data); budget for SOC 2 Type 2 earlier than "several customers" if CSU requires it at signing. |
| 38 | Contract: DPA, terms, liability for staffing gaps | Contract law; FERPA; CSU rider | **M** | Universities will require FERPA school-official terms, use limits (no sale, ads or AI training), sub-processor list, breach notice, return and deletion, audit, insurance (cyber and general liability), and indemnity. Unfilled exams can cause academic-integrity or cancelled-exam harm; the 99.9% uptime target should not become an unlimited promise. | **Ask lawyer** to draft: DPA; terms with a liability cap and exclusion of consequential damages; SLA with service credits as the only remedy for downtime; clear statement that staffing remains the department's responsibility. |
| 39 | Platform staff access | FERPA; IPA; insider threat | **L** | Support access only with the university's approval, time-limited and audited. Good. | Add to DPA; log support sessions in the org audit log visible to the org admin. |
| 40 | Outside the US | GDPR etc. | **None** | Not offered. | Keep US-only; block sign-up for non-US organizations until reviewed. |
| 41 | AI agents building the product | FERPA; confidentiality | **L** | Agents use generated data only (CLAUDE.md). Real data must never be pasted into an AI session. | Add "never paste real exports into an AI chat" to CLAUDE.md privacy rules (Documentation team). |

## 3. Changes the product must make now

These go to the CTO as spec changes; none is made by this review.

1. **No real data before a signed agreement** naming us a FERPA school official, pilot included
   (row 1). Purge any real SDSU files from company systems and say so in `HANDOFF.md` (row 2).
2. **Feature flags off by default** for Proctor Score, professor survey, ISA survey and survey
   gate; each is turned on per organization only with written labor-relations clearance
   recorded in the decision log (row 4).
3. **Over-cap mode setting** with `block` as the default; new warning copy that never tells a
   student to work less than assigned; ledger says it excludes other jobs and is not a
   timesheet; limit text from organization settings (row 5).
4. **Survey time inside the credited buffer**, stated in the spec (row 6).
5. **Hours export labelled as scheduled credit**, with check-in status, no-shows excluded, and a
   workweek-start setting (row 7).
6. **Proctor Score is a record only**: close the open question "affect claiming" as "no";
   explain the formula on screen; log score inputs and versions (row 8).
7. **Disputes cover every score input**, have a due date (21 days default), a hearing step and an
   ISA statement that stays with the record (rows 9, 11).
8. **Inspection export** for an admin, with rater identity and raw answers (row 10).
9. **Legal hold** that stops the retention job; retention schedule set by the customer (row 12).
10. **No incident-report or seat-number field in v1**; warning text on every free-text field
    (row 13); update the spec's privacy rule.
11. **Delete raw import files and faculty IDs after commit** (row 16).
12. **Self-host Geist**; publish a sub-processor list; email provider with a DPA and tracking off
    (row 18).
13. **Admin "assign slot to ISA"** for accommodations and staffing, audited; longer-hold setting
    (row 25).
14. **24-hour customer breach notice** in the incident plan (row 22).
15. **Per-person weekly cap override** (row 32); **quiet hours** for non-urgent alerts (row 28);
    push text without scores or hours (row 29).
16. **Open-source licences page** and CI licence scan (row 34); transactional email kept free of
    marketing (row 27).

## 4. Questions for the human lawyer

**Founder and company**

1. The founder has a university affiliation with the first customer. Can the
   company sell to SDSU at all under Gov. Code §1090, the Political Reform Act and CSU's
   conflict-of-interest and outside-employment rules? If so, what must he disclose, and from
   which steps must he stay out?
2. Could SDSU or the SDSU Research Foundation claim ownership of the software (scope of
   employment, use of university resources or data)? What should be done now to keep ownership
   clean (IP assignment to the company, personal equipment, written acknowledgement from SDSU)?
3. What entity should be formed before the pilot agreement, and who signs for it?
4. A real SDSU enrollment file appears to have been used to design import checks. What should be
   done and documented?

**FERPA and state privacy**

5. Does a free pilot need the same school-official agreement as a paid contract? Does SDSU's
   annual FERPA notice already cover contractors performing institutional services?
6. May the app hide the rater's identity from the ISA by default, if a full record is produced
   on an inspection request?
7. Are seat numbers in incident reports student PII under FERPA?
8. Which California Information Practices Act duties fall on us as a CSU contractor (Civ. Code
   1798.19), including accounting of disclosures and penalties?
9. Default retention periods to propose, given FERPA, FEHA's 4-year ADS records rule and CSU
   records schedules.

**Employment and labor**

10. Are the Proctor Score, the mandatory ISA survey, the survey gate and the 10 grading + 10
    proctoring split mandatory subjects of bargaining under HEERA and the Unit 11 CBA? What does
    the current CSU–UAW agreement (tentative agreement signed 2026-10-16) say about evaluations,
    workload, assignment of hours and technology?
11. Is a "warn but allow" 20-hour flow ever acceptable for a CSU customer, given the systemwide
    no-overtime rule and F-1 limits? Who bears liability if an ISA exceeds 20 hours after
    confirming they would not?
12. Is the post-exam survey compensable time, and is including it in the 15-minute buffer
    enough?
13. Is our credit-based hours export safe to use as an input to pay, or must it never be?
14. Are we an "agent" of the employer under the FEHA ADS regulations? Does SB 947 apply to CSU
    as a public employer?
15. Do under-18 ISAs exist at our customers, and should the DPA assign child-labor compliance to
    the university?

**Accessibility, contracts, IP**

16. With the ADA Title II date now 2027-04-26 for CSU, what accessibility warranty and remedy
    should the contract contain?
17. Draft the DPA and terms: liability cap, consequential-damage exclusion, SLA credits as sole
    remedy, staffing remaining the department's responsibility, insurance levels, indemnity,
    audit rights within the CSU rider.
18. Trademark clearance once a product name is shortlisted; is any approval needed to use "SDSU"
    in case studies?
19. Breach-notice clause: what period do we commit to, and do any of our data types fall under
    Civ. Code 1798.82 or other states' laws for future non-California customers?

## 5. Sources (checked 2026-12-15)

FERPA
- 34 CFR 99.3 (education records; student-employee exception): https://www.ecfr.gov/current/title-34/subtitle-A/part-99/subpart-A/section-99.3
- 34 CFR 99.31 (school-official exception): https://www.ecfr.gov/current/title-34/subtitle-A/part-99/subpart-D/section-99.31
- US Dept. of Education, "Who is a school official under FERPA?": https://studentprivacy.ed.gov/faq/who-school-official-under-ferpa

California privacy, public records, breach
- CPPA FAQ (CCPA scope, thresholds, government agencies, employee data): https://cppa.ca.gov/faq
- CPPA ADMT, risk-assessment and audit regulations summary (Skadden): https://www.skadden.com/insights/publications/2025/10/california-finalizes-cppa-regulations
- SOPIPA, Bus. & Prof. Code 22584 (K-12 scope): https://california.public.law/codes/ca_bus_and_prof_code_section_22584
- Information Practices Act, Civ. Code 1798.19: https://california.public.law/codes/civil_code_section_1798.19
- SB 446 breach-notice changes (Data Protection Report): https://www.dataprotectionreport.com/2025/11/california-tightens-data-breach-notification-timelines-imposes-30-day-notice-requirement/
- Civil Code 1798.82: https://california.public.law/codes/civil_code_section_1798.82
- California Public Records Act primer (First Amendment Coalition): https://firstamendmentcoalition.org/cpra-primer

CSU policies and procurement
- CSU Data Privacy and Security Rider (Sacramento State copy, 2025-10-01): https://www.csus.edu/administration-business-affairs/internal/procurement-contracts/_internal/_documents/data-privacy-and-security-rider-10-01-2025.pdf
- CSU Third-Party Security standard 8040.S001 (CSUN copy): https://www.csun.edu/sites/default/files/8040.S001-third-party-security_0.pdf
- CSU data classification (CSULB): https://www.csulb.edu/information-technology/information-security/records-management/information-classification-standard
- CSUSM VPAT vendor requirements (ATI): https://csusm.edu/iits/services/accessibility/services/procurement/vpat.html
- EDUCAUSE, HECVAT 4: https://er.educause.edu/articles/2025/2/hecvat-4-better-than-ever and https://educause.edu/HECVAT

Employment and labor
- SDSU HR, Student Employees (20 h combined; ISA represented classification): https://hr.sdsu.edu/pay-and-information/student-employees
- UAW Local 4123, About the Union (Unit 11 titles): https://www.uaw4123.org/about-the-union
- CSU Unit 11 (UAW) agreements page and 2026-10-16 tentative agreement (not readable at review time): https://calstate.edu/csu-system/faculty-staff/labor-and-employee-relations/Pages/unit11-uaw.aspx ; https://www.calstate.edu/csu-system/faculty-staff/labor-and-employee-relations/Documents/unit11-uaw/UAWCSU-10162026-Signed-TA.pdf
- PERB unilateral-change test, UC Santa Cruz case (LCW): https://www.lcwlegal.com/news/perb-finds-university-violated-heera-by-unilaterally-changing-concurrent-appointment-policy-and-modifying-bargaining-unit/
- Ed. Code 89546 (CSU personnel records): https://california.public.law/codes/education_code_section_89546
- ICE SEVP, F-1 on-campus employment: https://ice.gov/sevis/employment
- US DOL Fact Sheet #22, hours worked: https://www.dol.gov/agencies/whd/fact-sheets/22-flsa-hours-worked
- FEHA automated-decision-system regulations (DLA Piper): https://www.dlapiper.com/en/insights/publications/2025/10/california-ai-employment-regulations-take-effect ; Civil Rights Council: https://calcivilrights.ca.gov/2025/06/30/civil-rights-council-secures-approval-for-regulations-to-protect-against-employment-discrimination-related-to-artificial-intelligence/
- SB 947 (LCW summary): https://www.lcwlegal.com/news/sb-947-establishes-workplace-protections-for-the-use-of-automated-decision-systems/ ; bill text: https://legiscan.com/CA/text/SB947
- 2026 California workplace AI and surveillance bills (KQED): https://www.kqed.org/news/12102337/newsom-signs-slate-of-ai-workplace-laws-barring-robo-bosses-and-surveillance

Conflict of interest and IP ownership
- FPPC, Section 1090 quick guide: https://www.fppc.ca.gov/content/dam/fppc/NS-Documents/LegalDiv/section-1090/Section%201090%20-%20Quick%20Guide%20-%20Jan%202024.pdf
- CSU Conflict of Interest Handbook: https://www.calstate.edu/csu-system/administration/general-counsel/Documents/ConflictofInterestHandbook.pdf
- SDSU Research Foundation, IP assignment explanation: https://research.sdsu.edu/innovation/tto/docs/ip-assignment-explanation.pdf

Accessibility
- DOJ interim final rule extending Title II web compliance dates (Federal Register, 2026-04-20): https://www.federalregister.gov/documents/2026/04/20/2026-07663/extension-of-compliance-dates-for-nondiscrimination-on-the-basis-of-disability-accessibility-of-web
- ADA.gov Title II web rule: https://www.ada.gov/title-ii-web-rule/

Communications
- FTC CAN-SPAM compliance guide: https://www.ftc.gov/business-guidance/resources/can-spam-act-compliance-guide-business

Intellectual property
- Geist font (SIL OFL 1.1): https://github.com/vercel/geist-font
- Lucide licence (ISC; Feather icons MIT): https://github.com/lucide-icons/lucide/blob/main/LICENSE
- SDSU logo and trademark policy: https://brand.sdsu.edu/identity/logos/policy
- Google Fonts privacy FAQ: https://developers.google.com/fonts/faq/privacy
- Apple sources as listed in `docs/legal/third-party-ip.md`.

## Re-review 2026-12-15: P-25, P-26

Scope: decisions P-25 and P-26 (`docs/decisions/README.md`), the "Hours ledger and the 20-hour
rule" section of `docs/product/plan-and-spec.md`, and flow 4 step 3 plus flow 10 of
`docs/architecture/system-design-pack.md`. Not legal advice; same sources as section 5.

### P-25 Over-20-hour claims need coordinator approval → row 5: **High → Medium**

**What it fixes.** The ISA can no longer cross 20 h with their own checkbox. A named
coordinator decides, the decision is logged, unanswered requests are declined automatically,
proctoring alone stays a hard block, and the new copy no longer tells the student to work less
than assigned. The ISA is no longer the one carrying the employer's duty, and the record now
shows a human check, not just knowledge of a possible breach. On that basis the High risk is
closed.

**Residual risk (why it stays Medium).**

1. **Approval is based on planned hours, not actual ones.** The request is made days before the
   exam, so the "actual timesheet" for that week mostly does not exist yet. What the coordinator
   is really approving is a promise that the ISA will grade less. CSU's limit is on hours
   *worked*. If the ISA still does all 14 h of grading, they work 22 h. That breaks CSU policy
   (no overtime is authorized) and, for an F-1 student, an immigration condition. Either way the
   hours must be paid.
2. **Grading load is uneven.** Grading peaks right after exams, which are exactly the weeks with
   proctoring. "No grading this week" will often be wrong in exam weeks, and the risky case is
   an ISA doing unpaid grading off the clock to keep up.
3. **Other campus jobs are invisible.** Both the CSU limit and the F-1 limit cover *all*
   on-campus appointments. The platform adds up hours across its own departments (T-09), but it
   cannot see a library or dining job. The coordinator may not see them either.
4. **Approver authority.** The "department coordinator" (unit_admin) may not be the person HR
   says can authorize an ISA's hours (the appointment's supervisor of record).
5. **The reason text is a FERPA record and may hold sensitive data**, for example "I'm sick this
   week" (health) or anything about visa status.
6. **Still a working-conditions change.** A new approval step for hours is likely within scope
   of bargaining. It joins the labor-relations packet in row 4.
7. **Stale text elsewhere in the design pack.** Flow 4 step 4 still says "the confirmation if
   any", and flow 6 still says "an hour confirmation is needed". They should say "an over-20
   request". Please send this to the CTO; this review does not edit those files.

**Changes that would bring it to Low (product, for the CTO):**

- **Approval lowers the allocation.** Approving must record a lower grading allocation for that
  ISA and that week (`setAllocation` scoped to the `weekKey`), so allocated plus proctoring is
  at most 20. The ledger and the Monday email then show the lowered figure. There should be no
  approval that leaves the ledger over 20.
- **Coordinator confirmation text** (required checkbox, saved with the decision): "I confirm
  this ISA's grading for the week of {date} is reduced to {n} hours, so their total work this
  week, including any other campus job, will not exceed 20 hours." Decline stays one tap.
- **ISA copy after approval:** "Approved. Your grading this week is now {n} hours. Do not
  grade more than {n} hours this week. If you do, tell your coordinator so your hours are
  recorded and paid." This keeps grading done off the clock visible and paid instead of hidden.
- **ISA request screen:** offer preset reasons ("No grading assigned this week", "Grading
  moved to another week", "Other") with an optional short note. Under the note: "Do not include
  health, immigration or other personal details." Run the same free-text checks as P-26.
- **Ask about other jobs without asking about status:** add one line to the request, for
  everyone: "Do you have another campus job this week?" with Yes / No. If the answer is yes, the
  coordinator sees "Has another campus job, check total hours." Do not store any reason for
  the answer, and never ask about visa status.
- **Who can approve:** an organization setting for which role may decide over-20 requests,
  default unit_admin, so a university can limit it to supervisors HR names.
- **After the week:** the coordinator's over-20 list gets a "check actual hours" item after the
  week ends for each approved request. The record should show whether the real timesheet
  stayed at or under 20.
- **Retention:** requests, reasons and decisions follow the row 12 legal hold and retention
  rules.

**Ask the lawyer and CSU HR:** (a) Is approval based on a lowered allocation enough under CSU
policy, or must it wait for actual hours? (b) Which role may authorize hours? (c) Does the
approval step need notice to UAW 4123 (row 4)?

### P-26 No incident field; free-text warning and checks → row 13: **Medium → Low**

**What it fixes.** Removing the incident-report field removes the seat-number problem (row 13),
which was the main source of student PII. Integrity cases go to the university's own process.
The warning and checks before saving cover what is left.

**Residual risk.** Pattern checks can't catch everything (for example "the student in the red
hoodie by the window"), so some student information may still be typed in. That is acceptable
with these controls:

- Apply the warning and checks to **every** free-text field: survey comments, notes on the exam
  card, dispute notes, decision notes, over-20 reasons and admin notes.
- Checks: 9-digit student-ID patterns (the RedID format and similar formats for each
  organization), words like "seat" or "row" next to a number, and grade patterns. On a match,
  show the warning and ask the user to edit. Never send or log the rejected text (no
  analytics, no error reporting, no audit `before` values that contain it).
- Give the unit admin a way to redact a saved comment, with an audit entry that records that a
  redaction happened but not the text.
- Update the spec's privacy rule to match P-26 (the Documentation team).

**New risk levels:** row 5 is Medium, and drops to Low once the changes above are made and the
lawyer and HR answer questions (a)–(c). Row 13 is Low. Neither one blocks under T-14 now. Row 4
(labor relations) is still High and still controls the survey and score features.
