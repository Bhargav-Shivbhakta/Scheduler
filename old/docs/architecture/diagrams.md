# Diagrams (text versions)

The live docs embed drawn versions of these. These Mermaid versions are the canonical copies
in the repo; keep both in step.

## 1. System architecture — every rule runs on the server, behind university sign-in

```mermaid
flowchart TB
  U["Professors, ISAs, admins<br/>web app on phone or laptop (installable PWA)"]
  subgraph FB["Firebase project (separate staging and production copies)"]
    H["Firebase Hosting<br/>serves the web app"]
    A["Auth + Identity Platform<br/>each university's SSO (SAML/OIDC)<br/>blocking function checks the roster allowlist"]
    F["Cloud Functions — every rule runs here<br/>claims/drops in Firestore transactions, check-in codes, imports<br/>timed jobs: lock + open, 72/48/24 h alerts, reminders, weekly email<br/>caps, conflicts, survey gate, hour limits checked on the server"]
    D[("Firestore<br/>exams, slots, ledgers, surveys, scores, audit<br/>deny-by-default rules")]
    S["Cloud Scheduler<br/>fires the timed jobs"]
    M["Push + email<br/>Firebase Cloud Messaging, email provider (TBD), .ics feeds"]
  end
  G["GitHub<br/>code and reviews; Actions deploys once checks pass"]
  U -- opens the app --> H
  U -- signs in --> A
  H -- calls --> F
  A -- verified user --> F
  F -- reads and writes --> D
  S -- triggers --> F
  F -- sends --> M
  G -- deploys --> FB
```

## 2. Engine architecture — use cases are thin packs; engines do the work

```mermaid
flowchart TB
  subgraph P["Use-case packs: settings, rules, screens"]
    P1["Exam proctoring (first)"]
    P2["Room booking (later)"]
    P3["Office hours (later)"]
    P4["Shift scheduling (later)"]
  end
  SH["App shell: design system, navigation, settings screens"]
  subgraph E["Engines: general, reusable, independently tested"]
    E1["Identity & tenancy"] 
    E2["Calendar"]
    E3["Booking"]
    E4["Rules"]
    E5["Notifications"]
    E6["Attendance"]
    E7["Feedback & scoring"]
    E8["Hours ledger"]
    E9["Import"]
    E10["Reporting"]
    E11["Billing"]
    E12["Audit & retention"]
  end
  PL["Platform: Firebase Auth, Firestore, Cloud Functions, Hosting, Scheduler"]
  P -- configure --> SH
  SH -- call --> E
  E -- run on --> PL
```

## 3. Slot lifecycle — a slot opens 7 days out and ends completed, no-show or cancelled

```mermaid
stateDiagram-v2
  [*] --> Closed: exam posted
  Closed --> Open: 7 days before (lock)
  Open --> Assigned: claimed
  Assigned --> Open: dropped (before start)
  Assigned --> CheckedIn: personal code entered / marked present
  CheckedIn --> Completed: exam ends
  Assigned --> NoShow: no check-in by the end
  NoShow --> CheckedIn: approved correction / host confirm within 24 h
  Closed --> Cancelled: admin cancels
  Open --> Cancelled: admin cancels
  Assigned --> Cancelled: admin cancels
```

A survey hold is not a state: it reserves an Open slot for 2 minutes for one ISA with a
pending survey; an expired hold reads as Open.

## 4. Build phases

```mermaid
flowchart LR
  P1["1 Foundations<br/>design pack, threat model,<br/>legal review, repo + CI, design system"] -->|CEO approves pack| P2["2 Core engines<br/>identity, calendar,<br/>booking, rules, audit"]
  P2 -->|verification + security review,<br/>cross-university isolation tests| P3["3 Proctoring pack<br/>import, notifications,<br/>attendance, hours, screens"]
  P3 -->|fake semester on staging,<br/>load tests pass| P4["4 SDSU pilot<br/>CS + CY, one semester"]
  P4 -->|all exams staffed,<br/>dept wants to continue| P5["5 Commercial launch<br/>billing, HECVAT, VPAT, contracts"]
  P5 -->|lawyer sign-off,<br/>paying customer| P6["6 Next packs"]
```
