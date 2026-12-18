# T2-017 — Trial copy (Legal-approved, word for word)

Part of the T2-017 spec, kept apart so the spec stays under 280 lines. T3-002 and T3-003 use the
`trial.*` keys from here. Every string goes into `apps/web/src/strings.json` (or the email
template) **word for word**; a test fails on a one-character difference. Sources:
`docs/legal/reviews/2026-12-17-T2-012-017-spec-prereview.md` §5 ("TR") and
`docs/legal/reviews/2026-12-17-T3-002-003-spec-prereview.md` §4.3 and §6 ("L3").

Placeholders: `{product}` (P-62), `{OPERATOR_NAME}`, `{PRIVACY_CONTACT}`, `{TRIAL_END_DATE}` /
`{trialEndDate}` (org zone, e.g. "Mar 31, 2027 (PDT)"), `{backupDays}` = **30** (TR-5), `{email}`.
The app refuses to show any screen with an unfilled `{OPERATOR_NAME}` or `{PRIVACY_CONTACT}`.

**Conflict, CTO ruling pending Legal confirmation.** The two reviews give two different texts for
the trial notice (both versioned `trial-v2`) and for `trial.banner`. This spec uses the L3 texts:
they carry the consent button "I agree to take part" that L3-2 (g) requires T2-017 to use, and they
disclose that the operator is also a tester (P-67). The TR §5.3 notice and TR §5.4 banner are not
used. Legal to confirm in the copy review.

## 1. Trial notice (`trial.notice.*`, version `trial-v2`; L3 §6, L17-18)

> **Trial notice — please read before you take part**
>
> You've been invited to test {product}, an app for scheduling exam proctoring, in a small trial
> at San Diego State University. {product} is run by {OPERATOR_NAME}, acting as an individual. It
> is not run or approved by SDSU, and SDSU has not signed an agreement for it.
>
> **How the trial works**
> - This is a shadow trial. Departments keep assigning proctors the usual way, and no exam
>   depends on this app.
> - Hours, shifts and check-ins in the app are **not official**. They must not be used for pay,
>   evaluations or discipline. Your HR timesheet is the official record of hours worked, so keep
>   recording your time there as you do today.
> - Taking part is your choice. You can stop at any time by writing to {PRIVACY_CONTACT}.
>   Saying no or stopping has no effect on your job or studies at SDSU.
>
> **What we store**
> - Your name, your @sdsu.edu email and your trial roles.
> - Exams that professors enter: course, date, time and room.
> - Claims, drops, check-ins (the time, and whether by code or marked by the professor), any
>   "checked in after the exam started" note, and the minutes shown in the app.
> - A log of who did what and when, and the devices you turn on notifications for.
> - If you are a professor or coordinator: your mobile number, used only to text you a sign-in code. It is kept with your account and deleted with it.
> - Our servers' request logs record your IP address for security. They are kept for up to 30 days.
>
> We never store student names, student IDs or grades. We never store any ID number, including
> your RedID, and never your visa or immigration status, your location or a photo. The trial
> takes nothing from SDSU systems.
>
> **Who can see it**
> You see your own records. A professor sees the names and check-ins of the ISAs on their own
> exams. The trial's department coordinator sees the department's records. {OPERATOR_NAME} runs
> the system, can technically reach all trial data, and is also taking part as a tester. Data is
> kept on Google Cloud (Firebase) in the United States.
>
> **Deletion at the end**
> The trial ends on {trialEndDate}. Within 7 days after that, all trial data is deleted,
> including your account, name and email. Backup copies expire within {backupDays} days. We keep
> only a note that the data was deleted, with dates and counts and no names. If you leave early,
> your name, email and account are deleted within 7 days. The only exception is if the law
> requires us to keep something.
>
> **If you are a professor or coordinator in the trial:** you agree not to use trial records for
> pay, evaluations or discipline, and not to enter any student's name, ID or grade.
>
> Questions: {PRIVACY_CONTACT}.
>
> [**I agree to take part**]  [Not now]

"Not now" signs the person out. The acknowledgement stores `{version, at}` only.

## 2. Banners, notes and notices

| Key | Text |
| --- | --- |
| `trial.banner` (L3 §4.3) | "Trial — not official. Departments still assign proctors the usual way. Hours here are not used for pay." |
| `trial.editorNote` (L3 §4.3) | "This is a trial. Keep arranging proctors for this exam the usual way. No exam depends on this app." |
| `trial.overcapNote` (TR §5.4) | "Trial only. This decision does not change your real hours or assignments." |
| `trial.footer` (TR §5.4, end of every notice) | "This is a Quarters trial message. Nothing in it is official." |
| `trial.endNotice.title` (Legal L17-14; email subject and push title after the `[Trial] ` prefix) | "The trial ends on {TRIAL_END_DATE}" |
| `trial.endNotice.body` (L17-14; replaces `trial.deletionBanner` and the T2-014 7-day access notice; email body, push body and in-app banner) | "The trial ends on {TRIAL_END_DATE}, and your access ends then. Within 7 days after that, all trial data is deleted, including your account, name and email. Download your records first from More → Privacy if you want a copy." |
| `trial.endNotice.bodyNoDownload` (same, when the own-records download is not live) | "The trial ends on {TRIAL_END_DATE}, and your access ends then. Within 7 days after that, all trial data is deleted, including your account, name and email." |
| Purge done (CEO emails each tester, TR §5.4) | "The Quarters trial has ended. All trial data, including your account, was deleted on {date}. Backup copies expire within 30 days." |
| `legal.a11y` (L3 §4.3) | "Accessibility: we are working to meet WCAG 2.1 AA. If something is hard to use, tell us at {PRIVACY_CONTACT} and we will help you another way." |

## 3. Sign-in screens (TR §5.5)

- `signin.sent`: "If {email} is on the trial list, a sign-in link is on its way. Open it on this device or any other. It works once and expires in 60 minutes."
- `signin.trialLine` (under the email field): "Trial for invited testers. Not an SDSU service."
- `signin.microsoftBlocked`: "SDSU needs to approve Microsoft sign-in. Use the email link instead."
- All other sentences in T2-017 §1 and its small behaviours: approved as written.
- `signin.trialIntro`: "Sign in with your @sdsu.edu email to take part in the trial." (L17-17)
- `signin.trialNOT_ON_ROSTER`: "This address is not on the trial list. Ask the person who invited you." On the send step the screen still shows `signin.sent` (TR-10).
- `signin.trialORG_INACTIVE`: "The trial is not open. It may have ended."
- `trial.owner.add`: "Add tester". `trial.owner.added`: "Tester added. The app does not send invites yet: email them the invite text yourself." (L17-15)
- `/privacy` in the trial shows the current trial notice; `legal.ferpaTrial` on `/ferpa`: "This trial has no agreement with SDSU. The trial notice says what is stored, who can see it and when it is deleted." (L17-16)
- Anyone who agreed to `trial-v1` must agree to `trial-v2` before host or coordinator access or phone setup (L17-18). A consent reply received on the old text must be asked again on the new text.
- Email template sender name: **Quarters trial**.

## 4. Invite email (`trialAdmin.add`; L3 §6)

Subject: "Invitation to test {product} (trial)". Body: "You're invited to test {product}, an app
for scheduling exam proctoring, in a small trial at SDSU. Taking part is your choice. Before you
start, you'll see a short notice that says what is stored and when it is deleted. Sign in with
your @sdsu.edu email: {link}. If you don't want to take part, ignore this email. Your name and
email will be deleted in 14 days."

## 5. Tester consent (sent by the CEO by email; the tester replies "I agree"; TR §5.1)

> **Quarters trial — consent to take part**
>
> Quarters is a scheduling app for exam proctoring, built by {OPERATOR_NAME}, an SDSU student,
> acting as an individual. It is not an SDSU service, and SDSU has not approved or bought it.
>
> I agree to take part in a short trial, from now until {TRIAL_END_DATE}. I understand that:
>
> 1. Taking part is voluntary and unpaid. I can stop at any time by telling {OPERATOR_NAME},
>    and my trial data will then be deleted within 7 days.
> 2. The app stores my name, my SDSU email, my trial role, and what I do in the app: exams
>    entered, spots claimed or dropped, check-ins, the hours the app counts, and device tokens
>    if I turn on push notices. If I am a professor or coordinator, it also stores my mobile number
>    to text me sign-in codes. The servers' request logs record my IP address for up to 30 days.
> 3. Nothing in the app is official. My department's usual proctor assignments still apply, and
>    my HR timesheet is the only record of hours worked. No one will use trial data for staffing,
>    pay, timesheet approval or evaluation.
> 4. I will not enter anything about students: no names, IDs, seat numbers or grades.
> 5. The data is kept on Google Cloud (Firebase) in the United States. {OPERATOR_NAME}, as owner
>    of the Google Cloud project, can technically see all trial data, and will look only to fix
>    a fault.
> 6. All trial data is deleted within 7 days after {TRIAL_END_DATE}.
> 7. There is no data agreement with SDSU for this trial. I am responsible for checking that my
>    own use fits SDSU's rules for my role.
>
> Questions or deletion: {PRIVACY_CONTACT}

## 6. Email to the department chair (from the professor or the faculty tester; TR §5.2)

> Subject: Small trial of a student-built proctoring scheduler
>
> Dear {chair},
>
> For your information: from {start} to {TRIAL_END_DATE}, I am trying out a proctoring scheduling
> app built by an SDSU graduate student, {OPERATOR_NAME}, as a private project. It is not an SDSU
> service and SDSU has not approved or bought it.
>
> Four people take part, all by written consent: me, {other faculty tester or professor}, and two
> ISAs. I will enter the times and rooms of my own exams by hand. No student information, roster
> or SDSU system data goes into it. The ISAs try claiming spots and checking in alongside our
> usual process; our normal proctor assignments stay exactly as they are, and nothing from the
> app is used for staffing or hours. All trial data is deleted at the end.
>
> Nothing is being asked of the department. If you would prefer I not do this, tell me and I will stop.
>
> {name}

## 7. Trial end notice timing (Legal L17-14)

One combined notice replaces the deletion banner and every T2-014 access notice, which a trial org
never queues. Timing is `deletionNotice()`: 7 days before `trialEndsAt` with a live mail provider,
the in-app banner from 14 days before without one (the CEO then emails each tester). The last
sentence is dropped while the own-records download is not live, driven by the flag
`RECORDS_DOWNLOAD_LIVE`, never guessed.
