// Back always returns to the exact place you were: the same page, tab, item and scroll position, however you got here.
const placeNow = () => { const n = here(), sc = {}; document.querySelectorAll('#device [data-sc]').forEach(e => { if (e.scrollTop) sc[e.dataset.sc] = e.scrollTop; }); return { page: n.page, tab: n.tab, item: n.item, from: n.from, back: n.back, ret: n.ret, at0: n.at0, sc, auth: st.auth, role: st.role }; };
const samePlace = (a, b) => a.page === b.page && a.tab === b.tab && (a.item || null) === (b.item || null);
let wentUp = false, formDone = false;        // after a form is finished, Back skips it
function tapRun(i, b) {
  const s = placeNow(), fn = acts[i], menu = b.closest('.dock,.rail,.mtop'), tab = b.getAttribute('role') === 'tab'; if (!fn) return; wentUp = formDone = false; fn();
  const m = here(), small = G0 && ['phone', 'cover'].includes(G0.mode); if (wentUp || s.auth || st.auth || s.role !== st.role || samePlace(s, m)) return;
  let ret = m.ret, was = ret;
  if (menu || m.page === 'home') ret = null; else if (formDone || tab || s.page === m.page && s.tab === m.tab && !small) ret = s.ret;
  else { ret = s; for (let q = s, k = 0; q && k < 40; q = q.ret, k++) if (samePlace(q, m)) { ret = q.ret; break; } }
  m.ret = ret || null; m.at0 = m.item; m.from = null; if (ret !== was || menu) draw();
}
{ const f = goUp; goUp = () => { const r = cameBy(); wentUp = true; f(); if (!r) return; if (r.at0 !== undefined) here().at0 = r.item; Object.entries(r.sc || {}).forEach(([k, y]) => { const e = document.querySelector(`#device [data-sc="${k}"]`); if (e) e.scrollTop = y; }); }; }
