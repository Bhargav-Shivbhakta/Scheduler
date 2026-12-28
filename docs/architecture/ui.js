{
  const $ = q => document.querySelector(q), M = { F, C, ON, LOG, FLOWS, WHO, VIEWS, NEVER, PACK, DECISIONS, STATUS, REQ, sizeOf, AUTO, MAY, NEVER_DO, ALONE, TOGETHER, AGREE, TELLS, MOST, DEADLINE, RECHECK, SIGNED }, by = Object.fromEntries(F.map(f => [f.id, f])), nm = id => by[id].name, wd = r => PACK[r] || r, li = l => l.map(([a, b]) => `<li><b>${a}</b><span>${b}</span></li>`).join(''), acts = Object.values(C);
  const tags = (l, c = '') => l.length ? `<div class="tags ${c}">${l.map(x => `<span>${x}</span>`).join('')}</div>` : '';
  const S = { flow: 0, step: 0, eng: null };
  $('#layers').innerHTML = KINDS.map(([k, t]) => `<div class="layer"><h3>${t}</h3><div class="tiles">${F.filter(f => f.kind === k).map(f => `<button type="button" class="tile" data-n="${f.id}"><b>${f.name}</b><span>${f.why}</span></button>`).join('')}</div></div>`).join('');
  $('#flows').innerHTML = FLOWS.map((f, i) => `<button type="button" data-flow="${i}">${f[0]}</button>`).join('');
  const hearers = c => [...new Set(ON.filter(o => c.tell.includes(o[0])).map(o => o[1].split('.')[0]))], size = c => c.how === 'list' ? 'one checked list, all or nothing' : c.how === 'pieces' ? 'in each small piece' : c.people > 1 ? 'for an exam with 40 people' : 'in this case';

  function flowPanel() {
    const [t, who, steps, starts = {}] = FLOWS[S.flow], c = C[steps[S.step][0]], w = S.step === 0 ? WHO[who] : starts[S.step] ? WHO[starts[S.step]] : 'By itself';
    return `<h3>${t}</h3><ol class="steps">${steps.map((s, i) => `<li><button type="button" data-step="${i}"${i === S.step ? ' aria-current="step"' : ''}><i>${i + 1}</i><span>${s[1]}</span></button></li>`).join('')}</ol>
      <div class="go"><button type="button" data-go="-1"${S.step ? '' : ' disabled'}>Back</button><button type="button" class="p" data-go="1">${S.step < steps.length - 1 ? 'Next' : 'Start again'}</button></div>
      <h4>Action</h4><p><code>${c.id}</code><br><span class="who">Started by: ${w}</span></p><h4>Calls</h4>${tags(c.calls.map(nm))}<h4>Saves together</h4>${tags(c.save.map(wd))}${c.tell.length ? `<h4>Then tells</h4>${tags(c.tell, 'e')}` : ''}${c.note ? `<p style="margin-top:12px">${c.note}</p>` : ''}${c.id === 'requests.decide' ? `<h4>What a yes runs</h4><ul class="cmds">${REQ.map(([t, , y, r, by]) => `<li><b>${t}</b><br>${y.map(x => WHO[x]).join(', ')}: ${C[r].say}</li>`).join('')}</ul>` : ''}
      <div class="facts"><div><b>1</b><span>save, or nothing</span></div><div><b>${sizeOf(c).toLocaleString('en-US')}</b><span>records at most, ${size(c)}</span></div><div><b>0</b><span>network trips between engines</span></div></div>`;
  }
  function engPanel(f) {
    const cm = acts.filter(c => c.calls.includes(f.id)), pg = Object.entries(VIEWS).filter(([, l]) => l.split(' ').includes(f.id)).length, all = cm.map(c => `<li><code>${c.id}</code><br>${c.say}. ${c.who.map(w => WHO[w]).join(', ')}</li>`);
    return `<h3>${f.name}</h3><p class="who">${f.why}.</p>${f.id === 'history' ? '<p>The gate writes one entry with every action.</p>' : ''}<h4>Owns</h4>${tags(f.owns.map(r => PACK[r] ? `${r} (${PACK[r]})` : r))}<h4>Calls other engines</h4><p>Never</p>${pg ? `<h4>Helps to show</h4><p>${pg} pages</p>` : ''}${cm.length ? `<h4>Actions that call it: ${cm.length}</h4><ul class="cmds">${all.slice(0, 6).join('')}</ul>${all.length > 6 ? `<details><summary>${all.length - 6} more</summary><ul class="cmds">${all.slice(6).join('')}</ul></details>` : ''}` : ''}<p style="margin-top:14px"><button type="button" class="act" data-back>Back to the situation</button></p>`;
  }
  function wires(from, to, cls) {
    const b = $('#board').getBoundingClientRect(), mid = n => { const r = $(`#board [data-n="${n}"]`).getBoundingClientRect(); return [r.left - b.left + r.width / 2, r.top - b.top, r.bottom - b.top]; }, a = mid(from);
    return to.map(t => { const z = mid(t), up = z[1] < a[1], same = Math.abs(z[1] - a[1]) < 8, y1 = up || same ? a[1] : a[2], y2 = same ? z[1] : up ? z[2] : z[1], k = same ? -26 : (y2 - y1) / 2; return `<path d="M${a[0]} ${y1}C${a[0]} ${y1 + k} ${z[0]} ${same ? y2 + k : y2 - k} ${z[0]} ${y2}" fill="none" stroke="${cls}" stroke-width="2"${cls === '#e08a24' ? ' stroke-dasharray="5 5"' : ''}/><circle cx="${z[0]}" cy="${y2}" r="4" fill="${cls}"/>`; }).join('');
  }
  function draw() {
    document.querySelectorAll('#board [data-n]').forEach(t => t.classList.remove('main', 'ask', 'ear', 'on')); $('#board').classList.add('busy');
    const set = (l, c) => l.forEach(id => $(`#board [data-n="${id}"]`).classList.add(c)); let w = '', c = null;
    if (S.eng) { set([S.eng], 'main'); w = wires('gate', [S.eng], '#2763df'); $('#panel').innerHTML = engPanel(by[S.eng]); }
    else { c = C[FLOWS[S.flow][2][S.step][0]]; const ears = hearers(c).filter(h => !c.calls.includes(h)); set([c.calls[0]], 'main'); set(c.calls.slice(1), 'ask'); set(ears, 'ear'); set(['gate', 'db', ...(S.step ? [] : ['app'])], 'on'); w = wires('gate', c.calls, '#2763df') + wires('gate', ears, '#e08a24'); $('#panel').innerHTML = flowPanel(); }
    $('#gname').textContent = c ? 'Action: ' + c.say : 'Actions'; $('#gsay').textContent = c ? `calls ${c.calls.length} engine${c.calls.length > 1 ? 's' : ''}` : `${acts.length} actions, one file each. Only they call engines`;
    document.querySelectorAll('#flows button').forEach((b, i) => b.setAttribute('aria-pressed', !S.eng && i === S.flow)); $('#wires').innerHTML = w;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.flow) Object.assign(S, { flow: +d.flow, step: 0, eng: null }); else if (d.step) S.step = +d.step; else if (d.go) { const n = FLOWS[S.flow][2].length; S.step = (S.step + +d.go + n) % n; } else if (d.n) S.eng = d.n; else if ('back' in d) S.eng = null; else return;
    draw(); if (d.go) $(`[data-go="${d.go}"]`)?.focus({ preventScroll: true }); if (d.step) $(`[data-step="${d.step}"]`)?.focus({ preventScroll: true }); if (d.n && innerWidth <= 1020) $('#panel').scrollIntoView({ block: 'start' });
  });

  // the figure: how the records hang together
  const figure = (cols, v) => { const bw = 150, bh = 46, gx = v ? 0 : 38, W = v ? 340 : cols.length * bw + (cols.length - 1) * gx, H = v ? 8 * 64 : 196, box = (x, y, t, c) => `<rect x="${x}" y="${y}" width="${bw}" height="${bh}" rx="10" fill="${c ? '#2763df' : '#eaf1ff'}"/><text x="${x + bw / 2}" y="${y + 28}" text-anchor="middle" font-size="14" font-weight="600" fill="${c ? '#fff' : '#12388a'}">${t}</text>`, ln = (a, b, c, d) => `<path d="M${a} ${b}L${c} ${d}" stroke="#7d8ca3" stroke-width="1.5" marker-end="url(#${v ? 'mv' : 'mh'})"/>`, m = `<defs><marker id="${v ? 'mv' : 'mh'}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" fill="#7d8ca3"/></marker></defs>`;
    return `<svg class="${v ? 'v' : 'h'}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${cols.map(c => c.join(' and ')).join(', then ')}">${m}${cols.map((c, i) => c.map((t, k) => { const x = v ? (c.length > 1 ? k * 180 + 5 : 95) : i * (bw + gx), y = v ? i * 84 + 4 : c.length > 1 ? 14 + k * 122 : 75; return box(x, y, t, t === 'Shift') + (i ? cols[i - 1].filter((_, p) => cols[i - 1].length === 1 || c.length === 1 || p === k).map(q => { const p = cols[i - 1].indexOf(q), px = v ? (cols[i - 1].length > 1 ? p * 180 + 5 : 95) : (i - 1) * (bw + gx), py = v ? (i - 1) * 84 + 4 : cols[i - 1].length > 1 ? 14 + p * 122 : 75; return v ? ln(px + bw / 2, py + bh, x + bw / 2, y - 2) : ln(px + bw, py + bh / 2, x - 2, y + bh / 2); }).join('') : ''); }).join('')).join('')}</svg>`; };
  const CH = [['Class', 'Person'], ['Exam', 'Job'], ['Shift'], ['Planned time', 'Cost'], ['Worked time', 'Budget'], ['Correction']];
  $('#chain').innerHTML = figure(CH.map(c => c), 0) + figure(CH, 1);
  $('#own').innerHTML = F.map(f => `<div><b>${f.name}</b><span>${f.owns.map(wd).join(', ')}</span></div>`).join('');
  const rows = (id, l, lab = []) => { $(id + ' tbody').innerHTML = l.map(r => `<tr>${r.map((c, i) => `<td${lab[i] ? ` data-l="${lab[i]}"` : ''}>${c}</td>`).join('')}</tr>`).join(''); };
  const heads = id => [...document.querySelectorAll(id + ' th')].map(t => t.textContent);
  $('#gsteps').innerHTML = li(GATE); $('#limits').innerHTML = li(LIMITS); $('#risks').innerHTML = li(RISKS); $('#locks').innerHTML = LOCKS.map(([a, b]) => `<div><h3>${a}</h3><p>${b}</p></div>`).join(''); $('#decided').innerHTML = li(DECIDED);
  $('#tree').innerHTML = TREE.map(([a, b]) => `<div><code>${a.replace(/^ {2}/, '&nbsp;&nbsp;')}</code><span>${b}</span></div>`).join('');
  rows('#flawt', FLAWS); rows('#rivalt', RIVALS, heads('#rivalt')); rows('#testt', TESTED); rows('#failt', FAIL); rows('#safet', SAFE, heads('#safet'));

  const usd = x => '$' + Math.round(x).toLocaleString('en-US'), num = x => x.toLocaleString('en-US');
  rows('#costt', SIZE.map(s => { const p = price(s); return [num(s[0]), usd(p.total), usd(p.fire)]; }));
  function money() { const s = SIZE[$('#ppl').value], p = price(s); $('#pplo').textContent = num(s[0]); $('#usd').textContent = 'About ' + usd(p.total) + ' a month'; $('#usdn').textContent = `Database ${usd(p.db)}${p.copies > 1 ? ', with a second one standing by' : ''}. Servers ${usd(p.server)}, always warm. An estimate from Google's list prices for its main US region. Storage, email and texts are extra.`; }
  $('#ppl').addEventListener('input', money); money();

  const D = { s: '', all: false }, hay = DECISIONS.map(d => (d[0] + ' ' + d[1] + ' ' + d[3] + ' ' + d[4].map(a => C[a].say).join(' ')).toLowerCase());
  $('#dech').textContent = `All ${DECISIONS.length} decisions, one by one`;
  function decisions() {
    const q = $('#decq').value.trim().toLowerCase().split(/\s+/).filter(Boolean), hit = DECISIONS.filter((d, i) => (!D.s || d[2] === D.s) && q.every(w => hay[i].includes(w))), show = D.all || q.length ? hit : hit.slice(0, 12);
    $('#decf').innerHTML = [['', 'All'], ...Object.entries(STATUS)].map(([k, t]) => `<button type="button" data-dec="${k}" aria-pressed="${D.s === k}">${t} ${k ? DECISIONS.filter(d => d[2] === k).length : DECISIONS.length}</button>`).join('');
    $('#decn').textContent = hit.length ? `${num(hit.length)} found` : 'Nothing found. Try another word.';
    $('#decl').innerHTML = show.map(([i, t, s, h, l]) => `<div class="dec"><b>${i}</b><div><strong>${t}</strong><span>${[h, l.length ? l.map(a => C[a].say).join(', ') : ''].filter(Boolean).join('. ')}</span></div><em class="s-${s}">${STATUS[s]}</em></div>`).join('');
    $('#decm').hidden = show.length === hit.length; $('#decm').textContent = `Show all ${hit.length}`;
  }
  $('#decq').addEventListener('input', () => { D.all = false; decisions(); }); $('#decm').addEventListener('click', () => { D.all = true; decisions(); });
  $('#decf').addEventListener('click', e => { const b = e.target.closest('[data-dec]'); if (b) { D.s = b.dataset.dec; D.all = false; decisions(); $(`[data-dec="${D.s}"]`).focus({ preventScroll: true }); } }); decisions();

  const A = { s: '', all: false };
  function audit() {
    const hit = AUDIT.filter(a => !A.s || a[2] === A.s), show = A.all || A.s ? hit : hit.slice(0, 10);
    $('#audf').innerHTML = [['', 'All'], ...Object.entries(AUDIT_STATUS)].map(([k, t]) => `<button type="button" data-aud="${k}" aria-pressed="${A.s === k}">${t} ${k ? AUDIT.filter(a => a[2] === k).length : AUDIT.length}</button>`).join('');
    $('#audl').innerHTML = show.map(([i, t, s, h]) => `<div class="dec"><b>${i}</b><div><strong>${t}</strong><span>${h}</span></div><em class="s-${{ t: 'ok', d: 'pg', w: 'wait', o: 'wait' }[s]}">${AUDIT_STATUS[s]}</em></div>`).join('');
    $('#audm').hidden = show.length === hit.length; $('#audm').textContent = `Show all ${hit.length}`;
  }
  $('#audm').addEventListener('click', () => { A.all = true; audit(); });
  $('#audf').addEventListener('click', e => { const b = e.target.closest('[data-aud]'); if (b) { A.s = b.dataset.aud; audit(); $(`[data-aud="${A.s}"]`).focus({ preventScroll: true }); } }); audit();

  const R = checkAll(M, PAGES); $('#ckh').textContent = R.bad.length ? `${R.bad.length} of ${num(R.tests)} checks need work` : `All ${num(R.tests)} checks pass`;
  $('#ck').innerHTML = R.groups.map(([t, n, b]) => `<div><span>${t}</span><b class="${b ? 'no' : ''}">${b ? b + ' wrong' : n + ' of ' + n}</b></div>`).join('');
  const ro = new ResizeObserver(draw); ro.observe($('#layers')); document.fonts?.ready.then(draw);
}
