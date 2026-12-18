# Privacy notice — DRAFT

Status: **draft for lawyer review. Not in force. Do not publish or use with real data.**
Drafted by the Legal team (Claude Opus) on 2026-12-17 under CEO decision P-58.
Every point marked **[LAWYER]** must be confirmed by a human lawyer before use.
Review note: `docs/legal/reviews/2026-12-17-privacy-terms-draft.md`.

Placeholders the CEO must fill: `{OPERATOR_NAME}`, `{PRIVACY_CONTACT}`, `{SERVICE_NAME}`,
`{UNIVERSITY_NAME}`, `{EFFECTIVE_DATE}`, `{EMAIL_PROVIDER}`.

Effective date: `{EFFECTIVE_DATE}`

---

## 1. Who we are

`{SERVICE_NAME}` is a scheduling app. Your university uses it to schedule exam proctoring.

The service is run by `{OPERATOR_NAME}`. No company has been formed yet. Until one is, the
operator is the founder, acting as an individual. In this notice, "we" means the operator.
**[LAWYER]** confirm how an individual operator should be named and described.

Your university (`{UNIVERSITY_NAME}`) decides why your data is used. We hold and process it
for the university, under a written data agreement, as a "school official" under FERPA.
We use it only to run the service for the university. **[LAWYER]** confirm the FERPA
school-official basis and the California Information Practices Act duties (Civ. Code 1798.19).

No real data is used until that agreement is signed.

## 2. If the service moves to a company

The founder plans to form a company later. The service, this notice, the data agreement and
the data may then move to that company.

Before that happens:

- we will tell your university in writing, and the move needs whatever approval the data
  agreement requires;
- we will tell every user, by email and in the app;
- the company must keep the same promises as this notice, or better ones.

**[LAWYER]** confirm the notice period, whether the university must consent, and whether the
data agreement needs an assignment clause.

## 3. The short version

- We store only what is needed to schedule proctoring and count hours.
- We **never** store student names, student IDs or grades. We store only head counts.
- We never store visa or immigration status.
- We never store faculty employee IDs.
- At check-in we never store your location, IP address, a device fingerprint or a photo.
- Your proctoring hours and attendance are **FERPA education records**. Only people who need
  them can see them, and every read by a coordinator or admin is logged.
- Your university decides how long data is kept. We have no default.
- We never sell your data. No advertising. No tracking. No use for AI training.
- The HR timesheet is the official record of your hours worked, not this app.

## 4. Who this notice covers

| Role in the app | Who that is |
| --- | --- |
| **ISA** (worker) | Instructional Student Assistants who sign up to proctor exams |
| **Professor** (host) | Instructors whose exams need proctors |
| **Department coordinator** (unit admin) | Staff who run proctoring for a department |
| **Org admin** | University staff who set up departments and settings |

One person can have more than one role, for example a professor in one department.

## 5. What we store, about whom, and why

Where data is kept, for every row: **Google Cloud (Firebase), United States region**.
The exact Firestore region is **TBD**: it is chosen when the production project is created
and is not yet written in the repo (the Cloud Functions code sets no region, so they run in
Firebase's default `us-central1`). Data never leaves the US (rule R-PRV-015).
**[LAWYER]** confirm wording once the region is fixed.

"Retention set by the university" means: your university sets the period in its retention
schedule (CSU Executive Order 1031). The app has **no default** and deletes nothing until a
schedule exists (decision T-23, rule R-PRV-010). A **legal hold** (for example a lawsuit, a
grievance or an open records request) stops deletion of the records it covers.

| What we store | About whom | Why | Who can see it | How long it is kept |
| --- | --- | --- | --- | --- |
| **Name and university email**, a sign-in ID from your university's single sign-on, account status and last-active time | Everyone | To sign you in with your university account and send you notices | You. Department coordinators and org admins of your university, for people in their area. Professors see the names of ISAs on their own exams. | Retention set by the university |
| **Roles** (which department, which role) and, for ISAs, access start and end dates. For ISAs added for a set period, the coordinator's confirmation that HR hired them (yes only; no HR details). | Everyone | To decide what you may see and do | You; coordinators of that department; org admins | Retention set by the university |
| **Roster lists** (university emails of ISAs hired by HR, per term) | ISAs | To know who may sign up to proctor | Coordinators of that department; org admins | Retention set by the university |
| **Course offerings**: subject, number, section, meeting times, room, instructor, and a **head count** of enrolled students | Professors (as instructors) | To work out how many proctors each exam needs | Members of that department | Retention set by the university |
| **Exams**: kind, date, start and end time, room, number of proctors needed, changes made | Professors | To schedule proctoring | Members of that department | Retention set by the university |
| **Claims and assignments**: which ISA holds which proctoring spot, when claimed; **drops**, with a "late drop" flag | ISAs | To run first-come sign-up, caps and fair re-offering | The ISA; the exam's professor(s) for their own exam; the department coordinator (through a logged read). Other ISAs see only that a spot is taken, never by whom. | Retention set by the university |
| **Holds** on a spot while a request is pending | ISAs | To keep the spot while the coordinator decides | The ISA and coordinator. Others see only a neutral "held" marker. | Retention set by the university |
| **Over-20-hour requests**: spot, projected minutes, a **fixed reason code** (no free text), the coordinator's decision, a fixed decline reason, who decided and when | ISAs; coordinators (as decider) | To let a coordinator approve going over 20 hours in a week | The ISA and the department coordinators **only**. Not professors, org admins or the operator. Every read is logged. | Retention set by the university |
| **Hours ledger**: per week, grading minutes allocated per department and proctoring minutes per spot | ISAs | To apply the 20-hour weekly limit across all departments | The ISA (all departments). Each coordinator sees only their own department's numbers, plus a yes/no "over 20 across departments" flag and, for an over-20 request, the grading hours the department would need to lower to. Every read is logged. | Retention set by the university |
| **Check-ins**: status (present, "no check-in recorded", check-in not run, contested, corrected), time, **method** (your code, or "Mark present" by the professor, or a correction), who confirmed, fixed reason codes, and the time the professor first showed a code | ISAs; professors (as confirmer) | To record attendance and credit your minutes | The ISA; the exam's professor(s) for their own exam; the coordinator (through a logged read) | Retention set by the university |
| **Lateness**: whether you checked in after the exam's start time *(being built, decisions P-55, P-56, P-66)* | ISAs | A record only | You; the exam's professor(s), for that exam only; your department coordinator, for that department's exams only, on the exam's row in the weekly summary. Only for a check-in by your own code. Never counted, ranked or totalled. It does **not** change any score, claim order, eligibility or limit, and is not used for discipline. You can ask for it to be corrected. | Retention set by the university |
| **Walk-in records**: who came instead of whom, that the professor checked a photo ID in person (yes only; no ID type, number or image), the coordinator's decision | ISAs; professors; coordinators | To credit the right person | The two ISAs; the professor; the coordinator. If it is not approved, you keep a record that you asked. | Retention set by the university |
| **Your own busy times**: your class times (as weekly patterns) and times you block. No reason or description field. | ISAs | So you are not offered spots that clash | You only **[LAWYER]** (open: whether coordinators should see them) | Retention set by the university |
| **Enrollment match**: a yes/no record that you are enrolled in a course that has exams in the app. Sections not in the app become plain busy time, with no course name. ISAs added for a set period answer this themselves, and the answer is a yes or no per course. | ISAs | So you are never asked to proctor a course you are taking | Nobody in the app, not even you. Only the server uses it. You can get it through a records request (section 8). | Retention set by the university. Never deleted before a schedule exists (T-61). |
| **"I'm not enrolled" confirmation**: yes only, per course and term *(planned, P-42)* | ISAs | To confirm you are not a student in the course | You; the coordinator | Retention set by the university |
| **Weekly proctoring summary and punch note** (class, exam, date, times, check-in, minutes) | ISAs | So the coordinator can compare it with your HR timesheet | The ISA (their own punch notes); the coordinator of that department. Email says only "your summary is ready"; no hours in emails. Every read and export is logged. | Retention set by the university. CSV export files are deleted after 24 hours. |
| **Notification settings** and quiet hours | Everyone | To send the notices you choose | You | Retention set by the university |
| **Push device tokens** (at most 5 devices) | Everyone who turns on push | To send push notices to your phone or browser | Nobody in the app; only the server | 60 days, or until you sign out the device, or you are removed |
| **Calendar feed token**: only a scrambled form (a hash) is kept, never the token itself | Everyone who uses the calendar feed | To give you a private calendar link | Nobody. Anyone who has your link can see your proctoring shifts, so keep it private. You can reset it at any time. | Until you reset it; the feed stops when you are no longer active |
| **Notification outbox**: messages waiting to be sent, with the recipient and the facts the message needs | Everyone | To send each notice once, and retry if a provider fails | Nobody in the app; only the server | Deleted 30 days after the message is finished |
| **Audit log**: who did what, when, and what changed. **Read log**: who read whose records, and why (from a fixed list) | Everyone | Security, FERPA record of disclosures, and to settle disputes | Org admins, and coordinators for their own department, only through a logged function. No one can edit or delete it in the app. | At least as long as the records it describes |
| **Uploaded files** (schedule, enrollment, roster spreadsheets) | Professors, ISAs | To set up a term | Coordinators of that department | Deleted right after processing; at most 6 days if a job is abandoned. Legal holds can keep them. |
| **Security counters** (times of check-in attempts) | Everyone | To stop code guessing | Nobody in the app | Short-lived **[LAWYER]** (CTO to confirm period) |
| **Survey answers and Proctor Score** *(not built; off by default, P-30)* | ISAs, professors | Only if your university switches them on, after its labor relations office agrees in writing | Will be described here before they are switched on | — |
| **Hiring applications** *(not built, P-38)* | Applicants | Internal job board | Nothing is collected until a separate agreement is signed. This notice will be updated first. | — |

## 6. What we never store

- **Student names, student IDs or grades.** We keep only head counts. Free-text fields warn you
  not to enter student names, IDs, seat numbers or grades, and the server checks them.
- **Visa or immigration status.** No field, form or import column asks for it.
- **Faculty employee IDs.** The faculty file is read in memory only to match IDs to university
  emails. Then it is deleted. IDs are never stored, shown or logged.
- **Your location, IP address, a device fingerprint or a photo at check-in.** Check-in codes are
  never stored either; they are computed from a secret key.
- **GPA.** If the hiring module is built, it asks only "I meet the requirements" (yes/no).
- **Passwords.** You sign in with your university account; we never see your password.

Note: Google's servers keep standard technical request logs (which can include IP addresses)
for security and operations. Our app does not read them or use them about you.
**[LAWYER]** confirm this disclosure and the log retention to state.

## 7. Your records are FERPA education records

Because ISAs are employed as students, your hours, attendance, drops, over-20 requests and
enrollment matches are education records under FERPA.

- Only people with a job need see them (your coordinator, and your professor for their own
  exam).
- Every read by a coordinator or admin is logged with who read it and why. **[LAWYER]**
  professors' views of their own exam's roster and check-ins are not yet logged (see review
  note, Q7).
- We do not share them with anyone outside your university. The university handles any outside
  disclosure itself.
- The operator (the founder) has no in-app access to your hours, attendance, ratings or scores
  (decision P-37). Support access will only be given with your university's approval, for a
  limited time, and logged. **[LAWYER]** see the review note on technical access by the
  project owner.

## 8. Your rights

- **See your records.** The app shows your hours, shifts, check-ins and requests.
- **Ask for a correction.** You can contest a "no check-in recorded", or once an "after the exam started" record, within 21 days. For any
  other record, ask your department coordinator or use the contact below.
- **Automatic corrections.** A nightly automatic check fixes mechanical errors, such as a weekly
  total that doesn't match your shifts. Every change is logged with its before and after values,
  you are told, and you can see it in My hours. It never decides whether you were present.
- **Download your records.** A download of all your own records, including your enrollment
  match, is **planned** (rule R-RPT-020) and will be ready before any university goes live.
  Until then, ask us or your university and we will provide them.
- **Ask your university.** Under FERPA you can also ask your university to inspect and correct
  your records, and you may file a complaint with the U.S. Department of Education.
  **[LAWYER]** confirm the response time and the CSU and state-law rights to list
  (Ed. Code 89546, Civ. Code 1798.30 onward).

We will not delete a record while you have an open request about it.

## 9. Who processes data for us (sub-processors)

| Who | What for | Where |
| --- | --- | --- |
| Google LLC (Google Cloud, Firebase: database, functions, hosting, file storage, sign-in) | Runs the whole service | US region |
| Firebase Cloud Messaging (Google) | Push notices. Your browser's push service (for example Apple, Google or Mozilla) carries the message to your device. | US / provider network |
| `{EMAIL_PROVIDER}` (to be chosen; a data processing agreement is required first) | Sends emails. Plain text only, no tracking pixels, link tracking off. | US |
| Your university's single sign-on | Signs you in | Your university |

We will tell your university before adding or changing a sub-processor.
**[LAWYER]** confirm notice period and whether the university can object.

## 10. What we never do

- We never sell or rent your data.
- No advertising, no ad networks, no tracking or analytics cookies.
- We never use your data to train AI.
- We never send anything to HR or payroll. The platform does not replace any university
  process.

## 11. Your hours: the HR timesheet is the official record

The app shows scheduled shifts, check-ins and minutes to help you and your coordinator.
**Your HR timesheet is the official record of hours worked.** Report your hours there as your
department instructs. The app does not replace the timesheet, HR, payroll, or any other
university process. **[LAWYER]** confirm wording with university HR and labor relations.

## 12. How we protect data (summary)

- Sign-in only through your university's single sign-on. Admins must use a second factor.
- Sessions end after 12 hours idle or 7 days in total.
- Each university's data is kept separate and checked on every request.
- Your browser cannot write to the database. Every change goes through a server check of your
  role and writes an audit entry.
- Least access: people see only what their role needs.
- Data is encrypted in transit and at rest (Google Cloud default).
- Secrets live in Google Secret Manager, never in code.
- Check-in codes are personal, change every 60 seconds, and attempts are limited.
- Daily backups and a tested restore. A breach response plan with legal notice deadlines.
  **[LAWYER]** confirm breach-notice wording (Civ. Code 1798.82, CSU rider).

## 13. Children

The service is not meant for anyone under 18. Do not use it if you are under 18. If we learn
that someone under 18 has an account, we will tell the university.
**[LAWYER]** an under-18 ISA is possible at CSU; confirm what the university and we must do.

## 14. Changes to this notice

If we change this notice, we will update the date at the top. For important changes, we will
tell your university and you, by email and in the app, before the change takes effect.

## 15. Contact

Questions, records requests or corrections: `{PRIVACY_CONTACT}`.
You can also contact your university's registrar or privacy office.
