# App icons

Install icons for the web app: a pine tile (`accent`, #1F6B58) with three left-aligned slot pills in white; the solid middle pill is the claimed slot. The mark is original, built from the system's own shapes. It contains no letters and no third-party marks. It is the product mark only; a university theme does not change it.

## Files
- `app-icon.svg`: master, 512 viewBox, rounded square (radius 112). Own colours, so use it through `<img>`, not inline.
- `app-icon-maskable.svg`: the same mark on a full-bleed square for maskable use. The glyph sits inside the central 80% safe zone (every glyph point is within 177 of the 512 canvas centre, inside the 204 safe radius).
- `favicon.svg`: simplified, two thicker pills, so it reads at 16px.
- `icon-192.png`, `icon-512.png`: rounded, transparent corners. Manifest `purpose: "any"`.
- `icon-maskable-512.png`: full-bleed, no transparency. Manifest `purpose: "maskable"`.
- `apple-touch-icon-180.png`: full-bleed, no transparency (iOS rounds it itself).
- `favicon-32.png`: 32px favicon.

## Where each file goes
- Web manifest `icons`: `icon-192.png` (192x192, any), `icon-512.png` (512x512, any), `icon-maskable-512.png` (512x512, maskable).
- `<link rel="apple-touch-icon" href="apple-touch-icon-180.png">`.
- `<link rel="icon" href="favicon.svg" type="image/svg+xml">` and `<link rel="icon" href="favicon-32.png" sizes="32x32" type="image/png">`.
- Manifest `theme_color` and `background_color`: `surface`.

## Notes
- Pine with white reads on light and dark home screens; do not add an outline or a theme variant.
- Keep clear space of at least 10% of the tile around any use of the mark.
- Do not add Apple, SDSU or other third-party marks, or recolour the tile per university.
- Regenerate with `design-system/scripts/icons.py` if the geometry changes.
