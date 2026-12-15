# Builds the App icons asset group. Run from design-system/: python3 -I scripts/icons.py (needs playwright + chromium)
import asyncio, os
D='project/assets/App icons'
PINE='#1f6b58'; W='#ffffff'
def svg(bg_rx, bars=True, thick=56, gap=40):
    # 512 canvas; glyph is three left-aligned slot pills, the middle one solid (the claimed slot); centred in the 80% safe zone
    ys=[132,132+thick+gap,132+2*(thick+gap)]
    ws=[200,252,160]
    op=['0.6','1','0.6']
    r=''.join('<rect x="130" y="%d" width="%d" height="%d" rx="%d" fill="%s" fill-opacity="%s"/>'%(y,w,thick,thick//2,W,o) for y,w,o in zip(ys,ws,op))
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><rect width="512" height="512" rx="%d" fill="%s"/>%s</svg>\n'%(bg_rx,PINE,r)
open(D+'/app-icon.svg','w').write(svg(112))
open(D+'/app-icon-maskable.svg','w').write(svg(0))
# favicon: fewer, thicker pills so it reads at 16px
fav='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512"><rect width="512" height="512" rx="96" fill="%s"/><rect x="100" y="112" width="240" height="96" rx="48" fill="#fff" fill-opacity="0.6"/><rect x="100" y="304" width="312" height="96" rx="48" fill="#fff"/></svg>\n'%PINE
open(D+'/favicon.svg','w').write(fav)
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        async def shot(src,size,out,transparent):
            pg=await b.new_page(viewport={'width':size,'height':size})
            s=open(D+'/'+src).read()
            await pg.set_content('<html><body style="margin:0;background:transparent">'+s.replace('width="512" height="512"','width="%d" height="%d"'%(size,size),1)+'</body></html>')
            await pg.screenshot(path=D+'/'+out,omit_background=transparent)
        await shot('app-icon.svg',192,'icon-192.png',True)
        await shot('app-icon.svg',512,'icon-512.png',True)
        await shot('app-icon-maskable.svg',512,'icon-maskable-512.png',False)
        await shot('app-icon-maskable.svg',180,'apple-touch-icon-180.png',False)
        await shot('favicon.svg',32,'favicon-32.png',True)
        await b.close()
asyncio.run(main())
