// Events, and keeping your place when the page reloads.
{
  const $ = s => document.querySelector(s), device = $('#device');
  document.addEventListener('click', e => {
    const c = e.target.closest('button[data-c]'); if (c) return control(c.dataset.c, c.dataset.v);
    const j = e.target.closest('[data-j]'); if (j) { if (e.target.closest('#chart')) return; $('#find').hidden = true; charting = false; return jump(j.dataset.j); }
    const b = e.target.closest('.dev [data-a]'); if (!b) return;
    if (b.dataset.home && !here().item) { go('home'); return draw(); }
    tapRun(+b.dataset.a, b);
  });
  document.addEventListener('change', e => { if (e.target.type === 'range' && e.target.closest('.dev')) return draw(); const fi = e.target.dataset.file; if (fi != null) { const all = [...e.target.files], f = all[0]; e.target.value = ''; if (f) acts[+fi](f, all); return; } if (e.target.tagName === 'SELECT' && e.target.dataset.f) { st.f[e.target.dataset.f] = e.target.value; return draw(); } const c = e.target.dataset.c; if (c && e.target.tagName === 'SELECT') control(c, e.target.value); });
  document.addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'find-q') return finder(t.value);
    if (t.id === 'c-angle') return control('angle', t.value);
    if (t.dataset.f && st.err && t.closest('.dev')) { st.err = ''; st.bad = ''; t.closest('.dev').querySelectorAll('.err').forEach(e => e.remove()); t.classList.remove('bad'); t.removeAttribute('aria-invalid'); }   // an old message goes as soon as you correct it
    if (t.dataset.f) { if (t.closest('.code')) t.value = t.value.replace(/\D/g, ''); st.f[t.dataset.f] = t.value; if (t.dataset.num != null) return acts[+t.dataset.num](t.value); if (t.type === 'range') slide(t); if (t.id === 'f-lm' && !st.f.lst) { const s = document.getElementById('f-lst'); if (s) s.value = hhmm(logStart()); } (t.closest('.dev') || device).querySelectorAll('[data-live]').forEach(l => { l.textContent = lives[+l.dataset.live](); }); if (['f-q', 'f-xq', 'f-hq', 'f-dq', 'f-pq', 'f-jcq', 'f-jmj', 'f-sfq'].includes(t.id)) draw(); }
  });
  document.addEventListener('submit', e => { e.preventDefault(); const f = e.target.dataset.form; if (f) tapRun(+f, e.target); });
  document.addEventListener('keydown', e => { if (e.key !== 'Escape') return; if (!$('#find').hidden) { $('#find').hidden = true; controls(); } else if (st.sheet) { st.sheet = null; st.err = ''; draw(); } });
  $('#c-angle')?.blur();
  const start = d => { try { if (d && d.db) { db = d.db; Object.assign(st, d.st); Object.assign(dev, d.dev); setFont(dev.font); } } catch { } draw(); };
  const ro = new ResizeObserver(() => { if (G0 && !charting && !gal.on) fit(); }); ro.observe($('#stage'));
  const hot = window.claude?.hot; hot?.snapshot(() => ({ db, st: { ...st, toast: '' }, dev }));
  if (!hot?.data) st.auth = 'L01';
  if (hot?.ready) hot.ready(start); else start(hot?.data);
}
