// Every device at once, all of them live. They share the same data and the same screen, so what you do on one shows on all.
const gal = { on: false, set: 'phones', own: {}, act: '', cards: new Map() };
const GSET = { phones: ['Phones', ['phone', 'flip', 'fold', 'duo', 'tri']], big: ['Tablets and laptops', ['twin', 'tablet', 'flap', 'laptop', 'desk']], all: ['All', Object.keys(DEVICES)] };
const holds = t => DEVICES[t].postures ? [...DEVICES[t].postures].reverse() : ['flat'];
const holdName = (t, p) => !DEVICES[t].postures ? '' : t === 'twin' && p === 'closed' ? 'One screen' : t === 'duo' && p === 'tent' ? 'Stand' : POSTURE[p];
// How a device is held until someone turns it: closed ones upright, half-open ones with the hinge level
function setFor(t, p) {
  const o = gal.own[t + p] || {}, big = ['phone', 'laptop', 'tablet'].includes(t); Object.assign(dev, { type: t, posture: p, size: o.size ?? (big ? 1 : 0), angle: o.angle ?? (p === 'half' ? 100 : 180) });
  dev.land = o.land ?? (p === 'half' ? flatLand() === '1' : p === 'closed' ? false : !!LAND0[t]);
}
// Moving a screen to another place would lose where it was scrolled to, so that is carried along
function moveKids(from, to) {
  const s = [...from.querySelectorAll('*')].filter(e => e.scrollTop || e.scrollLeft).map(e => [e, e.scrollTop, e.scrollLeft]); to.replaceChildren(...from.childNodes); s.forEach(([e, y, x]) => { e.scrollTop = y; e.scrollLeft = x; });
}
// Only the device in use has the plain field names, so the app always finds the right field
const TIED = ['id', 'for', 'aria-labelledby', 'aria-describedby', 'aria-controls'];
function naming(c, mine0) { TIED.forEach(a => c.dev.querySelectorAll(`[${a}]`).forEach(e => { const v0 = e.getAttribute(a).replace(/~.*$/, ''); e.setAttribute(a, mine0 ? v0 : `${v0}~${c.key}`); })); }
function useCard(c) {
  if (gal.act !== c.key) { const was = gal.cards.get(gal.act); if (was) { naming(was, false); was.el.classList.remove('on'); } gal.act = c.key; naming(c, true); c.el.classList.add('on'); }
  setFor(c.t, c.p); G0 = c.g; acts = c.acts; lives = c.lives;
}
function headOf(c) {
  const D = DEVICES[c.t], g = c.g, p = c.p, key = c.key, nm = `${D.l}${holdName(c.t, p) ? ', ' + holdName(c.t, p).toLowerCase() : ''}`, szs = D.sizes.length > 1 && !(D.cover && !D.cover2 && ['closed', 'tent'].includes(p)), turn = !D.fixed && p !== 'tent' && Math.abs(g.w - g.h) > 1;
  const seg = (what, list, on, label) => `<div class="seg-c" role="group" aria-label="${label}, ${nm}">${list.map(([v0, l]) => `<button type="button" id="g-${key}-${what}-${v0}" data-g="${key}|${what}|${v0}" aria-pressed="${String(v0) === String(on)}">${l}</button>`).join('')}</div>`;
  c.el.setAttribute('aria-label', nm);
  return `<header><h3>${nm}</h3><p>${Math.round(g.w)} × ${Math.round(g.h)}</p><button type="button" class="gsolo" id="g-${key}-solo" data-gopen="${key}" aria-label="Show only ${nm}">Show bigger</button></header><div class="gset">${szs ? seg('size', D.sizes.map((s, i) => [i, s[0]]), dev.size, 'Size') : ''}${turn ? seg('land', p === 'half' ? [[flatLand(), 'Like a laptop'], [flatLand() === '1' ? '0' : '1', 'Like a book']] : [['0', 'Portrait'], ['1', 'Landscape']], dev.land ? '1' : '0', 'Turn') : ''}</div>`;
}
function drawCard(c) {
  const root = document.getElementById('device'), on = c.key === gal.act, a = document.activeElement, had = on && c.dev.contains(a) ? a : null, sel = had && had.matches('input,textarea') ? had.selectionStart : null; let now = null;
  setFor(c.t, c.p); moveKids(c.dev, root); if (had) { had.focus({ preventScroll: true }); try { had.setSelectionRange(sel, sel); } catch { } }
  draw0(); c.g = G0; c.acts = acts; c.lives = lives; if (on && root.contains(document.activeElement)) now = document.activeElement;
  const g = G0, k = g.k = dev.zoom === 'fit' ? (gal.set === 'phones' ? .62 : .42) : +dev.zoom, extra = g.half ? 1 + .12 * (180 - dev.angle) / 90 : 1, w = g.w + (g.segs.length > 1 && g.split === 'x' ? g.gap : 0) + 24, h = g.h + (g.split === 'y' ? g.gap : 0) + (dev.type === 'laptop' ? 58 : dev.type === 'desk' ? 86 : 24) + (dev.posture === 'tent' ? 30 : 0), wx = w * (dev.type === 'laptop' ? 1.12 : 1);
  c.box.style.cssText = `width:${wx * extra * k}px;height:${h * k}px;perspective:${g.half ? Math.max(w, h) * k * 2.4 + 'px' : 'none'}`; c.dev.className = root.className; c.dev.style.cssText = `gap:${root.style.gap || 0};zoom:${g.half ? k * 2 : k};${g.half ? 'transform:translate(-50%,-50%) scale3d(.5,.5,.5)' : ''}`;
  moveKids(root, c.dev); c.head.innerHTML = headOf(c); if (!on) naming(c, false); c.el.classList.toggle('on', on);
  if (now) { const s0 = now.matches('input,textarea') ? now.selectionStart : null; now.focus({ preventScroll: true }); try { if (s0 != null) now.setSelectionRange(s0, s0); } catch { } }
}
function barOf() {
  const p = PEOPLE[st.role], pages = [...new Map([...p.nav, ...p.sub, ...p.more])].filter(([k]) => k !== 'hours' && k !== 'set'), now = here().page;
  return `<div class="seg-c" role="group" aria-label="Screen">${pages.map(([k, l]) => `<button type="button" id="g-page-${k}" data-gpage="${k}" aria-pressed="${k === now}">${l}</button>`).join('')}</div><div class="seg-c" role="group" aria-label="Devices">${Object.entries(GSET).map(([k, [l]]) => `<button type="button" id="g-set-${k}" data-gset="${k}" aria-pressed="${k === gal.set}">${l}</button>`).join('')}</div><p>Every device works. What you do on one shows on all.</p>`;
}
function drawAll() {
  const box = document.getElementById('all'), stage = document.getElementById('stage'), top = box.scrollTop, left = box.scrollLeft, fo = document.activeElement && box.contains(document.activeElement) && !document.activeElement.closest('.dev') ? document.activeElement.id : '';
  box.hidden = false; stage.hidden = false; document.getElementById('foot').hidden = false; document.body.classList.remove('charting'); document.body.classList.add('galling');
  const want = GSET[gal.set][1].flatMap(t => holds(t).map(p => [t, p]));
  if (box.dataset.set !== gal.set) {
    box.dataset.set = gal.set; gal.cards.clear(); box.innerHTML = '<div class="gbar"></div><div class="grow"></div>';
    want.forEach(([t, p]) => { const el = document.createElement('section'); el.className = 'gcard'; el.innerHTML = '<div class="ghead"></div><div class="gbox"><div class="dev"></div></div>'; box.lastChild.append(el); gal.cards.set(t + p, { key: t + p, t, p, el, head: el.firstChild, box: el.lastChild, dev: el.lastChild.firstChild }); });
  }
  if (!gal.cards.has(gal.act)) gal.act = want[0].join('');
  const l = [...gal.cards.values()], mine0 = gal.cards.get(gal.act), was = { spot: Ease.spot, lastOver: Ease.lastOver, opener: Ease.opener };
  gal.quiet = true; l.filter(c => c !== mine0).forEach(c => { drawCard(c); }); Object.assign(Ease, was); drawCard(mine0); gal.quiet = false;      // the one in use comes last, so it keeps the focus
  stage.hidden = true; box.querySelector('.gbar').innerHTML = barOf(); controls(); box.scrollTop = top; box.scrollLeft = left; if (fo) document.getElementById(fo)?.focus({ preventScroll: true });
}
const draw0 = draw;
draw = function () {
  if (gal.on && !charting) return drawAll();
  document.getElementById('all').hidden = true; document.body.classList.remove('galling'); draw0();
};
{
  const all = document.getElementById('all'), cardOf = e => { const el = e.target.closest && e.target.closest('.dev') && e.target.closest('.gcard'); return el && [...gal.cards.values()].find(c => c.el === el); };
  ['pointerdown', 'focusin', 'click'].forEach(n => document.addEventListener(n, e => { if (!gal.on) return; const c = cardOf(e); if (c) useCard(c); }, true));
  all.addEventListener('input', e => { const f = e.target.dataset.f; if (f) all.querySelectorAll(`[data-f="${f}"]`).forEach(x => { if (x !== e.target && x.type !== 'range') x.value = e.target.value; }); });
  all.addEventListener('click', e => {
    const b = e.target.closest('button'), d = b && b.dataset; if (!b || b.closest('.dev')) return;
    if (d.g) { const [key, what, val] = d.g.split('|'), o = gal.own[key] = gal.own[key] || {}; o[what] = what === 'land' ? val === '1' : +val; return draw(); }
    if (d.gset) { gal.set = d.gset; draw(); all.scrollTop = 0; return; }
    if (d.gpage) { st.auth = ''; go(d.gpage); return draw(); }
    if (d.gopen) { useCard(gal.cards.get(d.gopen)); gal.on = false; draw(); }
  });
}
// Opening the view starts from the device you were using, with its size and turn
function openAll(on) { gal.on = on; if (!on) return; const key = dev.type + dev.posture; gal.own[key] = { size: dev.size, land: dev.land, angle: dev.angle }; gal.act = key; if (!GSET[gal.set][1].includes(dev.type)) gal.set = GSET.phones[1].includes(dev.type) ? 'phones' : 'big'; }
