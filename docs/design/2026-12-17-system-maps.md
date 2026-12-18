# Quarters system maps (2026-12-17)

These are the maps shown to the CEO on 2026-12-17, redrawn as Mermaid so they display on GitHub. Sources of truth: `docs/architecture/system-design-pack.md` (design) and `docs/product/plan-and-spec.md` (rules).

## 1. System map

```mermaid
flowchart TB
  P["People: ISA · Professor · Coordinator · Org admin · Platform owner"] --> W["Quarters web app<br/>phone, tablet, laptop; never writes data"]
  W --> S["Server (Cloud Functions)<br/>checks org, role, input; runs engines"]
  S --> D["Data (Firestore, Storage)<br/>head counts only; no student data"]
  SI["SDSU sign-in<br/>email link + phone code"] --> S
  S --> N["Email and push<br/>notices, reminders"]
  S --> C["Calendar feed (.ics)"]
```

## 2. Layers (calls go one way, top to bottom)

```mermaid
flowchart TB
  A["Apps: web app (5 roles) · server functions"] --> PK["Proctoring pack: ISA, exam, professor wording and SDSU CS settings"]
  PK --> E["Engines: Identity · Rules · Calendar · Booking · Hours · Attendance · Notifications · Reporting · Import · Audit · Health"]
  E --> PL["Platform: Firebase (database, files, sign-in, hosting, push)"]
```

## 3. Exam data flow

```mermaid
flowchart TB
  A["Professor posts exam<br/>Calendar"] --> B["Locks and spots open N days before<br/>N = 10 by default, set per department (P-74)"]
  B --> C["Eligible ISAs told<br/>Notifications: push and email"]
  C --> D["ISA claims a spot<br/>Rules: 20 h, not enrolled, no clash, not dropped before (P-72)"]
  D -- "over 20 h" --> E["Over-20 request<br/>coordinator decides"]
  D --> F["Check-in at the exam<br/>Attendance: code, QR or Mark present"]
  F --> G["Hours ledger counts it<br/>Mon–Sun weeks, split at month end"]
  G --> H["Weekly summary<br/>Reporting, to the coordinator"]
  D -- "drop, 24 h or more ahead" --> I["Spot reopens; no reclaim"]
  D -- "under 24 h" --> J["Ask to drop<br/>coordinator decides (P-73)"]
```

## 4. Engine connections

```mermaid
flowchart LR
  IM["Import<br/>rosters, schedules"] --> CAL["Calendar<br/>exams, lock times"]
  IM --> ID
  CAL --> BK["Booking<br/>claims, over-20"]
  BK --> RU["Rules<br/>eligibility, 20 h limit"]
  BK --> HR["Hours<br/>weekly ledger"]
  AT["Attendance<br/>check-in, walk-ins"] --> HR
  HR --> RP["Reporting<br/>summaries, CSV"]
  AT --> RP
  BK -.events.-> NO["Notifications"]
  AT -.events.-> NO
  CAL -.events.-> NO
  HL["Health (2 am)<br/>checks all, safe fixes"] -.checks.-> BK
  HL -.checks.-> AT
  HL -.checks.-> HR
  ID["Identity: who, which role"]
  AU["Audit: who saw or changed what"]
```

Identity and Audit sit under every engine.

## 5. Grading loop (P-75, designed, not built)

```mermaid
flowchart TB
  A["A. Coordinator sets weekly grading hours<br/>e.g. 10 h for Prof. X's course"] --> L
  B["B. Emergency post by professor<br/>'Midterm 2, 4 h, by Friday'"] --> B2["Coordinator approves first"]
  B2 --> B3["Any eligible ISA books it, first come<br/>never for a course they are enrolled in"]
  B3 --> L["ISA logs hours and what was covered<br/>Mon–Fri only; due Sunday"]
  L --> R["Professor reviews within 3 days<br/>sign off · question · lower with reason"]
  R --> Q["ISA answers or accepts<br/>dispute or no review: coordinator decides"]
  Q --> S["Signed-off hours<br/>20 h limit, profile, weekly summary"]
  L -.also.-> T["HR timesheet<br/>the official record"]
```
