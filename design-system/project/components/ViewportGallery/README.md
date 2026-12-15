# ViewportGallery

ViewportGallery is a preview card that shows the NavBar, SlotCard, WarningBanner and CheckInCode side by side in containers 240, 360, 768, 1280 and 1920px wide so any overflow is visible.

## What it shows
Each frame is a dashed box with overflow left visible, holding the same screen with long user data (a 30-character course code and a long room name). Wide frames are scaled down for display; their captions say by how much. Components respond to their container width, so each frame lays out as that screen would.

## When to use
Open it after changing any component's CSS. Anything that spills outside a dashed frame is a bug.

## Do / Don't
- Do add a new component to the gallery with long, realistic text.
- Don't rely on viewport media queries inside the gallery; the preview viewport is not the frame width.
