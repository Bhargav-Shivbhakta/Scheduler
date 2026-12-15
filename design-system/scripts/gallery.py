# Builds components/ViewportGallery/preview.html. Run from design-system/: python3 -I scripts/gallery.py
import os
FONT='<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600&family=Geist+Mono:wght@500&display=swap">'
IC={'circle':['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z'],'alert':['m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3','M12 9v4','M12 17h.01']}
ic=lambda n:'<svg class="sc-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">'+''.join('<path d="%s"/>'%d for d in IC[n])+'</svg>'
n=[0]
def card(name,when,room,left):
    n[0]+=1; i='vgc%d'%n[0]
    return ('<article class="sc-card" aria-labelledby="%s"><div class="sc-card__head"><h3 class="sc-card__title" id="%s">%s</h3><span class="sc-badge sc-badge--open">%sOpen</span></div><p class="sc-card__meta">%s</p><p class="sc-card__meta">%s &middot; <strong>%s</strong></p><button type="button" class="sc-btn sc-btn--primary sc-btn--block">Claim slot</button></article>'%(i,i,name,ic('circle'),when,room,left))
def content():
    return ('<header class="sc-glass sc-glass--strong sc-navbar"><h1 class="sc-navbar__title">Open exams this week</h1><button type="button" class="sc-navbar__action">Filter</button></header>'
     '<div class="sc-grid" style="padding-block:16px">'
     +card('Midterm 2, MATH-150-LONGSECTION','Tue, Dec 16, 9:00 to 11:00 AM','Peterson Gymnasium Annex, Room 100B','3 slots left')
     +card('Final, CS 160','Thu, Dec 18, 1:00 to 3:00 PM','GMCS 333','1 slot left')+'</div>'
     '<section class="sc-banner" aria-label="Weekly hours warning"><div class="sc-banner__head">'+ic('alert')+'<p class="sc-banner__text">This may put you over 20 hours this week (14 grading + 8 proctoring = 22).</p></div><label class="sc-check"><input type="checkbox"><span>I understand and still want to claim this slot.</span></label><button type="button" class="sc-btn sc-btn--primary sc-btn--block" disabled>Claim anyway</button></section>'
     '<div style="height:16px"></div><section class="sc-code" aria-label="Check-in code for Maya Chen"><p class="sc-code__label">Check-in code for Maya Chen</p><p class="sc-code__digits" role="img" aria-label="4 8 2 9 1 3">482 913</p><div class="sc-code__track" role="progressbar" aria-label="Time left" aria-valuemin="0" aria-valuemax="60" aria-valuenow="38" aria-valuetext="38 seconds left"><div class="sc-code__bar" style="width:63.3%"></div></div><p class="sc-code__time">This code expires in 38 seconds.</p></section>')
frames=[(240,1,1100,'240 flip phone'),(360,1,1000,'360 phone'),(768,.5,900,'768 tablet, shown at 50%'),(1280,.3,800,'1280 laptop, shown at 30%'),(1920,.2,700,'1920 TV and 4K, shown at 20%')]
cells=''
for W,s,H,cap in frames:
    n[0]=n[0]
    cells+='<div class="vg-cell"><div class="vg-scroll" tabindex="0" role="region" aria-label="Frame, scrolls sideways if narrower than the frame"><div class="vg-frame" style="width:%dpx;height:%dpx"><div class="vg-inner sc-page" style="width:%dpx;padding-inline:%dpx;transform:scale(%s)">%s</div></div></div><span class="vg-cap">%s (scrolls sideways if the card is narrower)</span></div>'%(W*s,H*s,W,12 if W<400 else 24,s,content(),cap)
html='<!-- @dsCard group="Layout" height=640 subtitle="Same components at 240, 360, 768, 1280 and 1920 px containers" -->\n<!doctype html>\n<html lang="en">\n<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ViewportGallery preview</title>'+FONT+'</head>\n<body>\n<div class="vg">'+cells+'</div>\n</body>\n</html>\n'
os.makedirs('project/components/ViewportGallery',exist_ok=True)
open('project/components/ViewportGallery/preview.html','w').write(html)
