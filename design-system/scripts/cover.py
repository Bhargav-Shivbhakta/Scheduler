import sys
sys.path.insert(0,'/home/claude/scheduler/tools')
FONT='<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&display=swap">'
t=[]
# right grid: pitch 24, tile 16 tall; (x,y,w)
rows={24:[(368,16),(416,16),(440,40),(464,16)],48:[(392,16),(416,40),(464,16)],72:[(368,40),(440,16),(464,16)],96:[(368,16),(392,16),(416,16),(464,16)],120:[(392,40),(440,40)],144:[(368,16),(416,16),(464,16)]}
for y,l in rows.items():
    for x,w in l: t.append('<rect class="pt" x="%d" y="%d" width="%d" height="16"/>'%(x,y,w))
cut=[(32,184,40),(80,184,16),(32,208,16),(56,208,64),(32,232,24)]
for x,y,w in cut: t.append('<rect class="cut" x="%d" y="%d" width="%d" height="16"/>'%(x,y,w))
ink=[(224,224,16),(248,224,40),(224,200,40)]
for x,y,w in ink: t.append('<rect class="gnd" x="%d" y="%d" width="%d" height="16"/>'%(x,y,w))
svg='\n'.join(t)
html='''<!-- @dsCard height=288 -->
<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Scheduler</title>
%s
<style>
  html, body { margin:0; height:100%%; }
  body { background:var(--surface); color:var(--ink); font-family:var(--font-sans); overflow:hidden; }
  .cover { position:relative; height:288px; overflow:hidden; }
  .art { position:absolute; top:0; left:480px; width:480px; height:288px; overflow:hidden; }
  .art svg { display:block; width:480px; height:288px; }
  .brand { fill:var(--accent); }
  .tint { fill:var(--accent-soft); }
  .deep { fill:var(--ink); }
  .signal { fill:var(--success); }
  .blk { rx:var(--radius-lg); }
  .pt { fill:var(--accent); rx:var(--radius-sm); }
  .cut { fill:var(--accent-soft); rx:var(--radius-sm); }
  .gnd { fill:var(--surface); rx:var(--radius-sm); }
  .words { position:absolute; left:var(--space-6); right:var(--space-6); bottom:var(--space-6); max-width:440px; }
  .name { margin:0; font-size:80px; line-height:.95; font-weight:600; letter-spacing:-.03em; color:var(--ink); }
  .tag { margin:var(--space-2) 0 0 4px; font-size:14px; line-height:20px; color:var(--ink-muted); }
</style>
</head>
<body>
<div class="cover">
<div class="art" aria-hidden="true">
<svg viewBox="0 0 480 288" width="480" height="288">
<!--
  blocks      accent 176x280 slab bled off the top · ink 144x168 · accent-soft 144x96 bled off the top · success 128x96 bled off the right — about 32%% of the 960x288 cover
  arrangement one tall accent slab with satellites, bottoms on one line space-4 above the edge, space-4 gutters, a free tile field top right
  pattern     slot tiles, from "geometric, modular, dense UI": a 16px tile at a space-6 pitch, some two-wide like a booked time range, thinning toward the ground; cut into the slab and ink block in the tint and ground
  scales      sides in space-2 multiples; gutters space-4; pitch space-6; corners radius-lg, tiles radius-sm
-->
<rect class="brand blk" x="16" y="-16" width="176" height="280" rx="12"/>
<rect class="deep blk" x="208" y="96" width="144" height="168" rx="12"/>
<rect class="tint blk" x="208" y="-16" width="144" height="96" rx="12"/>
<rect class="signal blk" x="368" y="168" width="128" height="96" rx="12"/>
%s
</svg>
</div>
<div class="words">
<h1 class="name">Scheduler</h1>
<p class="tag">Claim a slot in one tap.</p>
</div>
</div>
</body>
</html>
'''%(FONT,svg)
import os
os.makedirs('/home/claude/scheduler/project/components/Cover',exist_ok=True)
open('/home/claude/scheduler/project/components/Cover/preview.html','w').write(html)
