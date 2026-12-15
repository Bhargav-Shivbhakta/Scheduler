# CheckInCode

CheckInCode shows the 6-digit check-in code large, in mono, with a 60-second countdown bar.

## Props
- `code` (required): six digits as a string. Shown as two groups of three.
- `secondsLeft`: seconds remaining, 0 to `totalSeconds`. The parent owns the timer and rotates the code at 0.
- `totalSeconds`: defaults to 60.
- `label`: line above the code.

## When to use
On the ISA's phone when checking someone in, or on the student's phone as proof. One per screen, centered, with nothing else competing.

## Do / Don't
- Do announce time as text ("This code expires in 38 seconds.") as well as the bar.
- Do keep the bar linear and calm; no pulsing, no red flash. Under reduced motion it steps without a transition.
- Don't let the code be selectable text on a screenshot-friendly page without expiry.
- Don't show more than one code at once.
