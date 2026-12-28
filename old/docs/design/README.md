# Design

## Current direction (P-78, CEO, 2026-12-17)

The Dec 15 "Scheduler Design System" (below) is **replaced** by a fresh modern look after CEO review:

- plain text labels, with no tinted pill badges;
- Inter for body text and Space Grotesk for headings;
- dark ink (#0E1116) on white and light grey (#F5F6F8), with one blue accent (#3355FF) and orange (#B8460B) for warnings;
- an icon on every tab;
- the Quarters logo: four rounded squares, the top-right one blue.

The SDSU logo is used only with SDSU's written permission.

| What | Where |
| --- | --- |
| **Mockup canvas** (clickable, owner's claude.ai account). The "ISA app · every device" page has 16 devices. The "First sketches" page has the sign-in, ISA, professor and coordinator sketches. | https://claude.ai/artifact/V9ybXzXVsfPABQo4cLhAgn |
| Mockup source files (Design canvas format) | `docs/design/2026-12-17-mockups/`. `IsaApp.dc.html` is the source; the `Isa-<device>.dc.html` files are copies with the `device` default set. |
| **Live preview of the built screens** on demo data, with a role and device picker (owner's account) | https://claude.ai/artifact/SKWHzfZsSeHUAKtiNF3ukX |
| Live preview launcher page | `docs/design/2026-12-17-live-preview-launcher.html`. To rebuild it, see "How the live preview is built" below. |
| System maps (system, layers, data flow, engines, grading) | `docs/design/2026-12-17-system-maps.md` |
| Devices designed (P-77) | iPhone 390×844 and landscape 844×390; Galaxy Z Flip open 412×915 and cover screen 260×340; Galaxy Z Fold closed 344×882, open 884×1104 and open landscape 1104×884; Surface Duo one screen 540×720, spanned 1114×720 and spanned portrait 720×1114; tri-fold open 1000×900 and portrait 900×1000; iPad 820×1180 and landscape 1180×820; laptop 1440×900 and 1280×800 |

Status: **CEO review in progress. All building is on hold (P-80).** Next steps:

1. CEO feedback on the ISA screens.
2. The professor, coordinator, org admin and owner screens at every size.
3. A plain-language pass, which Legal approves.
4. Then building restarts.

### What the ISA mockup covers

- **Home:** next shift, "Needs you", the week meter and grading status.
- **Open exams:**
  - search and department filters;
  - clashes with classes, busy times or other shifts (with a 15-minute buffer) shown with the reason;
  - a dropped exam can't be reclaimed (P-72);
  - the not-enrolled check on every claim;
  - going over 20 hours becomes a request with a reason, and the spot is held.
- **My shifts:**
  - upcoming and past;
  - drop 24 hours or more ahead; "Ask to drop" with a reason under 24 hours (P-73);
  - "exam moved": keep or release;
  - a past "No check-in recorded" can be corrected.
- **Check in:** with the code or a QR scan.
- **Grading (P-75):**
  - the weekly hire;
  - logging each entry with what was covered;
  - answering a professor's question;
  - accepting a lowered entry or sending it to the coordinator;
  - booking emergency grading.
- **Hours:** 4 weeks, the department split, and timesheet notes.
- **Busy times.**
- **Notifications.**
- **Profile:** departments, coordinator, access dates, grading job, term totals, history, and who looked at the record.
- **Settings:** alerts (urgent ones locked on), calendar feed, privacy, FERPA rights, accessibility and sign out.

### How the live preview is built

Build each screens branch in mock mode, with relative paths:

```
cd apps/web && VITE_API_MODE=mock VITE_UNIVERSITY_NAME='Demo University' npx vite build --base ./
```

Copy the dist folder of the `phase3/t3-003-admin-screens` build to `a/` and the `phase3/t3-002-professor-screens` build (at ba7c74c) to `p/`, then delete `sw.js`. The launcher opens `a/index.html?mockRole=worker|coordinator|coordinator2|orgadmin|owner&mockOrg=default` and `p/index.html?mockRole=host&mockOrg=default`.

## Superseded: Scheduler Design System (Dec 15)

# Design system

Live artifact (owner's claude.ai account): **Scheduler Design System** —
https://claude.ai/artifact/7LxDwTS9ePZia93TjetPKC

Status (2026-12-15): built by the Design team (Claude Sonnet); **verified in 4 rounds: approved**, including the SDSU themes (`docs/verification/2026-12-15-design-system.md`)
(fresh-session verifier: render check in both themes, icon paths vs the real package, contrast
recomputation, format conformance, product fit). Not yet approved by the CEO.

Built from scratch: no brand assets existed, so there is no logo; the name "Scheduler" is set
in plain type. The product name is still open (see `HANDOFF.md`).

## University themes (decision P-22)

The product brand stays neutral; each university gets its own theme (`data-theme="sdsu-light"`, `"sdsu-dark"`, …) that changes only brand-carrying tokens. SDSU is first, using its official palette (Bright Red #D41736, Dark Red #A6192E, Charcoal #2D2828, Black #000000; teal #00A39D / #008080). Status colors must stay clearly different from a university's brand red. No SDSU logo until SDSU approves it. Status: built and verified (round 4, approved). Lowest text contrast: light 5.38, dark 5.68, sdsu-light 4.69, sdsu-dark 5.79; non-text ≥ 3.45.

## Choices

| Area | Choice | Why |
| --- | --- | --- |
| UI font | Geist (Google Fonts, hosted) | Refined, highly legible grotesk with tabular figures; not an overused default |
| Code font | Geist Mono | The 6-digit check-in code |
| Accent | Pine — light `#1f6b58`, dark `#5cc0a3` | Calm and distinctive; avoids blue-purple AI tropes |
| Neutrals | Warm greys, near-black ink | Quiet, premium feel ("the Apple of scheduling") |
| Status colours | Okabe & Ito set: Checked in = blue, No-show = vermillion, warnings = amber | Colour-blind safe; every status also carries a word and an icon |
| Icons | Lucide (ISC), pinned `lucide-static@0.469.0` | Substitute: no brand icons exist |

Builder's contrast check: 84 pairs across both themes, 0 failures (text ≥ 4.5:1; borders,
focus ring and other marks ≥ 3:1; lowest 3.35:1 light / 3.18:1 dark on non-text checks).

## Contents

- Tokens: 20 colours (light + dark), 7 type styles, 8 spacing steps (4 px base), 4 radii, 2 shadows; a usage note on every colour; `on-accent`, `on-danger`, solid `focus-ring`.
- Brand book (`README.md` in the artifact): content fundamentals (plain, short, sentence case, "you", warnings as full sentences with the numbers), visual foundations, states, motion, accessibility, iconography.
- Components, each with guidelines and a live preview: Button, TextField, StatusBadge (Open, Assigned, Checked in, No-show, Cancelled, Locked), SlotCard, WarningBanner (20-hour warning with confirmation), CheckInCode (per-ISA 6-digit code with 60 s countdown).
- `bundle.js` (`window.Scheduler`, React 18), `bundle.css`, `index.d.ts`, cover.

## Known gaps (from the builder)

- Icon paths were inlined from memory; the verifier is checking them against the package.
- Previews and cover had not been rendered by the builder.
