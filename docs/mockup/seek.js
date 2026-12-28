// Every screen searches itself: all its tabs, in ordinary words. The search on top still finds everything.
function groupOf(page) { return isCls(page) ? page : parentOf(page) || page; }
const pageName = () => tree.pages[views().home || here().page].t;
const seekable = () => { const n = here(); return st.show === 'normal' && !['home', 'me'].includes(n.page) && ['', 'cls'].includes(viewOf()) && !canFind() && !canDir() && !onHist() && !!tree.pages[n.page]; };
const onPage = () => seekable() && !!(st.f.pq || '').trim();
const pageBar = () => !seekable() ? '' : `<div class="finder pgf"><label class="fq">${svg('M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l5 5', 19)}<span class="sr">Search ${esc(clsAt() || (viewOf() === 'cls' ? 'your classes' : pageName().toLowerCase()))}</span><input id="f-pq" data-f="pq" type="search" autocomplete="off" placeholder="Search ${esc(clsAt() || (viewOf() === 'cls' ? 'your classes' : pageName().toLowerCase()))}" value="${esc(st.f.pq || '')}"></label></div>`;
function pageHits() {
  const q = st.f.pq.trim(); st.only = groupOf(here().page); let l = []; try { l = results(q); } finally { st.only = ''; }
  const all = `<button type="button" class="btn" data-a="${act(() => { open2('find'); st.f.q = q; draw(); })}">Search all of Quarters</button>`;
  if (!l.length) return `<div class="void"><h3>Not on this screen</h3><p>Try another word, or look everywhere.</p>${all}</div>`;
  return `<p class="dirn" role="status">${l.length} found</p><div class="hits">${l.slice(0, 20).map(([t, w, fn]) => `<button type="button" class="ln" data-a="${act(() => { const k = st.f.pq; fn(); st.f.pq = k; draw(); })}"><span class="al"><b>${esc(t)}</b><span>${esc(w)}</span></span>${svg('M9 5l7 7-7 7', 17)}</button>`).join('')}</div>${all}`;
}
