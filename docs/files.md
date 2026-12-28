# Every code file

Made by `pnpm map` from the design. Don't edit by hand. 480 files planned, 0 built. The picture of each screen is in `docs/architecture/screens`.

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
| `class.ts` | Add or change a class | `class()` | 7 | Coordinator: Setup, One class: Setup, Coordinator: Courses |  |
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
| `exams.ts` | Everything the page Exams shows, in one question | `exams()` | 8 | One class: Exams |  |
| `overview.ts` | Everything the page Overview shows, in one question | `overview()` | 12 | One class: Overview |  |
| `setup.ts` | Everything the page Setup shows, in one question | `setup()` | 7 | One class: Setup |  |
| `team.ts` | Everything the page Team shows, in one question | `team()` | 11 | One class: Team |  |
| `work.ts` | Everything the page Work shows, in one question | `work()` | 12 | One class: Work |  |

## apps/functions/pages/coordinator

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `courses.ts` | Everything the page Courses shows, in one question | `courses()` | 19 | Coordinator: Courses |  |
| `home.ts` | Everything the page Home shows, in one question | `home()` | 17 | Coordinator: Home |  |
| `money.ts` | Everything the page Money shows, in one question | `money()` | 16 | Coordinator: Money |  |
| `people.ts` | Everything the page People shows, in one question | `people()` | 19 | Coordinator: People |  |
| `reports.ts` | Everything the page Reports shows, in one question | `reports()` | 16 | Coordinator: Reports |  |
| `requests.ts` | Everything the page Requests shows, in one question | `requests()` | 14 | Coordinator: Requests |  |
| `setup.ts` | Everything the page Setup shows, in one question | `setup()` | 7 | Coordinator: Setup |  |
| `staffing.ts` | Everything the page Staffing shows, in one question | `staffing()` | 11 | Coordinator: Staffing |  |

## apps/functions/pages/everyone

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `inbox.ts` | Everything the page Inbox shows, in one question | `inbox()` | 17 | Student worker: Inbox, Professor: Inbox, Coordinator: Inbox, University: Inbox, Quarters owner: Inbox |  |
| `profile.ts` | Everything the page Profile shows, in one question | `profile()` | 5 | Student worker: Profile, TA: Profile, Professor: Profile, Coordinator: Profile, University: Profile, Quarters owner: Profile |  |
| `settings.ts` | Everything the page Settings shows, in one question | `settings()` | 6 | Student worker: Settings, TA: Settings, Professor: Settings, Coordinator: Settings, University: Settings, Quarters owner: Settings |  |

## apps/functions/pages/former

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `myQuestion.ts` | Everything the page My question shows, in one question | `myQuestion()` | 14 | Someone who left: My question |  |

## apps/functions/pages/lead

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `myRoom.ts` | Everything the page My room shows, in one question | `myRoom()` | 10 | Room lead: My room |  |

## apps/functions/pages/owner

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `home.ts` | Everything the page Home shows, in one question | `home()` | 20 | Quarters owner: Home |  |
| `jobs.ts` | Everything the page Jobs shows, in one question | `jobs()` | 20 | Quarters owner: Jobs |  |
| `releases.ts` | Everything the page Releases shows, in one question | `releases()` | 20 | Quarters owner: Releases |  |
| `support.ts` | Everything the page Support shows, in one question | `support()` | 20 | Quarters owner: Support |  |
| `universities.ts` | Everything the page Universities shows, in one question | `universities()` | 20 | Quarters owner: Universities |  |

## apps/functions/pages/professor

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `calendar.ts` | Everything the page Calendar shows, in one question | `calendar()` | 7 | Professor: Calendar |  |
| `checkIn.ts` | Everything the page Check-in shows, in one question | `checkIn()` | 10 | Professor: Check-in |  |
| `courses.ts` | Everything the page Courses shows, in one question | `courses()` | 7 | Professor: Courses |  |
| `exams.ts` | Everything the page Exams shows, in one question | `exams()` | 8 | Professor: Exams |  |
| `home.ts` | Everything the page Home shows, in one question | `home()` | 17 | Professor: Home |  |
| `work.ts` | Everything the page Work shows, in one question | `work()` | 12 | Professor: Work |  |

## apps/functions/pages/reader

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `safeReports.ts` | Everything the page Safe reports shows, in one question | `safeReports()` | 18 | Report reader: Safe reports |  |

## apps/functions/pages/student

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `calendar.ts` | Everything the page Calendar shows, in one question | `calendar()` | 9 | Student worker: Calendar |  |
| `exams.ts` | Everything the page Exams shows, in one question | `exams()` | 9 | Student worker: Exams |  |
| `home.ts` | Everything the page Home shows, in one question | `home()` | 17 | Student worker: Home |  |
| `hours.ts` | Everything the page Hours shows, in one question | `hours()` | 10 | TA: Hours, Student worker: Hours |  |
| `shifts.ts` | Everything the page Shifts shows, in one question | `shifts()` | 10 | Student worker: Shifts |  |
| `work.ts` | Everything the page Work shows, in one question | `work()` | 12 | TA: Work, Student worker: Work |  |

## apps/functions/pages/ta

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `home.ts` | Everything the page Home shows, in one question | `home()` | 17 | TA: Home |  |

## apps/functions/pages/university

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `access.ts` | Everything the page Access shows, in one question | `access()` | 5 | University: Access |  |
| `connections.ts` | Everything the page Connections shows, in one question | `connections()` | 13 | University: Connections |  |
| `departments.ts` | Everything the page Departments shows, in one question | `departments()` | 19 | University: Departments |  |
| `home.ts` | Everything the page Home shows, in one question | `home()` | 19 | University: Home |  |
| `records.ts` | Everything the page Records shows, in one question | `records()` | 19 | University: Records |  |
| `rules.ts` | Everything the page Rules shows, in one question | `rules()` | 19 | University: Rules |  |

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

## apps/web/src/frames

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `CalendarFrame.tsx` | Day, week and month | `CalendarFrame()` | 4 |  |  |
| `ClassFrame.tsx` | One class with its five tabs | `ClassFrame()` | 4 |  |  |
| `HomeFrame.tsx` | Home, for every role | `HomeFrame()` | 4 |  |  |
| `ListFrame.tsx` | A list, and the open entry beside it | `ListFrame()` | 4 |  |  |
| `ProfileFrame.tsx` | Profile, for every role | `ProfileFrame()` | 4 |  |  |
| `StartFrame.tsx` | Sign in and first steps | `StartFrame()` | 4 |  |  |

## apps/web/src/look

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `colors.css` | Horizon colors and sizes from the mockup |  | 4 |  |  |

## apps/web/src/pages

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `class.ts` | Pages and tabs of: One class. Only a list of panels | `pages()` | 7 | One class: Overview, One class: Work, One class: Exams, One class: Team, One class: Setup |  |
| `coordinator.ts` | Pages and tabs of: Coordinator. Only a list of panels | `pages()` | 7 | Coordinator: Home, Coordinator: Courses, Coordinator: Staffing, Coordinator: People, Coordinator: Money, Coordinator: Requests, Coordinator: Inbox, Coordinator: Reports, Coordinator: Setup, Coordinator: Settings, Coordinator: Profile |  |
| `former.ts` | Pages and tabs of: Someone who left. Only a list of panels | `pages()` | 14 | Someone who left: My question |  |
| `lead.ts` | Pages and tabs of: Room lead. Only a list of panels | `pages()` | 10 | Room lead: My room |  |
| `owner.ts` | Pages and tabs of: Quarters owner. Only a list of panels | `pages()` | 17 | Quarters owner: Home, Quarters owner: Universities, Quarters owner: Jobs, Quarters owner: Support, Quarters owner: Releases, Quarters owner: Inbox, Quarters owner: Settings, Quarters owner: Profile |  |
| `professor.ts` | Pages and tabs of: Professor. Only a list of panels | `pages()` | 7 | Professor: Home, Professor: Exams, Professor: Calendar, Professor: Check-in, Professor: Work, Professor: Courses, Professor: Inbox, Professor: Settings, Professor: Profile |  |
| `reader.ts` | Pages and tabs of: Report reader. Only a list of panels | `pages()` | 18 | Report reader: Safe reports |  |
| `student.ts` | Pages and tabs of: Student worker. Only a list of panels | `pages()` | 9 | Student worker: Home, Student worker: Exams, Student worker: Shifts, Student worker: Work, Student worker: Hours, Student worker: Calendar, Student worker: Inbox, Student worker: Settings, Student worker: Profile |  |
| `ta.ts` | Pages and tabs of: TA. Only a list of panels | `pages()` | 10 | TA: Home, TA: Work, TA: Hours, TA: Settings, TA: Profile |  |
| `university.ts` | Pages and tabs of: University. Only a list of panels | `pages()` | 5 | University: Home, University: Departments, University: Access, University: Rules, University: Records, University: Inbox, University: Connections, University: Settings, University: Profile |  |

## apps/web/src/panels/account

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `AccessEndedAndRehire.tsx` | Access ended and rehire | `AccessEndedAndRehire()` | 5 |  |  |
| `IdentityReviewPending.tsx` | Identity review pending | `IdentityReviewPending()` | 5 |  |  |
| `LinkCampusIdentities.tsx` | Link campus identities | `LinkCampusIdentities()` | 5 | University: Settings, Coordinator: Settings, Student worker: Settings, Quarters owner: Settings, Professor: Settings |  |
| `Notifications.tsx` | Notifications | `Notifications()` | 6 | University: Settings, Coordinator: Settings, Student worker: Settings, Quarters owner: Settings, Professor: Settings |  |
| `PhotoAndContact.tsx` | Photo and contact | `PhotoAndContact()` | 5 | University: Settings, Coordinator: Settings, Student worker: Settings, Quarters owner: Settings, Professor: Settings |  |
| `PrivacyAndPolicies.tsx` | Privacy and policies | `PrivacyAndPolicies()` | 5 | University: Settings, Coordinator: Settings, Student worker: Settings, Quarters owner: Settings, Professor: Settings |  |
| `RoleAndDepartmentSwitch.tsx` | Role and department switch | `RoleAndDepartmentSwitch()` | 5 | Student worker: Settings, Professor: Settings, Coordinator: Settings |  |
| `SwitchOrSignOut.tsx` | Switch or sign out | `SwitchOrSignOut()` | 5 | University: Settings, Coordinator: Settings, Student worker: Settings, Quarters owner: Settings, Professor: Settings |  |
| `TextSizeAndContrast.tsx` | Text size and contrast | `TextSizeAndContrast()` | 4 | University: Settings, Coordinator: Settings, Student worker: Settings, Quarters owner: Settings, Professor: Settings |  |
| `UniversitySignIn.tsx` | University sign-in | `UniversitySignIn()` | 5 |  |  |
| `VerificationAndNotices.tsx` | Verification and notices | `VerificationAndNotices()` | 5 |  |  |
| `WhoSeesMyProfile.tsx` | Who sees my profile | `WhoSeesMyProfile()` | 5 | University: Settings, Coordinator: Settings, Student worker: Settings, Quarters owner: Settings, Professor: Settings |  |
| `WrongAccountOrNoAppointment.tsx` | Wrong account or no appointment | `WrongAccountOrNoAppointment()` | 5 |  |  |

## apps/web/src/panels/classes

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `ApproveTime.tsx` | Approve time | `ApproveTime()` | 12 | One class: Work, Professor: Work |  |
| `AssessmentDeclaration.tsx` | Assessment declaration | `AssessmentDeclaration()` | 7 | One class: Setup, Professor: Courses |  |
| `AssignTADuties.tsx` | Assign TA duties | `AssignTADuties()` | 12 | Professor: Work |  |
| `ChangedEntries.tsx` | Changed entries | `ChangedEntries()` | 12 | Professor: Work |  |
| `CourseTeam.tsx` | Course team | `CourseTeam()` | 11 | One class: Team, Professor: Courses |  |
| `CourseWorkloadPreview.tsx` | Course workload preview | `CourseWorkloadPreview()` | 12 | Professor: Courses |  |
| `EmergencyGradingRequest.tsx` | Emergency grading request | `EmergencyGradingRequest()` | 12 | Professor: Work |  |
| `EndOfTermReconciliation.tsx` | End-of-term reconciliation | `EndOfTermReconciliation()` | 12 | One class: Setup |  |
| `JobPosting.tsx` | Job posting | `JobPosting()` | 21 | Professor: Courses |  |
| `NominationRequest.tsx` | Nomination request | `NominationRequest()` | 11 | Professor: Exams |  |
| `OnePieceOfWorkInThePlan.tsx` | One piece of work in the plan | `OnePieceOfWorkInThePlan()` | 12 | One class: Overview |  |
| `ProgressOfOnePieceOfWork.tsx` | Progress of one piece of work | `ProgressOfOnePieceOfWork()` | 12 | One class: Team, One class: Work, Professor: Work |  |
| `SectionWorkspace.tsx` | Section workspace | `SectionWorkspace()` | 12 | One class: Overview |  |
| `SemesterAssignmentPlan.tsx` | Semester assignment plan | `SemesterAssignmentPlan()` | 12 | One class: Setup, Professor: Courses |  |
| `SmartCoursePlanning.tsx` | Smart course planning | `SmartCoursePlanning()` | 15 | One class: Setup, Professor: Courses |  |
| `SplitOrTransferTask.tsx` | Split or transfer task | `SplitOrTransferTask()` | 12 | One class: Work, Professor: Work |  |
| `TAsAndStudentWorkers.tsx` | TAs and student workers | `TAsAndStudentWorkers()` | 11 | One class: Team, Coordinator: People |  |
| `WeeklyApprovals.tsx` | Weekly approvals | `WeeklyApprovals()` | 12 | Professor: Work |  |

## apps/web/src/panels/department

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `AppointmentEditor.tsx` | Appointment editor | `AppointmentEditor()` | 19 | Coordinator: People |  |
| `ApprovalQueue.tsx` | Approval queue | `ApprovalQueue()` | 14 | Coordinator: Requests |  |
| `BackupOperations.tsx` | Backup operations | `BackupOperations()` | 11 | Coordinator: Staffing |  |
| `CapacityDecision.tsx` | Capacity decision | `CapacityDecision()` | 14 | Coordinator: Requests |  |
| `ChangeHistory.tsx` | Change history | `ChangeHistory()` | 16 | Coordinator: People, Coordinator: Reports |  |
| `ChoicesAndRemovals.tsx` | Choices and removals | `ChoicesAndRemovals()` | 11 | Coordinator: Staffing |  |
| `CourseAndSectionRegistry.tsx` | Course and section registry | `CourseAndSectionRegistry()` | 19 | Coordinator: People, Coordinator: Setup |  |
| `CoverageCalendar.tsx` | Coverage calendar | `CoverageCalendar()` | 11 | Coordinator: Staffing |  |
| `CoverAnExam.tsx` | Cover an exam | `CoverAnExam()` | 8 | One class: Exams, Coordinator: Staffing |  |
| `CustomizeOneGroupOfRules.tsx` | Customize, one group of rules | `CustomizeOneGroupOfRules()` | 7 | Coordinator: Setup |  |
| `CustomizeWorkersAtAnExam.tsx` | Customize, workers at an exam | `CustomizeWorkersAtAnExam()` | 7 | One class: Setup, Coordinator: Setup |  |
| `DepartmentStaff.tsx` | Department staff | `DepartmentStaff()` | 11 | Coordinator: People |  |
| `EnrollmentCensus.tsx` | Enrollment census | `EnrollmentCensus()` | 7 | Coordinator: Courses, Coordinator: Setup |  |
| `EveryoneSHours.tsx` | Everyone's hours | `EveryoneSHours()` | 19 | Coordinator: People |  |
| `ExamWithoutARoom.tsx` | Exam without a room | `ExamWithoutARoom()` | 15 | One class: Overview, Coordinator: Staffing |  |
| `GradingAndTimeSettings.tsx` | Grading and time settings | `GradingAndTimeSettings()` | 15 | Coordinator: Setup, Coordinator: Staffing |  |
| `ImportPreviewAndReconciliation.tsx` | Import preview and reconciliation | `ImportPreviewAndReconciliation()` | 13 | Coordinator: Setup |  |
| `InvestigationQueue.tsx` | Investigation queue | `InvestigationQueue()` | 19 | Coordinator: People |  |
| `LateChangeOrWalkIn.tsx` | Late change or walk-in | `LateChangeOrWalkIn()` | 14 | Coordinator: Requests, Coordinator: Staffing |  |
| `OnePerson.tsx` | One person | `OnePerson()` | 11 | One class: Team, Coordinator: People |  |
| `PolicyImpactAndRollout.tsx` | Policy impact and rollout | `PolicyImpactAndRollout()` | 7 | Coordinator: Setup, Coordinator: Staffing |  |
| `RecruitmentManagement.tsx` | Recruitment management | `RecruitmentManagement()` | 19 | Coordinator: People, Professor: Courses |  |
| `ReplaceProfessor.tsx` | Replace professor | `ReplaceProfessor()` | 7 | One class: Setup |  |
| `RosterAndScheduleImport.tsx` | Roster and schedule import | `RosterAndScheduleImport()` | 13 | Coordinator: Setup |  |
| `SetUpASemester.tsx` | Set up a semester | `SetUpASemester()` | 7 | Coordinator: Setup |  |
| `TemporaryDelegation.tsx` | Temporary delegation | `TemporaryDelegation()` | 8 | Coordinator: Setup, Coordinator: Staffing |  |
| `WorkloadAndGradingReview.tsx` | Workload and grading review | `WorkloadAndGradingReview()` | 19 | Coordinator: People |  |

## apps/web/src/panels/exams

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `DelegateAndFindSubstitute.tsx` | Delegate and find substitute | `DelegateAndFindSubstitute()` | 15 | Professor: Exams |  |
| `EmergencySupervision.tsx` | Emergency supervision | `EmergencySupervision()` | 15 | Professor: Check-in, Coordinator: Staffing |  |
| `ExamEditor.tsx` | Exam editor | `ExamEditor()` | 8 | One class: Exams, Professor: Exams |  |
| `ExamPlanOfTheDepartment.tsx` | Exam plan of the department | `ExamPlanOfTheDepartment()` | 8 | One class: Exams, Coordinator: Staffing |  |
| `ExtensionPreview.tsx` | Extension preview | `ExtensionPreview()` | 15 | Professor: Check-in |  |
| `FinishAnExam.tsx` | Finish an exam | `FinishAnExam()` | 8 | Professor: Check-in, Professor: Exams |  |
| `LeadARoom.tsx` | Lead a room, still to be drawn | `LeadARoom()` | 10 | Room lead: My room |  |
| `LiveCheckout.tsx` | Live checkout | `LiveCheckout()` | 10 | Professor: Check-in |  |
| `LiveExamControl.tsx` | Live exam control | `LiveExamControl()` | 10 | Professor: Check-in |  |
| `ManualAttendanceOrWalkIn.tsx` | Manual attendance or walk-in | `ManualAttendanceOrWalkIn()` | 14 | Professor: Check-in |  |
| `MoveOrCancel.tsx` | Move or cancel | `MoveOrCancel()` | 15 | Professor: Exams, Coordinator: Staffing |  |
| `OfflineAttendanceRecovery.tsx` | Offline attendance recovery | `OfflineAttendanceRecovery()` | 10 | Professor: Check-in |  |
| `OneExam.tsx` | One exam | `OneExam()` | 8 | One class: Exams, Professor: Exams |  |
| `OptionalSupervisorFeedback.tsx` | Optional supervisor feedback | `OptionalSupervisorFeedback()` | 21 | Professor: Check-in |  |
| `PersonalCodeDisplay.tsx` | Personal code display | `PersonalCodeDisplay()` | 10 | Professor: Check-in |  |
| `PostManyExams.tsx` | Post many exams | `PostManyExams()` | 8 | One class: Exams, Professor: Exams |  |
| `RoomPlan.tsx` | Room plan | `RoomPlan()` | 8 | Professor: Exams |  |
| `SignTheTimeOfARoom.tsx` | Sign the time of a room, still to be drawn | `SignTheTimeOfARoom()` | 10 | Professor: Check-in |  |
| `SittingsAndGroups.tsx` | Sittings and groups | `SittingsAndGroups()` | 8 | Professor: Exams |  |
| `StaffingException.tsx` | Staffing exception | `StaffingException()` | 15 | One class: Exams, Professor: Exams |  |
| `StaffingPreview.tsx` | Staffing preview | `StaffingPreview()` | 8 | Professor: Exams |  |

## apps/web/src/panels/grading

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `AmendOrCorrect.tsx` | Amend or correct | `AmendOrCorrect()` | 12 | Student worker: Work |  |
| `CorrectionComparison.tsx` | Correction comparison | `CorrectionComparison()` | 12 | Student worker: Work |  |
| `DailyWorkEntry.tsx` | Daily work entry | `DailyWorkEntry()` | 12 | Student worker: Work |  |
| `EmergencyGradingBoard.tsx` | Emergency grading board | `EmergencyGradingBoard()` | 12 | Student worker: Work |  |
| `FinishedWork.tsx` | Finished work | `FinishedWork()` | 12 | Student worker: Work |  |
| `LateEntryOrCapacityWarning.tsx` | Late entry or capacity warning | `LateEntryOrCapacityWarning()` | 12 | Student worker: Work |  |
| `OnePieceOfMyWork.tsx` | One piece of my work | `OnePieceOfMyWork()` | 12 | Student worker: Work |  |
| `RequestCourseAccess.tsx` | Request course access | `RequestCourseAccess()` | 12 | Student worker: Work |  |
| `TADuties.tsx` | TA duties | `TADuties()` | 12 | Student worker: Work |  |
| `TAWeeklyReport.tsx` | TA weekly report | `TAWeeklyReport()` | 12 | Student worker: Work |  |
| `WeeklySubmission.tsx` | Weekly submission | `WeeklySubmission()` | 12 | Student worker: Work |  |

## apps/web/src/panels/messages

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `AnnouncementSent.tsx` | Announcement sent | `AnnouncementSent()` | 17 | Coordinator: Inbox, Professor: Inbox |  |
| `AnswerAfterLeaving.tsx` | Answer after leaving, still to be drawn | `AnswerAfterLeaving()` | 14 | Someone who left: My question |  |
| `ArchivedConversation.tsx` | Archived conversation | `ArchivedConversation()` | 17 | Coordinator: Inbox, Student worker: Inbox, Professor: Inbox |  |
| `BroadcastComposer.tsx` | Broadcast composer | `BroadcastComposer()` | 17 | Coordinator: Inbox, Professor: Inbox |  |
| `Conversation.tsx` | Conversation | `Conversation()` | 17 | Coordinator: Inbox, Student worker: Inbox, Professor: Inbox |  |
| `DirectMessage.tsx` | Direct message | `DirectMessage()` | 17 | Student worker: Inbox, Professor: Inbox, Coordinator: Inbox |  |
| `EditOrWithdrawMessage.tsx` | Edit or withdraw message | `EditOrWithdrawMessage()` | 17 | Student worker: Inbox, Professor: Inbox, Coordinator: Inbox |  |
| `ExamConversation.tsx` | Exam conversation | `ExamConversation()` | 17 | Coordinator: Inbox, Student worker: Inbox, Professor: Inbox |  |
| `MyRequests.tsx` | My requests | `MyRequests()` | 17 | Student worker: Inbox, Professor: Inbox |  |
| `Notice.tsx` | Notice | `Notice()` | 17 | University: Inbox, Coordinator: Inbox, Student worker: Inbox, Quarters owner: Inbox, Professor: Inbox |  |
| `ProtectedReporting.tsx` | Protected reporting | `ProtectedReporting()` | 18 | University: Settings, Coordinator: Settings, Student worker: Settings, Quarters owner: Settings, Professor: Settings |  |
| `ReadASafeReport.tsx` | Read a safe report, still to be drawn | `ReadASafeReport()` | 18 | Report reader: Safe reports |  |
| `RequestDetail.tsx` | Request detail | `RequestDetail()` | 17 | Professor: Inbox |  |
| `RequestFromRecord.tsx` | Request from record | `RequestFromRecord()` | 17 | Student worker: Inbox |  |
| `RestrictedCase.tsx` | Restricted case | `RestrictedCase()` | 19 | University: Records |  |

## apps/web/src/panels/money

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `BudgetOverview.tsx` | Budget overview | `BudgetOverview()` | 16 | Coordinator: Money |  |
| `CorrectionsAndExternalStatus.tsx` | Corrections and external status | `CorrectionsAndExternalStatus()` | 16 | Coordinator: Money |  |
| `CourseFunding.tsx` | Course funding | `CourseFunding()` | 16 | Coordinator: Money |  |
| `FinalsFirstForecast.tsx` | Finals-first forecast | `FinalsFirstForecast()` | 16 | Coordinator: Money |  |
| `HistoricalComparisons.tsx` | Historical comparisons | `HistoricalComparisons()` | 16 | Coordinator: Reports |  |
| `PayrollReconciliation.tsx` | Payroll reconciliation | `PayrollReconciliation()` | 16 | Coordinator: Money |  |
| `ScenarioSimulator.tsx` | Scenario simulator | `ScenarioSimulator()` | 16 | Coordinator: Money |  |
| `SemesterReport.tsx` | Semester report | `SemesterReport()` | 16 | Coordinator: Reports |  |
| `TransferOrFundingException.tsx` | Transfer or funding exception | `TransferOrFundingException()` | 16 | Coordinator: Money |  |
| `WeeklyReports.tsx` | Weekly reports | `WeeklyReports()` | 16 | Coordinator: Reports |  |

## apps/web/src/panels/mywork

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `ApplicationDetail.tsx` | Application detail | `ApplicationDetail()` | 21 | Student worker: Hours |  |
| `Appointments.tsx` | Appointments | `Appointments()` | 10 | Student worker: Hours |  |
| `Availability.tsx` | Availability | `Availability()` | 9 | Student worker: Calendar |  |
| `Calendar.tsx` | Calendar | `Calendar()` | 9 | Student worker: Calendar |  |
| `CampusWorkload.tsx` | Campus workload | `CampusWorkload()` | 14 | Student worker: Hours |  |
| `CoursesAndPersonalExams.tsx` | Courses and personal exams | `CoursesAndPersonalExams()` | 9 | Student worker: Calendar |  |
| `EnrollmentConfirmation.tsx` | Enrollment confirmation | `EnrollmentConfirmation()` | 9 | Student worker: Exams |  |
| `HoursAndCapacity.tsx` | Hours and capacity | `HoursAndCapacity()` | 10 | Student worker: Hours |  |
| `JobOpportunities.tsx` | Job opportunities | `JobOpportunities()` | 21 | Student worker: Hours |  |
| `MyRecords.tsx` | My records | `MyRecords()` | 10 | Student worker: Hours |  |
| `PendingWorkloadApproval.tsx` | Pending workload approval | `PendingWorkloadApproval()` | 14 | Student worker: Hours, Student worker: Inbox |  |
| `TwoWeekAdjustment.tsx` | Two-week adjustment | `TwoWeekAdjustment()` | 14 | Student worker: Hours |  |
| `WeeklyProjection.tsx` | Weekly projection | `WeeklyProjection()` | 10 | Student worker: Hours |  |

## apps/web/src/panels/owner

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `BillingAdministration.tsx` | Billing administration | `BillingAdministration()` | 20 | Quarters owner: Universities |  |
| `JobMonitoringAndRecovery.tsx` | Job monitoring and recovery | `JobMonitoringAndRecovery()` | 20 | Quarters owner: Jobs |  |
| `PlatformHealth.tsx` | Platform health | `PlatformHealth()` | 20 | Quarters owner: Releases |  |
| `ReleaseAndDataLifecycle.tsx` | Release and data lifecycle | `ReleaseAndDataLifecycle()` | 20 | Quarters owner: Releases, Quarters owner: Universities |  |
| `SupportAuthorization.tsx` | Support authorization | `SupportAuthorization()` | 20 | Quarters owner: Support |  |
| `TrialControls.tsx` | Trial controls | `TrialControls()` | 20 | Quarters owner: Universities |  |
| `UniversityOnboarding.tsx` | University onboarding | `UniversityOnboarding()` | 20 | Quarters owner: Universities |  |

## apps/web/src/panels/shifts

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `BackupActivated.tsx` | Backup activated | `BackupActivated()` | 11 | Student worker: Shifts |  |
| `BackupCommitment.tsx` | Backup commitment | `BackupCommitment()` | 11 | Student worker: Exams |  |
| `ChangeNotice.tsx` | Change notice | `ChangeNotice()` | 15 | Student worker: Shifts |  |
| `CheckoutAndSignOff.tsx` | Checkout and sign-off | `CheckoutAndSignOff()` | 10 | Student worker: Shifts |  |
| `ConfirmClaim.tsx` | Confirm claim | `ConfirmClaim()` | 9 | Student worker: Exams |  |
| `DropOrAskToDrop.tsx` | Drop or ask to drop | `DropOrAskToDrop()` | 10 | Student worker: Shifts |  |
| `FeedbackAndScore.tsx` | Feedback and score | `FeedbackAndScore()` | 21 | Student worker: Home |  |
| `OneBackupPlace.tsx` | One backup place | `OneBackupPlace()` | 11 | Student worker: Exams |  |
| `OneOpenExam.tsx` | One open exam | `OneOpenExam()` | 9 | Student worker: Exams |  |
| `OnePastShift.tsx` | One past shift | `OnePastShift()` | 10 | Student worker: Shifts |  |
| `OneShift.tsx` | One shift | `OneShift()` | 10 | Student worker: Shifts |  |
| `OpenExaminations.tsx` | Open examinations | `OpenExaminations()` | 9 | Student worker: Exams |  |
| `PersonalCheckIn.tsx` | Personal check-in | `PersonalCheckIn()` | 10 | Student worker: Shifts |  |
| `ReleaseAndSwitch.tsx` | Release and switch | `ReleaseAndSwitch()` | 11 | Student worker: Exams |  |
| `ReportMissingSupervisor.tsx` | Report missing supervisor | `ReportMissingSupervisor()` | 10 | Student worker: Shifts |  |
| `RequestRelief.tsx` | Request relief | `RequestRelief()` | 14 | Student worker: Shifts |  |
| `SayYesToLeadingARoom.tsx` | Say yes to leading a room, still to be drawn | `SayYesToLeadingARoom()` | 8 | Student worker: Inbox, TA: Home, Professor: Exams |  |
| `WhyAnExamDoesnTFit.tsx` | Why an exam doesn't fit | `WhyAnExamDoesnTFit()` | 9 | Student worker: Exams |  |

## apps/web/src/panels/university

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `AcademicCalendar.tsx` | Academic calendar | `AcademicCalendar()` | 19 | University: Departments |  |
| `AuditAndRetention.tsx` | Audit and retention | `AuditAndRetention()` | 19 | University: Records |  |
| `CommunicationsAndPrivacy.tsx` | Communications and privacy | `CommunicationsAndPrivacy()` | 19 | University: Rules |  |
| `IdentityResolution.tsx` | Identity resolution | `IdentityResolution()` | 5 | University: Access |  |
| `IndependentEscalation.tsx` | Independent escalation | `IndependentEscalation()` | 19 | University: Rules |  |
| `InstitutionReports.tsx` | Institution reports | `InstitutionReports()` | 19 | University: Records |  |
| `IntegrationSettings.tsx` | Integration settings | `IntegrationSettings()` | 13 | University: Connections |  |
| `PayrollCalendar.tsx` | Payroll calendar | `PayrollCalendar()` | 19 | University: Departments |  |
| `PolicySimulationAndApproval.tsx` | Policy simulation and approval | `PolicySimulationAndApproval()` | 19 | University: Rules |  |
| `RoleCatalogue.tsx` | Role catalogue | `RoleCatalogue()` | 5 | University: Access |  |
| `SchoolsAndDepartments.tsx` | Schools and departments | `SchoolsAndDepartments()` | 19 | University: Departments |  |
| `SignInAndIdentityPolicy.tsx` | Sign-in and identity policy | `SignInAndIdentityPolicy()` | 5 | University: Access, University: Rules |  |
| `SynchronizationHealth.tsx` | Synchronization health | `SynchronizationHealth()` | 13 | University: Connections |  |
| `UniversityPolicyAndDelegation.tsx` | University policy and delegation | `UniversityPolicyAndDelegation()` | 19 | University: Rules |  |

## apps/web/src/parts

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `Button.tsx` | Every other button | `Button()` | 4 |  |  |
| `CalendarGrid.tsx` | Day, week and month | `CalendarGrid()` | 4 |  |  |
| `Chart.tsx` | Bars by week | `Chart()` | 4 |  |  |
| `Chip.tsx` | Quick answers | `Chip()` | 4 |  |  |
| `Choice.tsx` | Choose one of a few | `Choice()` | 4 |  |  |
| `DangerButton.tsx` | Reject, remove, cancel | `DangerButton()` | 4 |  |  |
| `DateBox.tsx` | The day in front of an exam | `DateBox()` | 4 |  |  |
| `Details.tsx` | Good to know, opens on a tap | `Details()` | 4 |  |  |
| `Empty.tsx` | Nothing here yet, and what to do | `Empty()` | 4 |  |  |
| `Event.tsx` | One entry in a calendar | `Event()` | 4 |  |  |
| `ExamHead.tsx` | The head of an exam | `ExamHead()` | 4 |  |  |
| `Face.tsx` | Photo or drawn face | `Face()` | 4 |  |  |
| `Facts.tsx` | Two columns: what, and how much | `Facts()` | 4 |  |  |
| `Field.tsx` | Text, number, date and time | `Field()` | 4 |  |  |
| `FilterButton.tsx` | Class, day and state | `FilterButton()` | 4 |  |  |
| `Hero.tsx` | The blue card on top of Home | `Hero()` | 4 |  |  |
| `LinkRow.tsx` | A line that leads somewhere | `LinkRow()` | 4 |  |  |
| `Loading.tsx` | While something loads | `Loading()` | 4 |  |  |
| `LongText.tsx` | A longer note | `LongText()` | 4 |  |  |
| `MainButton.tsx` | The one main button | `MainButton()` | 4 |  |  |
| `Menu.tsx` | Side menu on laptops | `Menu()` | 4 |  |  |
| `MenuBar.tsx` | Menu at the bottom on phones | `MenuBar()` | 4 |  |  |
| `Notice.tsx` | Something needs attention | `Notice()` | 4 |  |  |
| `Offline.tsx` | No signal, saved on the phone | `Offline()` | 4 |  |  |
| `Pills.tsx` | All classes, CS 160, CS 210 | `Pills()` | 4 |  |  |
| `Problem.tsx` | What went wrong, and how to fix it | `Problem()` | 4 |  |  |
| `Progress.tsx` | A bar that fills | `Progress()` | 4 |  |  |
| `Quote.tsx` | What someone wrote | `Quote()` | 4 |  |  |
| `RingList.tsx` | Rings with progress | `RingList()` | 4 |  |  |
| `Row.tsx` | One line of a list | `Row()` | 4 |  |  |
| `Search.tsx` | Search on top of every list | `Search()` | 4 |  |  |
| `Segment.tsx` | Team, Check-in, Details | `Segment()` | 4 |  |  |
| `Select.tsx` | Choose from a list | `Select()` | 4 |  |  |
| `Sheet.tsx` | Slides in to confirm | `Sheet()` | 4 |  |  |
| `Steps.tsx` | What happened, what comes next | `Steps()` | 4 |  |  |
| `Switch.tsx` | On and off | `Switch()` | 4 |  |  |
| `Tabs.tsx` | Open, Interested, Backup | `Tabs()` | 4 |  |  |
| `Tag.tsx` | A short state, in one color | `Tag()` | 4 |  |  |
| `Team.tsx` | People with their state | `Team()` | 4 |  |  |
| `Tip.tsx` | A short explanation | `Tip()` | 4 |  |  |
| `Toast.tsx` | Done, with undo | `Toast()` | 4 |  |  |
| `Upload.tsx` | Drop a file, or take a photo | `Upload()` | 4 |  |  |

## apps/web/src

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `strings.json` | Every text of the app |  | 4 |  |  |

## engines/alerts

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 6 |  |  |
| `records.ts` | Its records: Delivery, Alert choice, Calendar link | `delivery()`, `alertChoice()`, `calendarLink()` | 6 |  |  |
| `rules.ts` | Yes or no: phone, email and calendar, after saving | one small function for each rule | 6 |  |  |

## engines/calendar

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 7 |  |  |
| `records.ts` | Its records: Busy time, Holiday, Pay period | `busyTime()`, `holiday()`, `payPeriod()` | 7 |  |  |
| `rules.ts` | Yes or no: free time, holidays and pay dates | one small function for each rule | 7 |  |  |

## engines/cases

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 18 |  |  |
| `records.ts` | Its records: Case, Case reader, Case subject | `case()`, `caseReader()`, `caseSubject()` | 18 |  |  |
| `rules.ts` | Yes or no: concerns only a chosen person can read | one small function for each rule | 18 |  |  |

## engines/checkin

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 10 |  |  |
| `records.ts` | Its records: Scan, Attendance, Check-in window | `scan()`, `attendance()`, `checkInWindow()` | 10 |  |  |
| `rules.ts` | Yes or no: codes, arrivals, departures and walk-ins | one small function for each rule | 10 |  |  |

## engines/events

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 7 |  |  |
| `records.ts` | Its records: Group, Group plan, Event, Place plan, Room count, Room lead, Staffing proposal, Host | `group()`, `groupPlan()`, `event()`, `placePlan()`, `roomCount()`, `roomLead()`, `staffingProposal()`, `host()` | 7 |  |  |
| `rules.ts` | Yes or no: what happens, when, where and who leads it | one small function for each rule | 7 |  |  |

## engines/feedback

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 21 |  |  |
| `records.ts` | Its records: Survey, Score | `survey()`, `score()` | 21 |  |  |
| `rules.ts` | Yes or no: surveys. off until a university agrees | one small function for each rule | 21 |  |  |

## engines/hiring

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 21 |  |  |
| `records.ts` | Its records: Job post, Application | `jobPost()`, `application()` | 21 |  |  |
| `rules.ts` | Yes or no: job posts and applications | one small function for each rule | 21 |  |  |

## engines/history

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 3 |  |  |
| `records.ts` | Its records: History entry | `historyEntry()` | 3 |  |  |
| `rules.ts` | Yes or no: who changed what, never edited | one small function for each rule | 3 |  |  |

## engines/hours

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 8 |  |  |
| `records.ts` | Its records: Planned time, Worked time, Correction, Person week | `plannedTime()`, `workedTime()`, `correction()`, `personWeek()` | 8 |  |  |
| `rules.ts` | Yes or no: one ledger for each person and week | one small function for each rule | 8 |  |  |

## engines/messages

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 17 |  |  |
| `records.ts` | Its records: Conversation, Message, Message version | `conversation()`, `message()`, `messageVersion()` | 17 |  |  |
| `rules.ts` | Yes or no: conversations and announcements | one small function for each rule | 17 |  |  |

## engines/money

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 7 |  |  |
| `records.ts` | Its records: Budget, Cost, Pay rate | `budget()`, `cost()`, `payRate()` | 7 |  |  |
| `rules.ts` | Yes or no: one budget, one record for each cost | one small function for each rule | 7 |  |  |

## engines/people

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 5 |  |  |
| `records.ts` | Its records: Person, Login, Job, Permission, Stand-in, Statement, Legal hold, Star | `person()`, `login()`, `job()`, `permission()`, `standIn()`, `statement()`, `legalHold()`, `star()` | 5 |  |  |
| `rules.ts` | Yes or no: one record for each person, their jobs and what they may do | one small function for each rule | 5 |  |  |

## engines/plan

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 20 |  |  |
| `records.ts` | Its records: Plan | `plan()` | 20 |  |  |
| `rules.ts` | Yes or no: what a university pays for quarters | one small function for each rule | 20 |  |  |

## engines/requests

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 12 |  |  |
| `records.ts` | Its records: Request, Approval, Case link | `request()`, `approval()`, `caseLink()` | 12 |  |  |
| `rules.ts` | Yes or no: questions and approvals, with a deadline | one small function for each rule | 12 |  |  |

## engines/settings

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 3 |  |  |
| `records.ts` | Its records: Setting version | `settingVersion()` | 3 |  |  |
| `rules.ts` | Yes or no: every number that can change, with its date | one small function for each rule | 3 |  |  |

## engines/shifts

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 8 |  |  |
| `records.ts` | Its records: Shift, Backup place, Interest, Invite, Claim hold | `shift()`, `backupPlace()`, `interest()`, `invite()`, `claimHold()` | 8 |  |  |
| `rules.ts` | Yes or no: who works when, and the backups | one small function for each rule | 8 |  |  |

## engines/timers

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 6 |  |  |
| `records.ts` | Its records: Timer, Job piece | `timer()`, `jobPiece()` | 6 |  |  |
| `rules.ts` | Yes or no: opens, closes, reminds, and splits big jobs | one small function for each rule | 6 |  |  |

## engines/uploads

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 13 |  |  |
| `records.ts` | Its records: Upload, Conflict | `upload()`, `conflict()` | 13 |  |  |
| `rules.ts` | Yes or no: lists and files, checked before they count | one small function for each rule | 13 |  |  |

## engines/work

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `index.ts` | The only door to this engine | `facts()`, `decide()`, `save()` | 12 |  |  |
| `records.ts` | Its records: Task, Daily entry, Week report, Decision, Access grant | `task()`, `dailyEntry()`, `weekReport()`, `decision()`, `accessGrant()` | 12 |  |  |
| `rules.ts` | Yes or no: tasks given out, logged and approved | one small function for each rule | 12 |  |  |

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
| `table.ts` | Reads and writes any record, so no engine writes this twice | `find()`, `insert()`, `change()`, `remove()` | 2 |  |  |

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

## shared

| File | Does | Functions | Block | Screens | Built |
|---|---|---|---|---|---|
| `calls.ts` | What each action needs and answers. Phone and server share it |  | 2 |  |  |
| `input.ts` | Checks what comes in, on the phone and on the server | `check()` | 2 |  |  |
| `money.ts` | Minutes and rates to cents | `costOf()`, `show()` | 2 |  |  |
| `time.ts` | Weeks, days, university time, clock changes | `weekOf()`, `localTime()`, `minutesBetween()` | 2 |  |  |
| `words.ts` | Dates, hours and names as people read them | `hoursText()`, `dayText()` | 2 |  |  |
