# What changed

## 1 January 2027
- Public landing page in `docs/landing/`, without sign-in or register (N-163, N-164). It is ready but not at a public web address yet.

## 31 December 2026
- Professor: Courses shows only the classes, everything else is inside each class (N-159, N-160). One count on Home, card and class. A new exam is filled in from the class.
- Professor walked through from sign-in to a finished exam, on phone and laptop. Contradictions, double entries and wrong defaults fixed (N-161, N-162).
- Hosting and cost talk of 30 December, nothing decided: push through Firebase is free; 75,000 emails a month cost about $7.50 to $12 with Amazon SES. The university's own cloud agreement looks like the best fit for real data, and a small own project with invented data is enough to start. Prices need a fresh check before use.

## 29 December 2026
- Mockup, student side gone through from the first sign-in to payroll (N-109 to N-127).
- New: sign-in with the work email only, phone numbers of all countries, photo check, class search from the uploaded schedule, class changes with one deadline, exam cards, exam filters, access to other departments, one search for shifts and calendar, one page to record the week, one page for hours, a week calendar for free time, course contacts.
- Exam cards glow green or red when swiped, and the major search understands short names (N-128, N-129).
- Jobs: department jobs show by themselves, own entries can be removed, job history, and the question "Is this the same job?" (N-130 to N-133).
- Work is course, task, time, with a row for Additional grading. Exams have an access filter (N-134 to N-136).
- A second independent test of these parts found six problems and two small ones. All are fixed, except that Additional grading stays for student workers only, as P-75 says.
- The first Work screen is simpler: one question and plain rows (N-137).
- Additional grading is shorter: no empty section, and the explanation opens on a tap (N-138).
- Source scan of all seven profiles. The student, assistant and grader findings are fixed, except the grader's work list. The rest is in `docs/team/source-scan.md` (N-139 to N-141).
- New: upload of the final exam schedule for coordinator and university admin (N-142).
- One account with several jobs, access by course (N-143). Names and wording for university and department (N-144).
- Professor: the four gaps of the source scan are closed (N-145, N-146).
- Mockup: one student account with combinable jobs instead of three profiles (N-147).
- The university admin sets course work for each department (N-158).
- Course work is simple by default, the detailed grading plan is a switch of the university admin (N-156, N-157). New file `docs/mockup/simple.js`.
- Every section is a class of its own (N-154, N-155). New file `docs/mockup/sections.js`.
- Repeating tasks for ISAs and the teaching associate, planned by the professor (N-151 to N-153). New file `docs/mockup/repeat.js`.
- ISA and Teaching associate are the words on the screens, the grader profile is gone (N-148). Roles by the coordinator, then the people file with roles (N-149, N-150).
- New accounts: grader and teaching assistant.
- Coordinator: class schedule upload and the add/drop deadline under Setup, Class changes under Requests.
- About 180 student texts rewritten. They are kept in one place, `words.js`.
- Test added: every button on every page is pressed for all seven people, 4,896 presses. The tests are in `tools/mockup`.
- An independent tester went through the 32 points and found 13 problems. All are fixed, for example the first "Save time" that failed and old hours shown to a new student.

## 28 December 2026
- The old automatic jobs are switched off, then all old code moved into `old/`. History is kept.
- Added: the mockup, the architecture with its tests and pictures, the design rules.
- All old rules and decisions are kept. Notes and new rows were added under them.
- New checks with tests. Two came from the old code: "every rule needs a test" and "no staff numbers".
- Added: team pages, open questions, hard cases for each block, the history since 23 December.
- Every code file is planned and listed in `docs/files.md`.
- File plan corrected from 367 to 480. The first count left out 167 panels and planned five copies of the inbox. Now there is one library: 42 parts, 6 frames, and each panel exists once.
- New checks: ten equal lines in two places stop the build, and panels can't have their own buttons, styles or colors.
- Mockup: Courses holds exams and work for the professor. The coordinator has the same class pages, shown with 54 invented classes.
- Mockup: two test agents worked a semester as professor and as coordinator. The clear gaps they found are fixed: exams in several rooms, taking someone off a shift, asked is not filled, pay and hours for everyone, sharing the coordinator's work, course access, amounts hidden from professors, and more.
- Mockup: starts at the login. A Login button sits next to the profiles, and "Start over" begins there too.
- Mockup: the platform owner has a separate sign-in and own settings. The university sign-in is now one main button and two small links.
- Mockup: "See how it works" plays a separate demo for student, professor and coordinator. Students see "My courses" on Home and in the profile.
- Mockup: access by email, required sign-up for students, weekend question about other jobs, required location, device list, limits for stars and backup places, exact Back.
- Mockup: "Who sees my profile" removed, clearer question for two entries in one hour, uneven boxes on the exam page fixed.
- Mockup: work outside the team has one clear path for professor, coordinator and student. Student Work is sorted into Courses, Additional and History. Log time asks what it was for.
