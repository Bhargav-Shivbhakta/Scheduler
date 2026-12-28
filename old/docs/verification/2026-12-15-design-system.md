# Verification — Scheduler Design System, 2026-12-15

Subject: https://claude.ai/artifact/7LxDwTS9ePZia93TjetPKC (built by the Design team, Claude Sonnet).
Verifier: fresh session, Claude Sonnet, read only. Verdict round 1: **Approve after fixes.**

## Checks run

- Render: cover rendered correctly in the emulator. Component previews could not run their
  React bundle in the sandbox (CDN blocked) — a sandbox limit, not an artifact bug.
- Contrast: every README / usage-note pair recomputed in both themes, no failures
  (lowest: dark `line-strong` on `accent-soft`, 3.18:1, a 3:1 check).
- Format conformance: tokens list shape, valid names, hex values, index marker and
  `lastChange`, cover derivation comment, one classic `window.Scheduler` script, pinned URLs,
  `@dsCard` markers — all pass. No AI tropes.

## Findings

| # | Severity | Where | Problem | Fix |
| --- | --- | --- | --- | --- |
| 1 | Major | `bundle.js`, StatusBadge and SlotCard previews | `circle` and `ban` icons drawn with r=9 instead of Lucide's r=10; `ban` slash wrong; unused `dot` | Use the real lucide-static@0.469.0 paths; remove `dot` |
| 2 | Major | CheckInCode | Not per-ISA: no ISA name; copy says it is shown to "the ISA at the door" / on the ISA's phone | `isaName` prop; label "Check-in code for {isaName}"; README: shown on the professor's phone, one ISA at a time (decision P-21) |
| 3 | Minor | CheckInCode | `aria-label` on a plain `<p>` | `role="img"` or visually hidden spaced digits |
| 4 | Minor | README | Says dark follows `prefers-color-scheme`; CSS switches on `data-theme` | Reword |
| 5 | Minor | All previews | Static markup only; the bundle is never exercised | Mount the real components, keep static fallback |
| 6 | Minor | SlotCard | Generated ids contain commas and can collide; README promises a tap-to-open that doesn't exist | Counter ids; remove the promise or add `onOpen` |
| 7 | Minor | WarningBanner | Default id collides when two banners show | Counter ids |

Status: fixes sent to the Design team; a re-check follows.

## Round 2 — same verifier

All 7 findings resolved. Previews now mount the real components (verified by server-rendering
the bundle with React 18 in Node: all components render without errors; no screenshots).
No new major issues. Two minor leftovers sent back: CheckInCode label fallback when `isaName`
is missing; comma ids in SlotCard's static fallback markup.

**Verdict: Approve.** Waiting for CEO approval.

## Round 3 — SDSU themes (decision P-22)

Added themes `sdsu-light` (accent #A6192E, ink and focus ring #2D2828, exact SDSU values) and
`sdsu-dark` (accent #FF6F86, accent text #FF9CAC, on-accent #2A0509: exact SDSU red fails 3:1 on
dark grounds). Danger shifted toward orange (#A85200 / #FFA05A) so No-show doesn't read as brand red.

Verifier: contrast passes in all four themes (text ≥ 4.5:1, non-text ≥ 3:1); tokens valid.
Minor findings: danger vs warning too close for deuteranopia/protanopia in sdsu-dark (separate by
lightness); README wording ("every theme"; danger exception; SDSU themes also change ink and focus
ring); shadow tokens missing SDSU theme values. **Verdict: approve after minor fixes** — fixes sent
to the Design team, including the optional danger/warning lightness separation.

## Round 4 — final colour check

Fixes: sdsu-light danger #A85200 / warning #554000; sdsu-dark danger #F77F3A / warning #F5D878;
README wording; SDSU shadow values. Verifier: contrast passes everywhere; danger vs warning now
separated by lightness (sdsu-light L 45 vs 28, sdsu-dark L 66 vs 87) and distinct under simulated
protan/deutan/tritan. Accepted minors: sdsu-dark danger vs accent close for tritanopia only (word +
icon carry it); sdsu-light warning text is a dark brown close to ink, but the amber banner, border
and triangle icon carry the meaning. **Verdict: Approve.** Waiting for CEO approval.

## Round 5 — glass material and Apple-licensing rules (decisions P-23, P-24)

Added: glass-fill (70%), glass-fill-strong (92%), glass-border, glass-shadow, blur and saturate
tokens, size-touch 44 px; GlassSurface, NavBar, SlotCard glass variant; opaque fallbacks for no
backdrop-filter, reduced transparency and increased contrast; system font stack (Apple devices
render their own SF, others Geist); README Glass and Third-party IP sections.

Verifier (static): text on strong glass passes over white, black, accent and status backdrops in
all four themes (worst: ink 11.9, ink-muted 5.5, accent-text 6.3); regular glass fails for muted
text, so the README forbids text on it. Fallbacks present; tokens valid; **no Apple IP issues**
(no SF files or names, no SF Symbols, no Apple marks or material names). Minor: one preview puts a
sentence on regular glass; README rounds 5.91/5.52 up; WarningBanner confirm row is 40 px, not 44.
**Verdict: approve after minor fixes** — sent to the Design team.

## Round 6 — every screen (decision P-33) and app icons

Verifier rendered a composite page and every preview with React 18 in Chrome (fallback fonts,
offline) at 240×320, 360×800, 673×841, 1346×841 (dual-segment, 74 px hinge), 768×1024,
1024×768, 1366×768, 1920×1080, 2560×1440, 3840×2160 and 1280 at 200% zoom, light and dark.
No horizontal scroll, no clipped text, nothing under 12 px; check-in code never wraps (fits at
240 px); foldable panes never cross the hinge; TV mode: 56 px targets, 24 px body, 4 px focus
ring, 5% margins, sane tab order. Minor fixes: dead space in narrow SlotCard head; ViewportGallery
scrolls at ≤360 px; `scale-tv` token unused in CSS; no truncation case to test. Not tested:
3-segment and horizontal folds. **Verdict: approve after minor fixes** — sent to the Design team.
App icons (pine tile, three slot pills) delivered; CTO flagged that the mark resembles a
"menu" icon — CEO to decide.

## Round 6b — fixes and accessible truncation

Verifier (rendered, light/dark, 240/360/1280 px): SlotCard narrow title fixed; `var(--scale-tv)`
used; `truncateRoom` passes (visible ellipsis aria-hidden, full name as visually hidden text,
toggle with aria-expanded on Enter/Space, ≥ 44 px, 2 px focus ring, no overflow collapsed or
expanded). Last fix: ViewportGallery page-level scroll → `.vg-cell { max-width: 100%; min-width: 0 }`;
Design team measured scrollWidth 240/360/640 at those viewports; toggle announces ", show full
name". **Verdict: approve** (last fix measured by the Design team, accepted by the CTO).
