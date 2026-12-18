# CheckInCode

CheckInCode shows one ISA's personal 6-digit check-in code, large and in mono, with a 60-second countdown bar.

## Props
- `isaName` (required): the ISA the code belongs to. The default label is "Check-in code for {isaName}".
- `code` (required): six digits as a string, shown as two groups of three. The code works only for that ISA.
- `secondsLeft`: seconds remaining, 0 to `totalSeconds`. The parent owns the timer and issues a new code at 0.
- `totalSeconds`: defaults to 60.
- `label`: replaces the default label.
- `digitsLabel`: what a screen reader says for the digits (default: each digit); the app passes the PIN read in two groups.
- `timeText`: replaces the default time sentence, so the app's own copy (and language) is used.
- `children`: drawn under the digits, for the QR code. The app puts it inside an `aria-hidden` wrapper.

## When to use
On the professor's phone only. The professor taps an ISA's name and the screen shows that ISA's code, one ISA at a time. Never show it on the ISA's or a student's phone, and never show two codes at once.

## Do / Don't
- Do keep the name in the label so the professor knows whose code it is.
- Do announce time as text ("This code expires in 38 seconds.") as well as the bar.
- Do keep the bar linear and calm. No pulsing, no red flash. Under reduced motion it steps without a transition.
- Don't keep a code on screen after it expires.
- Don't reuse a code for another ISA.
- Layout: the digits scale with the container (`100cqi / 5.4`, up to 48px) and never wrap; they fit at 240px.
