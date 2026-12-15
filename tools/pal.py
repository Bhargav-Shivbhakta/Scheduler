import json,sys
P={
'light':dict(surface='#faf9f7',raised='#ffffff',sunken='#f1efeb',line='#e4e1db',lines='#857f76',ink='#1a1917',muted='#5c5851',
 accent='#1f6b58',accenth='#17584a',onacc='#ffffff',accsoft='#e1efe9',acctext='#1a5e4d',focus='#1a1917',
 succ='#0b5c93',succsoft='#e2eef8',dang='#a63d00',dangsoft='#fbe8dc',ondang='#ffffff',warn='#6e5000',warnsoft='#fbefcb'),
'dark':dict(surface='#141311',raised='#1d1b19',sunken='#0e0d0c',line='#2f2c29',lines='#7d776e',ink='#f2efea',muted='#a9a49b',
 accent='#5cc0a3',accenth='#78d0b6',onacc='#0a1d17',accsoft='#16302a',acctext='#74cdb2',focus='#f2efea',
 succ='#6cb4ea',succsoft='#112a3d',dang='#ff9460',dangsoft='#3b1f11',ondang='#2a0f00',warn='#e9bb52',warnsoft='#33270b')}

P['sdsu-light']=dict(P['light'],ink='#2d2828',focus='#2d2828',accent='#a6192e',accenth='#861424',onacc='#ffffff',accsoft='#fbe8eb',acctext='#a6192e',dang='#a85200',warn='#554000',dangsoft='#fdecd9')
P['sdsu-dark']=dict(P['dark'],accent='#ff6f86',accenth='#ff8ea0',dang='#f77f3a',warn='#f5d878',onacc='#2a0509',accsoft='#3a1219',acctext='#ff9cac')
def lum(h):
    h=h.lstrip('#');c=[int(h[i:i+2],16)/255 for i in(0,2,4)]
    c=[x/12.92 if x<=.03928 else((x+.055)/1.055)**2.4 for x in c];return .2126*c[0]+.7152*c[1]+.0722*c[2]
def cr(a,b):
    x,y=sorted([lum(a),lum(b)],reverse=True);return (x+.05)/(y+.05)
checks=[]
for t,p in P.items():
    g=['surface','raised','sunken']
    for f in g:
        checks+= [(t,'ink/'+f,p['ink'],p[f],4.5),(t,'muted/'+f,p['muted'],p[f],4.5),(t,'acctext/'+f,p['acctext'],p[f],4.5),
          (t,'succ/'+f,p['succ'],p[f],4.5),(t,'dang/'+f,p['dang'],p[f],4.5),(t,'warn/'+f,p['warn'],p[f],4.5),
          (t,'lines/'+f,p['lines'],p[f],3),(t,'focus/'+f,p['focus'],p[f],3),(t,'accent(non-text)/'+f,p['accent'],p[f],3)]
    checks+=[(t,'onacc/accent',p['onacc'],p['accent'],4.5),(t,'onacc/accenth',p['onacc'],p['accenth'],4.5),
     (t,'acctext/accsoft',p['acctext'],p['accsoft'],4.5),(t,'ink/accsoft',p['ink'],p['accsoft'],4.5),
     (t,'succ/succsoft',p['succ'],p['succsoft'],4.5),(t,'dang/dangsoft',p['dang'],p['dangsoft'],4.5),
     (t,'warn/warnsoft',p['warn'],p['warnsoft'],4.5),(t,'ink/warnsoft',p['ink'],p['warnsoft'],4.5),
     (t,'ondang/dang',p['ondang'],p['dang'],4.5),(t,'focus/accsoft',p['focus'],p['accsoft'],3),
     (t,'focus/dangsoft',p['focus'],p['dangsoft'],3),(t,'focus/warnsoft',p['focus'],p['warnsoft'],3),
     (t,'accent/sunken track',p['accent'],p['sunken'],3),(t,'muted/accsoft',p['muted'],p['accsoft'],4.5),
     (t,'lines/accsoft',p['lines'],p['accsoft'],3)]
    if 0: print(t,'succ vs dang',round(cr(p['succ'],p['dang']),2),'(hue: blue vs vermillion)')
bad=0;mn={}
for t,n,a,b,m in checks:
    r=cr(a,b)
    if r<m: bad+=1;print('FAIL',t,n,round(r,2),m)
    mn[t]=min(mn.get(t,99),r)
print('checks',len(checks),'fails',bad,'min',mn)
json.dump(P,open('/home/claude/scheduler/tools/pal.json','w'))

import math
def lab(h):
    h=h.lstrip('#');c=[int(h[i:i+2],16)/255 for i in(0,2,4)]
    c=[x/12.92 if x<=.04045 else((x+.055)/1.055)**2.4 for x in c]
    X=(c[0]*.4124+c[1]*.3576+c[2]*.1805)/.95047;Y=c[0]*.2126+c[1]*.7152+c[2]*.0722;Z=(c[0]*.0193+c[1]*.1192+c[2]*.9505)/1.08883
    f=lambda t:t**(1/3) if t>.008856 else 7.787*t+16/116
    return (116*f(Y)-16,500*(f(X)-f(Y)),200*(f(Y)-f(Z)))
def de(a,b): return math.dist(lab(a),lab(b))
def hue(h):
    import colorsys
    h=h.lstrip('#');r,g,b=[int(h[i:i+2],16)/255 for i in(0,2,4)];return round(colorsys.rgb_to_hls(r,g,b)[0]*360)
for t,p in P.items():
    print(t,'accent',p['accent'],'hue',hue(p['accent']),'| danger',p['dang'],'hue',hue(p['dang']),'| dE76',round(de(p['accent'],p['dang'])),'| contrast accent/danger',round(cr(p['accent'],p['dang']),2),'| dE soft tints',round(de(p['accsoft'],p['dangsoft'])),'| success/danger dE',round(de(p['succ'],p['dang'])))
