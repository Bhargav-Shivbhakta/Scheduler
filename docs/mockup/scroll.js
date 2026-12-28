// Hand-held devices have no scroll bars. You swipe, drag with the mouse, use the wheel, or tap a small arrow.
const chev = { down: 'M6 9l6 6 6-6', up: 'M6 15l6-6 6 6', right: 'M9 6l6 6-6 6', left: 'M15 6l-6 6 6 6' };
function arrows() {
  const root = document.getElementById('device');
  const add = (box, cls, d, label, place, state, go) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'go ' + cls; b.innerHTML = `<i>${svg(chev[d], 18)}</i>`; b.setAttribute('aria-label', label); b.tabIndex = -1;
    box.parentElement.append(b); place(b);
    const sync = () => { b.toggleAttribute('data-off', !state(b)); }; box.addEventListener('scroll', sync, { passive: true }); sync(); b.addEventListener('click', e => { e.stopPropagation(); go(b); });
  };
  const soft = matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth';
  if (root.classList.contains('hand')) root.querySelectorAll('.list,.detail,.home,.mev,.lp,.calv,.cg,.sheet,.auth,.deck-m,.deck-t').forEach(box => {
    if (box.scrollHeight - box.clientHeight < 12) return;
    const tone = box.closest('.deck') ? 'dk ' : box.matches('.list,.home,.mev') ? 'soft ' : '', wide = b => { b.style.left = box.offsetLeft + 'px'; b.style.width = box.clientWidth + 'px'; };
    add(box, tone + 'dn', 'down', 'More below', b => { wide(b); b.style.top = box.offsetTop + box.offsetHeight - 46 + 'px'; }, () => box.scrollTop + box.clientHeight < box.scrollHeight - 10, () => box.scrollBy({ top: box.clientHeight * .75, behavior: soft }));
    add(box, tone + 'up', 'up', 'More above', b => { wide(b); b.style.top = box.offsetTop + 'px'; }, () => box.scrollTop > (box.matches('.sheet') ? 64 : 10), () => box.scrollBy({ top: -box.clientHeight * .75, behavior: soft }));
  });
  root.querySelectorAll('.lhead [role=tablist],.deck-tabs [role=tablist]').forEach(box => {
    if (box.scrollWidth - box.clientWidth < 6) return;
    const y = b => { b.style.top = box.offsetTop + (box.offsetHeight - 36) / 2 + 'px'; };
    add(box, (box.closest('.deck') ? 'dk ' : '') + 'side', 'right', 'More tabs', b => { y(b); b.style.left = box.offsetLeft + box.offsetWidth - 44 + 'px'; }, () => box.scrollLeft + box.clientWidth < box.scrollWidth - 6, () => box.scrollBy({ left: box.clientWidth * .7, behavior: soft }));
    add(box, (box.closest('.deck') ? 'dk ' : '') + 'side back-x', 'left', 'Earlier tabs', b => { y(b); b.style.left = box.offsetLeft + 'px'; }, () => box.scrollLeft > 6, () => box.scrollBy({ left: -box.clientWidth * .7, behavior: soft }));
  });
}
{
  let root = document.getElementById('device'), d = null, mute = false;
  const swipe = (dx, el) => {                                      // sideways: next tab, or back to the list on a phone
    const n = here(); if (n.page === 'home' || st.sheet || st.auth) return false;
    if (el.closest('.detail')) { if (dx > 0 && n.item && (G0.mode === 'phone' || G0.mode === 'cover')) { n.item = null; draw(); return true; } return false; }
    const J = views().main, to = J[J.findIndex(q => q[0] === n.page && q[1] === n.tab) + (dx < 0 ? 1 : -1)]; if (!el.closest('.list,.deck-m,.stepper') || !to) return false; go(to[0], to[1]); draw(); return true;
  };
  document.addEventListener('pointerdown', e => {
    const own = e.target.closest && e.target.closest('.dev'); if (!own) return; root = own;
    if (!root.classList.contains('hand') || e.button || e.target.closest('input,select,textarea,.go')) return;
    const tabs = e.target.closest('[role=tablist],.scroll'), y = e.target.closest('.sheet,.tight .lp,.tight .calv,.list,.detail,.home,.mev,.cg,.agenda,.auth,.deck-m,.deck-t,.rail');
    d = { x: e.clientX, y: e.clientY, el: e.target, side: tabs && tabs.scrollWidth > tabs.clientWidth + 4 ? tabs : null, box: y, sx: tabs ? tabs.scrollLeft : 0, sy: y ? y.scrollTop : 0, on: '', v: 0, t: e.timeStamp, ly: e.clientY, mouse: e.pointerType === 'mouse', rw: e.target.closest('.star,.ric') ? null : e.target.closest('.rw[data-l]') };
  });
  addEventListener('pointermove', e => {
    if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y, k = (G0.k || 1) * scale();
    if (!d.on && Math.hypot(dx, dy) > 7) { d.on = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'; if (d.mouse) root.classList.add('drag'); }
    if (d.on === 'x' && d.rw) { const q = dx / k, ok = q > 0 ? d.rw.dataset.r : d.rw.dataset.l, m = ok ? Math.max(-150, Math.min(150, q)) : q * .15; d.rw.querySelector('.row').style.transform = `translateX(${m}px)`; d.rw.classList.toggle('to-r', q > 0); d.rw.classList.toggle('to-l', q < 0); d.rw.classList.toggle('far', !!ok && Math.abs(q) > 76); return; }
    if (!d.on || !d.mouse) return;
    if (d.on === 'y' && d.box) { d.box.scrollTop = d.sy - dy / k; d.v = (e.clientY - d.ly) / Math.max(1, e.timeStamp - d.t) / k; d.ly = e.clientY; d.t = e.timeStamp; }
    if (d.on === 'x' && d.side) d.side.scrollLeft = d.sx - dx / k;
  });
  const end = e => {
    if (!d) return; const q = d, dx = e.clientX - q.x; d = null; root.classList.remove('drag'); if (!q.on) return;
    if (q.mouse) { mute = true; setTimeout(() => { mute = false; }); }
    if (q.on === 'x' && q.rw) { const far = q.rw.classList.contains('far'), a = dx > 0 ? q.rw.dataset.r : q.rw.dataset.l, b = q.rw.querySelector('.row'); q.rw.classList.remove('far'); b.style.transition = 'transform .18s'; b.style.transform = ''; if (far && a !== '') { st.swiped = 1; acts[+a](); } return; }
    if (q.on === 'x' && !q.side && Math.abs(dx) > 60) swipe(dx, q.el);
    if (q.on === 'y' && q.mouse && q.box && Math.abs(q.v) > .2) { let v = q.v * 16; const glide = () => { q.box.scrollTop -= v; v *= .94; if (Math.abs(v) > .4 && !d) requestAnimationFrame(glide); }; glide(); }
  };
  addEventListener('pointerup', end); addEventListener('pointercancel', () => { if (d && d.rw) { d.rw.querySelector('.row').style.transform = ''; d.rw.classList.remove('far'); } d = null; root.classList.remove('drag'); });
  document.addEventListener('click', e => { if (mute && e.target.closest('.dev')) { e.stopPropagation(); e.preventDefault(); } }, true);
  document.addEventListener('dragstart', e => { if (e.target.closest && e.target.closest('.dev')) e.preventDefault(); });
}
