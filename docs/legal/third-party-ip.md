# Third-party intellectual property — Apple look and ecosystem

Checked 2026-12-15. Not legal advice; a lawyer reviews before launch (see `HANDOFF.md`).

Goal (CEO, decision P-24): the app should feel like an Apple product and fit the Apple
ecosystem, without breaking Apple's licences or trademark rules.

## Rules

| Area | What Apple allows | What we do |
| --- | --- | --- |
| San Francisco font (SF Pro, SF Mono) | The downloadable font is licensed for UI mock-ups and apps on Apple platforms only, not as a webfont or for other work | Never bundle or serve SF files. Use the system font stack `-apple-system, BlinkMacSystemFont, "Geist", system-ui, sans-serif`: Apple devices render their own SF, others get Geist (SIL OFL) |
| SF Symbols | Licensed only for apps running on Apple platforms; some symbols only for the Apple feature they depict | Web app uses Lucide (ISC). A future native iOS app may use SF Symbols inside that app only |
| Apple logo, icons, graphic symbols | Not allowed on third-party sites, products or marketing without written permission | Never used |
| Apple word marks (iPhone, Apple Calendar, Apple Wallet…) | Referential use only ("works with", "for", "compatible with"), less prominent than our name, never part of our product name | Only in phrases like "Add exams to Apple Calendar"; trademark attribution line in the footer and legal page |
| Look and feel | General design principles (clarity, depth, translucency) are not owned; copying Apple's screens, assets or names is not allowed | Our own glass material called "Glass" (not Apple's names), our own components; follow HIG-style principles such as 44 px touch targets |
| Add to Apple Wallet badge | Use the official badge per Apple's badge guidelines | Only if we ship Wallet passes (option below) |

## Apple-ecosystem features (options for the CEO)

| Feature | Works from a web app? | Needs |
| --- | --- | --- |
| Exams in Apple Calendar | Yes: the `.ics` feed (already planned) | Nothing extra |
| Push notifications on iPhone | Yes, when the web app is added to the Home Screen | Already planned (PWA) |
| Apple Wallet pass per claimed slot (time, room, updates when the exam changes) | Yes: passes can be distributed by web or email, no app needed | Apple Developer Program membership, a Pass Type ID certificate, a pass-signing and update service |
| Native iOS app (real system glass, SF Symbols, widgets, Live Activity countdown on exam day) | No, native only | A later phase; changes decision T-08 |

Sources: Apple's San Francisco font licence (developer.apple.com/fonts), Apple Developer Forums
threads on SF Pro and SF Symbols licensing, Apple's Guidelines for Using Apple Trademarks and
Copyrights (apple.com/legal/intellectual-property/guidelinesfor3rdparties.html), Get started with
Apple Wallet (developer.apple.com/wallet/get-started).
