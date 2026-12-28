# Every code file

Made by `pnpm map` from the design. Don't edit by hand. 367 files planned, 0 built. The picture of each screen is in `docs/architecture/screens`.

## apps/functions/actions/alerts

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `choose.ts` | Choose my alerts | `choose()` | 6 | Student worker: Settings, TA: Settings, Professor: Settings, Coordinator: Settings, University: Settings |  |
| `feed.ts` | Get or reset my calendar link | `feed()` | 6 | Student worker: Calendar, Professor: Calendar, TA: Settings |  |
| `seen.ts` | Say that I have seen it | `seen()` | 6 | Student worker: Home, Student worker: Inbox, TA: Home, Professor: Inbox, Coordinator: Inbox |  |
| `send.ts` | Send alerts | `send()` | 6 |  |  |

## apps/functions/actions/calendar

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `dates.ts` | Set holidays and pay dates | `dates()` | 7 | University: Departments |  |
| `free.ts` | Say when I can't work | `free()` | 7 | Student worker: Calendar |  |

## apps/functions/actions/cases

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `decide.ts` | Decide a case | `decide()` | 18 | Report reader: Safe reports |  |
| `report.ts` | Report a concern safely | `report()` | 18 | Student worker: Profile, TA: Profile, Professor: Profile, Coordinator: Profile |  |

## apps/functions/actions/checkin

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `absent.ts` | Confirm that someone was absent | `absent()` | 10 | Professor: Check-in, Coordinator: Staffing |  |
| `close.ts` | Close check-in and count the time | `close()` | 10 | Professor: Check-in |  |
| `confirm.ts` | Say who was there, when check-in never ran | `confirm()` | 10 | Professor: Check-in, Room lead: My room, Coordinator: Staffing |  |
| `correct.ts` | Correct time after the exam was closed | `correct()` | 10 | Professor: Check-in, Coordinator: Staffing |  |
| `dispute.ts` | Dispute an attendance record | `dispute()` | 14 | Student worker: Shifts |  |
| `longer.ts` | Keep check-in open 10 minutes longer | `longer()` | 14 | Professor: Check-in, Room lead: My room |  |
| `mark.ts` | Mark present | `mark()` | 10 | Professor: Check-in, Room lead: My room |  |
| `scan.ts` | Check in or out | `scan()` | 10 | Student worker: Shifts, Student worker: Home |  |
| `sign.ts` | Sign the time of a room led by a TA | `sign()` | 10 | Professor: Check-in |  |
| `undo.ts` | Undo a mistaken "present" | `undo()` | 10 | Professor: Check-in, Room lead: My room |  |
| `walkin.ts` | Accept someone who came instead | `walkin()` | 14 | Professor: Check-in, Room lead: My room |  |

## apps/functions/actions/events

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `acceptLead.ts` | Say yes or no to leading a room | `acceptLead()` | 8 | Professor: Exams, TA: Home, Student worker: Inbox |  |
| `cancel.ts` | Cancel an exam and free its people | `cancel()` | 15 | Professor: Exams, Coordinator: Staffing |  |
| `class.ts` | Add or change a class | `class()` | 7 | Coordinator: Setup |  |
| `closeDay.ts` | Close a day | `closeDay()` | 15 | Coordinator: Staffing |  |
| `copy.ts` | Copy last semester | `copy()` | 15 | One class: Setup, Coordinator: Setup |  |
| `declare.ts` | Say that an exam is online, or that there is none | `declare()` | 15 | Professor: Exams |  |
| `freeze.ts` | Freeze class sizes after week two | `freeze()` | 15 |  |  |
| `host.ts` | Change who teaches | `host()` | 7 | Coordinator: Setup |  |
| `lead.ts` | Ask someone to lead a room | `lead()` | 8 | Professor: Exams, Coordinator: Staffing |  |
| `move.ts` | Move an exam, or change its room | `move()` | 15 | Professor: Exams, Coordinator: Staffing |  |
| `moveAll.ts` | Move each exam of a closed day | `moveAll()` | 15 |  |  |
| `noLead.ts` | Report that nobody leads the room | `noLead()` | 15 | Student worker: Shifts, Professor: Check-in, Coordinator: Staffing |  |
| `plan.ts` | Add a syllabus or date | `plan()` | 7 | One class: Setup, Coordinator: Setup |  |
| `post.ts` | Post an exam with its shifts | `post()` | 8 | Professor: Exams, One class: Exams, Coordinator: Staffing |  |
| `recount.ts` | Count again who is needed | `recount()` | 15 |  |  |
| `resize.ts` | Change how many people an exam needs | `resize()` | 15 |  |  |
| `staff.ts` | Ask for more or fewer people | `staff()` | 14 | Professor: Exams |  |

## apps/functions/actions/feedback

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `answer.ts` | Answer a survey | `answer()` | 21 | Student worker: Home, Professor: Home |  |
| `ask.ts` | Ask for a survey after an exam | `ask()` | 21 |  |  |

## apps/functions/actions/hiring

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `apply.ts` | Apply for a job | `apply()` | 21 | Student worker: Hours |  |
| `hire.ts` | Hire someone | `hire()` | 21 | Coordinator: People |  |
| `post.ts` | Post a job | `post()` | 21 | One class: Team, Coordinator: People |  |

## apps/functions/actions/hours

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `apply.ts` | Move the hours | `apply()` | 14 |  |  |
| `move.ts` | Ask to move unfinished time to another week | `move()` | 14 | Student worker: Hours, Professor: Work, Coordinator: Requests |  |
| `otherJob.ts` | Tell about another campus job | `otherJob()` | 14 | Student worker: Hours, TA: Hours |  |

## apps/functions/actions/messages

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `edit.ts` | Change or withdraw a message | `edit()` | 17 | Student worker: Inbox, Professor: Inbox, Coordinator: Inbox, TA: Home |  |
| `send.ts` | Send a message | `send()` | 17 | Student worker: Inbox, Professor: Inbox, Coordinator: Inbox, TA: Home |  |

## apps/functions/actions/money

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `budget.ts` | Set or change the budget | `budget()` | 7 | Coordinator: Money, University: Departments |  |
| `estimate.ts` | Estimate back pay after a late raise | `estimate()` | 16 |  |  |
| `payroll.ts` | Enter payroll's figure | `payroll()` | 16 | Coordinator: Money |  |
| `rate.ts` | Change pay | `rate()` | 7 | Coordinator: Money |  |

## apps/functions/actions/people

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `add.ts` | Add a person | `add()` | 5 | Coordinator: People |  |
| `allow.ts` | Give a permission | `allow()` | 5 | University: Access, Coordinator: People |  |
| `closeUniversity.ts` | Export and delete a university | `closeUniversity()` | 19 | University: Records |  |
| `complete.ts` | Complete my profile | `complete()` | 7 | Student worker: Profile, TA: Profile, Professor: Profile |  |
| `end.ts` | End a job and free its shifts | `end()` | 15 | Coordinator: People |  |
| `export.ts` | Download my own records | `export()` | 19 | Student worker: Profile, TA: Profile, Professor: Profile, Coordinator: Profile |  |
| `join.ts` | Link a second login | `join()` | 5 | University: Access |  |
| `keep.ts` | Keep records for a legal case | `keep()` | 19 | University: Records |  |
| `merge.ts` | Join two records of one person | `merge()` | 19 | University: Access |  |
| `purge.ts` | Delete records whose time is over | `purge()` | 19 |  |  |
| `standin.ts` | Choose a stand-in | `standin()` | 5 | Coordinator: Setup |  |
| `star.ts` | Star someone | `star()` | 11 | One class: Team |  |
| `state.ts` | Confirm I'm not in this class | `state()` | 11 | Student worker: Exams |  |
| `support.ts` | Let Quarters support in, for a short time | `support()` | 19 | University: Access |  |

## apps/functions/actions/plan

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `change.ts` | Change the plan | `change()` | 20 | Quarters owner: Universities |  |

## apps/functions/actions/requests

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `ask.ts` | Ask for something from the list | `ask()` | 12 | Student worker: Inbox, Professor: Inbox, TA: Work |  |
| `decide.ts` | Decide a request | `decide()` | 12 | Coordinator: Requests, Professor: Inbox, University: Inbox, Student worker: Inbox |  |
| `expire.ts` | Close a request that nobody decided | `expire()` | 12 |  |  |
| `outside.ts` | Finish an open question after leaving | `outside()` | 14 | Someone who left: My question |  |

## apps/functions/actions/settings

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `change.ts` | Change a setting | `change()` | 3 | Coordinator: Setup, University: Rules |  |

## apps/functions/actions/shifts

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `addTa.ts` | Add my TA | `addTa()` | 11 | Professor: Exams, One class: Team |  |
| `answer.ts` | Say yes or no | `answer()` | 11 | Student worker: Inbox, Student worker: Home |  |
| `askOver.ts` | Ask for a shift above 20 hours | `askOver()` | 14 | Student worker: Exams |  |
| `backup.ts` | Be a backup | `backup()` | 11 | Student worker: Exams |  |
| `claim.ts` | Claim a shift | `claim()` | 9 | Student worker: Exams, Student worker: Home |  |
| `cover.ts` | Give the spot to a backup, or open it | `cover()` | 9 |  |  |
| `drop.ts` | Drop a shift | `drop()` | 9 | Student worker: Shifts |  |
| `extend.ts` | Extend a running exam | `extend()` | 15 | Professor: Check-in |  |
| `handover.ts` | Hand a shift over, midway or from the start | `handover()` | 14 | Professor: Check-in, Coordinator: Staffing |  |
| `interest.ts` | Be told when a spot opens | `interest()` | 9 | Student worker: Exams |  |
| `invite.ts` | Ask one person | `invite()` | 11 | Coordinator: Staffing |  |
| `leaveList.ts` | Leave a backup or interested list | `leaveList()` | 11 | Student worker: Exams |  |
| `letGo.ts` | Take someone off a backup list | `letGo()` | 11 |  |  |
| `makeRoom.ts` | Make room, then give the shift | `makeRoom()` | 14 |  |  |
| `open.ts` | Open shifts to claim | `open()` | 8 |  |  |
| `recheck.ts` | Check shifts again after a change | `recheck()` | 11 |  |  |
| `remove.ts` | Take someone off | `remove()` | 11 | Professor: Exams, Coordinator: Staffing |  |

## apps/functions/actions/timers

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `nightly.ts` | Check all of the day's records | `nightly()` | 10 |  |  |
| `set.ts` | Set or clear a timer | `set()` | 6 |  |  |
| `watch.ts` | Notice a job that never ran | `watch()` | 6 |  |  |

## apps/functions/actions/uploads

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `accept.ts` | Accept a checked list | `accept()` | 13 | Coordinator: Setup, University: Connections |  |
| `acceptPlan.ts` | Accept a checked syllabus or schedule | `acceptPlan()` | 13 | One class: Setup, Coordinator: Setup |  |
| `load.ts` | Check an uploaded list | `load()` | 13 | Coordinator: Setup, One class: Setup, University: Connections |  |

## apps/functions/actions/work

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `access.ts` | Ask for course access | `access()` | 12 | Student worker: Work, TA: Work |  |
| `decide.ts` | Approve or correct time | `decide()` | 12 | Professor: Work, One class: Work, Coordinator: Staffing |  |
| `emergency.ts` | Open emergency grading | `emergency()` | 12 | Coordinator: Staffing |  |
| `expect.ts` | Open the report of the week | `expect()` | 12 |  |  |
| `finish.ts` | Finish a piece of work | `finish()` | 12 | Student worker: Work, TA: Work, Professor: Work |  |
| `grant.ts` | Give or end course access | `grant()` | 12 |  |  |
| `handover.ts` | Hand unfinished work to someone else | `handover()` | 12 | One class: Work, Coordinator: Staffing |  |
| `log.ts` | Log time | `log()` | 12 | Student worker: Work, TA: Work |  |
| `plan.ts` | Give out work | `plan()` | 12 | One class: Work, Professor: Work, Coordinator: Staffing |  |
| `submit.ts` | Send the week for approval | `submit()` | 12 | Student worker: Work, TA: Work |  |

## apps/functions/gate

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `errors.ts` | Clear words when something is refused | `sorry()` | 3 |  |  |
| `gate.ts` | Who, allowed, seen before, one save | `gate()` | 3 |  |  |
| `limits.ts` | Not too many tries in a short time | `tooMany()` | 3 |  |  |
| `locks.ts` | Always in the same order | `lock()` | 3 |  |  |
| `log.ts` | What happened, without private details | `note()` | 3 |  |  |
| `receipts.ts` | A double tap counts once | `receipt()` | 3 |  |  |

## apps/functions/pages/class

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `exams.ts` | Everything the screen Exams shows, in one question | `exams()` | 8 | One class: Exams |  |
| `overview.ts` | Everything the screen Overview shows, in one question | `overview()` | 12 | One class: Overview |  |
| `setup.ts` | Everything the screen Setup shows, in one question | `setup()` | 7 | One class: Setup |  |
| `team.ts` | Everything the screen Team shows, in one question | `team()` | 11 | One class: Team |  |
| `work.ts` | Everything the screen Work shows, in one question | `work()` | 12 | One class: Work |  |

## apps/functions/pages/coordinator

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `home.ts` | Everything the screen Home shows, in one question | `home()` | 17 | Coordinator: Home |  |
| `inbox.ts` | Everything the screen Inbox shows, in one question | `inbox()` | 17 | Coordinator: Inbox |  |
| `money.ts` | Everything the screen Money shows, in one question | `money()` | 16 | Coordinator: Money |  |
| `people.ts` | Everything the screen People shows, in one question | `people()` | 19 | Coordinator: People |  |
| `reports.ts` | Everything the screen Reports shows, in one question | `reports()` | 16 | Coordinator: Reports |  |
| `requests.ts` | Everything the screen Requests shows, in one question | `requests()` | 14 | Coordinator: Requests |  |
| `setup.ts` | Everything the screen Setup shows, in one question | `setup()` | 7 | Coordinator: Setup |  |
| `staffing.ts` | Everything the screen Staffing shows, in one question | `staffing()` | 11 | Coordinator: Staffing |  |

## apps/functions/pages/former

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `myQuestion.ts` | Everything the screen My question shows, in one question | `myQuestion()` | 14 | Someone who left: My question |  |

## apps/functions/pages/lead

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `myRoom.ts` | Everything the screen My room shows, in one question | `myRoom()` | 10 | Room lead: My room |  |

## apps/functions/pages/owner

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `home.ts` | Everything the screen Home shows, in one question | `home()` | 20 | Quarters owner: Home |  |
| `inbox.ts` | Everything the screen Inbox shows, in one question | `inbox()` | 17 | Quarters owner: Inbox |  |
| `jobs.ts` | Everything the screen Jobs shows, in one question | `jobs()` | 20 | Quarters owner: Jobs |  |
| `releases.ts` | Everything the screen Releases shows, in one question | `releases()` | 20 | Quarters owner: Releases |  |
| `support.ts` | Everything the screen Support shows, in one question | `support()` | 20 | Quarters owner: Support |  |
| `universities.ts` | Everything the screen Universities shows, in one question | `universities()` | 20 | Quarters owner: Universities |  |

## apps/functions/pages/professor

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `calendar.ts` | Everything the screen Calendar shows, in one question | `calendar()` | 7 | Professor: Calendar |  |
| `checkIn.ts` | Everything the screen Check-in shows, in one question | `checkIn()` | 10 | Professor: Check-in |  |
| `courses.ts` | Everything the screen Courses shows, in one question | `courses()` | 7 | Professor: Courses |  |
| `exams.ts` | Everything the screen Exams shows, in one question | `exams()` | 8 | Professor: Exams |  |
| `home.ts` | Everything the screen Home shows, in one question | `home()` | 17 | Professor: Home |  |
| `inbox.ts` | Everything the screen Inbox shows, in one question | `inbox()` | 17 | Professor: Inbox |  |
| `work.ts` | Everything the screen Work shows, in one question | `work()` | 12 | Professor: Work |  |

## apps/functions/pages/reader

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `safeReports.ts` | Everything the screen Safe reports shows, in one question | `safeReports()` | 18 | Report reader: Safe reports |  |

## apps/functions/pages/shared

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `profile.ts` | Everything the screen Profile shows, in one question | `profile()` | 5 | Student worker: Profile, TA: Profile, Professor: Profile, Coordinator: Profile, University: Profile, Quarters owner: Profile |  |
| `settings.ts` | Everything the screen Settings shows, in one question | `settings()` | 6 | Student worker: Settings, TA: Settings, Professor: Settings, Coordinator: Settings, University: Settings, Quarters owner: Settings |  |

## apps/functions/pages/student

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `calendar.ts` | Everything the screen Calendar shows, in one question | `calendar()` | 9 | Student worker: Calendar |  |
| `exams.ts` | Everything the screen Exams shows, in one question | `exams()` | 9 | Student worker: Exams |  |
| `home.ts` | Everything the screen Home shows, in one question | `home()` | 17 | Student worker: Home |  |
| `hours.ts` | Everything the screen Hours shows, in one question | `hours()` | 10 | Student worker: Hours |  |
| `inbox.ts` | Everything the screen Inbox shows, in one question | `inbox()` | 17 | Student worker: Inbox |  |
| `shifts.ts` | Everything the screen Shifts shows, in one question | `shifts()` | 10 | Student worker: Shifts |  |
| `work.ts` | Everything the screen Work shows, in one question | `work()` | 12 | Student worker: Work |  |

## apps/functions/pages/ta

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `home.ts` | Everything the screen Home shows, in one question | `home()` | 17 | TA: Home |  |
| `hours.ts` | Everything the screen Hours shows, in one question | `hours()` | 10 | TA: Hours |  |
| `work.ts` | Everything the screen Work shows, in one question | `work()` | 12 | TA: Work |  |

## apps/functions/pages/university

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `access.ts` | Everything the screen Access shows, in one question | `access()` | 5 | University: Access |  |
| `connections.ts` | Everything the screen Connections shows, in one question | `connections()` | 13 | University: Connections |  |
| `departments.ts` | Everything the screen Departments shows, in one question | `departments()` | 19 | University: Departments |  |
| `home.ts` | Everything the screen Home shows, in one question | `home()` | 19 | University: Home |  |
| `inbox.ts` | Everything the screen Inbox shows, in one question | `inbox()` | 17 | University: Inbox |  |
| `records.ts` | Everything the screen Records shows, in one question | `records()` | 19 | University: Records |  |
| `rules.ts` | Everything the screen Rules shows, in one question | `rules()` | 19 | University: Rules |  |

## apps/web/src/api

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `client.ts` | Calls an action or a page | `client()` | 4 |  |  |

## apps/web/src/app

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `App.tsx` | Starts the app | `App()` | 4 |  |  |
| `device.ts` | Phone, tablet, laptop, folding phones | `device()` | 4 |  |  |
| `Menu.tsx` | Side menu on laptops, bar on phones | `Menu()` | 4 |  |  |
| `offline.ts` | Keeps a check-in until there is signal | `offline()` | 4 |  |  |
| `routes.ts` | Which address opens which screen | `routes()` | 4 |  |  |

## apps/web/src/auth

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `session.ts` | Stays signed in, and signs out | `session()` | 5 |  |  |
| `SignIn.tsx` | Sign in | `SignIn()` | 5 |  |  |

## apps/web/src/look

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `colors.css` | Horizon colors and sizes from the mockup |  | 4 |  |  |

## apps/web/src/parts

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `Button.tsx` | Buttons in every size | `Button()` | 4 |  |  |
| `Calendar.tsx` | Day, week and month | `Calendar()` | 4 |  |  |
| `Card.tsx` | White cards on the light ground | `Card()` | 4 |  |  |
| `Chart.tsx` | Bars and lines | `Chart()` | 4 |  |  |
| `Dial.tsx` | The ring for hours and progress | `Dial()` | 4 |  |  |
| `Empty.tsx` | Nothing here yet, and what to do | `Empty()` | 4 |  |  |
| `Field.tsx` | Text, number, date and time | `Field()` | 4 |  |  |
| `Filter.tsx` | Class, day and state | `Filter()` | 4 |  |  |
| `Hero.tsx` | The blue card on top of Home | `Hero()` | 4 |  |  |
| `List.tsx` | Rows with an icon, a state and an arrow | `List()` | 4 |  |  |
| `Loading.tsx` | While something loads | `Loading()` | 4 |  |  |
| `Person.tsx` | Photo or drawn face, and name | `Person()` | 4 |  |  |
| `Problem.tsx` | What went wrong, and how to fix it | `Problem()` | 4 |  |  |
| `Search.tsx` | Search on every page | `Search()` | 4 |  |  |
| `Sheet.tsx` | The panel that slides in to confirm | `Sheet()` | 4 |  |  |
| `Steps.tsx` | Setup, one step after another | `Steps()` | 4 |  |  |
| `Swipe.tsx` | Swipe and arrows, no scroll bars | `Swipe()` | 4 |  |  |
| `Switch.tsx` | On and off | `Switch()` | 4 |  |  |
| `Table.tsx` | Numbers that line up | `Table()` | 4 |  |  |
| `Tabs.tsx` | Open, interested, backup | `Tabs()` | 4 |  |  |
| `Toast.tsx` | Done, and undo | `Toast()` | 4 |  |  |
| `Upload.tsx` | Drop a file, see its mistakes | `Upload()` | 4 |  |  |

## apps/web/src/screens/class

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `Exams.tsx` | The screen Exams | `Exams()` | 8 | One class: Exams |  |
| `Overview.tsx` | The screen Overview | `Overview()` | 12 | One class: Overview |  |
| `Setup.tsx` | The screen Setup | `Setup()` | 7 | One class: Setup |  |
| `Team.tsx` | The screen Team | `Team()` | 11 | One class: Team |  |
| `Work.tsx` | The screen Work | `Work()` | 12 | One class: Work |  |

## apps/web/src/screens/coordinator

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `Home.tsx` | The screen Home | `Home()` | 17 | Coordinator: Home |  |
| `Inbox.tsx` | The screen Inbox | `Inbox()` | 17 | Coordinator: Inbox |  |
| `Money.tsx` | The screen Money | `Money()` | 16 | Coordinator: Money |  |
| `People.tsx` | The screen People | `People()` | 19 | Coordinator: People |  |
| `Reports.tsx` | The screen Reports | `Reports()` | 16 | Coordinator: Reports |  |
| `Requests.tsx` | The screen Requests | `Requests()` | 14 | Coordinator: Requests |  |
| `Setup.tsx` | The screen Setup | `Setup()` | 7 | Coordinator: Setup |  |
| `Staffing.tsx` | The screen Staffing | `Staffing()` | 11 | Coordinator: Staffing |  |

## apps/web/src/screens/former

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `MyQuestion.tsx` | The screen My question | `MyQuestion()` | 14 | Someone who left: My question |  |

## apps/web/src/screens/lead

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `MyRoom.tsx` | The screen My room | `MyRoom()` | 10 | Room lead: My room |  |

## apps/web/src/screens/owner

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `Home.tsx` | The screen Home | `Home()` | 20 | Quarters owner: Home |  |
| `Inbox.tsx` | The screen Inbox | `Inbox()` | 17 | Quarters owner: Inbox |  |
| `Jobs.tsx` | The screen Jobs | `Jobs()` | 20 | Quarters owner: Jobs |  |
| `Releases.tsx` | The screen Releases | `Releases()` | 20 | Quarters owner: Releases |  |
| `Support.tsx` | The screen Support | `Support()` | 20 | Quarters owner: Support |  |
| `Universities.tsx` | The screen Universities | `Universities()` | 20 | Quarters owner: Universities |  |

## apps/web/src/screens/professor

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `Calendar.tsx` | The screen Calendar | `Calendar()` | 7 | Professor: Calendar |  |
| `CheckIn.tsx` | The screen Check-in | `CheckIn()` | 10 | Professor: Check-in |  |
| `Courses.tsx` | The screen Courses | `Courses()` | 7 | Professor: Courses |  |
| `Exams.tsx` | The screen Exams | `Exams()` | 8 | Professor: Exams |  |
| `Home.tsx` | The screen Home | `Home()` | 17 | Professor: Home |  |
| `Inbox.tsx` | The screen Inbox | `Inbox()` | 17 | Professor: Inbox |  |
| `Work.tsx` | The screen Work | `Work()` | 12 | Professor: Work |  |

## apps/web/src/screens/reader

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `SafeReports.tsx` | The screen Safe reports | `SafeReports()` | 18 | Report reader: Safe reports |  |

## apps/web/src/screens/shared

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `Profile.tsx` | The screen Profile | `Profile()` | 5 | Student worker: Profile, TA: Profile, Professor: Profile, Coordinator: Profile, University: Profile, Quarters owner: Profile |  |
| `Settings.tsx` | The screen Settings | `Settings()` | 6 | Student worker: Settings, TA: Settings, Professor: Settings, Coordinator: Settings, University: Settings, Quarters owner: Settings |  |

## apps/web/src/screens/student

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `Calendar.tsx` | The screen Calendar | `Calendar()` | 9 | Student worker: Calendar |  |
| `Exams.tsx` | The screen Exams | `Exams()` | 9 | Student worker: Exams |  |
| `Home.tsx` | The screen Home | `Home()` | 17 | Student worker: Home |  |
| `Hours.tsx` | The screen Hours | `Hours()` | 10 | Student worker: Hours |  |
| `Inbox.tsx` | The screen Inbox | `Inbox()` | 17 | Student worker: Inbox |  |
| `Shifts.tsx` | The screen Shifts | `Shifts()` | 10 | Student worker: Shifts |  |
| `Work.tsx` | The screen Work | `Work()` | 12 | Student worker: Work |  |

## apps/web/src/screens/ta

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `Home.tsx` | The screen Home | `Home()` | 17 | TA: Home |  |
| `Hours.tsx` | The screen Hours | `Hours()` | 10 | TA: Hours |  |
| `Work.tsx` | The screen Work | `Work()` | 12 | TA: Work |  |

## apps/web/src/screens/university

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `Access.tsx` | The screen Access | `Access()` | 5 | University: Access |  |
| `Connections.tsx` | The screen Connections | `Connections()` | 13 | University: Connections |  |
| `Departments.tsx` | The screen Departments | `Departments()` | 19 | University: Departments |  |
| `Home.tsx` | The screen Home | `Home()` | 19 | University: Home |  |
| `Inbox.tsx` | The screen Inbox | `Inbox()` | 17 | University: Inbox |  |
| `Records.tsx` | The screen Records | `Records()` | 19 | University: Records |  |
| `Rules.tsx` | The screen Rules | `Rules()` | 19 | University: Rules |  |

## apps/web/src

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `strings.json` | Every text of the app |  | 4 |  |  |

## engines/alerts

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `alertChoice.ts` | Reads and writes: Alert choice | `readAlertChoice()`, `writeAlertChoice()` | 6 |  |  |
| `calendarLink.ts` | Reads and writes: Calendar link | `readCalendarLink()`, `writeCalendarLink()` | 6 |  |  |
| `delivery.ts` | Reads and writes: Delivery | `readDelivery()`, `writeDelivery()` | 6 |  |  |
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 6 |  |  |
| `rules.ts` | Yes or no: phone, email and calendar, after saving | one small function for each rule | 6 |  |  |

## engines/calendar

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `busyTime.ts` | Reads and writes: Busy time | `readBusyTime()`, `writeBusyTime()` | 7 |  |  |
| `holiday.ts` | Reads and writes: Holiday | `readHoliday()`, `writeHoliday()` | 7 |  |  |
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 7 |  |  |
| `payPeriod.ts` | Reads and writes: Pay period | `readPayPeriod()`, `writePayPeriod()` | 7 |  |  |
| `rules.ts` | Yes or no: free time, holidays and pay dates | one small function for each rule | 7 |  |  |

## engines/cases

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `case.ts` | Reads and writes: Case | `readCase()`, `writeCase()` | 18 |  |  |
| `caseReader.ts` | Reads and writes: Case reader | `readCaseReader()`, `writeCaseReader()` | 18 |  |  |
| `caseSubject.ts` | Reads and writes: Case subject | `readCaseSubject()`, `writeCaseSubject()` | 18 |  |  |
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 18 |  |  |
| `rules.ts` | Yes or no: concerns only a chosen person can read | one small function for each rule | 18 |  |  |

## engines/checkin

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `attendance.ts` | Reads and writes: Attendance | `readAttendance()`, `writeAttendance()` | 10 |  |  |
| `checkInWindow.ts` | Reads and writes: Check-in window | `readCheckInWindow()`, `writeCheckInWindow()` | 10 |  |  |
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 10 |  |  |
| `rules.ts` | Yes or no: codes, arrivals, departures and walk-ins | one small function for each rule | 10 |  |  |
| `scan.ts` | Reads and writes: Scan | `readScan()`, `writeScan()` | 10 |  |  |

## engines/events

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `event.ts` | Reads and writes: Event | `readEvent()`, `writeEvent()` | 7 |  |  |
| `group.ts` | Reads and writes: Group | `readGroup()`, `writeGroup()` | 7 |  |  |
| `groupPlan.ts` | Reads and writes: Group plan | `readGroupPlan()`, `writeGroupPlan()` | 7 |  |  |
| `host.ts` | Reads and writes: Host | `readHost()`, `writeHost()` | 7 |  |  |
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 7 |  |  |
| `placePlan.ts` | Reads and writes: Place plan | `readPlacePlan()`, `writePlacePlan()` | 7 |  |  |
| `roomCount.ts` | Reads and writes: Room count | `readRoomCount()`, `writeRoomCount()` | 7 |  |  |
| `roomLead.ts` | Reads and writes: Room lead | `readRoomLead()`, `writeRoomLead()` | 7 |  |  |
| `rules.ts` | Yes or no: what happens, when, where and who leads it | one small function for each rule | 7 |  |  |
| `staffingProposal.ts` | Reads and writes: Staffing proposal | `readStaffingProposal()`, `writeStaffingProposal()` | 7 |  |  |

## engines/feedback

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 21 |  |  |
| `rules.ts` | Yes or no: surveys. off until a university agrees | one small function for each rule | 21 |  |  |
| `score.ts` | Reads and writes: Score | `readScore()`, `writeScore()` | 21 |  |  |
| `survey.ts` | Reads and writes: Survey | `readSurvey()`, `writeSurvey()` | 21 |  |  |

## engines/hiring

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `application.ts` | Reads and writes: Application | `readApplication()`, `writeApplication()` | 21 |  |  |
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 21 |  |  |
| `jobPost.ts` | Reads and writes: Job post | `readJobPost()`, `writeJobPost()` | 21 |  |  |
| `rules.ts` | Yes or no: job posts and applications | one small function for each rule | 21 |  |  |

## engines/history

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `historyEntry.ts` | Reads and writes: History entry | `readHistoryEntry()`, `writeHistoryEntry()` | 3 |  |  |
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 3 |  |  |
| `rules.ts` | Yes or no: who changed what, never edited | one small function for each rule | 3 |  |  |

## engines/hours

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `correction.ts` | Reads and writes: Correction | `readCorrection()`, `writeCorrection()` | 8 |  |  |
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 8 |  |  |
| `personWeek.ts` | Reads and writes: Person week | `readPersonWeek()`, `writePersonWeek()` | 8 |  |  |
| `plannedTime.ts` | Reads and writes: Planned time | `readPlannedTime()`, `writePlannedTime()` | 8 |  |  |
| `rules.ts` | Yes or no: one ledger for each person and week | one small function for each rule | 8 |  |  |
| `workedTime.ts` | Reads and writes: Worked time | `readWorkedTime()`, `writeWorkedTime()` | 8 |  |  |

## engines/messages

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `conversation.ts` | Reads and writes: Conversation | `readConversation()`, `writeConversation()` | 17 |  |  |
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 17 |  |  |
| `message.ts` | Reads and writes: Message | `readMessage()`, `writeMessage()` | 17 |  |  |
| `messageVersion.ts` | Reads and writes: Message version | `readMessageVersion()`, `writeMessageVersion()` | 17 |  |  |
| `rules.ts` | Yes or no: conversations and announcements | one small function for each rule | 17 |  |  |

## engines/money

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `budget.ts` | Reads and writes: Budget | `readBudget()`, `writeBudget()` | 7 |  |  |
| `cost.ts` | Reads and writes: Cost | `readCost()`, `writeCost()` | 7 |  |  |
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 7 |  |  |
| `payRate.ts` | Reads and writes: Pay rate | `readPayRate()`, `writePayRate()` | 7 |  |  |
| `rules.ts` | Yes or no: one budget, one record for each cost | one small function for each rule | 7 |  |  |

## engines/people

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 5 |  |  |
| `job.ts` | Reads and writes: Job | `readJob()`, `writeJob()` | 5 |  |  |
| `legalHold.ts` | Reads and writes: Legal hold | `readLegalHold()`, `writeLegalHold()` | 5 |  |  |
| `login.ts` | Reads and writes: Login | `readLogin()`, `writeLogin()` | 5 |  |  |
| `permission.ts` | Reads and writes: Permission | `readPermission()`, `writePermission()` | 5 |  |  |
| `person.ts` | Reads and writes: Person | `readPerson()`, `writePerson()` | 5 |  |  |
| `rules.ts` | Yes or no: one record for each person, their jobs and what they may do | one small function for each rule | 5 |  |  |
| `standIn.ts` | Reads and writes: Stand-in | `readStandIn()`, `writeStandIn()` | 5 |  |  |
| `star.ts` | Reads and writes: Star | `readStar()`, `writeStar()` | 5 |  |  |
| `statement.ts` | Reads and writes: Statement | `readStatement()`, `writeStatement()` | 5 |  |  |

## engines/plan

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 20 |  |  |
| `plan.ts` | Reads and writes: Plan | `readPlan()`, `writePlan()` | 20 |  |  |
| `rules.ts` | Yes or no: what a university pays for quarters | one small function for each rule | 20 |  |  |

## engines/requests

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `approval.ts` | Reads and writes: Approval | `readApproval()`, `writeApproval()` | 12 |  |  |
| `caseLink.ts` | Reads and writes: Case link | `readCaseLink()`, `writeCaseLink()` | 12 |  |  |
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 12 |  |  |
| `request.ts` | Reads and writes: Request | `readRequest()`, `writeRequest()` | 12 |  |  |
| `rules.ts` | Yes or no: questions and approvals, with a deadline | one small function for each rule | 12 |  |  |

## engines/settings

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 3 |  |  |
| `rules.ts` | Yes or no: every number that can change, with its date | one small function for each rule | 3 |  |  |
| `settingVersion.ts` | Reads and writes: Setting version | `readSettingVersion()`, `writeSettingVersion()` | 3 |  |  |

## engines/shifts

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `backupPlace.ts` | Reads and writes: Backup place | `readBackupPlace()`, `writeBackupPlace()` | 8 |  |  |
| `claimHold.ts` | Reads and writes: Claim hold | `readClaimHold()`, `writeClaimHold()` | 8 |  |  |
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 8 |  |  |
| `interest.ts` | Reads and writes: Interest | `readInterest()`, `writeInterest()` | 8 |  |  |
| `invite.ts` | Reads and writes: Invite | `readInvite()`, `writeInvite()` | 8 |  |  |
| `rules.ts` | Yes or no: who works when, and the backups | one small function for each rule | 8 |  |  |
| `shift.ts` | Reads and writes: Shift | `readShift()`, `writeShift()` | 8 |  |  |

## engines/timers

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 6 |  |  |
| `jobPiece.ts` | Reads and writes: Job piece | `readJobPiece()`, `writeJobPiece()` | 6 |  |  |
| `rules.ts` | Yes or no: opens, closes, reminds, and splits big jobs | one small function for each rule | 6 |  |  |
| `timer.ts` | Reads and writes: Timer | `readTimer()`, `writeTimer()` | 6 |  |  |

## engines/uploads

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `conflict.ts` | Reads and writes: Conflict | `readConflict()`, `writeConflict()` | 13 |  |  |
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 13 |  |  |
| `rules.ts` | Yes or no: lists and files, checked before they count | one small function for each rule | 13 |  |  |
| `upload.ts` | Reads and writes: Upload | `readUpload()`, `writeUpload()` | 13 |  |  |

## engines/work

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `accessGrant.ts` | Reads and writes: Access grant | `readAccessGrant()`, `writeAccessGrant()` | 12 |  |  |
| `dailyEntry.ts` | Reads and writes: Daily entry | `readDailyEntry()`, `writeDailyEntry()` | 12 |  |  |
| `decision.ts` | Reads and writes: Decision | `readDecision()`, `writeDecision()` | 12 |  |  |
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 12 |  |  |
| `rules.ts` | Yes or no: tasks given out, logged and approved | one small function for each rule | 12 |  |  |
| `task.ts` | Reads and writes: Task | `readTask()`, `writeTask()` | 12 |  |  |
| `weekReport.ts` | Reads and writes: Week report | `readWeekReport()`, `writeWeekReport()` | 12 |  |  |

## packs/proctoring

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `index.ts` | The only door to the pack |  | 8 |  |  |
| `staffing.ts` | How many people each room needs | `roomNeeds()`, `examNeeds()` | 8 |  |  |
| `words.ts` | ISA, exam, professor | `wordFor()` | 8 |  |  |

## platform/firebase

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `auth.ts` | Asks Firebase who is signed in | `whoIs()` | 5 |  |  |
| `email.ts` | Sends one email | `sendEmail()` | 6 |  |  |
| `files.ts` | Keeps uploaded files, and deletes them | `putFile()`, `dropFile()` | 13 |  |  |
| `push.ts` | Sends one phone alert | `sendPush()` | 6 |  |  |

## platform/postgres

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `connect.ts` | Opens the database, one save at a time | `connect()`, `inOneSave()` | 2 |  |  |
| `limits.sql` | No double booking, never above 20 hours |  | 2 |  |  |

## platform/postgres/tables

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `alerts.sql` | Tables for Alerts: Delivery, Alert choice, Calendar link |  | 2 |  |  |
| `calendar.sql` | Tables for Calendar: Busy time, Holiday, Pay period |  | 2 |  |  |
| `cases.sql` | Tables for Safe reports: Case, Case reader, Case subject |  | 2 |  |  |
| `checkin.sql` | Tables for Check-in: Scan, Attendance, Check-in window |  | 2 |  |  |
| `events.sql` | Tables for Events: Group, Group plan, Event, Place plan, Room count, Room lead, Staffing proposal, Host |  | 2 |  |  |
| `feedback.sql` | Tables for Feedback: Survey, Score |  | 2 |  |  |
| `hiring.sql` | Tables for Hiring: Job post, Application |  | 2 |  |  |
| `history.sql` | Tables for History: History entry |  | 2 |  |  |
| `hours.sql` | Tables for Hours: Planned time, Worked time, Correction, Person week |  | 2 |  |  |
| `messages.sql` | Tables for Messages: Conversation, Message, Message version |  | 2 |  |  |
| `money.sql` | Tables for Money: Budget, Cost, Pay rate |  | 2 |  |  |
| `people.sql` | Tables for People: Person, Login, Job, Permission, Stand-in, Statement, Legal hold, Star |  | 2 |  |  |
| `plan.sql` | Tables for Plan and price: Plan |  | 2 |  |  |
| `requests.sql` | Tables for Requests: Request, Approval, Case link |  | 2 |  |  |
| `settings.sql` | Tables for Settings: Setting version |  | 2 |  |  |
| `shifts.sql` | Tables for Shifts: Shift, Backup place, Interest, Invite, Claim hold |  | 2 |  |  |
| `timers.sql` | Tables for Timers: Timer, Job piece |  | 2 |  |  |
| `uploads.sql` | Tables for Uploads: Upload, Conflict |  | 2 |  |  |
| `work.sql` | Tables for Work: Task, Daily entry, Week report, Decision, Access grant |  | 2 |  |  |

## platform/postgres

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `update.ts` | Changes the tables step by step, never by hand | `update()` | 2 |  |  |
| `walls.sql` | One university can't read another |  | 2 |  |  |
