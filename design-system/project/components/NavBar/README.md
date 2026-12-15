# NavBar

NavBar is the top bar of a screen: a title and at most one action, on strong glass.

## Props
- `title` (required): the screen title, rendered as the page `h1`.
- `actionLabel`: text of the single action, such as "Filter". Omit it for no action.
- `onAction`: called when the action is pressed.

## When to use
At the top of each screen, pinned (`position: sticky; top: 0`) so content scrolls under it. One per screen.

## Do / Don't
- Do keep the title short and in sentence case.
- Do keep one action. A second action belongs in the screen body.
- Don't put icons alone in the bar; the action is a word.
- Don't use it as a hero. It stays 56px tall.
- Layout: the title wraps and the action stays at least `size-touch`; the bar pads for the notch with `env(safe-area-inset-*)` and compacts at 320px and below.
