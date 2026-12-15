# Icon candidates

Four alternative install-icon marks for the CEO to choose from. The shipped icon in "App icons" is unchanged; it reads as a generic menu glyph, which is why these exist. Every candidate is original geometry (circles, arcs, rounded rectangles) in the product palette: pine #1F6B58 tile, white and accent-soft (#E1EFE9) shapes. No letters, no third-party marks. Each glyph sits inside the central 80% safe zone, so a maskable version is the same SVG with the tile radius set to 0.

- `keystone.svg`, `keystone-512.png`: **Keystone.** A slot with a round bite and the token that fits it: a seat claimed. Reads as a bar and a dot at 16px.
- `quarters.svg`, `quarters-512.png`: **Quarters.** Two quarter-discs facing each other across a gap, one white and one soft: a slot and a slice of time that nest. The most abstract and the most ownable.
- `portal.svg`, `portal-512.png`: **Portal.** A horseshoe arch around a small dot: an opening with a claimed seat in it. Risk: it can read as the letter n.
- `stub.svg`, `stub-512.png`: **Stub.** A torn ticket stub, notched at the tear, with the lower part claimed. Risk: ticket shapes are common in event apps.
- `comparison.png`: all four and the current icon at 512, 32 and 16px on light and dark backgrounds.

## Notes
- SVGs use their own colours; show them through `<img>`.
- At 16px, Keystone and Stub hold up best; Quarters reads as a diagonal pair; Portal reads as an arch.
- None of these has had a trademark or design-search clearance. Before shipping one, run a search in the app-store, trademark and design-patent databases.
- Regenerate with `design-system/scripts/icon_candidates.py`.
