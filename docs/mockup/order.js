// Where every screen lives. One table per profile, so the tabs can be sorted in one place.
// The same three rules everywhere: what needs you comes first, then the work itself, then the past. One subject per page. Four tabs at most in the main pages.
// 'page/tab' names the group in content.js; '#ID' takes only those screens from it.
const ALL = {
  set: [['You', 'set/You#S06', 'set/You#S08'], ['Ease of use', 'set/Ease of use'], ['Sign-in', 'set/You#S04', 'set/You#S10'], ['Notifications', 'set/Notifications'], ['Help and safety', 'set/Help and safety']],
};
const ORDER = {
  isa: {
    exams: [['Open', 'exams/Open'], ['Interested', 'exams/Interested'], ['Backup', 'exams/Backup']],
    shifts: [['Upcoming', 'shifts/Changes', 'shifts/Upcoming'], ['Past', 'shifts/Past']],
    grading: [['To do', 'grading/Tasks#G02', 'grading/Extra work', 'grading/Tasks#G05'], ['Questions', 'grading/Questions'], ['Reports', 'grading/Tasks#G01'], ['TA duties', 'grading/TA duties'], ['History', 'grading/History']],
    hours: [['Weeks', 'hours/By week', 'hours/For payroll#W11'], ['Timesheet', 'hours/For payroll#W12'], ['My jobs', 'hours/Jobs#W02', 'hours/Calendar#W03'], ['Openings', 'hours/Jobs#W13']],
    cal: ['Calendar', ['Calendar', 'hours/Calendar#W07'], ['Free time', 'hours/Calendar#W04', 'hours/Calendar#W06']],
    inbox: [['Notices', 'inbox/Notices'], ['Messages', 'inbox/Messages'], ['Requests', 'inbox/Requests'], ['Archive', 'inbox/Archive']],
  },
  prof: {
    exams: [['Coming up', 'exams/Coming up'], ['New exam', 'exams/New exam']],
    cal: ['Calendar', ['Calendar', 'exams/none']],
    check: [['Check-in', 'check/Today'], ['Finish up', 'check/After the exam', 'check/Feedback']],
    grading: [['To check', 'grading/To check'], ['Leftover hours', 'grading/Leftover hours'], ['Assign', 'grading/Assign'], ['History', 'grading/Changed']],
    courses: [['My courses', 'courses/Courses#P03', 'courses/Courses#P02'], ['Plan', 'courses/Courses#P04', 'courses/Plan'], ['Team', 'courses/Team'], ['Close', 'courses/End of term']],
    inbox: [['Notices', 'inbox/Notices'], ['Messages', 'inbox/Messages'], ['Requests', 'inbox/Requests'], ['Announce', 'inbox/Announce'], ['Archive', 'inbox/Archive']],
  },
  coord: {
    staff: [['Needs cover', 'staff/Needs cover'], ['Exceptions', 'staff/Exceptions'], ['Covered', 'staff/All exams'], ['Calendar', 'staff/Coverage']],
    people: [['Limits', 'people/Limits'], ['Team', 'people/Team#D05', 'people/Team#D06', 'people/Team#D07'], ['Hiring', 'people/Hiring']],
    money: [['Budget', 'money/Budget#F01', 'money/Budget#F04'], ['Ending soon', 'money/Approvals'], ['Forecast', 'money/Forecast'], ['Payroll', 'money/Payroll', 'money/Budget#F07']],
    req: [['To decide', 'req/To decide'], ['Overlaps', 'req/Overlaps'], ['Decided', 'req/Decided']],
    inbox: [['Notices', 'inbox/Notices'], ['Messages', 'inbox/Messages'], ['Announce', 'inbox/Announce'], ['Archive', 'inbox/Archive']],
    reports: [['Weekly', 'reports/Weekly'], ['Semester', 'reports/Semester'], ['Compare', 'reports/Compare']],
    setup: [['Semester', 'setup/Semester#D02', 'setup/Semester#D03', 'setup/Semester#D04'], ['Courses', 'people/Courses'], ['Rules', 'setup/Rules'], ['Away', 'people/Team#D25']],
  },
  admin: {
    dept: [['Departments', 'dept/All'], ['Calendars', 'dept/Calendars']],
    access: [['To check', 'access/To check'], ['Roles', 'access/Roles'], ['Sign-in', 'access/Sign-in']],
    rules: [['Proposed', 'rules/Proposed'], ['In force', 'rules/In force'], ['Privacy', 'rules/Privacy']],
    records: [['Cases', 'records/Cases'], ['Activity', 'records/Activity'], ['Reports', 'records/Reports']],
    inbox: [['Notices', 'inbox/Notices']], links: [['Systems', 'links/Systems']],
  },
  owner: {
    unis: [['Universities', 'unis/All'], ['Trial', 'unis/Trial'], ['Billing', 'unis/Billing'], ['Their data', 'unis/Their data']],
    jobs: [['Needs a look', 'jobs/Needs a look'], ['Every night', 'jobs/Every night']], support: [['Access', 'support/Access']], release: [['Now', 'release/Now'], ['Health', 'release/Health']], inbox: [['Notices', 'inbox/Notices']],
  },
};
Object.assign(ORDER, { ta: { grading: [['To do', 'grading/To do'], ['History', 'grading/History']], shifts: [['Upcoming', 'shifts/Upcoming']], cal: [['Calendar', 'cal/Calendar']], hours: [['Weeks', 'hours/Weeks'], ['Timesheet', 'hours/Timesheet']], inbox: [['Notices', 'inbox/Notices'], ['Messages', 'inbox/Messages'], ['Requests', 'inbox/Requests']] } });
ORDER.grader = { ...ORDER.ta }; delete ORDER.grader.shifts;
function arrange(role, raw) {
  const pages = {}, take = src => { const [path, ids] = src.split('#'), [page, tab] = path.split('/'), t = raw.pages[page].tabs.find(q => q[0] === tab); return t ? [t[1].filter(i => !ids || i.id === ids), ids ? null : t[2]] : [[], null]; };
  for (const [page, spec] of Object.entries({ ...ORDER[role], ...ALL })) {
    const named = typeof spec[0] === 'string', title = named ? spec[0] : raw.pages[page].t;
    pages[page] = { t: title, tabs: spec.slice(named ? 1 : 0).map(([name, ...src]) => { const got = src.map(take); return [name, got.flatMap(g => g[0]), got.map(g => g[1]).find(Boolean)]; }) };
  }
  pages.me = { t: 'My profile', tabs: [['Profile', []]] };
  return { ...raw, pages };
}
for (const [role, p] of Object.entries(PEOPLE)) { const raw = p.f; p.raw = raw; p.f = () => arrange(role, wire(role, plan(role, more(role, raw())))); }
{ // Five places in the phone bar, always ending with Profile. Big screens show everything.
  const ME0 = ['me', 'Profile'], IN = ['inbox', 'Inbox'], P0 = PEOPLE, set = (r, bar, extra, sub) => { P0[r].bar = [...bar, ME0]; P0[r].nav = [...bar, ...extra, ME0]; P0[r].more = [IN]; P0[r].sub = sub; };
  set('isa', [['home', 'Home'], ['exams', 'Exams'], ['shifts', 'Shifts'], ['grading', 'Work']], [], [['cal', 'Calendar'], ['hours', 'Hours'], ['set', 'Settings']]);
  set('prof', [['home', 'Home'], ['exams', 'Exams'], ['grading', 'Work'], ['courses', 'Courses']], [], [['check', 'Check-in'], ['set', 'Settings']]);
  set('coord', [['home', 'Home'], ['staff', 'Staffing'], ['req', 'Requests'], ['people', 'People']], [['money', 'Money'], ['reports', 'Reports'], ['setup', 'Setup']], [['set', 'Settings']]);
  set('admin', [['home', 'Home'], ['dept', 'Departments'], ['access', 'Access'], ['records', 'Records']], [['rules', 'Rules']], [['links', 'Connections'], ['set', 'Settings']]);
  set('owner', [['home', 'Home'], ['unis', 'Universities'], ['jobs', 'Jobs'], ['support', 'Support']], [['release', 'Releases']], [['set', 'Settings']]);
}

// The main paths, step by step. Each step is [what happens, screen]; `or` is the side path when it doesn't go as planned.
const step = (t, id, or) => ({ t, id, or });
const PATHS = {
  isa: [['Work at an exam', step('See open exams', 'X01'), step('Read the details', 'X02', ['Over 20 hours?', 'Ask the coordinator', 'X04']), step('Claim the shift', 'X03', ['Full or blocked?', 'Be a backup', 'X09']), step('Check in', 'X12', ['Nobody there?', 'Alert the coordinator', 'X14']), step('Check out', 'X13', ['Need to leave?', 'Ask for relief', 'X15']), step('Hours are counted', 'W08'), step('Copy to timesheet', 'W12')],
    ['Be a backup', step('Join the list', 'X09'), step('Hours are held', 'X08', ['Exam changed?', 'Confirm again', 'X08']), step('Someone drops, it\'s yours', 'X11', ['Found something better?', 'Swap your place', 'X10']), step('Check in', 'X12')],
    ['Do course work', step('See your tasks', 'G02'), step('Log your time', 'G03', ['More than planned?', 'It goes to review', 'G04']), step('Send the week\'s report', 'G05'), step('Professor checks it', 'G07', ['Time was cut?', 'Accept or dispute', 'G07']), step('Copy to timesheet', 'W12')],
    ['A shift doesn\'t suit you', step('Open the shift', 'X05'), step('Drop it, or ask if it\'s today', 'X07', ['Exam moved?', 'Release, no penalty', 'X06']), step('Your hours are free again', 'W08')]],
  prof: [['Run an exam', step('Create it', 'H01'), step('Check the staffing', 'H04', ['Need more people?', 'Ask the coordinator', 'H05']), step('See who\'s coming', 'H07', ['Must change?', 'Move or cancel', 'H08']), step('Show the check-in code', 'H10', ['Phone problem?', 'Mark present', 'H11']), step('Run the exam', 'H09', ['Running late?', 'Give more time', 'H13']), step('Show the end code', 'H15'), step('Close it out', 'H16')],
    ['Course work', step('Assign the work', 'P12'), step('Check the time', 'P18', ['Not right?', 'Correct it with a reason', 'P18']), step('Decide on leftover hours', 'P13'), step('See the history', 'P17')],
    ['Plan a semester', step('Say which exams', 'P04'), step('Add the syllabus', 'P05', ['No syllabus?', 'Add items by hand', 'P12']), step('Confirm the dates', 'P06', ['No date?', 'It waits, with a reminder', 'P06']), step('Choose what needs help', 'P07'), step('See the workload', 'P08'), step('Pick your team', 'P09', ['Someone new?', 'Suggest them', 'P10']), step('Close the course', 'P19')]],
  coord: [['Keep exams covered', step('See what\'s urgent', 'D01'), step('Open the exam', 'D13', ['Nobody claims it?', 'Assign someone', 'D13']), step('Check the backups', 'D14'), step('Settle attendance', 'D18')],
    ['Decide requests', step('New request', 'D15', ['Moves hours?', 'Compare both weeks', 'D16']), step('Check the money', 'F01', ['Not enough?', 'Move money', 'F05']), step('Approve or decline', 'D15')],
    ['Start a semester', step('Set it up', 'D02'), step('Bring in lists', 'D03'), step('Check the changes', 'D04'), step('Fix courses', 'D09', ['No professor?', 'Set one', 'D10']), step('Set the rules', 'D22'), step('Preview the effect', 'D24')],
    ['Money and payroll', step('Budget', 'F01'), step('Plan for finals', 'F02'), step('Try a change', 'F03'), step('Compare with payroll', 'F06', ['Doesn\'t match?', 'Correct with HR', 'F07']), step('Weekly report', 'F08')]],
  admin: [['Open a department', step('Add the department', 'U02'), step('Set the calendar', 'U07'), step('Load payroll dates', 'U08'), step('Give people roles', 'U05'), step('It goes live', 'U01')],
    ['Change a rule', step('See today\'s rule', 'U06'), step('Test the change', 'U15', ['People affected?', 'They\'re asked to choose', 'U15']), step('Publish', 'U15')],
    ['Two accounts, one person', step('A match is found', 'U04', ['Not sure?', 'Ask the person', 'U04']), step('Join the accounts', 'U04'), step('It\'s logged', 'U13')],
    ['A complaint', step('Report arrives', 'M13', ['You\'re named in it?', 'It skips you', 'U12']), step('Review it', 'M13'), step('Keep the record', 'U13')]],
  ta: [['Report your week', step('See your duties', 'W01'), step('Record the time', 'G03'), step('Send the week to your professor', 'G12')]],
  grader: [['Grade papers', step('See your papers', 'G02'), step('Record the time', 'G03'), step('Copy to payroll', 'W12')]],
  owner: [['Add a university', step('Create its space', 'O02'), step('Run the trial', 'O03'), step('Set up billing', 'O05')],
    ['Fix a problem', step('See the alert', 'O01'), step('Open the job', 'O06', ['Need to look inside?', 'Ask the university for access', 'O04']), step('Run it again', 'O06')],
    ['Release a version', step('Check its health', 'O07', ['Something broke?', 'Go back a version', 'O07']), step('Keep it running', 'O01')]],
};
