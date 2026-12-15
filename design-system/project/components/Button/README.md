# Button

Button starts one action: primary for the one thing a screen is for, secondary for everything else, destructive for actions that remove or cancel.

## Props
- `variant`: `primary` (default), `secondary`, `destructive`.
- `block`: fill the width of the container. Use it on mobile.
- Any native `button` attribute (`disabled`, `onClick`, `type`). `type` defaults to `button`.
- `children`: a verb phrase in sentence case.

## When to use
- One primary per screen, placed within thumb reach at the bottom.
- Destructive buttons open a single confirm step, then show an undo for 10 seconds. They never confirm twice.

## Do / Don't
- Do write "Claim slot", "Cancel my slot". Don't write "Submit", "OK" or "Click here".
- Do keep the `size-touch` (44px) minimum; it is the touch target.
- Don't put two primary buttons side by side.
- Don't hide a disabled button's reason; say it in text nearby.
