# GlassSurface

GlassSurface is the translucent, blurred material for layered surfaces: a fill, a backdrop blur, a specular edge and a soft shadow.

## Props
- `as`: the element to render (default `div`; use `header`, `nav`, `section`, `article`).
- `strength`: `regular` (default) uses `glass-fill`; `strong` uses `glass-fill-strong`.
- `children`, and any native attribute.

## When to use
- `strong` for anything that carries text: top bar, bottom tab bar, sheets, glass cards.
- `regular` only for containers with no text of their own, such as a floating action area holding opaque buttons.
- Over tinted or imagery backdrops. On a flat solid page there is nothing to blur; use a solid surface.

## Do / Don't
- Do put text only on `strong`. It holds 4.5:1 over white, black and every brand and status colour.
- Do rely on the built-in fallbacks: with no `backdrop-filter`, `prefers-reduced-transparency: reduce` or `prefers-contrast: more`, the surface turns solid `surface-raised`.
- Don't use glass for body text areas, long forms, data tables or the check-in code.
- Don't stack glass on glass.
- Don't animate the blur.
