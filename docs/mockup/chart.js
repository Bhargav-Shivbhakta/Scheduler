// The flow chart of one profile. It is drawn from the same data as the app, so it can't go out of date.
let charting = false;
const openAt = (attr, html, cls = '') => `<button type="button" class="${cls}" ${attr}>${html}</button>`;
function chart() {
  const box = document.getElementById('chart'); box.hidden = !charting; document.getElementById('stage').hidden = document.getElementById('foot').hidden = charting;
  document.body.classList.toggle('charting', charting); if (!charting) return;
  const p = PEOPLE[st.role], T0 = p.f(), all = [...p.nav.slice(1), ...p.more, ...p.sub];
  const column = ([k, l]) => `<div class="col-c"><h3>${openAt(`data-p="${k}.0"`, svg(ICON[k], 20) + `<span>${l}</span>`)}</h3>${T0.pages[k].tabs.map(([t, items], i) => `<div class="tab-c">${openAt(`data-p="${k}.${i}"`, `<b>${esc(t)}</b>`)}<ul>${keyed(items).slice(0, 6).map(q => `<li>${openAt(`data-p="${k}.${i}" data-k="${esc(q.key)}"`, esc(q.title))}</li>`).join('') || '<li><i>Empty right now</i></li>'}</ul></div>`).join('')}</div>`;
  const path = ([name, ...s]) => `<section class="path"><h3>${esc(name)}</h3><ol>${s.map((q, i) => `<li>${openAt(`data-j="${q.id}"`, `<em>${i + 1}</em><span>${esc(q.t)}</span>`, 'st')}${q.or ? `<div class="or"><span>${esc(q.or[0])}</span>${openAt(`data-j="${q.or[2]}"`, esc(q.or[1]))}</div>` : ''}</li>`).join('')}</ol></section>`;
  const top0 = box.dataset.role === st.role ? box.scrollTop : 0; box.dataset.role = st.role;
  box.innerHTML = `<div class="wrap"><header><h1>${p.role}</h1><p>Click any box to open that screen.</p></header>
    <h2>How the work flows</h2><div class="paths">${PATHS[st.role].map(path).join('')}</div>
    <h2>Where everything is</h2><div class="root-c">${openAt('data-p="home.0"', svg(ICON.home, 20) + '<span>Home</span>')}</div>
    <h4>Main menu</h4><div class="cols-c">${p.nav.slice(1).filter(q => q[0] !== 'me').map(column).join('')}</div><h4>Profile and inbox</h4><div class="cols-c">${[...p.sub, ...p.more].map(column).join('')}</div></div>`;
  box.scrollTop = top0;
}
document.getElementById('chart').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; charting = false; st.toast = '';
  if (b.dataset.j) return jump(b.dataset.j);
  const [page, tab] = b.dataset.p.split('.'); st.auth = ''; st.show = 'normal'; go(page, +tab, b.dataset.k || null); draw();
});
