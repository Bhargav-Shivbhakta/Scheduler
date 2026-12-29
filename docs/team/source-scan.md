# Source scan, 29 December 2026

Question from the CEO: does every fact on every screen come from somewhere? Two independent checkers read every screen of all seven profiles. The student list of sources is in `docs/mockup/sources.js` and shows beside the device with the button "Where does this come from?".

## Fixed: student worker, teaching assistant, grader
- Overlapping time: the answers were typed text. Now both records exist and the answers are built from them.
- MATH 150: the hours had no job or course behind them. Alex now has a Mathematics job and the course.
- Library job: it counted from February but the history said January. It starts February 1.
- Priority access ended at 2:30 PM, but the rule is 30 minutes. It ends at 9:15 AM.
- Moving work: the student saw another deadline than the professor and the coordinator.
- Teaching assistant: 180 h instead of 3 h. Two earlier weeks had no entries behind them.
- Past shifts said "paid" before payroll. Full exams offered a backup place that was not possible.
- Office and office hours could not be entered by anyone. Now under Profile, Photo and contact.
- One contact record for each person. A message came from somebody who was not at that exam.

## Fixed: professor
- [x] The room request is only on the coordinator's side.
- [x] The teaching assistant's time is not in To approve. The contract shows 4 h instead of 16 h.
- [x] CS 107 Quiz 2 and CS 210 Lab 2, the grader's work, are not in the work list. The grader is in no team.
- [x] "Changed twice" and "Extra time" have no entry behind them.

## Open: coordinator
- [ ] A student worker guards exams of CS 370, a class the same person takes. That course has no professor.
- [ ] A section change shows a clash that does not exist and misses a real one.
- [ ] About 50 example classes come from a formula and do not agree with the totals.
- [ ] Three different totals for this week's work.
- [ ] CS 160 Quiz 4 has three sizes. CS 160 Homework 1 shows nobody.
- [ ] Setup counts for students, missing professors and courses without exams do not agree.
- [ ] CS 250 Quiz 2 needs a room but is not posted. Finals money uses two figures.
- [ ] CS 160 help: 12 h or 10 h. The reason of one rule change says the opposite of the change.

## Open: university admin and platform owner
- [ ] Mathematics waits for its schedule, but its exams are already posted.
- [ ] Dates and results from before the trial. Head counts are typed.
- [ ] Support access is allowed by the admin, but the admin has no screen for it.
- [ ] Health and cost figures are examples and must say so.
