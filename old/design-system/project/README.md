Scheduler is a general scheduling platform. Its first use is exam proctoring at universities: professors post exams, ISAs (student teaching assistants) claim proctoring slots on their phones, and department admins import data and watch coverage. The product should feel calm, precise and quiet. Every task takes the fewest taps and words it can.

There is no logo. Set the name "Scheduler" in plain type: `display` or `heading`, weight 600, `ink`. Do not draw a mark.

## Content fundamentals

- Write plain, short sentences. One idea each. Lead with what the person can do.
- Speak to the reader as "you". Never "the user", never "we" for the product.
- Sentence case everywhere: buttons, headings, labels. Names of exams keep their own case ("Midterm 2, CS 160").
- No emoji, no exclamation marks, no filler ("Oops", "Awesome", "Please note").
- Buttons are verbs: "Claim slot", "Cancel my slot", "Show code". Never "Submit" or "OK".
- Warnings are full sentences with the numbers in them: "This may put you over 20 hours this week (14 grading + 8 proctoring = 22)."
- Errors say what is wrong and what to do: "That code has 5 digits. Enter all 6."
- Confirmations are short and name the result: "You claimed Midterm 2, CS 160, Tue, Dec 16, 9:00 AM." Destructive follow-ups offer undo: "You cancelled this slot. Undo".
- Dates and times are written out ("Tue, Dec 16, 9:00 to 11:00 AM"). Counts use words that agree: "1 slot left", "3 slots left", "No slots left".
- Empty states say what happens next: "No open slots right now. New exams appear here when professors post them."

## Visual foundations

**Colour.** A warm neutral ground with near-black ink, and one accent: pine, `accent` (a deep green-teal; never blue, never purple, never a gradient). Surfaces are `surface` (page), `surface-raised` (cards) and `surface-sunken` (fields, tracks). Body text is `ink`; secondary text is `ink-muted`. Accent text is `accent-text`; text on an accent fill is `on-accent`, never literal white. Use `accent` once per view: the primary action. Light is the default theme. The consumer sets `data-theme="dark"` on the root element to switch to dark; the token names are the same (see University themes).

**Status.** Status colours are taken from the Okabe and Ito colour-blind-safe set. Checked in is blue (`success`), not green; No-show is vermillion (`danger`); warnings are amber (`warning`). Blue and vermillion differ in hue on an axis colour-blind users can read. Status colours never change per university, except `danger`, which shifts away from a university's brand red. Every status also carries a word and an icon; never colour alone. Open uses the accent tint; Assigned, Cancelled and Locked are neutral and told apart by icon and edge style.

**Contrast.** Every text token reaches 4.5:1 on the grounds named in its usage note, in every theme. Control borders, icons and the focus ring reach 3:1.

**Type.** One sans stack and one mono stack. The sans stack asks the device for its own system font first (`-apple-system, BlinkMacSystemFont`), so Apple devices render their native font; every other device gets Geist, hosted on Google Fonts, with Geist Mono for codes. Never bundle or serve Apple's San Francisco files. The two faces have similar metrics, so the scale below holds for both. Figures are tabular everywhere (`font-variant-numeric: tabular-nums`) so times and counts align. Use the styles: `display` (40) once per screen at most, `title` (28) for screens, `heading` (20) for cards, `body` (16) as default, `body-small` (14) for metadata, `caption` (12) for badges, `code` (32 mono, 48 in the CheckInCode component) for the 6-digit code. Never go below 12px; never use a weight above 600.

**Spacing.** A 4px base: `space-1` 4, `space-2` 8, `space-3` 12, `space-4` 16, `space-5` 24, `space-6` 32, `space-7` 48, `space-8` 64. Cards pad with `space-4`; gaps between cards are `space-4`; screen sections are `space-5` to `space-6` apart. Prefer more space to more borders.

**Radius and shadow.** `radius-sm` 4 for badges and checkboxes, `radius-md` 8 for buttons and fields, `radius-lg` 12 for cards and banners, `radius-full` only for progress bars. Cards rest on a `line` hairline and `shadow-sm`; `shadow-md` is for sheets, menus and the undo toast. No other shadows, no gradients, no glass, no coloured side borders on cards.

**Layout.** Mobile-first: ISAs use phones. One job per screen. The primary action is one tap away and sits at the bottom within thumb reach, full width. One column under 640px; at most two columns above. Content max width 640px for ISA flows; admin tables can run wider. Touch targets are at least `size-touch` (44px); see Layout on every screen. Screens open with a large title (`display` or `title`), use a bottom tab bar on mobile and sheets for secondary tasks. Generous whitespace is the design.

**Focus.** The focus ring is solid `focus-ring`, 2px wide after a 2px gap in the page colour, at least 3:1 on every surface. Never remove it.

## University themes

The product brand is neutral: warm greys, near-black ink and the pine accent. Each university gets its own theme, which changes only the brand-carrying tokens: `accent`, `accent-hover`, `on-accent`, `accent-soft`, `accent-text` (also the link colour), `ink` and `focus-ring` (the SDSU themes set both to Charcoal #2D2828 in light). Status colours, spacing, type, radii, shadows and layout never change per university. The one exception inside status: `danger` may shift hue so it never reads as the university's brand red.

The consumer selects a theme by setting `data-theme` on the root element: `light` (product default), `dark`, `sdsu-light` or `sdsu-dark`. Components and tokens follow with no other change.

SDSU, the first university theme, uses SDSU's published colours (brand.sdsu.edu): Dark Red #A6192E as `accent` and `accent-text` in `sdsu-light` (SDSU web guidance reserves it for links) and Charcoal #2D2828 as `ink`. Bright Red #D41736 and the teals are not used: one red, #A6192E, serves both fills and links, and Teal #00A39D is 3.1:1 on white, too low for text. `sdsu-dark` uses a lighter red tint of Dark Red, because the exact red does not reach 3:1 on dark surfaces. In both SDSU themes `danger` shifts toward orange so No-show never looks like the brand red; `warning` shifts in lightness so the two stay apart for colour-blind users. The word and icon remain.

The SDSU logo is not included. University marks need the university's permission. Until it is approved, set the university name in plain type.

## States

- Hover: primary darkens to `accent-hover`; secondary fills `surface-sunken`. Pointer only; touch has no hover.
- Pressed: same as hover. No scale or bounce.
- Focus: the ring above.
- Disabled: `surface-sunken` fill, `ink-muted` text, `not-allowed` cursor, and a sentence nearby that says why.
- Error: `danger` text with an alert icon and a full sentence, a 2px `danger` field border.
- Loading: keep the layout, show the label "Saving" or "Loading", no spinner larger than 16px.
- Empty: one sentence on what happens next and, if possible, one action.
- Destructive actions confirm once, in one step, then show an undo for 10 seconds. Never a second "Are you sure".

## Motion

Minimal. Colour changes take 120ms ease. Sheets and bars fade or move a short distance with a plain ease; no springs. The CheckInCode bar moves linearly, one second per step. Nothing slides, bounces or pulses. Under `prefers-reduced-motion`, all transitions are off.

## Accessibility

Target WCAG 2.1 AA. Text 4.5:1, large text and controls 3:1, tap targets at least `size-touch` (44px), visible focus, full keyboard operation, one `h1` per screen. Every input has a visible `label`. Status is never colour alone. Errors and warnings use full sentences and are announced (`role="alert"` for new errors; banners are labelled regions). The countdown is a `progressbar` with `aria-valuetext` and a text line. The 6-digit code is an `img` role with an `aria-label` that spaces the digits so screen readers read them one by one. Respect `prefers-reduced-motion`. Text must reflow at 200% zoom.

## Iconography

No brand icons exist. As a substitute, use Lucide (https://lucide.dev, ISC licence), pinned to `lucide-static@0.469.0`: outline icons, 24px grid, 2px stroke, round caps and joins, `currentColor`. Draw them at 16px next to text and 20px in banners. The components inline the few they need (circle, user, check, x, ban, lock, triangle-alert). Pair every icon with a word; icons never stand alone except in the top bar. Do not use emoji or filled icons. Replace Lucide when the brand commissions its own set. SF Symbols are licensed only for apps on Apple platforms, so they never appear on the web; a future native iOS app may use them there only.

## Layout on every screen

The web app must work on every screen with no text overflow, no clipping and no horizontal scroll: flip phones (240 by 320), small and large phones, foldables (folded and unfolded, book-style and tri-fold), tablets in both orientations, laptops, monitors of 2560px and wider, 4K, and TVs. Design mobile-first and add room as it appears.

**Breakpoints** (`bp-xs` 240, `bp-sm` 360, `bp-md` 600, `bp-lg` 900, `bp-xl` 1200, `bp-2xl` 1600, `bp-tv` 1920). Content widths: `content-reading` (68ch) for running text and `content-app` (1440px) for the app container. Media queries cannot read custom properties, so `bundle.css` repeats these numbers.

**Components adapt to their container, not the viewport.** Wrap a screen in `.sc-page` (a named container `sc` with `content-app` max width, centred, and safe-area padding). Cards, banners, the code and the NavBar change with `@container sc (max-width: 359px)` and `(min-width: 640px)`. Use `.sc-grid` for lists: `repeat(auto-fit, minmax(min(100%, 16rem), 1fr))` reflows from one column to many with no breakpoints.

**Fluid type with `clamp()`.** Classes `.sc-display` 28 to 40px, `.sc-title` 22 to 28px, `.sc-heading` 18 to 20px. `body` stays 16px, `body-small` 14px, `caption` 12px. Body is never below 14px and caption never below 12px. All sizes scale with the user's text settings and with `--sc-scale` on TV.

**Layout per device class**
- **Flip phone (320px and below):** one column; no glass blur (solid `surface-raised`); `size-touch` becomes 48px; full-width buttons; compact NavBar; nothing depends on hover.
- **Phone:** one column, one job per screen, bottom tab bar (`GlassSurface as="nav"` with `.sc-tabbar`, which respects the home indicator).
- **Foldable:** use `@media (horizontal-viewport-segments: 2)` to put list and detail on separate panes, and 3 segments for tri-folds, with `.sc-shell` sized by `env(viewport-segment-width N 0)` and a column gap equal to the hinge. Never place content across the hinge. `vertical-viewport-segments: 2` stacks panes for a horizontal fold. Unfolded is just a tablet.
- **Tablet:** two panes in landscape (list and detail), one column in portrait.
- **Laptop and desktop (900px and up):** sidebar plus content; three panes from 1200px.
- **Large monitor (1600px and up):** content stays centred at `content-app`; lines never stretch past `content-reading`.
- **TV (10-foot):** set `data-device="tv"` on the root, or it applies on 1920px+ screens without hover. Type and targets scale by `scale-tv` (1.5), `size-touch-tv` (56px) is the minimum target, overscan-safe margins are 5%, every control shows a 4px focus ring, focus order follows reading order so arrow keys and a D-pad work, and nothing needs hover or a pointer.

**Text rules.** Set `overflow-wrap: anywhere` on user data (names, rooms, course codes); components already do. Put `min-width: 0` on flex and grid children. Never give a text container a fixed height. Truncate only with `.sc-truncate`, and always give the full text three ways: visually hidden text (`.sc-visually-hidden`) with the clipped copy `aria-hidden`, a focusable toggle (`aria-expanded`) that reveals the full text on tap, Enter or select so touch and TV users can read it, and optionally a `title`, which alone is never enough. Numbers use tabular figures. The 6-digit check-in code scales with its container (`100cqi / 5.4`, up to 48px) and never wraps.

**Safe areas and zoom.** Set `viewport-fit=cover` in the viewport meta so `env(safe-area-inset-*)` is available; the NavBar, `.sc-page` and `.sc-tabbar` use it for notches and home indicators. The layout supports 200% browser zoom and user font-size settings without overflow (WCAG 1.4.4) and reflows at 320 CSS px (WCAG 1.4.10).

**Installable.** The web app is installable on iPhone and Android: serve a web app manifest (`display: standalone`, `theme_color` and `background_color` from `surface`), `apple-mobile-web-app-capable`, and `apple-touch-icon`. No brand icons exist yet, so the 192px, 512px and maskable icons are still to be designed.

## Glass

Glass is the system's material for layered surfaces: a translucent fill, a backdrop blur (`blur-md`, with `saturate-glass`), a one-pixel specular edge (`glass-border` plus the inner highlight in `glass-shadow`) and a soft shadow. It gives depth and keeps content in view behind it. Build it with `GlassSurface`, never by hand. It is called Glass, nothing else.

**Use glass for:** the top bar (`NavBar`), the bottom tab bar, sheets and modals, the floating action area, and cards over a tinted backdrop or imagery (`SlotCard` with `variant="glass"`).

**Keep solid (`surface-raised`) for:** body text areas, long forms, data tables and the check-in code. Legibility comes first.

**Text rule.** Text sits only on `glass-fill-strong` (strength `strong`), never on `glass-fill` (`regular`), which is for containers with no text of their own. `strong` is 92% opaque. Contrast was computed with the fill composited over white, black, `accent`, `accent-soft` and the success, danger and warning colours of each theme (blur only averages the backdrop, so these extremes bound it). Worst case for `ink`, `ink-muted` and `accent-text` on `strong` is at least 5.5:1 in every theme. `ink` on `regular` is at least 5.54:1 in every theme.

**Fallbacks.** Glass turns into an opaque `surface-raised` with no blur in three cases: `@supports not (backdrop-filter: blur(1px))`, `prefers-reduced-transparency: reduce` and `prefers-contrast: more` (which also uses a `line-strong` border). Do not animate the blur; motion stays minimal and off under `prefers-reduced-motion`.

**Backdrops.** Show glass over the system's own colours: `surface-sunken` with flat `accent-soft`, `line` and `accent` shapes. No gradients, no rainbow or purple-blue washes.

## Third-party IP

- Fonts: ask the device for its system font through the stack (`-apple-system, BlinkMacSystemFont`). Never bundle, host or serve San Francisco files. Geist is the hosted fallback.
- Icons: no SF Symbols on the web. Lucide only. A native iOS app may use SF Symbols there only.
- Apple's logo and marks are never used, and we never copy Apple screenshots, UI assets or icons. We follow general platform principles (clarity, deference to content, depth) in our own design.
- Apple word marks appear only in referential phrases such as "works with Apple Calendar", less prominent than our name.
- If we ship Wallet passes, the "Add to Apple Wallet" badge is used only as Apple's badge guidelines allow.
- Do not use Apple's names for our own parts. Our material is Glass.

## Components

`GlassSurface`, `NavBar`, `Button`, `TextField`, `StatusBadge`, `SlotCard`, `WarningBanner` and `CheckInCode` are in `components/bundle.js` as `window.Scheduler` (React 18, `components/bundle.css`). Each has a README with props and rules. This is a standard starter set because no brand components exist; build screens from these and the tokens before inventing new parts.
