# SlotCard

SlotCard shows one proctoring slot (exam, time, room, slots left) with a single Claim button.

## Props
- `name` (required): exam name, such as "Midterm 2, CS 160".
- `when` (required): a full, readable date and time range.
- `room` (required), `slotsLeft` (required, number).
- `status`: optional StatusBadge status shown top right.
- `onClaim`: called when Claim slot is pressed. The button is removed when `slotsLeft` is 0.

## When to use
In the ISA's list of open exams, one column on mobile. Claiming from a card is one tap; if it would break a rule, show WarningBanner before the claim completes.

## Do / Don't
- Do say "1 slot left" and "No slots left" in words.
- Do keep cards the same height within a list.
- Don't add more actions to the card. Details open on tap of the title area, not a second button.
- Don't colour the whole card by status.
