# Checks the mockup in docs/mockup. Needs Python Playwright. Run it from the repository's main folder.
import pathlib
URL = pathlib.Path('docs/mockup/index.html').resolve().as_uri()
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); g=b.new_page(viewport={'width':1500,'height':1150}); g.goto(URL); g.wait_for_timeout(800); g.get_by_role('button',name='Phone',exact=True).first.click()
    print(g.evaluate(r'''()=>{const D=document.querySelector('#device'),out=[];let n=0;camOn=()=>{st.toast='cam'};HTMLInputElement.prototype.click=()=>{};const S0=structuredClone(db);const J={phone:'+1 619 555 0142',ok:1,name:'Alex Rivera',major:'Computer Science',level:0,grad:'May 2028',photo:1,cl:1,jb:1,loc:1};
    const need={J1:{},J2:{phone:J.phone},J3:{phone:J.phone,ok:1}};
    for(const id of Object.keys(AUTH)){const set=()=>{db=structuredClone(S0);Object.assign(st,{role:id==='S20'?'owner':'isa',nav:{},f:{},g:{},done:{},over:null,sheet:null,toast:'',err:'',bad:'',show:'normal',wait:null,dm:null});if(/^J/.test(id)){newStudent();db.join=need[id]||{...J};}st.auth=id;if(id==='L02')openDemo(0,'L01');draw()};
     set();if(st.auth!==id){out.push([id,'lands on '+st.auth]);continue}if(/undefined/.test(D.textContent))out.push([id,'undefined']);const B=()=>[...D.querySelectorAll('button[data-a]:not([disabled])')];const c=B().length;if(!c)out.push([id,'no buttons']);
     for(let k=0;k<c;k++){set();const b=B()[k];if(!b)continue;const L=(b.getAttribute('aria-label')||b.textContent).slice(0,50),a=D.innerHTML.replace(/data-a="\d+"/g,'')+st.auth+st.toast;n++;try{acts[+b.dataset.a]()}catch(e){out.push([id,L,String(e).slice(0,120)]);continue}if(D.innerHTML.replace(/data-a="\d+"/g,'')+st.auth+st.toast===a&&b.getAttribute('aria-pressed')!=='true')out.push([id,L,'DEAD'])}}
    return [n,Object.keys(AUTH).length,out]}'''))
    b.close()
