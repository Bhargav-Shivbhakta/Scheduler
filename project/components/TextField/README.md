# TextField

TextField is a labelled single-line input with optional help and error text.

## Props
- `label` (required): always visible; never replaced by a placeholder.
- `help`: one short sentence under the field.
- `error`: a full sentence that says what is wrong and how to fix it. Sets `aria-invalid` and adds an alert icon.
- Any native `input` attribute (`type`, `inputMode`, `autoComplete`, `value`).

## When to use
Typing one value: an email, a course code, a check-in code. For choosing among few options, use buttons, not a field.

## Do / Don't
- Do set `inputMode="numeric"` and `autoComplete="one-time-code"` on code entry.
- Do write errors like "That code has 5 digits. Enter all 6."
- Don't use red alone; the icon and the sentence carry the meaning.
- Don't validate on every keystroke; validate on blur or submit.
