# Checks the mockup in docs/mockup. Needs Python Playwright. Run it from the repository's main folder.
import pathlib
URL = pathlib.Path('docs/mockup/index.html').resolve().as_uri()
import sys,json
from playwright.sync_api import sync_playwright
JS=r'''async(role)=>{const dead=[],errs=[],stuck=[];let n=0;const seen=new Set(),D=document.querySelector('#device');
const S0=structuredClone(db);const base=()=>{db=structuredClone(S0);Object.assign(st,{role,nav:{},f:{},g:{},done:{},last:null,over:null,skip:{},sheet:null,toast:'',auth:'',show:'normal',err:'',bad:'',wait:null,guide:null,cdTo:0,list:false,dm:null});};
const snap=()=>D.innerHTML.replace(/data-a="\d+"/g,'').replace(/data-(l|r|live|file|form)="\d*"/g,'')+'|'+st.toast+'|'+st.auth+'|'+JSON.stringify(st.nav[role])+'|'+document.body.className+'|'+JSON.stringify(db).length;
const lab=b=>(b.getAttribute('aria-label')||b.textContent).trim().slice(0,60);
const btns=()=>[...D.querySelectorAll('button[data-a]:not([disabled])')].filter(b=>!b.closest('[hidden]'));
const press=(open,where,depth)=>{open();const l=btns();if(!l.length&&!D.querySelector('input'))stuck.push(where);
 for(let k=0;k<l.length;k++){open();const m=btns(),b=m[k];if(!b)continue;const L=lab(b);const inside=b.closest('.sheet,.wkq,.auth');const key=(b.closest('.dock,.rail,.top')?'nav':b.closest('.tri')?where.split('|')[0]:depth?where.replace(/#\d+$/,''):where)+'|'+L;if(seen.has(key))continue;seen.add(key);
  if(depth&&!inside)continue; const cur=b.getAttribute('aria-pressed')==='true'||b.getAttribute('aria-checked')==='true'&&b.getAttribute('role')==='radio'||b.getAttribute('aria-selected')==='true'||b.getAttribute('aria-current');const a=snap();n++;
  try{acts[+b.dataset.a]();}catch(e){errs.push([where,L,String(e).slice(0,140)]);continue}
  const z=snap();if(z===a&&!cur&&!window.__side)dead.push([where,L]);window.__side=0;if(/undefined|NaN|\[object/.test(D.textContent))errs.push([where,L,'undefined text']);
  if(!depth&&(st.sheet||st.over)&&!st.err){const nav=JSON.stringify(st.nav[role]),sh=st.sheet&&{...st.sheet},ov=st.over,fk=JSON.stringify(st.f);press(()=>{base();st.nav[role]=JSON.parse(nav);st.f=JSON.parse(fk);st.sheet=sh&&{...sh};st.over=ov;draw();},where+'>'+(sh?sh.title:ov),1);}
 }};
file=()=>{window.__side=1};copy=()=>{window.__side=1;return 'Copied.'};window.open=()=>{window.__side=1};HTMLAnchorElement.prototype.click=function(){window.__side=1};navigator.clipboard&&(navigator.clipboard.writeText=async()=>{window.__side=1});camOn=()=>{window.__side=1};HTMLInputElement.prototype.click=function(){window.__side=1};
base();draw();if(role==='auth'){}
const pages=Object.keys(tree.pages).filter(p=>!/^c\d+$/.test(p)||['c0','c14'].includes(p));
const list=[['home',0,null]];for(const p of pages)tree.pages[p].tabs.forEach((_,t)=>{base();go(p,t);draw();list.push([p,t,null]);listOf(p,t).slice(0,role==='coord'?14:99).forEach(i=>list.push([p,t,i.key]))});
for(const [p,t,k] of list)press(()=>{base();go(p,t,k);draw();},`${p}.${t}|${k||''}`,0);
return {role,n,dead,errs,stuck}}'''
AUTH=r'''()=>{return 0}'''
with sync_playwright() as p:
    b=p.chromium.launch(); g=b.new_page(viewport={'width':1500,'height':1150}); g.set_default_timeout(0); g.goto(URL); g.wait_for_timeout(900); g.get_by_role('button',name='Phone',exact=True).first.click()
    r=g.evaluate(JS,sys.argv[1]); print(r['role'],'pressed',r['n'],'dead',len(r['dead']),'errors',len(r['errs']),'stuck',r['stuck'][:5])
    for x in r['dead'][:70]: print('  DEAD',x)
    for x in r['errs'][:30]: print('  ERR',x)
    b.close()
