# Design rules

The mockup in `docs/mockup` is the design (decision N-75). If this page and the mockup differ, the mockup wins and this page is corrected. The design of 17 December is in `old/docs/design` and no longer counts.

## Look
| | Value |
|---|---|
| Main blue | `#2763df` |
| Blue for links and small text | `#1d4bb0` |
| Light blue ground | `#eaf1ff` |
| Page ground | `#f4f6fa` |
| Cards | `#ffffff`, line `#e6eaf0`, corners 14 px |
| Text | `#19283e`, softer `#566479` |
| Good | `#0c5a43` |
| Problem | `#c4371f` |
| Type | The device's own font (`system-ui`). Text 14.5 to 15 px, titles 17 to 22 px, weights 400, 600, 700 |

Light only. No dark version (decision of the CEO).

## Rules
1. The same buttons, cards and lists everywhere. New ones go to `apps/web/src/parts` first.
2. Everything lines up. Blocks beside each other have the same height.
3. Phones: swipe and arrows, no scroll bars. There is always a way back.
4. One main button on a screen. Buttons are at least 44 px high.
5. Every screen has: loading, empty, offline, and what went wrong and how to fix it.
6. Every size: small and large phones, flip, fold, trifold, two screens, tablets, laptops, desktops, standing and lying.
7. Text is short, positive and professional. No blame.
8. Readable for everyone: contrast 4.5 to 1, works with keyboard and screen reader, nothing depends on color alone.
9. It must not look like another product. No university logo without written permission.
10. A button that does nothing is a mistake, not a placeholder.

## Not in the mockup yet
A TA leads a room, the professor signs that room's time, saying yes to leading, reading safe reports, and the safe link after leaving. They are drawn and shown to the CEO before their block starts.
