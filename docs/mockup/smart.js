// Suggestions. Plain rules over what the app already knows, always with the reason, never done without a tap.
// Nothing here uses ratings or anything private, and "Not now" is remembered.
const SPARE = { 'Nia J.': 540, 'Omar V.': 360, 'Pia C.': 180 };
const NOT = { isa: 'x', prof: 'w', coord: 'c', admin: 'r', owner: 'j' };
function suggestion() {
  const skip = st.skip || {}, r = st.role;
  if (r === 'isa') {
    const known = new Set(db.ex.filter(mine).map(e => e.prof));
    const best = db.ex.filter(e => open(e) && !mine(e) && !myBk(e) && !blocked(e) && !skip[e.id]).map(e => ({ e, n: (known.has(e.prof) ? 2 : 0) + (e.int.includes(ME) ? 1 : 0) + (e.d.startsWith('Sat') ? -2 : 0) })).sort((a, b) => b.n - a.n)[0];
    if (!best) return null; const e = best.e;
    return { id: e.id, t: full(e), s: when(e), why: ['You\'re free', known.has(e.prof) && `With ${e.prof}`, `${hm(Math.max(0, week(e.wk).left - e.min))} to spare`], cta: 'See this shift', go: () => { follow(`x:${e.id}:${e.int.includes(ME) ? 'i' : 'o'}`); here().from = 'home'; draw(); } };
  }
  if (r === 'prof') {
    const w = db.work.find(q => q.st === 'sent' && !skip[q.id]), a = w && db.alloc.find(q => q.id === w.a); if (!w || !a || a.log > a.min) return null;
    return { id: w.id, t: `Approve ${w.who}, ${hm(w.min)}`, s: `${w.t}, ${w.d}, ${w.at}`, why: [w.note && `"${w.note}"`, `Fits the plan: ${hm(a.log)} of ${hm(a.min)} used`, 'No overlap with other work'], cta: 'Approve', go: () => run(() => decide(w, 'ok'), 'smart' + w.id) };
  }
  if (r === 'coord') {
    const e = db.ex.find(q => q.dept === 'CS' && open(q) && !skip[q.id]); if (!e) return null;
    const best = cands(e)[0], who = best && best.n; if (!who) return null;
    return { id: e.id, t: `${who} can cover ${full(e)}`, s: when(e), why: ['Nothing else that day', ...best.why, e.stage === 'int' && `Or wait: ${e.int.length === 1 ? '1 person' : e.int.length + ' people'} can claim first until 2:30 PM`], cta: `Ask ${who.split(' ')[0]}`, go: () => run(() => assign(e, who), 'smart' + e.id) };
  }
  return null;
}
function smart() {
  if (st.role === 'prof') return '';                 // every suggestion is already an answer under Needs you
  const s = st.show === 'normal' && suggestion(); if (!s) return '';
  return `<section class="smart" aria-label="Recommended for you"><h2>${GLYPH}Recommended for you</h2><div class="sm-c"><b>${esc(s.t)}</b><span>${esc(s.s)}</span><ul>${s.why.filter(Boolean).map(w => `<li>${esc(w)}</li>`).join('')}</ul><div><button type="button" class="btn main" data-a="${act(s.go)}">${esc(s.cta)}</button><button type="button" class="btn" data-a="${act(() => { st.skip = { ...st.skip, [s.id]: 1 }; draw(); })}">Not now</button></div></div></section>`;
}
// Fill a form from the last time, then let the person change it
const fill = (label, vals) => ({ k: 'A', r: [[label, 'fillin', () => { Object.assign(st.f, vals); return { fill: 1 }; }]] });

// Fonts to choose from. The first one is each device's own font: San Francisco on Apple devices (decision P-24).
const FONTS = [['Device font', 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif'], ['Geist', 'Geist'], ['Figtree', 'Figtree'], ['Hanken Grotesk', '"Hanken Grotesk"'], ['Atkinson, for easy reading', '"Atkinson Hyperlegible Next"']];
const setFont = i => { dev.font = +i || 0; document.documentElement.style.setProperty('--ui', FONTS[dev.font][1] + ', system-ui, sans-serif'); document.fonts.ready.then(() => { if (!charting) { fit(); arrows(); } }); };
