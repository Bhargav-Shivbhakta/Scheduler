# T3-003: copy for Legal's review

The screens hold no sentences; all are in `apps/web/src/strings.json`. **Approved** strings are asserted word for word in `apps/web/src/admin-copy.test.ts` or `screens/admin/admin-errors.test.ts`, or are read from the proctoring pack. **Drafts** were written by the builder and have not been reviewed by Legal.

## Drafts for review (264)

| Key | Text |
| --- | --- |
| `nav.adminLabel` | Department menu |
| `nav.orgLabel` | Organization menu |
| `nav.ownerLabel` | Platform menu |
| `nav.home` | Home |
| `nav.requests` | Requests |
| `nav.summary` | Summary |
| `nav.people` | People |
| `nav.units` | Units |
| `nav.testers` | Testers |
| `errors.ACCESS_TOO_LONG` | Access can last at most 12 months. Choose an earlier end date. |
| `errors.DUPLICATE_MEMBER` | This person already has access in {unit}. |
| `errors.EMAIL_DOMAIN_NOT_ALLOWED` | Use the person's @sdsu.edu email address. |
| `errors.NOT_TRIAL_ORG` | Testers can be managed only in a trial organization. |
| `errors.END_AFTER_TERM` | Access can't go past the last day of the term, {date}. |
| `errors.ALREADY_A_WORKER` | This person already has access in {unit}. |
| `errors.ACCESS_END_UNSET` | Set the date ISA access ends for this term before you commit the roster. |
| `errors.OWNER_ONLY_WORKER` | This person can only be an ISA. |
| `errors.TRIAL_GATE_INCOMPLETE` | The trial gate is not complete yet, so no one can be invited. |
| `errors.REQUEST_NOT_FOUND` | That request does not exist. |
| `errors.NOT_ACKNOWLEDGED` | Tick the box to create the link. |
| `errors.TOO_LARGE` | That summary is too large to show. Choose a shorter part of the week. |
| `errors.AGREEMENT_REQUIRED` | A data agreement has to be in place before files can be uploaded. |
| `errors.DOMAINS_NOT_SET` | The organization's email domains are not set up yet. |
| `errors.BAD_FILE` | That file could not be read. Check that it is a CSV or Excel file. |
| `errors.FILE_TOO_LARGE` | That file is too large. |
| `errors.TOO_MANY_ROWS` | That file has too many rows. |
| `errors.TOO_MANY_ISSUES` | That file has too many problems to review. Fix the file and upload it again. |
| `errors.TERM_OVERLAP` | That term overlaps another term. |
| `errors.GRADING_DEFAULT_INVALID` | The default grading hours are not valid. |
| `errors.NOT_FOUND` | That upload could not be found. |
| `errors.WRONG_STATE` | That step is not available for this upload now. |
| `errors.OPEN_ISSUES` | Fix or accept every blocking problem before saving. |
| `errors.REMOVALS_NOT_CONFIRMED` | Type the number of people who will be removed. |
| `errors.SECOND_CONFIRMATION_REQUIRED` | This removes many people. Confirm once more. |
| `errors.TOO_MANY_REMOVALS` | This would remove too many people at once. Check the file. |
| `errors.ATTESTATION_REQUIRED` | Tick the confirmation about the roster file. |
| `errors.ADDITIONS_NOT_CONFIRMED` | Type the number of people being added. |
| `admin.title.home` | Needs attention |
| `admin.title.requests` | Requests |
| `admin.title.summary` | Weekly summary |
| `admin.title.people` | People |
| `admin.title.more` | More |
| `admin.title.units` | Units |
| `admin.title.testers` | Testers |
| `admin.title.roster` | Roster |
| `admin.title.temp` | Temporary proctors |
| `admin.title.exams` | Exams of the unit |
| `admin.state.offline` | Decisions and uploads need a connection. |
| `admin.state.denied` | You don't manage this department. |
| `admin.state.deniedHome` | Go to Home |
| `admin.state.next` | Next page |
| `admin.state.previous` | Previous page |
| `admin.state.page` | Page {n} |
| `admin.overcap.empty` | No requests waiting. |
| `admin.overcap.due` | Due in {n} h |
| `admin.overcap.dueMin` | Due in {n} min |
| `admin.overcap.open` | Open request |
| `admin.overcap.sheetTitle` | Decide this request |
| `admin.overcap.numbers` | {name} would be at {total} this week ({allocated} grading allocated + {proctoring} proctoring). The limit is {limit}. |
| `admin.overcap.noNumbers` | The numbers for this request aren't available. Try again. |
| `admin.overcap.reason.no_grading_assigned` | No grading assigned |
| `admin.overcap.reason.grading_moved_to_other_week` | Grading moved to another week |
| `admin.overcap.reason.supervisor_reduced_grading` | Supervisor reduced grading |
| `admin.overcap.reason.event_moved` | Exam moved |
| `admin.overcap.declineLegend` | Why are you declining? |
| `admin.overcap.ownRequest` | This is your own request. Another coordinator has to decide it. |
| `admin.overcap.week` | Week of {date} |
| `admin.overcap.minutes` | {n} in this department |
| `admin.overcap.approve` | Approve |
| `admin.overcap.decline` | Decline |
| `admin.overcap.cancel` | Close |
| `admin.overcap.approveDisabled` | Tick the confirmation to approve. |
| `admin.overcap.declineDisabled` | Choose a reason to decline. |
| `admin.overcap.decidedApprove` | Approved. |
| `admin.overcap.decidedDecline` | Declined. |
| `admin.overcap.kept` | The version changed. Your choice is kept below. Check it and decide again. |
| `admin.coordinatorConfirmation` | I confirm this worker's grading for the week of {date} is reduced to {n} hours, so their total work this week, including any other campus job, will not exceed {limit} hours. |
| `admin.otherJob` | Has another campus job. Check total hours. |
| `admin.tooLowCoordinator` | This request can't be approved in this department. Lowering this department's grading hours for the week is not enough to keep the total within {limit} hours, and approvals across departments aren't available yet. You can decline it. Otherwise it expires on {date, time}. |
| `admin.summary.notice` | Scheduled proctoring credit and check-in records from the proctoring scheduling app. This is not a timesheet and not the official record of hours worked; the HR timesheet is. Times can differ for valid reasons (early arrival, an exam that ran over, a late host confirmation). Records may still change while a check-in can be confirmed or contested. Talk to the ISA before acting on any difference. |
| `admin.summary.week` | Week |
| `admin.summary.part` | Part |
| `admin.summary.empty` | No proctoring in {unit} from {start} to {end}. |
| `admin.summary.csv` | Download CSV |
| `admin.summary.sorted` | Sorted by name, A to Z. 50 people a page. |
| `admin.summary.caption` | Scheduled proctoring by ISA |
| `admin.summary.course` | Class |
| `admin.summary.dateCol` | Date |
| `admin.summary.shift` | Shift |
| `admin.summary.statusCol` | Status |
| `admin.summary.minutesCol` | Minutes |
| `admin.summary.notes` | Notes |
| `admin.summary.notFinal` | Not final. This summary is ready on {date}. |
| `admin.summary.generated` | Generated {date} |
| `admin.summary.inUnitOnly` | in {unit} only |
| `admin.summary.statusLabels.pending` | No check-in recorded yet (not final) |
| `admin.summary.statusLabels.contested` | Under review (ISA asked for a correction) |
| `admin.summary.statusLabels.corrected` | Corrected by {role} |
| `admin.summary.methodLabels.code` | Check-in code |
| `admin.summary.methodLabels.host` | Confirmed by professor |
| `admin.summary.methodLabels.admin_correction` | Corrected by department admin |
| `admin.summary.methodLabels.walkin` | Walk-in, approved by department admin |
| `admin.summary.roleLabels.host` | Professor |
| `admin.summary.roleLabels.admin` | Department admin |
| `admin.summary.canChange` | Can still change until {date} |
| `admin.summary.updated` | Updated {date} |
| `admin.summary.totals.part` | Scheduled minutes, this part |
| `admin.summary.totals.partCheckedIn` | Scheduled minutes of shifts with a check-in, this part |
| `admin.summary.totals.monthSoFar` | Scheduled minutes, {month} so far |
| `admin.summary.totals.monthSoFarCheckedIn` | Scheduled minutes of shifts with a check-in, {month} so far |
| `admin.summary.totals.monthAll` | Scheduled minutes, all of {month} |
| `admin.summary.totals.monthAllCheckedIn` | Scheduled minutes of shifts with a check-in, all of {month} |
| `admin.csv.title` | Download CSV |
| `admin.csv.handling` | This file contains FERPA-protected records of student employees. Keep it only in university-approved storage, share it only with staff who need it for payroll, and delete it when you are done. |
| `admin.csv.make` | Create download link |
| `admin.csv.ready` | Your link works for 15 minutes. |
| `admin.csv.download` | Download file |
| `admin.csv.again` | Create a new link |
| `admin.csv.close` | Close |
| `admin.csv.ackNeeded` | Tick the box to create the link. |
| `admin.attention.empty` | Nothing needs your attention. |
| `admin.attention.due` | Due {date} |
| `admin.attention.actions.checkin_review` | Mark reviewed |
| `admin.attention.actions.over_cap` | Open requests |
| `admin.attention.actions.not_run` | Confirm not run |
| `admin.attention.actions.mismatch` | Mark reviewed |
| `admin.attention.actions.contest` | Correct the record |
| `admin.attention.actions.walkin` | Open requests |
| `admin.attention.done` | Done. |
| `admin.walkin.section` | Walk-ins |
| `admin.walkin.empty` | No walk-ins waiting. |
| `admin.walkin.recordedBy` | Recorded by Professor |
| `admin.walkin.due` | Due {date} |
| `admin.walkin.approve` | Approve walk-in |
| `admin.walkin.decline` | Decline walk-in |
| `admin.walkin.chooseOne` | Choose one option for the other person to approve. |
| `admin.walkin.declineLegend` | Why are you declining? |
| `admin.walkin.workedNotApproved` | Worked, not approved |
| `admin.walkin.approved` | Approved. The hours moved to the walk-in. |
| `admin.walkin.otherLabel` | Recorded as here instead |
| `admin.temp.empty` | No temporary ISAs in {unit}. |
| `admin.temp.trialOff` | In this trial, only invited testers can have access. |
| `admin.temp.add` | Add a temporary ISA |
| `admin.temp.email` | Email address |
| `admin.temp.startsOn` | Access starts |
| `admin.temp.endsLimit` | Access ends no later than the last day of the current term. |
| `admin.temp.hrAttest` | I confirm SDSU HR has already hired this person to work as an ISA in {unit} for these dates. {product} doesn't hire. |
| `admin.temp.confirmButton` | Give access |
| `admin.temp.endsToday` | Ends today |
| `admin.temp.extend` | Extend |
| `admin.temp.endEarly` | End early |
| `admin.temp.newEnd` | New end date |
| `admin.temp.extendReasons.more_work` | More work to do |
| `admin.temp.extendReasons.term_extended` | Term extended |
| `admin.temp.extendReasons.dates_changed` | Dates changed |
| `admin.temp.endReasons.dates_changed` | Dates changed |
| `admin.temp.endReasons.no_longer_needed` | No longer needed |
| `admin.temp.endEarlyConfirm` | End {name}'s access on {date}? {n} shifts after that date will be released now and offered to other ISAs. {name} is told the new date, not the reason. |
| `admin.temp.range` | {start} to {end} ({zone}) |
| `admin.temp.ended` | Ended |
| `admin.temp.added` | Added. |
| `admin.temp.saved` | Saved. |
| `admin.temp.needAttest` | Tick the confirmation to add this person. |
| `admin.temp.cancel` | Cancel |
| `admin.temp.unitless` | Temporary access |
| `admin.temp.caption` | Temporary ISAs and their access dates |
| `admin.temp.endsLimitDate` | Access ends no later than the last day of the current term, {date}. |
| `admin.roster.empty` | No one on the roster yet. Upload the ISA roster. |
| `admin.roster.caption` | People with access in this department |
| `admin.roster.nameCol` | Name |
| `admin.roster.roleCol` | Role |
| `admin.roster.reinstate` | Reinstate |
| `admin.roster.reinstated` | Reinstated. |
| `admin.roster.role.host` | Professor |
| `admin.roster.role.unit_admin` | Department admin |
| `admin.roster.untilTermEnd` | No end date set |
| `admin.import.empty` | No upload in progress. |
| `admin.import.rosterAttest` | This file lists student employees (ISAs) hired by HR for this unit, not students enrolled in a class. |
| `admin.import.kinds.schedule` | Class schedule |
| `admin.import.kinds.enrollment` | Enrollment |
| `admin.import.kinds.roster` | ISA roster |
| `admin.import.kinds.hosts` | Faculty file |
| `admin.import.choose` | Choose a file (CSV or Excel) |
| `admin.import.start` | Check the file |
| `admin.import.mapping` | Columns |
| `admin.import.preview` | Preview |
| `admin.import.counts` | {rows} rows read, {staged} kept. |
| `admin.import.issuesTitle` | Things to check |
| `admin.import.issueGroup` | {code}: {n} |
| `admin.import.issueShown` | The first 200 of each kind are shown. |
| `admin.import.noIssues` | Nothing to fix. |
| `admin.import.hostsTitle` | Hosts this file would use |
| `admin.import.removalsTitle` | People this upload would remove |
| `admin.import.confirmField` | Type the number |
| `admin.import.commit` | Save to the app |
| `admin.import.commitNeeds` | Finish the steps above to save. |
| `admin.import.done` | Saved. {n} rows are in the app. |
| `admin.import.attestBox` | I confirm this |
| `admin.import.format` | File type |
| `admin.import.unitTerm` | Term |
| `admin.import.close` | Close |
| `admin.import.fixes.map_column` | Map the column |
| `admin.import.fixes.assign_instructor` | Assign an instructor |
| `admin.import.fixes.mark_no_events` | Mark as no exams |
| `admin.import.fixes.confirm_in_person` | Confirm in person |
| `admin.import.fixes.skip_row` | Skip this row |
| `admin.import.fixes.accept` | Accept |
| `admin.import.codes.EMAIL_DOMAIN` | Email address outside the university |
| `admin.import.codes.COLUMN_UNMAPPED` | A column is not mapped |
| `admin.import.otherCode` | Other problem |
| `admin.import.issueLine` | Row {row}, column {column} |
| `admin.import.issueStatus.open` | Open |
| `admin.import.issueStatus.fixed` | Fixed |
| `admin.import.issueStatus.accepted` | Accepted |
| `admin.import.severity.blocking` | Must fix |
| `admin.import.severity.info` | For your information |
| `admin.import.hostsLine` | {name}: {n} sections |
| `admin.import.second` | I confirm removing this many people. |
| `admin.import.working` | Checking the file |
| `admin.import.refused` | The file was refused. |
| `admin.import.reinstate` | Reinstate |
| `admin.import.kindLegend` | Which file is this? |
| `admin.exams.empty` | No exams posted in {unit} yet. |
| `admin.exams.caption` | Exams in this department |
| `admin.exams.titleCol` | Exam |
| `admin.exams.whenCol` | When |
| `admin.exams.stateCol` | State |
| `admin.exams.frozen` | Frozen: check-in is open or past |
| `admin.exams.open` | Can change or cancel |
| `admin.exams.editorNote` | Change and cancel use the professor's exam editor. |
| `admin.testers.notice` | Testers are real SDSU people. Invite only people who have agreed to test. They must agree to the trial notice before they can use the app. When the trial ends, or when you remove someone, their data is deleted within 7 days. |
| `admin.testers.empty` | No testers yet. Invite one. |
| `admin.testers.agreed` | Agreed {date} |
| `admin.testers.notAgreed` | Invited, not yet agreed |
| `admin.testers.invite` | Invite a tester |
| `admin.testers.email` | SDSU email address |
| `admin.testers.consent` | Date they agreed in writing |
| `admin.testers.roles` | Roles |
| `admin.testers.roleNames.host` | Professor |
| `admin.testers.roleNames.unit_admin` | Department admin |
| `admin.testers.grant` | Save roles |
| `admin.testers.remove` | Remove tester |
| `admin.testers.invited` | Invited. |
| `admin.testers.needConsent` | Enter the date they agreed to take part. |
| `admin.testers.caption` | Testers, their roles and agreement |
| `admin.testers.nameCol` | Name |
| `admin.testers.emailCol` | Email |
| `admin.testers.rolesCol` | Roles |
| `admin.testers.agreementCol` | Agreement |
| `admin.testers.removedName` | Removed tester |
| `admin.testers.ownerNote` | You test as an ISA only. |
| `admin.testers.gate` | Gate |
| `admin.testers.saved` | Saved. |
| `admin.units.empty` | No proctoring in any unit for this period. |
| `admin.units.workersCol` | ISAs with proctoring |
| `admin.units.minutesCol` | Scheduled minutes |
| `admin.units.period` | Period |
| `admin.units.periodMonth` | {month} |
| `admin.more.intro` | Notices for your department are required, so they stay on. |
| `admin.more.switch` | Switch role |
| `admin.more.asWorker` | Use the app as an ISA |
| `admin.more.asCoordinator` | Use the app as a department admin |
| `admin.more.asOrg` | Use the app as an organization admin |
| `admin.more.required` | Required |

## Approved text in use (79)

- `errors.ALREADY_DECIDED`
- `errors.IMPORT_IN_PROGRESS`
- `errors.DATE_OUT_OF_RANGE`
- `legal.a11y`
- `trial.banner`
- `trial.editorNote`
- `admin.title.uploads`
- `admin.state.retry`
- `admin.state.unitPicker`
- `admin.state.saving`
- `admin.overcap.section`
- `admin.overcap.decided`
- `admin.overcap.expired`
- `admin.overcap.declineReasons.hours_not_reducible`
- `admin.overcap.declineReasons.staffing`
- `admin.overcap.declineReasons.other`
- `admin.overcap.trialOff`
- `admin.overcap.reason.other`
- `admin.due.overdue`
- `admin.summary.afterStart`
- `admin.summary.partOf`
- `admin.summary.csvTrialOff`
- `admin.summary.checkedIn`
- `admin.summary.statusLabels.present`
- `admin.summary.statusLabels.missing`
- `admin.csv.ack`
- `admin.csv.expired`
- `admin.csv.trialOff`
- `admin.attention.intro`
- `admin.attention.kinds.checkin_review`
- `admin.attention.kinds.over_cap`
- `admin.attention.kinds.not_run`
- `admin.attention.kinds.mismatch`
- `admin.attention.kinds.contest`
- `admin.attention.kinds.walkin`
- `admin.walkin.body`
- `admin.walkin.legend`
- `admin.walkin.recordAs`
- `admin.walkin.leave`
- `admin.walkin.help`
- `admin.walkin.declineReasons.decline_not_verified`
- `admin.walkin.declineReasons.decline_not_eligible`
- `admin.walkin.declineReasons.decline_other`
- `admin.walkin.notEligible`
- `admin.walkin.walkInLabel`
- `admin.temp.intro`
- `admin.temp.endsOn`
- `admin.temp.confirm`
- `admin.temp.endsSoon`
- `admin.temp.reasonLegend`
- `admin.temp.extendReasons.correction`
- `admin.temp.endReasons.correction`
- `admin.roster.endCol`
- `admin.roster.role.worker`
- `admin.import.title`
- `admin.import.trialOff`
- `admin.import.demo`
- `admin.import.typeCount`
- `admin.import.removeCount`
- `admin.import.removeBody`
- `admin.import.progress`
- `admin.import.busy`
- `admin.import.severity.review`
- `admin.import.removalLine`
- `admin.import.committing`
- `admin.testers.header`
- `admin.testers.unit`
- `admin.testers.roleNames.worker`
- `admin.testers.removeConfirm`
- `admin.testers.removeYes`
- `admin.units.intro`
- `admin.units.caption`
- `admin.units.unitCol`
- `admin.errors.DATE_OUT_OF_RANGE_add`
- `admin.errors.DATE_OUT_OF_RANGE_extend`
- `admin.errors.DATE_OUT_OF_RANGE_endEarly`
- `admin.errors.END_AFTER_TERM_none`
- `admin.errors.RATE_LIMITED_add`
- `admin.errors.VERSION_CONFLICT_access`

Note: `errors.ENROLMENT_CONFIRMATION_REQUIRED` is Legal's final text, supplied by the coordinator, used word for word.
