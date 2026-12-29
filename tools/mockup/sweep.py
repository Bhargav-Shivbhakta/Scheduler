# Checks the mockup in docs/mockup. Needs Python Playwright. Run it from the repository's main folder.
import pathlib
URL = pathlib.Path('docs/mockup/index.html').resolve().as_uri()
import asyncio
from playwright.async_api import async_playwright
JS='''async()=>{const out=[];let n=0;const D=document.querySelector('#device');
for(const r of ['isa','ta','grader','prof','coord','admin','owner']){st.role=r;st.auth='';st.nav={};st.sheet=null;tree=PEOPLE[r].f();const pages=Object.keys(tree.pages).filter(p=>!/^c\\d+$/.test(p)||r==='prof'||['c0','c14','c5','c26','c48','c53','c30'].includes(p));
 for(const p of pages){const T=tree.pages[p].tabs.length;for(let t=0;t<T;t++){let L;try{go(p,t);draw();L=listOf(p,t).map(i=>i.key)}catch(e){out.push([r,p,t,String(e)]);continue}
  for(const k of [null,...L]){try{st.sheet=null;go(p,t,k);draw();n++;const s=D.textContent;if(/undefined|NaN|\\[object/.test(s))out.push([r,p,t,k,s.match(/.{25}(undefined|NaN|\\[object).{20}/)?.[0]]);
   for(const e of D.querySelectorAll('.tri,.segm,.dock,.brd-h'))if(e.scrollWidth>e.clientWidth+2)out.push([r,p,t,k,'wide '+e.className])}catch(e){out.push([r,p,t,k,String(e).slice(0,160)])}}}}
}return [n,out.length,out.slice(0,25)]}'''
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); pg=await b.new_page(viewport={'width':1600,'height':1150}); er=[]; pg.on('pageerror',lambda e:er.append(str(e)[:200])); await pg.goto(URL); await pg.wait_for_timeout(1000)
        for d in ('Laptop','Phone'):
            await pg.get_by_role('button',name=d,exact=True).first.click(); print(d,await pg.evaluate(JS))
        print(er); await b.close()
asyncio.run(main())
