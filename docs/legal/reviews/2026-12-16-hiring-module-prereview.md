# Legal and compliance pre-review — ISA / TA grading hiring module — 2026-12-16

Reviewer: Legal and compliance team (Claude Opus, fresh session). **This is not legal advice.**
It spots issues and prepares questions for a human lawyer, who makes the final call (decision
T-14). Law and guidance were checked on the web on 2026-12-16; sources are in section 7.
Items marked "verify" were not fully confirmed from a primary source.

## 1. Scope

A **pre-review before any spec is written**, of the CEO's proposed new use-case pack:

1. A department or professor posts the hours an ISA (or TA) is needed for grading: per
   semester, per week, per day or per exam.
2. ISAs apply with a resume and an application form.
3. The department runs a complete hiring cycle on the platform.
4. Privacy, agreements and data collection are to be handled with Legal.

Read: `CLAUDE.md`, `HANDOFF.md`, `docs/decisions/README.md` (P-01–P-34, T-01–T-33),
`docs/legal/reviews/2026-12-15-baseline-review.md` ("B-n" = its row n) and the other reviews in
`docs/legal/reviews/`. No code exists for this module. This review builds on the baseline and
does not repeat it.

### Facts given to Legal, checked

| Fact as given | Result | Notes |
| --- | --- | --- |
| CSU ISAs, TAs and GAs are UAW 4123 Unit 11 employees | **Confirmed** | B-4; UAW 4123 Unit 11 contract. Graders are usually ISAs; TAs teach. |
| Article 2 prescribes what a posting must contain, incl. hiring criteria, hours, deadlines | **Confirmed, and more** | Art. 2 "Appointments, Posting and Notification" (2023–2026 CBA as published by UAW 4123). 2.3 requires: non-discrimination statement, duties, minimum qualifications, a statement that exceptions may be granted at the University's discretion, application/contact procedure, hiring criteria, percentage or hours when known, deadlines and notification procedures. Also: 2.1 posting on a **central campus website**; 2.2 yearly summary of positions filled by 1 April; 2.4 criteria may not be made more restrictive within a hiring period; 2.5 emergency appointments; 2.6 ISA appointments for a range of hours over a term; 2.7–2.10 written notice and the employee's acceptance (14 days) before anyone is appointed; 2.14 academic eligibility; 2.15 no limits on applying by unit load or prior terms. **Verify** against the 2026-10-16 tentative agreement, which could not be read (calstate.edu blocked here). |
| Some campuses require departments to keep application materials 3 years | **Confirmed, but likely too short** | CSUMB: "kept on file in the hiring department for three years". CSU Personnel/Payroll schedule (CSULB copy): recruitment records 3 years (series 1.24.1). But **Gov. Code §12946 requires 4 years** for "any and all applications, personnel … records and files", and the FEHA ADS rules (eff. 2025-10-01) apply 4 years to ADS data. See row 12. |
| HR does onboarding (I-9, background checks, loyalty oath, UAW orientation); no work before HR clears | **Confirmed in substance** | CSUSM: all documents must be completed before the student may begin working; CSUMB: "Students may not work prior to receiving the email approval"; CSUSB/Humboldt: background check only for some positions, and must clear first; CSUMB HR gives UAW 4123 enrollment information. SDSU HR: foreign student employees cannot start before Sprintax registration. Oath: required of public employees by Cal. Const. art. XX §3 (verify SDSU's step). EEOC: I-9 may not be done **before** an offer is accepted. |
| SDSU students apply mainly through Handshake; some roles through PageUp | **Confirmed** | SDSU Career Services: on-campus part-time jobs are posted on Handshake. careers.sdsu.edu runs on PageUp and lists Teaching Associate and Test Proctor postings. |
| Hiring criteria at some campuses include a minimum GPA | **Confirmed for SDSU graduate students** | SDSU Graduate Studies Unit 11 checklist: "not on academic probation (cumulative GPA is ≥ 3.00)", enrolled in ≥ 1 course, good progress verified by the graduate advisor, total workload ≤ 20 h/week. Hiring units verify eligibility in my.SDSU. Art. 2.14: employees must remain academically eligible. |
| Platform rules: no grades or student IDs, no visa/immigration status, ISA hours/ratings/scores are FERPA records | **Confirmed** (CLAUDE.md) | Applies to this module unchanged; see rows 6–8. |

## 2. Summary verdict

**The module as described (resumes, applications and a full hiring cycle on the platform) is not
cleared.** It would put the platform in the place of systems and steps the union contract, HR and
state law assign to the university, and it would bring in data our own rules forbid (grades on
resumes, GPA filters). A **narrower release 1 is lawful and useful**: hour requests, a
contract-complete posting builder, and appointment tracking, with Handshake / PageUp as the
application channel and HR (CHRS, onboarding) as the system of record.

High risks (block the features they touch under T-14):

- **H1 Applicant data before an agreement.** Applications from students for student-only jobs
  are FERPA education records and CSU records under the IPA. No collection without a DPA
  addendum (extends B-1).
- **H2 Replacing or changing the contract hiring process.** Art. 2 requires a central campus
  posting site, fixed posting contents, locked criteria and written notice plus acceptance before
  appointment. Moving applications onto our platform, or changing how selection is done, is
  likely a matter for notice and bargaining with UAW 4123 (extends B-4).
- **H3 Grades in the hiring flow.** A minimum-GPA criterion, a GPA field, or stored resumes
  (which usually show GPA) break the no-grades rule and add FERPA grade data.
- **H4 Automated screening or ranking.** Any filtering, scoring or ranking of applicants, or
  feeding the Proctor Score into rehiring, is an automated-decision system under the FEHA rules;
  we would likely be the employer's "agent".
- **H5 Founder conflict, wider now.** The founder is an SDSU lecturer who could himself post
  hours and pick ISAs on a platform he owns, while SDSU would buy the module (extends B-3).

## 3. Assessment

### (a) Platform versus HR systems and Article 2: **sit alongside; HR stays the system of record**

- **Posting:** Art. 2.1 requires the university to post open positions on a central campus
  website (Handshake at SDSU, as at CSUSM where Handshake posting for ≥ 2 weeks is the rule).
  Our platform can **draft** the posting and **mirror** it, never be the only place it appears.
- **Contents:** our posting builder can make Art. 2.3 fields mandatory, plus the pay scale
  (row b) and the HR contingency text (row d). The university still decides the criteria (2.4).
- **Criteria lock:** once a posting opens, the platform must refuse any change that makes
  criteria more restrictive until the hiring period ends (2.4). Loosening is allowed and audited.
- **Who may apply:** no filter on unit load or prior terms of employment (2.15).
- **Appointment:** under 2.10 no one is appointed without official written notice and the
  employee's acceptance. Our platform must never say "hired" or "offer". It may record
  "recommended to HR" and later "appointed (from HR)". The notice of appointment (2.7–2.8:
  title, hours, dates, salary, benefits) is the university's document from CHRS.
- **Per-exam, per-day, per-week hours:** the contract appoints ISAs for a range of hours over a
  term (2.6), with emergency appointments only when work starts within a week (2.5). Hiring a
  person per exam is not how appointments work. Hours needed per exam, day or week are
  **demand**, which the department rolls up into term appointments, then allocates inside the
  appointment. That is what the proctoring pack and Hours ledger already do (P-05, T-29–T-33).
- **Onboarding:** I-9, oath, background check (only some positions), tax forms and union
  orientation stay with HR. The platform holds no onboarding documents. An ISA enters the
  scheduling side only through the roster import after HR clears them (P-04).
- **Yearly summary:** the platform can help the university produce the Art. 2.2 summary of
  positions filled (counts and titles, no names).

**Recommendation:** release 1 handles hour requests, the posting draft and appointment tracking.
Handshake / PageUp take applications; CHRS and HR hold the hiring record. A native application
intake is release 2 at the earliest, after H1, H2 and H3 are closed.

### (b) Anti-discrimination, fair chance, ADA, pay transparency, automated screening

| Law | What it means for the module |
| --- | --- |
| Title VII; FEHA (Gov. Code 12940); Art. 16 of the CBA | No form field, filter or report on any protected trait. No photos. Posting carries the university's non-discrimination statement (also Art. 2.3). Criteria must be job-related; a GPA threshold is an academic eligibility rule the university sets, not ours. |
| FEHA pre-employment inquiries | The rules bar inquiries that directly or indirectly identify a protected basis. No age, birth date, graduation year, citizenship, national origin, gender, marital or family questions. |
| ADA (42 USC 12112(d)(2)); FEHA | No questions about disability before an offer; asking about ability to do job functions is allowed. Every posting and form names an accommodation contact. The form meets WCAG 2.1 AA (B-24). Deadlines must allow an accommodation route. |
| CA Fair Chance Act (Gov. Code 12952) and its regulations | No conviction-history question before a conditional offer; postings may not say people with records will not be considered; criminal history is HR's step after an offer. Also no arrest (Lab. Code 432.7) or past cannabis-use (Gov. Code 12954) questions. The 2023 regulations extend "employer" to agents that evaluate criminal history: never do that. |
| Pay transparency (Lab. Code 432.3, SB 1162) | Applies to state and local government employers (432.3(g)). An employer of 15+ must put the pay scale in every posting, and a **third party** that posts must include it (432.3(c)(5)). The posting builder must refuse to publish without an hourly range from the university's salary schedule. No salary-history field (432.3(a)–(b)). |
| FEHA ADS regulations (Civil Rights Council, eff. 2025-10-01) | An ADS is a computational process that makes or facilitates decisions on an employment benefit; screening resumes for terms or patterns is a listed example. Discriminatory ADS use is unlawful; ADS data must be kept 4 years; anti-bias testing is relevant to defences; vendors acting for the employer can be liable. **Rule for this module: no automated filtering, scoring, ranking, keyword matching or AI summarising of applicants.** Sorting by date received or name is fine. Showing reviewers every applicant equally is fine. |
| CCPA ADMT rules (from 2026-01-01; existing uses by 2027-01-01) | Hiring and allocation of work are "significant decisions"; pre-use notice, opt-out and access rights. Applies to CCPA businesses; neither CSU nor (yet) we are one (B-19). Another reason to keep R1 free of ADMT. |
| Proctor Score in rehiring | Using scores or ratings to select ISAs would make the score an ADS for hiring and is a bargaining issue (B-4, B-8, P-30). **Hiring reviewers never see Proctor Scores, ratings or reliability data.** |

### (c) Applicant data privacy

- **FERPA.** An education record is any record directly related to a student and kept by the
  institution or a party acting for it (34 CFR 99.3). Records of a student employed **because**
  they are a student stay education records ((b)(3)(ii)). ISA, TA and GA jobs need student
  status (SDSU checklist; Art. 2.14). So **applications, reviewer notes and decisions are
  education records**. We may hold them only as a school official under a DPA (B-1). Reviewers
  need a legitimate interest: only the posting's reviewers see its applications; other
  departments never do.
- **CA Information Practices Act (CSU is a state agency).** Every form that collects personal
  information needs the Civ. Code 1798.17 notice: agency and division, the responsible official
  with address and phone, legal authority, which items are mandatory or voluntary, effects of
  not answering, main purpose, foreseeable disclosures, and the right of access. When CSU
  contracts out record-keeping, the IPA applies to the contractor (1798.19; B-21). The notice
  text is the university's; we display it.
- **CCPA / CPRA.** The employee/applicant exemption ended in 2023, but we are below the business
  thresholds and CSU is not a business (B-19). Write the notice as if covered: no sale or
  sharing, no ads, no AI training on applicant data.
- **Resumes.** Resumes are free text and files: they carry GPA, addresses, photos, ages,
  visa notes and references. They cannot be filtered reliably (B-13 residual). **Do not store
  resumes in R1.** If release 2 accepts them: PDF only, size cap, malware scan, no parsing, no
  preview text in logs, access logged (R-PRV-024), and a visible line "Remove your GPA, student
  ID, photo, date of birth and immigration details before uploading".
- **Minimum GPA vs the no-grades rule.** Do not store GPA, do not ask for it, and do not filter
  by it. The posting states the requirement in words ("Graduate students must be in good
  academic standing (cumulative GPA ≥ 3.00) as verified by the department"). The applicant
  answers one yes/no: "I meet the eligibility requirements in this posting." The department
  checks eligibility in its own system (my.SDSU) and records only "eligibility verified by
  department: yes / no" with who and when. A "no" never stores the reason.

### (d) Work eligibility and immigration

Keep the rule: **never ask, never store.** Before an offer, the EEOC says employers should not
ask whether an applicant is a US citizen; I-9 and E-Verify may not start before an offer is
accepted. Asking about sponsorship or visa type adds national-origin and citizenship-status risk
(8 USC 1324b) and conflicts with our CLAUDE.md rule. F-1 students may work on campus within the
20-hour limit, which our Hours ledger already enforces without knowing status (B-17).

- Every posting carries fixed text: "Employment depends on completing university onboarding,
  including verification of identity and employment authorization (Form I-9) after you accept
  an offer."
- No fields for citizenship, visa, I-20, SSN, ITIN, "international student" or "exchange
  student". SDSU's rule that exchange students may be ISAs but not TAs or GAs is checked by the
  department in my.SDSU, not by us.
- Free-text checks (P-26) add words like "visa", "F-1", "I-20", "OPT", "CPT", "green card",
  "citizen" to the warning list, warn the writer and never log the rejected text.

### (e) Retention, deletion, disclosure

- **Retention floor:** postings, criteria, applications, reviewer notes and decisions **at least
  4 years** from creation or the employment action (Gov. Code 12946), longer if the university's
  schedule says so, set per org (T-23). The 3-year campus rule is likely outdated for CSU as an
  employer: **ask the lawyer**. If any ADS is ever added, its data too (FEHA ADS rules).
- **Holds:** a complaint (12946(b)), grievance, FERPA inspection request (99.10(e)) or lawsuit
  stops the purge (legal hold, T-23).
- **Hired applicants:** the university's personnel file (CBA Art. 17) holds the official copy;
  our copy follows the schedule, then is purged with a destruction record.
- **Withdrawal:** an applicant may withdraw; the record is marked withdrawn and kept to the
  floor, not deleted. The privacy notice must say so. Deletion requests are passed to the
  university.
- **Applicant access:** FERPA inspection (99.10) and IPA access (1798.34) go through the
  university, using an inspection export (as B-10). Labor Code 432: an applicant who signs an
  instrument gets a copy on request.
- **Disclosure:** no external disclosures through the platform (T-24 (5)). Public-records
  requests, subpoenas and police requests go to the university (B-23; T2-004 open item).
  References are not collected in R1 (third-party personal data, and FERPA if a professor
  writes about a student).

### (f) Agreements, notice and consent

1. **DPA addendum (hiring)** to the university data agreement, before any applicant data:
   new data categories; purposes (hour requests, postings, recruiting for Unit 11 jobs); the
   university is the employer and decides every hire; Article 2, onboarding, I-9, background
   checks and notices of appointment stay with the university; no automated decisions; no AI
   training; reviewer roles and legitimate interest; retention floor and holds; sub-processors;
   breach notice (24 h, B-22); export and deletion at the end; IPA flow-down (1798.19);
   a clause that requests and subpoenas go to the university; indemnity and the FEHA "agent"
   question handled by the lawyer.
2. **Applicant privacy notice**, shown on every form before submission: the university's IPA
   1798.17 notice (all eight items) plus our short platform notice (who we are, sub-processors,
   no sale, no ads, no AI training, retention, how to ask for access).
3. **Consent:** do not rely on consent for required data (the employer has a statutory purpose,
   and consent is not free in a job application). Use separate, unticked, optional consent only
   for extras: "Notify me of future grading postings in this department" and, if ever built,
   "Keep my application for other postings this term". Each is withdrawable.
4. **Handshake / PageUp:** if we ever integrate, their terms and the university's agreement
   with them govern; review before building.
5. **Professor / reviewer terms:** a confidentiality acknowledgement at first use (FERPA,
   no sharing, no notes about protected traits).

### (g) Union consultation and the founder conflict

- **Union.** Hiring is a contract subject (Art. 2). Under HEERA, PERB treats unilateral changes
  to matters within scope as unlawful (B-4). A platform that only drafts postings and records
  requests changes nothing for employees. A platform that **becomes the way to apply**, adds a
  required form, adds criteria, or ranks applicants likely needs notice and an opportunity to
  bargain. Put the module, like P-30, behind a per-org flag; turn on any applicant-facing part
  only after the university's labor relations office confirms in writing. Never contact the
  union directly as a vendor; the university does. Copy must stay neutral about union membership
  (Gov. Code 3550).
- **Founder (Gov. Code §1090, Political Reform Act, CSU conflict rules).** The baseline High
  (B-3) is still open and this module widens it: the founder is an SDSU lecturer and would be a
  natural user (posting hours and picking ISAs for his own sections) of a module his company
  would sell to SDSU. Under §1090, "making" a contract includes planning and preliminary talks,
  and a violating contract is void. Writing a spec shaped by SDSU's internal hiring process,
  while employed there, is the kind of participation the lawyer must look at. Until advised:
  (1) the founder takes no part in SDSU's decision to buy or pilot this module; (2) the founder
  does not use the module for his own hiring at SDSU; (3) the founder has no production access
  to any SDSU tenant's applicant data (platform-owner access only under R-SEC-040 support grants,
  approved by the university); (4) no SDSU-internal documents that are not public go into the
  repo or an AI session.

## 4. Feature review table

Risk: **H** High (blocks the feature), **M** Medium (fix before real data or first contract),
**L** Low, **None**.

| # | Feature | Law / area | Risk | Required change |
| --- | --- | --- | --- | --- |
| 1 | Hour requests (per term, week, day, exam) by professor; department approval | Art. 2.5, 2.6; P-05 | **L** | Requests are demand, not hires; roll up into term appointments; no student data. Use engine words (unit, worker, host). |
| 2 | Posting builder | Art. 2.1–2.4; Lab. Code 432.3(c)(3),(c)(5); Fair Chance regs; ADA | **M** | Required fields per 2.3, pay scale, non-discrimination, accommodation contact, I-9 contingency text; forbid criminal-history exclusions; lock criteria against tightening after open (2.4). Department publishes on Handshake; our copy links to it. |
| 3 | Platform as the place to apply (forms, resumes) | FERPA 99.3, 99.31; IPA 1798.17, 1798.19; HEERA; Art. 2.1 | **H** | Not in R1. Needs DPA addendum, IPA notice, labor-relations clearance, and decisions on rows 6–8. |
| 4 | Selection / ranking / filtering | FEHA ADS regs; CCPA ADMT | **H** | No automated ranking, scoring, keyword matching or AI summaries, ever, without a new review. |
| 5 | Proctor Score, ratings or reliability shown to hiring reviewers | FERPA least access; B-4, B-8; P-30 | **H** | Never. Add a rule. |
| 6 | GPA criterion | CLAUDE.md no-grades; FERPA | **H** | No GPA field or filter; posting text plus applicant yes/no; department verifies elsewhere and records only yes/no, who, when. |
| 7 | Resume storage | FERPA; FEHA inquiries; CLAUDE.md | **H** in R1 / **M** later | Not in R1. Later: PDF only, no parsing, warning line, logged access, retention floor. |
| 8 | Work eligibility | 8 USC 1324b; EEOC; CLAUDE.md | **M** | Never ask; fixed posting text; free-text checks extended. |
| 9 | Disability, age, protected traits | ADA 12112(d); FEHA | **M** | No such fields; accommodation contact; WCAG 2.1 AA form. |
| 10 | Criminal history, salary history, cannabis | Gov. Code 12952, 12954; Lab. Code 432.3, 432.7 | **M** | No fields; posting check blocks "no convictions" wording. |
| 11 | "Offer" / "hired" messages | Art. 2.7–2.10; HR clearance | **M** | Platform says "recommended to HR" and "appointed (from HR)"; never "hired"; no work assignment before roster import shows HR clearance. |
| 12 | Retention and deletion | Gov. Code 12946; CSU schedule; FEHA ADS; FERPA 99.10(e) | **M** | 4-year floor, org-set longer schedule, holds, withdrawal keeps record, destruction record. Lawyer to confirm 3 vs 4 years. |
| 13 | Applicant access, inspection, public records, subpoenas | FERPA 99.10; IPA 1798.34; CPRA; Lab. Code 432 | **M** | Inspection export; requests routed to the university; DPA clause. |
| 14 | Reviewer access | FERPA legitimate interest; IPA | **M** | Only reviewers named on the posting; reads audited (R-PRV-024); other units and other ISAs never see applicants. |
| 15 | Applicant notifications | CAN-SPAM transactional; B-27 | **L** | Status emails only; future-posting alerts by opt-in. |
| 16 | Founder use and access | Gov. Code 1090; PRA; CSU COI | **H** | See (g); lawyer before any SDSU talks about this module. |
| 17 | Union | HEERA; Art. 2; Gov. Code 3550 | **H** for applicant-facing parts | Per-org flag off by default; written labor-relations clearance before applicant features. |
| 18 | Yearly Art. 2.2 summary | Art. 2.2 | **L** | Optional report of positions filled, counts only. |

## 5. Recommended release 1 scope (minimal and lawful)

1. **Hour requests:** a professor requests grading hours for a course, per term, week, day or
   exam; the department approves, edits or declines; the department sees totals per course and
   term. No student data.
2. **Posting builder:** turns approved demand into a posting with every Art. 2.3 field, the pay
   scale, non-discrimination and accommodation text, the I-9 contingency line and the
   eligibility wording (GPA in words only). Criteria lock against tightening once the department
   marks it open. The department copies it to Handshake (or PageUp); the platform stores the
   link and dates.
3. **Appointment tracking:** after HR appoints and clears someone, the existing roster import
   (P-04) adds the ISA and the department enters allocated grading hours (P-05); the Hours
   ledger then applies the 20-hour rules.
4. **Not in R1:** application forms, resumes, cover letters, references, reviewer scoring,
   interview scheduling for applicants, offers, onboarding documents, any eligibility or GPA
   data, any use of Proctor Scores in hiring, any automated screening.
5. **Before R1 ships with real data:** DPA addendum signed (even though R1 holds little applicant
   data, it holds professor and staff data and posting records); legal reviews of each task.

Release 2 candidate (separate review): a structured application form (no resume, no GPA, yes/no
eligibility, IPA notice), reviewer list and decisions, "recommended to HR" hand-off, interview
scheduling with the Calendar engine. Needs H1, H2, H5 closed and labor-relations clearance.

## 6. Questions

**For the CEO**

1. Do you accept the R1 scope in section 5 (requests, postings, appointment tracking; no
   applications on the platform yet)?
2. Will you stay out of SDSU's decision on this module, and not use it for your own ISA hiring
   at SDSU, until the lawyer advises?
3. Who at SDSU owns ISA and TA hiring for the pilot departments (department chair, Faculty
   Advancement, Graduate Studies, HR)? Can you get their written hiring procedure (public copy)?
4. Is the module for ISA graders only, or also TAs (who teach) and GAs?
5. Confirm: Proctor Scores and ratings never reach hiring or rehiring decisions.

**For the lawyer**

1. Are applications for ISA/TA jobs FERPA education records, and is a DPA addendum naming us a
   school official enough to hold them?
2. Retention: does Gov. Code 12946's 4-year minimum apply to CSU and override campus 3-year
   schedules? What applies to us as the holder?
3. Is a vendor that drafts and mirrors postings a "third party" under Lab. Code 432.3(c)(5), and
   are we an "agent" under the FEHA ADS rules even with no automated ranking?
4. Does moving hour requests, postings, or (later) applications onto the platform need notice to
   UAW 4123 or bargaining? Does the 2026-10-16 tentative agreement change Article 2?
5. §1090, the Political Reform Act and CSU conflict rules: does this module add exposure given
   the founder could hire ISAs at SDSU? What recusal or walls are needed?
6. Which IPA 1798.17 notice items does the university supply, and who is the "responsible
   official"? Do any IPA duties fall on us directly (1798.19)?
7. Is the "I meet the eligibility requirements" attestation plus department verification an
   acceptable way to apply a GPA rule without the platform holding grades?
8. If release 2 accepts resumes, what controls are enough given they often contain GPA, age and
   immigration details?

## 7. Sources (checked 2026-12-16)

Union contract and CSU hiring practice
- UAW 4123, Unit 11 contract (Article 2, 16, 17, 23, 26): https://www.uaw4123.org/unit-11-contract
- CSU Unit 11 Article 2 PDF and 2026-10-16 tentative agreement (not readable here; verify): https://www.calstate.edu/csu-system/faculty-staff/labor-and-employee-relations/Documents/unit11-uaw/article2.pdf ; https://www.calstate.edu/csu-system/faculty-staff/labor-and-employee-relations/Documents/unit11-uaw/UAWCSU-10162026-Signed-TA.pdf
- CSUSM Unit 11 FAQ: https://csusm.edu/fa/uawunit11/faqs.html
- CSUSM Unit 11 hiring procedures (Handshake ≥ 2 weeks; no work before documents): https://www.csusm.edu/fa/uawunit11/unit11worddocs/unit11_hiring_procedures05.2020.pdf
- CSUCI guidelines for hiring academic student employees: https://www.csuci.edu/academics/facultyaffairs/documents/students/guidelines-for-hiring-academic-student-employees-2-2021.pdf
- CSUMB Student Employment Guidelines (3-year retention; no work before approval; UAW enrollment information): https://csumb.edu/media/csumb/section-editors/human-resources/Student-Employment-Guidelines-January-2024.pdf
- CSUSB Unit 11 background checks: https://www.csusb.edu/sites/default/files/Unit%2011%2010-28-21_0.pdf
- Humboldt steps for hiring Unit 11: https://www.humboldt.edu/sites/default/files/academic-personnel-services/2025-05/steps-hiring-unit-11-employees.pdf
- CSU Personnel/Payroll records retention schedule (CSULB copy): https://www.csulb.edu/information-technology/information-security/personnel-payroll

SDSU
- SDSU Graduate Studies Unit 11 hiring requirements (GPA ≥ 3.00, enrollment, 20 h): https://grad.sdsu.edu/financial-support/unit_11_hiring_reqs.pdf
- SDSU Graduate Student Employment: https://grad.sdsu.edu/current-students/graduate-student-employment
- SDSU HR, Student Employees: https://hr.sdsu.edu/pay-and-information/student-employees
- SDSU Career Services, on-campus jobs (Handshake): https://career.sdsu.edu/students/get-the-job/on-campus-jobs
- SDSU careers site (PageUp): https://careers.sdsu.edu/en-us/job/547130/department-of-electrical-and-computer-engineering-teaching-associate-20252026

Anti-discrimination, fair chance, pay, immigration
- Gov. Code 12946 (4-year records): https://california.public.law/codes/government_code_section_12946
- 2 CCR 11013 (older 2-year text as published by Cornell; superseded by statute and 2025 rules — verify current text): https://www.law.cornell.edu/regulations/california/2-CCR-11013
- Civil Rights Council, ADS regulations approved (eff. 2025-10-01): https://calcivilrights.ca.gov/2025/06/30/civil-rights-council-secures-approval-for-regulations-to-protect-against-employment-discrimination-related-to-artificial-intelligence/
- Ogletree, FAQs on the ADS rules: https://ogletree.com/insights-resources/blog-posts/10-faqs-about-californias-new-algorithmic-discrimination-rules/
- Data Protection Report, ADS rules and 4-year retention: https://www.dataprotectionreport.com/2025/07/californias-anti-employment-discrimination-regulations-now-include-ai-expand-retention-requirements/
- Fisher Phillips, Fair Chance regulation changes (2023): https://www.fisherphillips.com/en/news-insights/new-california-background-check-requirements-take-effect-october-1.html
- Labor Code 432.3 (pay scale; government employers; third parties; salary history): https://california.public.law/codes/labor_code_section_432.3
- UC Irvine on SB 1162 (public university practice): https://ap.uci.edu/policies-procedures/app/2-10/sb1162
- 42 USC 12112 (ADA pre-employment inquiries): https://www.law.cornell.edu/uscode/text/42/12112
- EEOC, pre-employment inquiries and citizenship: https://www.eeoc.gov/pre-employment-inquiries-and-citizenship
- Akin Gump, CCPA ADMT rules for employers: https://www.akingump.com/en/insights/alerts/new-california-regulations-regarding-employer-use-of-automated-decision-making-technology-compliance-required-by-january-1-2027

Privacy
- 34 CFR 99.3 (education records; student employees): https://www.ecfr.gov/current/title-34/subtitle-A/part-99/subpart-A/section-99.3
- AACRAO, "Ask the FERPA Professors" (student-employee records): https://www.aacrao.org/resources/newsletters-blogs/aacrao-connect/article/ask-the-ferpa-professors-4-29-25
- Civ. Code 1798.17 (IPA notice on forms): https://california.public.law/codes/civil_code_section_1798.17
- Civ. Code 1798.19 and CCPA scope: as listed in the baseline review, section 5.

Labor relations and conflict of interest
- Gov. Code 3556 (union access to new-employee orientation): https://california.public.law/codes/government_code_section_3556
- HEERA / PERB, FPPC §1090 guide, CSU Conflict of Interest Handbook: as listed in the baseline review, section 5.
