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
