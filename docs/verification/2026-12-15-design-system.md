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
