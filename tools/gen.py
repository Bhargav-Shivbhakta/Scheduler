import os
FONT='<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@500&display=swap">'
IC={'check':['M20 6 9 17l-5-5'],'x':['M18 6 6 18','M6 6l12 12'],'lock':['M7 11V7a5 5 0 0 1 10 0v4','M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z'],
'alert':['m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3','M12 9v4','M12 17h.01'],'circle':['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z'],
'user':['M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2','M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z'],'ban':['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z','m4.9 4.9 14.2 14.2']}
def ic(n): return '<svg class="sc-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+''.join('<path d="%s"/>'%d for d in IC[n])+'</svg>'
def badge(k,label,i): return '<span class="sc-badge sc-badge--%s">%s%s</span>'%(k,ic(i),label)
def page(marker,title,body,js=None):
    if js: body='<div id="static">'+body+'</div><div id="root"></div>\n<script>\n(function(){try{var S=window.Scheduler,R=window.React,D=window.ReactDOM;if(!S||!R||!D||!D.createRoot)return;var h=R.createElement,e=document.getElementById("root"),n=function(){};\nvar stage=function(){return h("div",{className:"sc-stage"},h.apply(null,["div",{className:"sc-stack"}].concat([].slice.call(arguments))))};\nD.createRoot(e).render('+js+');document.getElementById("static").hidden=true;}catch(x){}})();\n</script>'
    return '%s\n<!doctype html>\n<html lang="en">\n<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>%s preview</title>%s</head>\n<body>\n%s\n</body>\n</html>\n'%(marker,title,FONT,body)
def w(path,s):
    os.makedirs(os.path.dirname(path),exist_ok=True);open(path,'w').write(s)
B=[('open','Open','circle'),('assigned','Assigned','user'),('checked-in','Checked in','check'),('no-show','No-show','x'),('cancelled','Cancelled','ban'),('locked','Locked','lock')]
btn=lambda v,t,x='': '<button type="button" class="sc-btn sc-btn--%s"%s>%s</button>'%(v,x,t)
w('Button/preview.html',page('<!-- @dsCard group="Actions" height=112 subtitle="Primary, secondary, destructive, disabled" -->','Button',
 '<div class="sc-stage">'+btn('primary','Claim slot')+btn('secondary','Cancel')+btn('destructive','Cancel my slot')+btn('primary','Claim slot',' disabled')+'</div>',js='''h("div",{className:"sc-stage"},h(S.Button,null,"Claim slot"),h(S.Button,{variant:"secondary"},"Cancel"),h(S.Button,{variant:"destructive"},"Cancel my slot"),h(S.Button,{disabled:true},"Claim slot"))'''))
w('TextField/preview.html',page('<!-- @dsCard group="Inputs" height=260 subtitle="Default, with help, with error" -->','TextField',
 '<div class="sc-stage"><div class="sc-stack">'
 '<div class="sc-field"><label class="sc-label" for="a">Email</label><input class="sc-input" id="a" type="email" placeholder="you@sdsu.edu"></div>'
 '<div class="sc-field"><label class="sc-label" for="b">Check-in code</label><input class="sc-input" id="b" inputmode="numeric" autocomplete="one-time-code" aria-describedby="bh"><p class="sc-help" id="bh">Enter the 6 digits shown on the student\'s screen.</p></div>'
 '<div class="sc-field"><label class="sc-label" for="c">Check-in code</label><input class="sc-input" id="c" value="48291" aria-invalid="true" aria-describedby="ce"><p class="sc-error" id="ce">'+ic('alert')+'<span>That code has 5 digits. Enter all 6.</span></p></div>'
 '</div></div>',js='''stage(h(S.TextField,{label:"Email",type:"email",placeholder:"you@sdsu.edu"}),h(S.TextField,{label:"Check-in code",inputMode:"numeric",autoComplete:"one-time-code",help:"Enter the 6 digits shown on the screen."}),h(S.TextField,{label:"Check-in code",defaultValue:"48291",error:"That code has 5 digits. Enter all 6."}))'''))
w('StatusBadge/preview.html',page('<!-- @dsCard group="Status" height=96 subtitle="Every status carries a word and an icon" -->','StatusBadge',
 '<div class="sc-stage">'+''.join(badge(*b) for b in B)+'</div>',js='''h("div",{className:"sc-stage"},["open","assigned","checked-in","no-show","cancelled","locked"].map(function(k){return h(S.StatusBadge,{key:k,status:k})}))'''))
cnt=[0]
def card(n,wh,r,left,extra='',st=''):
  cnt[0]+=1; nid='slotcard-%d'%cnt[0]
  return ('<article class="sc-card" aria-labelledby="%s"><div class="sc-card__head"><h3 class="sc-card__title" id="%s">%s</h3>%s</div><p class="sc-card__meta">%s</p><p class="sc-card__meta">%s &middot; <strong>%s</strong></p>%s</article>'%(
 nid,nid,n,st,wh,r,left,extra))
claim=lambda n:'<button type="button" class="sc-btn sc-btn--primary sc-btn--block" aria-label="Claim a slot for %s">Claim slot</button>'%n
w('SlotCard/preview.html',page('<!-- @dsCard group="Scheduling" height=420 subtitle="Open, last slot, full" -->','SlotCard',
 '<div class="sc-stage"><div class="sc-stack">'
 +card('Midterm 2, CS 160','Tue, Dec 16, 9:00 to 11:00 AM','Storm Hall 214','3 slots left',claim('Midterm 2, CS 160'),badge('open','Open','circle'))
 +card('Final, MATH 150','Thu, Dec 18, 1:00 to 3:00 PM','Hepner 100','1 slot left',claim('Final, MATH 150'),badge('open','Open','circle'))
 +card('Quiz 5, CS 108','Fri, Dec 19, 10:00 to 10:50 AM','GMCS 333','No slots left','',badge('locked','Locked','lock'))
 +'</div></div>',js='''stage(h(S.SlotCard,{name:"Midterm 2, CS 160",when:"Tue, Dec 16, 9:00 to 11:00 AM",room:"Storm Hall 214",slotsLeft:3,status:"open",onClaim:n}),h(S.SlotCard,{name:"Final, MATH 150",when:"Thu, Dec 18, 1:00 to 3:00 PM",room:"Hepner 100",slotsLeft:1,status:"open",onClaim:n}),h(S.SlotCard,{name:"Quiz 5, CS 108",when:"Fri, Dec 19, 10:00 to 10:50 AM",room:"GMCS 333",slotsLeft:0,status:"locked"}))'''))
w('WarningBanner/preview.html',page('<!-- @dsCard group="Scheduling" height=520 subtitle="The 20-hour warning, unchecked and confirmed" -->','WarningBanner',
 '<div class="sc-stage"><div class="sc-stack"><section class="sc-banner" aria-labelledby="wt"><div class="sc-banner__head">'+ic('alert')+'<p class="sc-banner__text" id="wt">This may put you over 20 hours this week (14 grading + 8 proctoring = 22).</p></div>'
 '<label class="sc-check"><input type="checkbox"><span>I understand and still want to claim this slot.</span></label>'
 '<button type="button" class="sc-btn sc-btn--primary sc-btn--block" disabled>Claim anyway</button></section>'
 '<section class="sc-banner" aria-labelledby="wt2"><div class="sc-banner__head">'+ic('alert')+'<p class="sc-banner__text" id="wt2">This may put you over 20 hours this week (14 grading + 8 proctoring = 22).</p></div><label class="sc-check"><input type="checkbox" checked><span>I understand and still want to claim this slot.</span></label><button type="button" class="sc-btn sc-btn--primary sc-btn--block">Claim anyway</button></section></div></div>',js='''stage(h(S.WarningBanner,{checked:false,onChange:n},"This may put you over 20 hours this week (14 grading + 8 proctoring = 22)."),h(S.WarningBanner,{checked:true,onChange:n,onConfirm:n},"This may put you over 20 hours this week (14 grading + 8 proctoring = 22)."))'''))
w('CheckInCode/preview.html',page('<!-- @dsCard group="Scheduling" height=560 subtitle="38 of 60 seconds left" -->','CheckInCode',
 '<div class="sc-stage"><div class="sc-stack"><section class="sc-code" aria-label="Check-in code for Maya Chen"><p class="sc-code__label">Check-in code for Maya Chen</p>'
 '<p class="sc-code__digits" role="img" aria-label="4 8 2 9 1 3">482 913</p>'
 '<div class="sc-code__track" role="progressbar" aria-label="Time left" aria-valuemin="0" aria-valuemax="60" aria-valuenow="38" aria-valuetext="38 seconds left"><div class="sc-code__bar" style="width:63.3%"></div></div>'
 '<p class="sc-code__time">This code expires in 38 seconds.</p></section>'
 '<section class="sc-code" aria-label="Check-in code for Maya Chen"><p class="sc-code__label">Check-in code for Maya Chen</p><p class="sc-code__digits" role="img" aria-label="4 8 2 9 1 3">482 913</p><div class="sc-code__track" role="progressbar" aria-label="Time left" aria-valuemin="0" aria-valuemax="60" aria-valuenow="0" aria-valuetext="Expired"><div class="sc-code__bar" style="width:0%"></div></div><p class="sc-code__time">This code has expired. Get a new one.</p></section></div></div>',js='''stage(h(S.CheckInCode,{isaName:"Maya Chen",code:"482913",secondsLeft:38}),h(S.CheckInCode,{isaName:"Maya Chen",code:"482913",secondsLeft:0}))'''))

# ---- glass additions ----
def gcard(i,glass):
    cls='sc-card sc-glass sc-glass--strong' if glass else 'sc-card'
    return ('<article class="%s" aria-labelledby="gc%d"><div class="sc-card__head"><h3 class="sc-card__title" id="gc%d">Midterm 2, CS 160</h3>%s</div><p class="sc-card__meta">Tue, Dec 16, 9:00 to 11:00 AM</p><p class="sc-card__meta">Storm Hall 214 &middot; <strong>3 slots left</strong></p>%s</article>'%(cls,i,i,badge('open','Open','circle'),claim('Midterm 2, CS 160')))
bd=lambda inner:'<div class="sc-stage"><div class="sc-stack"><div class="sc-backdrop"><span class="sc-backdrop__blob"></span>'+inner+'</div></div></div>'
w('GlassSurface/preview.html',page('<!-- @dsCard group="Glass" height=360 subtitle="Regular and strong, over a tinted backdrop" -->','GlassSurface',
 bd('<div class="sc-glass" style="padding:16px;margin-bottom:16px"><button type="button" class="sc-btn sc-btn--primary sc-btn--block">Claim slot</button></div><div class="sc-glass sc-glass--strong" style="padding:16px"><p style="margin:0;font-size:16px">Regular glass holds only opaque controls. Strong glass carries text: <span style="color:var(--ink-muted)">secondary text stays at 4.5:1.</span></p></div>'),
 js='''h("div",{className:"sc-stage"},h("div",{className:"sc-stack"},h("div",{className:"sc-backdrop"},h("span",{className:"sc-backdrop__blob"}),h(S.GlassSurface,{style:{padding:16,marginBottom:16}},h(S.Button,{block:true},"Claim slot")),h(S.GlassSurface,{strength:"strong",style:{padding:16}},h("p",{style:{margin:0,fontSize:16}},"Regular glass holds only opaque controls. Strong glass carries text: ",h("span",{style:{color:"var(--ink-muted)"}},"secondary text stays at 4.5:1."))))))'''))
nav='<header class="sc-glass sc-glass--strong sc-navbar"><h1 class="sc-navbar__title">Open exams</h1><button type="button" class="sc-navbar__action">Filter</button></header>'
w('NavBar/preview.html',page('<!-- @dsCard group="Glass" height=300 subtitle="Title and one action over content" -->','NavBar',
 '<div class="sc-stage"><div class="sc-stack"><div class="sc-backdrop" style="padding:0">'+nav+'<div style="padding:24px"><p class="sc-help" style="color:var(--ink)">Content scrolls under the bar and shows through the glass.</p><div style="height:72px"></div></div></div></div></div>',
 js='''h("div",{className:"sc-stage"},h("div",{className:"sc-stack"},h("div",{className:"sc-backdrop",style:{padding:0}},h(S.NavBar,{title:"Open exams",actionLabel:"Filter",onAction:n}),h("div",{style:{padding:24}},h("p",{className:"sc-help",style:{color:"var(--ink)"}},"Content scrolls under the bar and shows through the glass."),h("div",{style:{height:72}})))))'''))
w('SlotCard/preview.html',page('<!-- @dsCard group="Scheduling" height=760 subtitle="Open, last slot, full, glass" -->','SlotCard',
 '<div class="sc-stage"><div class="sc-stack">'
 +card('Midterm 2, CS 160','Tue, Dec 16, 9:00 to 11:00 AM','Storm Hall 214','3 slots left',claim('Midterm 2, CS 160'),badge('open','Open','circle'))
 +card('Final, MATH 150','Thu, Dec 18, 1:00 to 3:00 PM','Hepner 100','1 slot left',claim('Final, MATH 150'),badge('open','Open','circle'))
 +card('Quiz 5, CS 108','Fri, Dec 19, 10:00 to 10:50 AM','GMCS 333','No slots left','',badge('locked','Locked','lock'))
 +'<div class="sc-backdrop"><span class="sc-backdrop__blob"></span>'+gcard(9,True)+'</div></div></div>',
 js='''stage(h(S.SlotCard,{name:"Midterm 2, CS 160",when:"Tue, Dec 16, 9:00 to 11:00 AM",room:"Storm Hall 214",slotsLeft:3,status:"open",onClaim:n}),h(S.SlotCard,{name:"Final, MATH 150",when:"Thu, Dec 18, 1:00 to 3:00 PM",room:"Hepner 100",slotsLeft:1,status:"open",onClaim:n}),h(S.SlotCard,{name:"Quiz 5, CS 108",when:"Fri, Dec 19, 10:00 to 10:50 AM",room:"GMCS 333",slotsLeft:0,status:"locked"}),h("div",{className:"sc-backdrop"},h("span",{className:"sc-backdrop__blob"}),h(S.SlotCard,{variant:"glass",name:"Midterm 2, CS 160",when:"Tue, Dec 16, 9:00 to 11:00 AM",room:"Storm Hall 214",slotsLeft:3,status:"open",onClaim:n})))'''))
