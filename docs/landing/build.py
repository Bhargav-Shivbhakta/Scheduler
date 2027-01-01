"""Builds the public landing page from the mockup, so both always look the same.
Run: python3 docs/landing/build.py [mockup folder]. Public page: no sign-in, no register, no buttons."""
import functools
import http.server
import pathlib
import sys
import threading
from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent
MOCK = pathlib.Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else HERE.parent / "mockup"

TAKE = r"""() => {
  const app = document.querySelector('#device .app') || document.querySelector('.app');
  const land = app.querySelector('.land');
  const rows = [0, 1, 2].map(k => { st.f.lr = k; const d = document.createElement('div'); d.innerHTML = landRest('one'); const two = d.querySelector('.ld-two'), h = two.querySelector('h3');
    const p = document.createElement('p'); p.className = 'ld-who'; p.textContent = LROLE[k][0]; h.before(p); return two.outerHTML; }).join('');
  st.f.lr = 0;
  land.innerHTML = landBar() + landTop() + landRest();
  land.querySelectorAll('button, .ld-b').forEach(b => b.remove());
  land.querySelector('.ld-roles').innerHTML = '<h2>What you can do</h2>' + rows;
  land.querySelector('.ld-end').outerHTML = '<footer class="ld-foot">' + LOGO + '<p>Quarters is being built now. The names, classes and hours shown here are examples.</p></footer>';
  land.removeAttribute('style'); land.removeAttribute('data-sc');
  const all = [land, ...land.querySelectorAll('*')], hit = s => { try { return all.some(e => e.matches(s.replace(/::?(before|after|-webkit-scrollbar)/g, ''))); } catch { return false; } };
  const frames = {}, pick = l => [...l].map(r => {
    if (r instanceof CSSKeyframesRule) { frames[r.name] = r.cssText; return ''; }
    if (r instanceof CSSStyleRule) return hit(r.selectorText) ? r.cssText : '';
    if (r.cssRules && !(r instanceof CSSFontFaceRule)) { const inner = pick(r.cssRules); return inner ? r.cssText.slice(0, r.cssText.indexOf('{') + 1) + inner + '}' : ''; }
    return '';
  }).filter(Boolean).join('\n');
  const css = [...document.styleSheets].map(s => pick(s.cssRules)).join('\n'), root = [...document.styleSheets].flatMap(s => [...s.cssRules]).filter(r => r.selectorText === ':root').map(r => r.cssText).join('\n');
  return { html: land.outerHTML, css: root + css + Object.entries(frames).filter(([n]) => css.includes(n)).map(x => x[1]).join('\n') };
}"""

EXTRA = """
*,*::before,*::after{box-sizing:border-box}html{-webkit-text-size-adjust:100%}body{margin:0;background:#fff;color:#19283e;font:16px/1.5 system-ui,-apple-system,'Segoe UI',Roboto,sans-serif}
h1,h2,h3,p,ul,ol{margin:0;padding:0}.app{display:block}.land{overflow:visible;--from:0ms;--fr:0ms}.ld-bar{position:static}
.ld-roles .ld-two{margin-top:0}.ld-roles .ld-two+.ld-two{margin-top:48px}.ld-who{color:#2763df;font-weight:600;margin:0 0 4px}
.js .ld-two:not(.in) *{animation-play-state:paused!important}
.ld-foot{display:flex;align-items:center;gap:14px;margin-top:56px;padding:26px 20px;border-top:1px solid #e6eaf0;color:#566479;font-size:15px}.ld-foot svg{flex:none}
@container (min-width:640px){.ld-foot{padding-inline:40px}}
@container (min-width:900px){.ld-foot{padding-inline:max(64px,calc(50cqw - 600px))}.ld-roles .ld-two:nth-of-type(even)>div:first-of-type{order:2}}
@media(prefers-reduced-motion:reduce){*{animation:none!important}.ld-n span{opacity:0}}
"""

HEAD = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Quarters: every exam covered, every hour counted</title>
<meta name="description" content="Quarters brings professors, TAs, ISAs and coordinators onto one schedule, from the first quiz to the last hour.">
<meta name="theme-color" content="#e8f1ff">
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 512 512'%3E%3Crect width='512' height='512' rx='112' fill='%232763df'/%3E%3Cpath fill='%23fff' d='M130 130H300A170 170 0 0 1 130 300Z'/%3E%3Cpath fill='%23cfe0ff' d='M382 382H212A170 170 0 0 1 382 212Z'/%3E%3C/svg%3E">
"""

MOVE = """<script>
if ('IntersectionObserver' in window) { document.documentElement.classList.add('js'); const o = new IntersectionObserver(l => l.forEach(x => { if (x.isIntersecting) { x.target.classList.add('in'); o.unobserve(x.target); } }), { threshold: 0.2 }); document.querySelectorAll('.ld-two').forEach(x => o.observe(x)); }
</script>"""

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(MOCK)))
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as p:
    page = p.chromium.launch().new_page(viewport={"width": 1600, "height": 1150})
    page.goto(f"http://127.0.0.1:{server.server_port}/index.html")
    page.wait_for_timeout(800)
    got = page.evaluate(TAKE)
out = HEAD + "<style>\n" + got["css"] + EXTRA + "</style>\n</head>\n<body>\n<main class=\"app\">" + got["html"] + "</main>\n" + MOVE + "\n</body>\n</html>\n"
(HERE / "index.html").write_text(out)
print(len(out), "characters")
