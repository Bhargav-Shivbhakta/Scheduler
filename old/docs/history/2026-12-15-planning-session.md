# Session record — 2026-12-15 planning session

A detailed account of the first working session between the CEO (Bhargav) and the CTO
(Claude), so the reasoning survives even if the chat is lost. Times are America/Los_Angeles.

## 1. The problem as the CEO described it

- Across SDSU's CS department, students use AI for homework and ISAs use AI to grade it.
- SDSU is proposing exams carry ~80% of the grade (midterms 55–60%, final 20–25%) and
  assignments ~20%.
- Each ISA has a 20 h/week appointment; the idea is ~10 h grading and ~10 h strict proctoring.
- The official class schedule lists classes, timings, instructors and student counts.
- Want: a platform where professors post exam dates and ISAs sign up; a formula for how many
  ISAs per class (e.g. 70 students → 2 ISAs); first come, first served; complete security and
  privacy; SDSU IDs only; ISAs only if the department puts them on a roster (Excel upload);
  push notifications or email; extreme simplicity and elegance; minimum work for everyone.
- Team: CEO = Bhargav, CTO = Claude, software teams, verifiers; host on Firebase, code on GitHub.

## 2. Research done (2026-12-15)

- No existing product does exactly this. Related categories:
  remote proctoring (ProctorU, Examity — a different problem); shift tools used by
  universities (Penn State math uses Microsoft Shifts; UBC's testing centre uses Deputy with
  rules like one shift per proctor per day and weekly limits); open-shift claiming in Deputy,
  Zoho Shifts, Connecteam (first-come or manager approval); university systems such as
  Waterloo's Odyssey (exam management + TA assignment + proctor packages); academic work such
  as RaPID-Ω and multi-objective invigilator assignment.
- Firebase supports SAML/OIDC sign-in and blocking functions after the optional Identity
  Platform upgrade; blocking functions can restrict sign-in by domain/allowlist.
- FERPA: records about students employed because of their student status (e.g. TAs) are
  education records (34 CFR 99.3).
- ADA Title II web rule: WCAG 2.1 AA; compliance date for large public universities extended
  to 2027-04-26.
- HECVAT is the standard vendor security questionnaire universities use.

## 3. How the product rules evolved (in order)

1. CTO suggested counting proctoring per semester; flagged that FCFS lets fast people grab
   everything; proposed staffing formula 1 per 35; flagged HR/union and FERPA questions.
2. CEO: department gives each ISA's allocated grading hours; total must not exceed 20.
   CTO first proposed a hard block over 20 (visa concern); **CEO overruled**: the platform
   can't see actual grading hours, so it is a bold warning only. CTO added: confirmation
   checkbox, hard limit on proctoring alone, Monday summary, admin info list.
3. CEO: ISA availability from the classes they take; FCFS; 72-hour urgent alert; personal
   check-in verification; drop → re-alert. CTO added caps (3/week, 1/day), 48/24 h repeats,
   rotating code, late-drop tracking.
4. CEO shared the schedule planner URL; CTO found it lacks enrollment; CEO shared
   `Enrollments.xlsx`; CTO analysed it (see `docs/data/`).
5. CEO: 3–4 midterms + 1 final, varies. Then staffing tiers 1–30/31–70/71–110/111+.
6. CEO: exams declared from day 1; then refined: professors post any time, slots open 1 week
   before, professors can change until 7 days before. CTO noted: the lock and the opening are
   the same moment, so no ISA ever holds a slot whose date then moves.
7. CEO: professor survey on ISA strictness, score kept; then mandatory ISA survey that blocks
   new claims (not after the final exam). Survey questions deferred.
8. CEO: scale to any department and any university; paid by departments; legal compliance;
   integrate later into a bigger product; then: make it a general scheduling platform ("the
   Apple of scheduling"); teams incl. legal, cybersecurity, development, verification, data;
   modular engines; file and function line caps; nothing rushed.
9. CEO asked for different models per task to save tokens → model assignments.
10. CEO asked how many agents verified the design → two verifiers, three rounds (see
    `docs/verification/`).
11. CEO decided check-in: each ISA gets a personal code from the professor.
12. CEO asked for a Documentation team and this repo.

## 4. Deliverables produced

- Plan & Spec (live doc + `docs/product/plan-and-spec.md`).
- System Design Pack (live doc + `docs/architecture/system-design-pack.md`).
- Verification record, decision log, diagrams, data analysis, process docs, handoff.

## 5. Working preferences stated by the CEO

- Keep working on a task until told stop / wait / end; meanwhile work on the next thing.
- Fast but efficient and flawless; every task verified before it reaches the CEO.
- Everything documented in depth so another AI can continue.
