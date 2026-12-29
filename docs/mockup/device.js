// The devices, how they fold, and the controls above them.
const DEVICES = {
  phone: { l: 'Phone', sizes: [['Small', 360, 740], ['Standard', 393, 852], ['Large', 440, 956]] },
  flip: { l: 'Flip', sizes: [['Large cover', 412, 1000], ['Small cover', 412, 915]], n: 2, split: 'y', cover: [410, 400], cover2: [340, 260], postures: ['closed', 'tent', 'half', 'flat'] },
  fold: { l: 'Fold', sizes: [['Standard', 884, 1104], ['Wide', 960, 920]], n: 2, split: 'x', cover: [400, 930], postures: ['closed', 'half', 'flat'] },
  tri: { l: 'Trifold', sizes: [['Trifold', 1230, 880]], n: 3, split: 'x', cover: [410, 880], postures: ['closed', 'two', 'half', 'flat'] },
  duo: { l: 'iPhone Duo', sizes: [['iPhone Duo', 890, 626]], n: 2, split: 'x', cover: [466, 678], postures: ['closed', 'tent', 'half', 'flat'] },
  twin: { l: 'Two screens', sizes: [['Two screens', 1080, 760]], n: 2, split: 'x', gap: 28, cover: [540, 760], postures: ['closed', 'tent', 'half', 'flat'] },
  tablet: { l: 'Tablet', sizes: [['8 inch', 744, 1133], ['11 inch', 834, 1194], ['13 inch', 1032, 1376]] },
  laptop: { l: 'Laptop', sizes: [['13 inch', 1280, 800], ['14 inch', 1440, 900], ['16 inch', 1728, 1080]], fixed: 1 },
  flap: { l: 'Foldable laptop', sizes: [['13 inch', 1100, 1480], ['17 inch', 1280, 1720]], n: 2, split: 'y', postures: ['half', 'flat'] },
  desk: { l: 'Desktop', sizes: [['24 inch', 1920, 1080], ['Ultrawide', 2560, 1080]], fixed: 1 },
};
const POSTURE = { closed: 'Closed', two: 'Two panels', tent: 'Tent', half: 'Half open', flat: 'Open' };
const LAND0 = { tri: 1, duo: 1, twin: 1, laptop: 1, desk: 1 };

function geometry() {
  const D = DEVICES[dev.type]; let [, w, h] = D.sizes[Math.min(dev.size, D.sizes.length - 1)], n = D.n || 1, split = D.split || 'x', gap = D.gap || 0;
  if (dev.posture === 'closed' || dev.posture === 'tent') { [w, h] = dev.size && D.cover2 || D.cover; n = 1; if (dev.posture === 'tent' && h > w) [w, h] = [h, w]; }
  if (dev.posture === 'two') { w = w / 3 * 2; n = 2; }
  if (dev.posture !== 'tent' && !D.fixed && (dev.land ? h > w : w > h)) { [w, h] = [h, w]; split = split === 'x' ? 'y' : 'x'; }
  const half = dev.posture === 'half', many = n > 1 && (half || gap || split === 'x');
  const segs = many ? Array.from({ length: n }, () => split === 'x' ? { w: w / n, h } : { w, h: h / n }) : [{ w, h }];
  return { D, w, h, n, split, gap, half, segs, mode: many ? (split === 'y' ? 'stack' : 'book') : modeFor(w / scale(), h / scale()), crease: !many && n > 1 };
}

const flatLand = () => { const D = DEVICES[dev.type], [, w, h] = D.sizes[Math.min(dev.size, D.sizes.length - 1)]; return D.split === 'y' ? '0' : w > h ? '0' : '1'; };   // the turn that puts the hinge level, so one half lies flat
let G0 = null;
function draw() {
  tree = PEOPLE[st.role].f(); acts = []; lives = [];
  const n = here(); if (n.page !== 'home' && !tree.pages[n.page].tabs[n.tab]) n.tab = 0;
  const root = document.getElementById('device'), keep = {}, fo = document.activeElement, fid = root.contains(fo) && fo.id, sel = fid && fo.selectionStart;
  root.querySelectorAll('[data-sc]').forEach(e => { keep[e.dataset.sc] = [e.scrollTop, e.scrollLeft]; });
  const g = G0 = geometry(), hand = !g.D.fixed, z = scale(), was = Ease.mark(root), parts = compose({ ...g, segs: g.segs.map(s => ({ w: s.w / z, h: s.h / z })) }), t = g.half ? (180 - dev.angle) / 90 : 0;
  const clock = `<div class="status"><span>${NOW[db.moment]}</span><i></i></div>`;
  const seg = (html, i) => { const s = g.segs[i], y = g.split === 'y', bar = hand && (y ? i === 0 : true), one = g.segs.length === 1; let turn = '';
    if (g.half && !y) turn = i === 0 ? `transform:rotateY(${26 * t}deg);transform-origin:right` : i === g.segs.length - 1 ? `transform:rotateY(${-26 * t}deg);transform-origin:left` : '';
    if (g.half && y && i === g.segs.length - 1) turn = `transform:rotateX(${48 * t}deg);transform-origin:top`;
    const pos = one || g.gap ? 'solo' : i === 0 ? 'first' : i === g.segs.length - 1 ? 'last' : 'mid';
    return `<div class="seg ${pos}" style="width:${s.w}px;height:${s.h}px;${turn}"><div class="screen m-${g.mode} ${s.w / z < 480 ? 'narrow' : ''} ${s.w / z < 365 ? 'xs' : ''} ${s.h / z < 470 ? 'low' : ''} ${s.h / z < 310 ? 'flat0' : ''} ${s.h / z < (g.mode === 'cover' ? 560 : 620) ? 'tight' : ''} ${s.w / z < 780 ? 'slim' : ''} ${st.g.ez0 ? 'contrast' : ''} ${g.mode === 'cover' && s.w / z < 380 ? 'mini-c' : ''} ${dev.type === 'flip' && dev.posture !== 'half' && dev.posture !== 'flat' ? 'tiny' : ''}">${bar ? (i === 0 ? clock : '<div class="status"><span></span></div>') : ''}<div class="app" style="zoom:${z}">${html}${i === g.segs.length - 1 && !(st.wait && st.wait.k === 'open') ? waitCard() : ''}</div></div>${g.crease ? `<div class="crease ${g.split}" style="--n:${g.n}"></div>` : ''}</div>`; };
  const list = parts.map(seg), inner = g.half && g.split === 'y' ? `<div class="up" style="transform:rotateX(${10 * t}deg)">${list.slice(0, -1).join('')}</div>${list[list.length - 1]}` : list.join('');
  root.className = `dev ${dev.type === 'tri' ? 'trif' : dev.type} ${g.split} ${dev.posture} ${hand ? 'hand' : 'big'} ${db.look === 'horizon' ? '' : 'th-' + db.look}`; root.style.gap = g.gap && g.segs.length > 1 ? g.gap + 'px' : ''; root.innerHTML = inner + (dev.type === 'laptop' ? '<div class="base"></div>' : dev.type === 'desk' ? '<div class="stand"></div>' : dev.posture === 'tent' ? '<div class="leg"></div>' : '');
  root.querySelectorAll('[data-sc]').forEach(e => { const k = keep[e.dataset.sc]; if (k) { e.scrollTop = k[0]; e.scrollLeft = k[1]; } });
  { const cv = root.querySelector('.calv[data-sc]'), dy = cv && cv.querySelector('.mo-g [aria-pressed=true]'); if (dy && !keep.calv && cv.scrollHeight > cv.clientHeight + 4) { const y = (dy.getBoundingClientRect().top - cv.getBoundingClientRect().top); if (y > cv.clientHeight * .7) cv.scrollTop = y - cv.clientHeight / 2; } }
  root.querySelectorAll('[aria-selected=true]').forEach(e => { const p = e.parentElement; if (e.offsetLeft + e.offsetWidth > p.scrollLeft + p.clientWidth) p.scrollLeft = e.offsetLeft - 20; });
  if (fid) { const e = document.getElementById(fid); if (e) { e.focus({ preventScroll: true }); try { e.setSelectionRange(sel, sel); } catch { } } }
  { const t = root.querySelector('.toast'), lo = t && t.parentElement.querySelector('.low-b'); if (lo) t.style.bottom = lo.offsetHeight + (t.parentElement.querySelector('.dock') || { offsetHeight: 0 }).offsetHeight + 12 + 'px'; } tidyPill(root); Ease.settle(root, was, fid); chart(); if (!charting) { fit(); arrows(); } controls();
}
function fit() {
  const g = G0, stage = document.getElementById('stage'), extra = g.half ? 1 + .12 * (180 - dev.angle) / 90 : 1;
  const w = g.w + (g.segs.length > 1 && g.split === 'x' ? g.gap : 0) + 24, h = g.h + (g.split === 'y' ? g.gap : 0) + (dev.type === 'laptop' ? 58 : dev.type === 'desk' ? 86 : 24) + (dev.posture === 'tent' ? 30 : 0);
  const wx = w * (dev.type === 'laptop' ? 1.12 : 1);
  const k = dev.zoom === 'fit' ? Math.min(1.25, (stage.clientWidth - 24) / (wx * extra), Math.max(.2, (stage.clientHeight - 24) / (h * (g.half && g.split === 'x' ? 1.05 : 1)))) : +dev.zoom;
  g.k = k; const box = document.getElementById('box'), r = document.getElementById('device'); box.style.width = wx * extra * k + 'px'; box.style.height = h * k + 'px'; r.style.zoom = g.half ? k * 2 : k; r.style.transform = g.half ? 'translate(-50%,-50%) scale3d(.5,.5,.5)' : ''; box.style.perspective = g.half ? Math.max(w, h) * k * 2.4 + 'px' : 'none';
}

// ---- controls
const press = (list, on, fn, label) => `<div class="seg-c" role="group" aria-label="${label}">${list.map(([k, l]) => `<button type="button" aria-pressed="${k === on}" data-c="${fn}" data-v="${k}">${l}</button>`).join('')}</div>`;
const drop1 = (id, label, list, on, fn) => `<label class="sel" for="${id}"><span>${label}</span><select id="${id}" data-c="${fn}">${list.map(([k, l]) => `<option value="${k}"${String(k) === String(on) ? ' selected' : ''}>${l}</option>`).join('')}</select></label>`;
function controls() {
  if (gal.quiet) return;
  const D = DEVICES[dev.type], g = G0, foldable = D.postures, a = document.activeElement, aid = a && a.closest('#controls,#foot') && (a.id || a.dataset.c + '|' + a.dataset.v);
  if (a && a.id === 'c-angle') { document.getElementById('angle-out').textContent = dev.angle + '°'; return; }
  const slid = [...document.querySelectorAll('.cr')].map(e => e.scrollLeft);
  const turn = D.fixed || dev.posture === 'tent' ? '' : `<span class="cl">${dev.posture === 'half' ? 'Held' : 'Turn'}</span>${dev.posture === 'half' ? press([[flatLand(), 'Like a laptop'], [flatLand() === '1' ? '0' : '1', 'Like a book']], dev.land ? '1' : '0', 'land', 'How it is held') : press([['0', 'Portrait'], ['1', 'Landscape']], dev.land ? '1' : '0', 'land', 'Orientation')}`;
  document.getElementById('controls').innerHTML = `
  <div class="cr"><span class="cl">Profile</span><div class="seg-c who-c" role="group" aria-label="Profile">${profileList().map(([k, name]) => `<button type="button" aria-pressed="${k === st.role}" data-c="role" data-v="${k}">${face(k)}${name}${newN(k) ? `<em aria-label="${newN(k)} new">${newN(k)}</em>` : ''}</button>`).join('')}</div><button type="button" class="tool word" data-c="login" aria-pressed="${!!st.auth}">${svg('M14 4h5v16h-5M4 12h11M11 8l4 4-4 4', 18)}<span>Login</span></button>
    <span class="push"></span><button type="button" class="tool word" data-c="all" aria-pressed="${gal.on}">${svg(gal.on ? 'M15 5l-7 7 7 7' : 'M4 5h7v14H4zM14 5h6v6h-6zM14 14h6v5h-6z', 18)}<span>${gal.on ? 'One device' : 'All devices'}</span></button><button type="button" class="tool word" data-c="chart" aria-pressed="${charting}">${svg(charting ? 'M15 5l-7 7 7 7' : 'M9 3h6v5H9zM3 16h6v5H3zM15 16h6v5h-6zM12 8v4M6 16v-4h12v4', 18)}<span>${charting ? 'Back to the app' : 'Flow chart'}</span></button><button type="button" class="tool" data-c="find" aria-label="Find a screen" aria-expanded="${!document.getElementById('find').hidden}">${svg('M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l5 5', 18)}<span>Find a screen</span></button><button type="button" class="tool" data-c="reset" aria-label="Start over">${svg('M5 5v5h5M5.500 10a7.500 7.500 0 1 1-1 4', 18)}<span>Start over</span></button></div>
  ${jobsBar()}
  <div class="cr"><span class="cl">Device</span>${press(Object.entries(DEVICES).map(([k, d]) => [k, d.l]), dev.type, 'type', 'Device')}${D.sizes.length > 1 ? drop1('c-size', 'Size', D.sizes.map((s, i) => [i, s[0]]), dev.size, 'size') : ''}${foldable ? '' : turn}</div>
  ${foldable ? `<div class="cr"><span class="cl">Fold</span>${press(foldable.map(p => [p, dev.type === 'twin' && p === 'closed' ? 'One screen' : dev.type === 'duo' && p === 'tent' ? 'Stand' : POSTURE[p]]), dev.posture, 'posture', 'Fold')}${dev.posture === 'half' || dev.posture === 'flat' ? `<label class="ang" for="c-angle"><span>Angle</span><input id="c-angle" type="range" min="90" max="180" step="5" value="${dev.angle}" data-c="angle"><output id="angle-out">${dev.angle}°</output></label>` : ''}${turn}</div>` : ''}`;
  document.getElementById('foot').innerHTML = `${drop1('c-moment', 'Time', [['am', 'Morning, 9:00'], ['in', `Check-in opens, ${NOW.in.slice(0, -3)}`], ['during', `During the exam, ${NOW.during.slice(0, -3)}`], ['end', `Exam over, ${NOW.end.slice(0, -3)}`]], db.moment, 'moment')}${drop1('c-show', 'Show', [['normal', 'The app'], ['many', 'Professor with 8 classes'], ['newbie', 'Student on the first day'], ['landing', 'Landing page'], ['opening', 'App opening'], ['loading', 'Page loading'], ['download', 'Download'], ['count', 'Countdown, last 5 seconds'], ['empty', 'Nothing yet'], ['offline', 'Offline'], ['error', 'Couldn\'t load']], st.show, 'show')}${drop1('c-zoom', 'Zoom', [['fit', 'Fit'], ['0.75', '75%'], ['1', '100%'], ['1.25', '125%']], dev.zoom, 'zoom')}${drop1('c-font', 'Font', FONTS.map((t, i) => [i, t[0]]), dev.font || 0, 'font')}${drop1('c-text', 'Text', TEXT.map((t, i) => [i, t[0]]), st.f['ez-text'] || 0, 'text')}<span class="dim">${Math.round(g.w)} × ${Math.round(g.h)}. Made-up data.</span>`;
  document.querySelectorAll('.cr').forEach((e, i) => { e.scrollLeft = slid[i] || 0; });
  if (aid) { const e = document.getElementById(aid) || [...document.querySelectorAll('#controls [data-c],#foot [data-c]')].find(q => q.dataset.c + '|' + q.dataset.v === aid); if (e) e.focus({ preventScroll: true }); }
}
function control(c, val) {
  if (c === 'role' || c === 'moment') st.last = null;
  if (c === 'role') { cleanDesk(); st.role = val; st.sheet = null; st.over = null; st.err = ''; st.toast = ''; st.auth = ''; if (newN(val) && here().page !== 'home') here().page = 'home'; }
  if (c === 'type') { Object.assign(dev, { type: val, size: val === 'phone' || val === 'laptop' || val === 'tablet' ? 1 : 0, land: !!LAND0[val], posture: val === 'flap' ? 'half' : 'flat', angle: val === 'flap' ? 100 : 180 }); }
  if (c === 'chart') charting = !charting;
  if (c === 'all') { openAll(!gal.on); charting = false; st.toast = ''; st.sheet = null; st.over = null; }
  if (c === 'size') dev.size = +val;
  if (c === 'zoom') dev.zoom = val;
  if (c === 'font') setFont(val);
  if (c === 'text') st.f['ez-text'] = +val;
  if (c === 'land') dev.land = val === '1';
  if (c === 'posture') { dev.posture = val; dev.angle = val === 'half' ? 100 : 180; dev.land = val === 'half' ? flatLand() === '1' : val === 'flat' || val === 'two' ? !!LAND0[dev.type] : val === 'closed' ? false : dev.land; }
  if (c === 'angle') { dev.angle = +val; dev.posture = dev.angle > 165 ? 'flat' : 'half'; }
  if (c === 'moment') { setMoment(val); st.sheet = null; }
  if (c === 'show') { st.show = val; st.sheet = null; }
  if (c === 'reset') { db = freshDb(); Object.assign(st, { nav: {}, f: {}, g: {}, done: {}, last: null, over: null, skip: {}, sheet: null, toast: '', auth: '', show: 'normal' }); }
  if (c === 'find') { const f = document.getElementById('find'); f.hidden = !f.hidden; if (!f.hidden) { finder(''); const q = document.getElementById('find-q'); q.value = ''; q.focus(); } }
  draw();
}

// ---- find a screen
const SETUP = {
  X06: ['isa', () => { const e = X('e2'); if (e && mine(e) && e.moved !== 'ask') moveExam(e, '4:00 to 6:00 PM'); }], X13: ['isa', () => { setMoment('end'); db.chk.in[ME] = db.chk.in[ME] || '1:47 PM'; delete db.chk.out[ME]; }], X15: ['isa', () => { setMoment('during'); db.chk.in[ME] = db.chk.in[ME] || '1:47 PM'; delete db.chk.out[ME]; }],
  X12: ['isa', () => { setMoment('in'); delete db.chk.in[ME]; delete db.chk.out[ME]; }], X14: ['isa', () => { setMoment('in'); delete db.chk.in[ME]; delete db.chk.out[ME]; }],
  G04: ['isa', () => { const a = db.alloc[0]; if (a.log <= a.min) logTime(a, 'Fri, Jan 29', '16:00', a.min - a.log + 30); }], H15: ['prof', () => setMoment('end')], H10: ['prof', () => setMoment('in')], H11: ['prof', () => setMoment('in')], H12: ['prof', () => setMoment('in')], H13: ['prof', () => setMoment('during')],
  X11: ['isa', () => { const e = X('e7'); if (e && myBk(e)) { unlist(e); e.seats[e.seats.indexOf('Cam L.')] = ME; e.given = true; tell('isa', 'You have a new shift', `${full(e)}, ${e.d}`, 'x:e7:c'); } }],
  W10: ['isa', () => { db.move = null; }], X09: ['isa', () => { const e = X('e6'); if (e) unlist(e); }],
  X17: ['isa', () => { st.g.U11Allowed1 = true; }], H17: ['prof', () => { st.g.U11Allowed1 = true; }], P10: ['prof', () => { db.policy.nom = 1; }],
  W11: ['isa', () => { db.move = db.move || { min: 60 }; }], D16: ['coord', () => { db.move = db.move || { min: 60 }; }],
};
function locate(id) {
  if (id === 'P02') id = 'P03';                     // all courses and one course are the same page now
  const roles = SETUP[id] ? [SETUP[id][0]] : Object.keys(PEOPLE);
  for (const role of roles) {
    const T0 = PEOPLE[role].f(); if (T0.hero.id === id) return { role, page: 'home', tab: 0, item: null };
    for (const page in T0.pages) for (let tab = 0; tab < T0.pages[page].tabs.length; tab++) {
      const [, items, tid] = T0.pages[page].tabs[tab], l = keyed(items);
      for (const i of l) {
        if (i.id === id) return { role, page, tab, item: i.key };
        let hit = null, inner = false; const look = (bs, s) => bs.filter(Boolean).forEach(b => { if (b.id === id) { inner = true; hit = hit || s; } if (b.k === 'A' || b.k === 'TOOLS' || b.k === 'CARDS' || b.k === 'M' && b.sheets) (b.r || b.sheets).forEach(r => { const q = b.k === 'CARDS' ? r.sheet : b.k === 'M' ? r : r[2] && r[2].sheet; if (q) { if (q.id === id && !hit) { hit = q; inner = true; } look(q.b, q); } }); });
        look(i.b, null); if (inner) return { role, page, tab, item: i.key, sheet: hit };
      }
      if (tid === id) return { role, page, tab, item: null };
    }
  }
  return null;
}
function jump(id) {
  if (st.show !== 'normal') st.show = 'normal';
  st.over = null; if (AUTH[id]) { st.auth = id; st.sheet = null; return draw(); }
  st.auth = ''; if (SETUP[id]) { st.role = SETUP[id][0]; SETUP[id][1](); }
  const at = locate(id); if (!at) return false; st.role = at.role; tree = PEOPLE[st.role].f(); go(at.page, at.tab, at.item); st.toast = '';
  if (at.sheet) { clear(at.sheet); st.sheet = { id: at.sheet.id, title: at.sheet.title }; } draw(); return true;
}
function finder(q) {
  q = q.trim().toLowerCase(); const l = SCREENS.filter(([id, n]) => !q || (id + ' ' + n + ' ' + AREAS[id[0]]).toLowerCase().includes(q));
  document.getElementById('find-list').innerHTML = '<div>' + (Object.entries(AREAS).map(([k, a]) => { const r = l.filter(s => s[0][0] === k); return r.length ? `<section><h3>${a}</h3>${r.map(([id, n]) => `<button type="button" data-j="${id}"><i>${id}</i>${esc(n)}</button>`).join('')}</section>` : ''; }).join('') || '<p>No screen has that name. Try a shorter word.</p>') + '</div>';
  document.getElementById('find-n').textContent = l.length === 1 ? '1 screen' : l.length + ' screens';
}
