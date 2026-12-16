# Legal and compliance pre-review — professor removal of proctors and Proctor Score visibility — 2026-12-16

Reviewer: Legal and compliance team (Claude Opus, fresh session). **This is not legal advice.**
It spots issues and prepares questions for a human lawyer, who makes the final call (decision
T-14). Law and the union contract were checked on the web on 2026-12-16; sources are in
section 8. Items marked "verify" were not fully confirmed from a primary source.

## 1. Scope

A **pre-review before any design**, of two changes the CEO asked for:

1. "[Proctor Scores] will be provided to the professor and also … when a proctor registers for
   the exam the professor can reject them or remove them for that exam completely, will of the
   professor!"
2. "Proctor score should be stored and shown to professor after they are taken as proctors! or
   before them we can also put an approval process, what do you think?"

The CEO also confirmed that Proctor Scores never reach hiring or rehiring (P-36).

Options assessed:

- **A.** First come, first served (P-08) stays. After assignment the professor sees the
  assignee's Proctor Score and may remove them from that one exam.
- **B.** Claims become requests that the professor approves or rejects, with the score visible
  before the decision.
- **C.** First come, first served stays. The professor may remove an assignee from their exam
  for a reason from a fixed list. The removal is audited, the coordinator is notified and sees
  removal patterns, the worker is notified, it never counts as a drop or late drop, and the
  slot reopens. The score is shown only after assignment, and only once the P-30 flag is on.

Read: `CLAUDE.md`, `HANDOFF.md`, `docs/decisions/README.md` (P-07, P-08, P-15, P-21, P-25,
P-26, P-29, P-30, P-36; T-24, T-27, T-31), `docs/product/plan-and-spec.md` (claiming, drops,
Proctor Score fairness rules), the design pack's dispute and feedback rows, and every review in
`docs/legal/reviews/` ("B-n" = baseline row n; "H-n" = hiring pre-review). No code exists for
either change.

## 2. Summary verdict

**Recommend a variant of C ("C+", section 5). Do not build A or B.**

- **A** is the riskiest in practice: it puts the score in front of the professor exactly when
  they decide whether to take paid work away, with no reason recorded. That makes the score an
  automated-decision input to a work decision (B-8), breaks fairness rule 4 (professors do not
  see other professors' ratings) and leaves an unexplained removal record that is hard to
  defend against a discrimination or retaliation claim.
- **B** replaces P-08 with professor selection. Every claim becomes a hiring-like decision with
  the score in view. It has all of A's risks for every assignment, not just removals, adds
  delay close to exams, defeats the accommodation path (B-25) and adds professor work (P-02).
- **C** is defensible with the safeguards in section 5. It still gives the professor broad
  discretion (the reason is self-reported), so the safeguards matter more than the reason list.

High risks (block the features they touch under T-14):

- **RH1 Union.** Removing assigned shifts, and showing evaluation-based scores to the people who
  assign work, change working conditions of Unit 11 employees. Contract Art. 7.3 requires 30
  days' notice to the union before changes in bargainable areas (verify against the 2026-10-16
  tentative agreement). Applies to A, B and C.
- **RH2 Unreasoned removal.** "Will of the professor" removal with no recorded reason leaves
  the university without a documented legitimate reason, which is what a FEHA / Title VII
  disparate-treatment or retaliation claim turns on. It can also undo a disability
  accommodation. Applies fully to A and B; reduced but not removed in C.
- **RH3 Score as a decision input.** Showing the score before or at the moment of a work
  decision makes it an automated-decision system under the FEHA rules (B-8), and showing an
  aggregate of other professors' ratings breaks fairness rule 4. Applies to A and B; C avoids
  it only if the score never appears in the removal flow.
- **RH4 Founder conflict.** The CEO is an SDSU lecturer who would remove ISAs from his own exams
  on a platform he owns, and could see their scores (extends B-3, H5).

Medium: pay and hours when removed close to the exam; due process (disputes must cover
removals); FERPA statement and audit duties when the score is shown; fairness of a score built
on few exams.

## 3. Assessment by topic

### (a) UAW 4123 Unit 11: assignment of work, discipline, past practice, notice

What the contract says (UAW 4123 copy of the 2023–2025 agreement; verify against the
2026-10-16 tentative agreement, which could not be read):

- **Art. 15.1 management rights:** the CSU may "determine or modify the number,
  qualifications, scheduling, responsibilities and assignment of employees". So the university
  may decide who proctors which exam. This supports A, B and C **as a university decision**.
  It does not remove the duty to give notice of how the decision is made, or to bargain its
  effects on request.
- **Art. 7.2–7.4:** practices not covered by the agreement stay in effect until the university
  gives the union **30 days' notice** of a change in a bargainable area (7.3); the union may ask
  to bargain within 15 days (7.4, read as effects bargaining on our reading; verify).
- **Art. 6 discipline:** "just cause"; discipline means written reprimand, suspension without
  pay up to 21 days, or dismissal (6.2); oral counselling is not discipline but becomes
  grievable once used to justify a penalty (6.3). A single removal from one shift is not on the
  6.2 list, but a removal **for conduct**, removals that add up to lost pay, or a removal record
  later used to justify discipline or non-reappointment, could be argued to be discipline
  without Art. 6 process (a de facto unpaid suspension). Reason codes must therefore not read as
  findings of misconduct, and removal records must never feed discipline.
- **Art. 8 employment evaluation:** if evaluations happen, criteria and procedure must be given
  in writing within the first 14 days of the appointment, with a draft, a meeting and a
  rebuttal. A Proctor Score shown to supervisors and acted on looks like an evaluation; the
  Art. 8 steps would apply (already B-4; now sharper).
- **Art. 26.2:** changes to weekly hours must be authorized in writing by the **appropriate
  administrator**. A professor who removes an hourly ISA's shift changes that week's hours. If
  the professor is not that administrator, the removal needs the coordinator's sign-off or at
  least a written record they own.
- **Art. 16 non-discrimination** and **Art. 10 grievance** apply to removals.

**Past practice.** The platform is not live, so its first-come-first-served rule is not yet a
practice. The status quo is whatever the pilot departments do today (most likely a coordinator
or the professor picks proctors by hand). That matters: B may be close to today's practice, and
FCFS itself may be the change. **Ask the CEO** how proctors are assigned today.

**Notice or bargaining.** Our view for all three options: the university should give Art. 7.3
notice before switching on removal or score visibility, and bargain effects if asked. B is the
largest change (new selection method plus evaluation input); A next; C least, and C without the
score is the smallest. Under P-30 the score is already off until written clearance; removal
needs its own flag on the same terms.

### (b) "Will of the professor" and discrimination and retaliation risk

- **A and B are "will of the professor".** No reason is recorded. If a removed or rejected ISA
  is in a protected group (FEHA Gov. Code 12940(a); Title VII), the university has nothing
  contemporaneous to show a legitimate reason, and a later explanation looks like pretext.
  Patterns cannot be seen either, because the platform holds no demographic data (correctly).
- **Retaliation (Gov. Code 12940(h); 42 USC 2000e-3(a); 42 USC 12203).** The platform itself
  creates protected-activity-like events: an ISA disputes a professor's rating, files a
  grievance, or asks for an accommodation; then the same professor removes them. Without a
  flag, that sequence is invisible until a lawsuit. Proximity in time is classic retaliation
  evidence.
- **Disability accommodation (ADA 42 USC 12112(b)(5)(A); FEHA 12940(m), (n)).** B-25 gives the
  coordinator an "assign slot" path for ISAs with an accommodation. Professors do not and
  should not know why a slot was admin-assigned. Under A or B a professor could remove or
  reject that ISA and undo the accommodation unknowingly. B also slows every claim, which hurts
  ISAs who already need accommodation in a timed race.
- **C reduces but does not remove this.** A fixed reason list documents the stated reason and
  lets the coordinator see patterns, but the professor can still pick any reason. Section 5
  adds the controls that make C defensible: neutral reason codes, a retaliation flag, routing
  admin-assigned slots to the coordinator, and a dispute path.

### (c) FERPA

- **Scores are education records.** Ratings, scores, check-ins, drops and now removal records
  are records directly related to a student employed because they are a student (34 CFR 99.3,
  (b)(3)(ii); B-1).
- **Professor as school official.** Showing records to a professor is a disclosure to a school
  official under 99.31(a)(1)(i)(A) **only if** the university's annual FERPA notice criteria
  give the professor a legitimate educational interest. After assignment, a professor who
  supervises that ISA at that exam has a reasonable claim to the need (A, C). Before assignment
  (B), every claimant's score goes to a professor who may never work with them: weaker, and
  broader than least access (CLAUDE.md).
- **Rule 4 and inference.** The score is 70% professor ratings. Showing it to a professor shows
  them, in aggregate, other professors' ratings, which fairness rule 4 forbids. With 3 rated
  exams, a professor who wrote one of them can work out the average of the others.
- **Disputed records (99.21(c)).** If an ISA has placed a statement with a contested rating,
  the university must disclose the statement whenever it discloses that part of the record. A
  score that includes a disputed rating must come with the statement (or a link to it).
- **Disclosure records.** 99.32(d)(2) exempts disclosures to school officials from the 99.32
  record, but our audit design logs every read anyway (R-PRV-024, T-24). Add a purpose code
  `host_view_score` mapped to a legitimate-interest statement the university confirms
  (T2-004 open item). The California IPA accounting rules (Civ. Code 1798.25) likely exempt
  disclosures to agency employees who need the record (1798.24(d)); verify.
- **Removal records** are education records and CSU personnel-related records: the ISA may
  inspect (99.10; Ed. Code 89546) and seek amendment (99.20–99.22), which our dispute flow must
  cover.

### (d) Hours and pay when removed close to the exam

- CSU ISAs are hourly. Removing a shift removes that pay. The closer to the exam, the less
  chance to replace the hours, and the more likely the ISA has already arranged their week
  around it (turned down other work, moved grading).
- California reporting-time pay comes from IWC wage orders, which we believe generally do not
  cover public employers (verify; T2-005 Q1). The contract text read does not have a
  cancellation-pay clause. So the rule is the university's, and the platform must give it what
  it needs: the notice given in minutes, who removed, and the hours affected.
- Platform duties already decided for admin changes (T-27) apply: never a drop or late drop;
  hours removed from the ledger in the same transaction; any over-20 approval allocation
  restored (T-31); the claim refunded against the weekly cap.
- Art. 26.2 (above) suggests the coordinator should own late removals.

### (e) Due process and disputes

The current dispute flow covers ratings only (design pack `disputes`). B-9 and B-11 already
require disputes over every score input, a 21-day due date, a hearing step and a statement that
stays with the record. Removals must join it: the ISA can dispute a removal; the coordinator
decides; the statement stays with the removal record; a removal found unjustified is marked so
and can be reinstated if the slot is still open. A, as described, has no dispute path; B's
rejections would need one per rejection.

### (f) Founder conflict

The CEO is an SDSU lecturer and would use removal on his own exams, on his own platform, with
the technical ability to see every score (B-3, H5). Until the lawyer advises: the founder does
not view Proctor Scores in any SDSU tenant; his removals at SDSU go to the coordinator as a
request rather than taking effect; he has no platform-owner access to SDSU production data
except under R-SEC-040 grants the university approves. If the founder holds or has held any
Unit 11 appointment himself, the lawyer should be told, because he would then be designing
rules that govern his own bargaining-unit colleagues.

### (g) Fairness of a score on few exams

- Shown after 3 rated exams (P-15), with recent exams weighted more. One harsh rating out of
  three moves the 70% part by up to a third; recency weighting makes it worse.
- Reliability inputs depend on the professor (check-in time is when they tap the name; B-9).
- So: professors should see it only after a larger base (at least 5 rated exams from at least 3
  professors other than the viewer), with the number of exams and the formula next to it,
  "under dispute" where it applies, and never as a ranking against other ISAs.

## 4. Options table

Risk: **H** High (blocks), **M** Medium (fix before real data), **L** Low.

| Area | A: view score + remove | B: approve claims with score | C: reasoned removal, score later |
| --- | --- | --- | --- |
| Union notice / bargaining (Art. 7.3, 8, 15.1, 26.2) | **H** | **H** (largest change) | **H** until written clearance; flag off by default answers it as in P-30 |
| Discipline (Art. 6) | M | M | L with neutral codes and "never feeds discipline" |
| Discrimination / retaliation (FEHA, Title VII) | **H** | **H** | M with section 5 controls |
| Disability accommodation (ADA, FEHA) | **H** | **H** | L if admin-assigned slots route to coordinator |
| Score as ADS (FEHA rules, B-8) | **H** | **H** | M (score kept out of removal flow; P-30) |
| FERPA least access / rule 4 / 99.21(c) | M | **H** (all claimants) | M (thresholds, statement, audit) |
| Pay and hours on late removal | M | M (late rejections) | L with 48 h cutoff and ledger rules |
| Due process / disputes | M | M | L once disputes cover removals |
| Founder conflict | **H** | **H** | **H** until founder controls in place, then M |
| Fairness, few exams | M | **H** (decides access) | L with thresholds |
| Staffing reliability, professor workload (P-02) | L | M | L |

## 5. Recommended variant: C+

**Removal**

1. Separate per-org flag `hostRemovalEnabled`, **off by default**, switched on only after the
   university confirms in writing that labor relations has given notice or cleared it
   (recorded on the org, like P-30).
2. A host may remove an assignee from **their own exam only**, until **48 hours** before start
   (org setting, never shorter than 24 h). Inside that window the host sends a removal request
   and the coordinator decides (Art. 26.2; pay).
3. **Fixed, neutral reason codes**, no free text: `conflict_of_interest` (for example a personal
   relationship with a student in the course), `exam_needs_specific_skill`,
   `concern_raised_with_coordinator` (requires that the host has raised it with the coordinator
   first; the concern itself goes outside the platform, no student details), `other_see_coordinator`.
   No code for performance, conduct findings, or anything about the person. Never "score".
4. If the slot was **admin-assigned** (B-25: accommodation or staffing), removal is always a
   request to the coordinator. The host sees only "This assignment was made by the department;
   your request was sent to the coordinator."
5. Effects, in one transaction: slot reopens with the usual alerts; never a drop or late drop;
   never an input to the Proctor Score, reliability, discipline, reappointment or hiring
   (add rules); ledger minutes removed and any T-31 approval allocation restored; the claim is
   refunded against the weekly cap; the removed ISA cannot re-claim **that exam** only.
6. Audit entry with host, reason code, notice given in minutes and hours affected. The ISA is
   notified with the reason code and a dispute link; the coordinator is notified.
7. **Retaliation flag:** the coordinator gets a highlighted alert when the removed ISA had,
   within the last 90 days, disputed a rating by this host or had a dispute resolved against
   this host, or when the host viewed the ISA's score before removing. The coordinator sees
   per-host and per-ISA removal counts by reason for the term.
8. **Disputes** cover removals (21-day due date, hearing step, statement kept with the record,
   B-11). An upheld dispute marks the removal unjustified.
9. Founder rule (section 3f).

**Score visibility (only with P-30 on, and with clearance that names professor visibility)**

10. Shown only to hosts of an exam the ISA is **already assigned to**, never in the claim or
    removal screen, never before assignment.
11. Only once the ISA has at least 5 rated exams from at least 3 hosts other than the viewer;
    shown with the number of exams, the formula, and "under dispute" plus the ISA's statement
    where 99.21(c) applies. No ranking.
12. Each view is read-audited with purpose `host_view_score`; the ISA can see that a host viewed
    it (transparency, retaliation deterrent).
13. Spec change: fairness rule 4 must be amended by a CEO decision if professors see the
    aggregate; the threshold in 11 is what makes that tolerable.

**Can it ship before labor relations clears it?** The code can be built, verified and merged
with both flags off by default (the P-30 approach, which the baseline accepted as answering
B-4). Neither flag may be switched on for any university before its written clearance, and
nothing runs with real data before B-1 (signed agreement). RH4 must be closed with the founder
controls before the founder uses the platform at SDSU.

**Not recommended:** A (score at the moment of removal, no reason) and B (selection by score).
If the CEO wants an approval step, the lawful version is coordinator assignment through the
existing B-25 admin path, not professor approval with scores.

## 6. Questions for the CEO

1. Do you accept C+ (reason codes, 48-hour cutoff, admin-assigned slots via the coordinator,
   score only after assignment with thresholds), instead of A or B?
2. Is "will of the professor" a firm requirement, or can a professor's removal carry a reason
   code the coordinator can see?
3. Will you not remove ISAs or view Proctor Scores for your own SDSU exams until the lawyer
   advises, with your removals going to the coordinator?
4. How are proctors assigned in the pilot departments today (the past practice)?
5. Removal for that exam only, never a block on future exams with the same professor?
6. Will you amend fairness rule 4 (professors do not see other professors' ratings) if hosts
   see the score?

## 7. Questions for the lawyer (and CSU labor relations)

1. Is host removal of an assigned shift, and host visibility of the Proctor Score, a change in a
   bargainable area needing Art. 7.3 notice? Does the 2026-10-16 tentative agreement change
   Art. 6, 7, 8, 15 or 26?
2. Can a removal from one shift, or repeated removals, amount to discipline under Art. 6, and
   does showing the score to hosts make it an Art. 8 evaluation?
3. Under Art. 26.2, who is the "appropriate administrator" who must authorize a change to an
   ISA's weekly hours, and can a professor be that person?
4. What pay is owed to an hourly ISA whose shift is removed close to the exam? Do any
   reporting-time rules reach CSU?
5. Is a professor a school official with a legitimate interest in an assigned ISA's Proctor
   Score, which aggregates other professors' ratings? Is the 99.21(c) statement handling right?
6. Does showing the score to hosts, without using it to remove, make it an ADS under the FEHA
   rules, and does SB 947 reach CSU?
7. Are the retaliation flag, reason codes and dispute path enough to defend removals, and how
   long must removal records be kept (Gov. Code 12946, 4 years)?
8. Founder: may he remove ISAs from his own exams or see their scores on his company's platform
   (§1090, Political Reform Act, CSU conflict rules)? What walls are needed?

## 8. Sources (checked 2026-12-16 unless noted)

- UAW 4123, Unit 11 contract (Art. 2.12–2.14, 6, 7, 8, 10, 15, 16, 26; workweek text):
  https://www.uaw4123.org/unit-11-contract (2023–2025 text as published; 2026-10-16 tentative
  agreement not read, verify).
- FERPA 34 CFR 99.3, 99.10, 99.20–99.22, 99.31(a)(1), 99.32(d): as cited in the baseline
  review, section 5 (eCFR).
- FEHA Gov. Code 12940(a), (h), (m), (n); Gov. Code 12946; FEHA ADS regulations: as cited in the
  baseline and hiring pre-review.
- Title VII 42 USC 2000e-2, 2000e-3(a); ADA 42 USC 12112(b)(5)(A), 12203 (not re-checked today).
- Cal. IPA Civ. Code 1798.24(d), 1798.25 (not re-checked today; verify).
- Ed. Code 89546; HEERA / PERB; FPPC §1090 guide; CSU Conflict of Interest Handbook: as cited
  in the baseline review.

**Side finding for the CTO:** the published Unit 11 text says the workweek begins 12:01 a.m.
Sunday and ends midnight the following Saturday. That bears on T2-003 Q1 and T-20
(`workweekStartDay` defaults to Monday). Verify against the current agreement and HR before
changing the default.
