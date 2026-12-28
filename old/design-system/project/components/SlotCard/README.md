# SlotCard

SlotCard shows one proctoring slot (exam, time, room, slots left) with a single Claim button.

## Props
- `name` (required): exam name, such as "Midterm 2, CS 160".
- `when` (required): a full, readable date and time range.
- `room` (required), `slotsLeft` (required, number).
- `variant`: `solid` (default) or `glass`. Glass uses strong glass and is for cards over a tinted backdrop or imagery; in a plain list use solid.
- `status`: optional StatusBadge status shown top right.
- `onClaim`: legacy single "Claim slot" button, removed when `slotsLeft` is 0. Prefer `actions`.
- `actions`: the action slot, a list of `{ label, onClick, disabled?, variant?, ariaLabel? }`, one block button each, in order (for example "Claim a spot" then a secondary "Hold a spot"). The visible label must be part of `ariaLabel`. Add a sentence near a disabled action that says why.
- `place`: `{ text, mapHref?, mapLabel?, mapAria? }` (`mapAria` must start with the visible `mapLabel`, for example "Map of Gateway Center") replaces `room`: a pin icon, text such as "Gateway Center · GMCS 333" and a "Map" link that opens in a new tab.
- `slotsLeft` is optional; leave it out on cards that are not about open spots.
- `courseCode` and `courseTone` (1 to 8): a chip with the course code and a thin left stripe. Colour is never the only signal because the code is always written. The `--course-1` to `--course-8` tokens are placeholders (`--course-placeholder`) until the palette is approved.
- `children`: extra notes or a confirmation panel, shown between the details and the actions.

## When to use
In the ISA's list of open exams, one column on mobile. Claiming from a card is one tap; if it would break a rule, show WarningBanner before the claim completes.

## Do / Don't
- Do say "1 slot left" and "No slots left" in words.
- Do keep cards the same height within a list.
- Don't add more actions to the card. Details belong on a separate screen reached from elsewhere.
- Don't colour the whole card by status.
- Layout: the card adapts to its container (compact padding and a stacked title and badge below 360px); long names, rooms and codes wrap and never overflow.
- `truncateRoom`: show the room on one line with an ellipsis. The room becomes a button: the clipped copy is `aria-hidden`, the full name is visually hidden text for screen readers, and a tap, Enter or select (`aria-expanded`) expands it to the full name so touch and TV users can read it. Use only where one-line rows matter; by default long names wrap.
- `statusLabel`: replaces the badge's words (for example "No check-in recorded" with the `no-show` look). StatusBadge takes the same `label`.
