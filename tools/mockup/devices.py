# Checks the mockup in docs/mockup. Needs Python Playwright. Run it from the repository's main folder.
import pathlib
URL = pathlib.Path('docs/mockup/index.html').resolve().as_uri()
from playwright.sync_api import sync_playwright
JS=r'''()=>{const bad=[];const D=document.querySelector('#device');const VIEWS=[["isa","go('exams',0);st.f.xv=0"],["isa","go('exams',0)"],["isa","go('shifts',0)"],["isa","go('cal',0)"],["isa","go('cal',0);st.f.sfq='cs 160'"],["isa","goWeek();st.f.wl=mainLines()[0].key"],["isa","goItem('cal','Free time','Time I keep free')"],["isa","goItem('hours','Timesheet','January 2027')"],["isa","goItem('grading','To do','CS 160, course contacts')"],["isa","db.askw=0;go('home')"],["ta","go('home')"],["ta","goWeek()"],["grader","go('grading',0)"],["coord","follow('c:cls')"],["coord","goItem('setup','Classes','Class schedule')"],["A","J1"],["A","J3"],["A","J8"],["A","J4"],["A","J5"],["A","J6"],["A","S01"]];
 let n=0;for(const [t,d] of Object.entries(DEVICES))for(const p of (d.postures||['flat']))for(const land of (d.fixed?[false]:[false,true])){dev.type=t;dev.posture=p;dev.size=0;dev.land=land;dev.angle=p==='half'?90:180;
  for(const [r,c] of VIEWS){db=freshDb();Object.assign(st,{nav:{},f:{},g:{},sheet:null,over:null,err:'',toast:''});if(r==='A'){st.role='isa';if(c!=='S01'){newStudent();db.join={phone:'x',ok:1,name:'Alex Rivera',major:'Computer Science',level:0,grad:'May 2028',photo:1,cl:1,jb:1,loc:1}}st.auth=c;}else{st.role=r;st.auth='';tree=PEOPLE[r].f();draw();eval(c);}
   try{draw()}catch(e){bad.push([t,p,land,c,String(e).slice(0,100)]);continue}n++;
   D.querySelectorAll('.screen').forEach(s=>{const R=s.getBoundingClientRect();s.querySelectorAll('button,h1,h2,h3,input,select,.xcd,.fg-g,.wl>div,.cw').forEach(e=>{const q=e.getBoundingClientRect();if(!q.width||e.closest('.sr,[aria-hidden=true],.scroll,.subj,.strip,.chips,.dm-g'))return;if(p!=='half'&&(q.right>R.right+3||q.left<R.left-3))bad.push([t,p,land,c,(e.className||e.tagName)+' '+(e.textContent||'').slice(0,24)])})})}}
 const g={};bad.forEach(b=>{const k=b.slice(3).join('|');(g[k]=g[k]||[]).push(b.slice(0,3).join('/'))});return [n,Object.entries(g).slice(0,30)]}'''
with sync_playwright() as p:
    b=p.chromium.launch(); g=b.new_page(viewport={'width':1600,'height':1200}); g.goto(URL); g.wait_for_timeout(800)
    n,l=g.evaluate(JS); print(n); [print(x[0],len(x[1]),x[1][:4]) for x in l]; b.close()
