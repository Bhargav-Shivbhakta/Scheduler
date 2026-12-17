# StatusBadge

StatusBadge names the state of a slot in one word with an icon, in six fixed statuses.

## Props
- `status` (required): `open`, `assigned`, `checked-in`, `no-show`, `cancelled`, `locked`.

The label and icon are fixed by status: Open (circle), Assigned (person), Checked in (check), No check-in recorded (x), Cancelled (ban, dashed edge), Locked (lock).

## When to use
Beside a slot or an exam name, once per item. Locked means nobody can change the slot (the exam has started or an admin froze it).

## Do / Don't
- Do keep the word. Colour is never the only signal.
- Don't invent new statuses or recolour existing ones.
- Don't stack two badges on one item.
- `label`: replaces the badge words, for copy Legal has approved (the icon and colour stay those of `status`).
