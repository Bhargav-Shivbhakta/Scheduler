import json
P=json.load(open('/home/claude/scheduler/tools/pal.json'))
L,D=P['light'],P['dark']
SL,SD=P['sdsu-light'],P['sdsu-dark']
def c(n,k,u): return {"name":n,"value":{"light":L[k],"dark":D[k],"sdsu-light":SL[k],"sdsu-dark":SD[k]},"usage":u}
G="on `surface`, `surface-raised` and `surface-sunken`"
colors=[
c("surface","surface","Page background in both themes. Grounds for every text token unless a note says otherwise."),
c("surface-raised","raised","Cards, slot cards, sheets and banners that sit on `surface`. Text on it: `ink`, `ink-muted`."),
c("surface-sunken","sunken","Text field fill, progress tracks, quiet grouped areas. Text on it: `ink`, `ink-muted`."),
c("line","line","Hairline dividers and card edges. Decorative only; never the sole boundary of a control (use `line-strong`)."),
c("line-strong","lines","Borders of text fields, checkboxes and secondary buttons, and meaningful icons. At least 3:1 "+G+" in both themes."),
c("ink","ink","Primary text and headings "+G+" and on `accent-soft`, `warning-soft`. Near-black, never pure black. In `sdsu-light` it is SDSU Charcoal #2D2828 exactly."),
c("ink-muted","muted","Secondary text, labels, captions "+G+" and on `accent-soft`. At least 4.5:1 in both themes."),
c("accent","accent","The one brand colour (pine). Fill for the primary button, countdown bar fill and selected states; text on it is `on-accent`. Not for body text; use `accent-text`. `sdsu-light`: SDSU Dark Red #A6192E exactly. `sdsu-dark`: a lighter red tint (#FF6F86) of that red, because the exact red fails 3:1 on dark surfaces."),
c("accent-hover","accenth","Primary button hover and pressed fill; text on it is `on-accent`."),
c("on-accent","onacc","Text and icons on `accent` and `accent-hover` fills. White in light, deep green-black in dark; never literal white."),
c("accent-soft","accsoft","Tint behind the Open badge and selected rows. Text on it: `accent-text`, `ink`, `ink-muted`."),
c("accent-text","acctext","Accent-coloured text and links "+G+" and on `accent-soft`. At least 4.5:1 in every theme. `sdsu-light`: #A6192E exactly, the colour SDSU web guidance reserves for links. `sdsu-dark`: the lighter tint #FF9CAC."),
c("focus-ring","focus","Keyboard focus ring: a solid 2px line after a 2px gap in the page colour. At least 3:1 on `surface`, `surface-raised`, `surface-sunken`, `accent-soft`, `warning-soft` and `danger-soft`."),
c("success","succ","Checked-in status: blue, taken from Okabe and Ito, so it stays apart from `danger` for red-green colour blindness. Text and icon "+G+" and on `success-soft`. Always paired with the word and a check icon."),
c("success-soft","succsoft","Tint behind the Checked in badge. Text on it: `success`."),
c("danger","dang","No-show and destructive status, error text, destructive button fill. Vermillion from Okabe and Ito, darkened. In the SDSU themes it shifts toward orange (#A85200 light, #F77F3A dark) so it never reads as the SDSU red: distance to the accent is CIE76 38 in `sdsu-light` and 44 in `sdsu-dark`, and the word and icon stay. Text "+G+" and on `danger-soft`. Lightness (CIELAB L) sits 17 below `warning` in `sdsu-light` and 21 below it in `sdsu-dark`, so the two stay apart for deutan and protan users. Always paired with a word and an icon."),
c("danger-soft","dangsoft","Tint behind the No-show badge and error messages. Text on it: `danger`."),
c("on-danger","ondang","Text and icons on a `danger` fill (destructive button)."),
c("warning","warn","Warning text and icon: the 20-hour banner. Dark amber in light, bright amber in dark (darker and lighter again in the SDSU themes, to keep its lightness apart from `danger`). Text "+G+" and on `warning-soft`. Always paired with a word and an icon."),
c("warning-soft","warnsoft","Background of the warning banner. Text on it: `warning`, `ink`."),
]

def g(n,l,d,u): return {"name":n,"value":{"light":l,"dark":d,"sdsu-light":l,"sdsu-dark":d},"usage":u}
colors+=[
g("glass-fill","rgba(255,255,255,0.70)","rgba(29,27,25,0.70)","Translucent material for glass containers with NO text of their own (floating action area, decorative panels, controls that carry their own opaque fill). Do not set text on it: only `ink` reaches 4.5:1 across every backdrop, `ink-muted` does not."),
g("glass-fill-strong","rgba(255,255,255,0.92)","rgba(29,27,25,0.92)","Translucent material for glass that carries text: top bar, bottom tab bar, sheets, glass SlotCard. `ink`, `ink-muted` and `accent-text` reach 4.5:1 on it composited over white, black and every brand and status colour, in all four themes. Text on glass always sits on this token."),
g("glass-border","rgba(255,255,255,0.75)","rgba(255,255,255,0.14)","One-pixel specular edge of a glass surface. Decorative only; never the sole boundary of a control."),
]
t={"name":"Scheduler","version":1,
"color":{"themes":[{"id":"light","name":"Light"},{"id":"dark","name":"Dark"},{"id":"sdsu-light","name":"SDSU Light"},{"id":"sdsu-dark","name":"SDSU Dark"}],"tokens":colors},
"type":{"fonts":[],
"families":{"sans":"-apple-system, BlinkMacSystemFont, \"Geist\", system-ui, sans-serif","mono":"ui-monospace, \"Geist Mono\", monospace"},
"groups":[{"name":"Text","family":"sans","styles":[
{"name":"display","fontSize":"40px","lineHeight":"44px","fontWeight":600,"letterSpacing":"-0.025em","usage":"One per screen at most: page hero and onboarding.","sample":"Your week, at a glance"},
{"name":"title","fontSize":"28px","lineHeight":"34px","fontWeight":600,"letterSpacing":"-0.02em","usage":"Screen titles.","sample":"Midterm 2, Room 214"},
{"name":"heading","fontSize":"20px","lineHeight":"28px","fontWeight":600,"letterSpacing":"-0.01em","usage":"Card and section headings.","sample":"Open slots"},
{"name":"body","fontSize":"16px","lineHeight":"24px","fontWeight":400,"usage":"Default text. 16px keeps iOS from zooming on focus.","sample":"You have 2 slots left to claim."},
{"name":"body-small","fontSize":"14px","lineHeight":"20px","fontWeight":400,"usage":"Metadata, helper text, table cells.","sample":"Tue, Dec 16, 9:00 to 11:00 AM"},
{"name":"caption","fontSize":"12px","lineHeight":"16px","fontWeight":500,"letterSpacing":"0.01em","usage":"Badges, timestamps, legal. Never for the only copy of an instruction.","sample":"Checked in"}]},
{"name":"Code","family":"mono","styles":[
{"name":"code","fontSize":"32px","lineHeight":"40px","fontWeight":500,"letterSpacing":"0.12em","usage":"The 6-digit check-in code. Tabular by design.","sample":"482 913"}]}]},
"spacing":{"tokens":[{"name":"space-%d"%i,"value":"%dpx"%v,"usage":u} for i,(v,u) in enumerate([
(4,"Icon-to-label gap, badge padding."),(8,"Tight stacks, gap between related controls."),(12,"Field padding, gap inside a card row."),(16,"Card padding on mobile, default gap between blocks."),(24,"Gap between cards and sections."),(32,"Screen margins on tablet and up, space around a primary action."),(48,"Between major regions."),(64,"Hero and empty-state breathing room.")],1)]},
"radius":{"tokens":[{"name":"radius-sm","value":"4px","usage":"Badges, checkboxes."},{"name":"radius-md","value":"8px","usage":"Buttons, text fields."},{"name":"radius-lg","value":"12px","usage":"Cards, banners, sheets."},{"name":"radius-full","value":"999px","usage":"Progress bars and pills only."}]},
"shadow":{"tokens":[
{"name":"shadow-sm","value":{"light":"0 1px 2px rgba(26,25,23,0.06)","dark":"0 1px 2px rgba(0,0,0,0.4)","sdsu-light":"0 1px 2px rgba(26,25,23,0.06)","sdsu-dark":"0 1px 2px rgba(0,0,0,0.4)"},"usage":"Resting cards. Pair with a `line` border."},
{"name":"shadow-md","value":{"light":"0 8px 24px rgba(26,25,23,0.10)","dark":"0 8px 24px rgba(0,0,0,0.5)","sdsu-light":"0 8px 24px rgba(26,25,23,0.10)","sdsu-dark":"0 8px 24px rgba(0,0,0,0.5)"},"usage":"Sheets, menus and the undo toast only."},
{"name":"glass-shadow","value":{"light":"0 8px 32px rgba(26,25,23,0.12), inset 0 1px 0 rgba(255,255,255,0.8), 0 0 0 1px rgba(26,25,23,0.05)","dark":"0 8px 32px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.12), 0 0 0 1px rgba(255,255,255,0.06)","sdsu-light":"0 8px 32px rgba(26,25,23,0.12), inset 0 1px 0 rgba(255,255,255,0.8), 0 0 0 1px rgba(26,25,23,0.05)","sdsu-dark":"0 8px 32px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.12), 0 0 0 1px rgba(255,255,255,0.06)"},"usage":"Glass surfaces: soft drop shadow, a 1px inner top highlight (the specular edge) and a faint outer hairline. Use with `glass-border`."}]},
"size":{"tokens":[{"name":"size-touch","value":"44px","usage":"Minimum touch target height and width (iOS 44pt). Buttons, text fields, the NavBar action and checkbox rows are at least this size."}]},
"blur":{"tokens":[{"name":"blur-sm","value":"8px","usage":"Backdrop blur for small glass: chips, small controls."},{"name":"blur-md","value":"20px","usage":"Default backdrop blur: top bar, tab bar, glass cards."},{"name":"blur-lg","value":"32px","usage":"Sheets and modals over busy content."}]},
"saturate":{"tokens":[{"name":"saturate-glass","value":"160%","usage":"Backdrop saturation behind glass, paired with `blur-md`."}]}}
json.dump(t,open('/home/claude/scheduler/project/tokens.json','w'),indent=1)
