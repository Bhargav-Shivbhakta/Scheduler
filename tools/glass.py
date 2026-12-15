exec(open('pal.py').read().split("checks=[]")[0])
def comp(fg,a,bg):
    f=[int(fg[i:i+2],16) for i in(1,3,5)];b=[int(bg[i:i+2],16) for i in(1,3,5)]
    return '#%02x%02x%02x'%tuple(round(a*x+(1-a)*y) for x,y in zip(f,b))
import sys
A_STRONG=float(sys.argv[1]);A_REG=float(sys.argv[2])
res={}
for t,p in P.items():
    base=p['raised']
    bds={'white':'#ffffff','black':'#000000','accent':p['accent'],'accent-soft':p['accsoft'],'success':p['succ'],'danger':p['dang'],'warning':p['warn'],'surface':p['surface'],'sunken':p['sunken']}
    worst=99;wn=None;worstreg=99
    for n,b in bds.items():
        g=comp(base,A_STRONG,b)
        for k in('ink','muted','acctext'):
            r=cr(p[k],g)
            if r<worst: worst=r;wn=(n,k)
        r=cr(p['ink'],comp(base,A_REG,b)); worstreg=min(worstreg,r)
    # also button text on glass: on-accent on accent fill unaffected
    res[t]=(round(worst,2),wn,round(worstreg,2))
    print(t,'strong worst text',res[t])
