# WarningBanner

WarningBanner stops a claim that may break the 20-hour weekly limit and asks for one explicit confirmation.

## Props
- `children` (required): the warning as a full sentence with the numbers, e.g. "This may put you over 20 hours this week (14 grading + 8 proctoring = 22)."
- `checked`, `onChange` (required): state of the confirm checkbox.
- `onConfirm`: called by the action button, enabled only when `checked`.
- `confirmLabel`, `actionLabel`: override the defaults "I understand and still want to claim this slot." and "Claim anyway".

## When to use
Only when a rule may be broken and the user is still allowed to proceed. If the action is not allowed, say so in plain text and offer no checkbox.

## Do / Don't
- Do put the arithmetic in the sentence.
- Do keep the icon and the word "may" or "will" accurate.
- Don't pre-check the box.
- Don't use it for success or tips.
- Layout: text and the checkbox label wrap at any width; the checkbox row is at least `size-touch` tall.
