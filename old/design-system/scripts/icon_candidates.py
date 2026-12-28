# Builds the Icon candidates group. Run from design-system/: python3 -I scripts/icon_candidates.py (needs playwright + chromium)
import math, asyncio, base64
D='project/assets/Icon candidates'
PINE='#1f6b58'; DEEP='#17584a'; W='#ffffff'; SOFT='#e1efe9'
def wrap(body, rx=112, extra=''):
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">%s<rect width="512" height="512" rx="%d" fill="%s"/>%s</svg>\n'%(extra,rx,PINE,body)
# 1 Keystone: a slot with a round bite, and the token that fits it
keystone=wrap('<path transform="translate(-8 0)" fill="%s" d="M199 116H269A40 40 0 0 1 309 156V192A64 64 0 0 0 309 320V356A40 40 0 0 1 269 396H199A40 40 0 0 1 159 356V156A40 40 0 0 1 199 116Z"/><circle cx="301" cy="256" r="44" fill="%s"/>'%(W,SOFT))
# 2 Quarters: two interlocking quarter-discs, a slot and a slice of time that nest into each other
slice_=wrap('<path fill="%s" d="M130 130H300A170 170 0 0 1 130 300Z"/><path fill="%s" stroke="%s" stroke-width="16" stroke-linejoin="round" d="M382 382H212A170 170 0 0 1 382 212Z"/>'%(W,SOFT,PINE))
# 3 Portal: a horseshoe arch around a claimed seat
portal=wrap('<path fill="%s" d="M156 408V212A100 100 0 0 1 356 212V408Z"/><path fill="%s" d="M204 408V230A52 52 0 0 1 308 230V408Z"/><circle cx="256" cy="340" r="30" fill="%s"/>'%(W,PINE,SOFT))
# 4 Stub: a torn ticket stub, upper part and the claimed lower part, notched at the tear
stub=wrap('<defs><mask id="m"><rect width="512" height="512" fill="#fff"/><circle cx="136" cy="278" r="34" fill="#000"/><circle cx="376" cy="278" r="34" fill="#000"/></mask></defs><g mask="url(#m)"><rect x="136" y="108" width="240" height="162" rx="36" fill="%s"/><rect x="136" y="286" width="240" height="118" rx="36" fill="%s"/></g>'%(W,SOFT))
items=[('keystone',keystone),('quarters',slice_),('portal',portal),('stub',stub)]
for n,s in items: open('%s/%s.svg'%(D,n),'w').write(s)
cur=open('project/assets/App icons/app-icon.svg').read()
from playwright.async_api import async_playwright
def uri(s): return 'data:image/svg+xml;base64,'+base64.b64encode(s.encode()).decode()
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for n,s in items:
            pg=await b.new_page(viewport={'width':512,'height':512})
            await pg.set_content('<body style="margin:0;background:transparent">'+s+'</body>')
            await pg.screenshot(path='%s/%s-512.png'%(D,n),omit_background=True)
        allx=[('Current (menu-like)',cur)]+[(n.capitalize(),s) for n,s in items]
        def panel(bg,fg,label):
            cols=''.join('<figure><img src="%s" width="512" height="512"><figcaption>%s</figcaption><div class="s"><img src="%s" width="32" height="32"><span>32px</span><img src="%s" width="16" height="16"><span>16px</span></div></figure>'%(uri(s),n,uri(s),uri(s)) for n,s in allx)
            return '<section style="background:%s;color:%s;padding:32px"><h2>%s</h2><div class="r">%s</div></section>'%(bg,fg,label,cols)
        html='<style>body{margin:0;font-family:system-ui,sans-serif}h2{margin:0 0 16px;font-size:28px}.r{display:flex;gap:32px}figure{margin:0;width:512px}figcaption{font-size:24px;margin:8px 0 16px}.s{display:flex;align-items:center;gap:12px;font-size:18px}</style>'+panel('#faf9f7','#1a1917','Light background')+panel('#141311','#f2efea','Dark background')
        pg=await b.new_page(viewport={'width':2800,'height':1000})
        await pg.set_content(html)
        await pg.screenshot(path=D+'/comparison.png',full_page=True)
        await b.close()
asyncio.run(main())
