// Directories: everyone in a department, every department, every university. Search, a few filters, and never a count without its rows.
const FIRST = 'Ada Ben Cleo Dan Eva Finn Gia Hugo Ines Jack Kira Leo Maya Noah Ola Paul Quin Rosa Sean Tara Uma Vic Wren Xena Yuri Zoe Amir Bea Carl Dina Emil Flor Greg Hope Ivan June Kai Lena Marc Nora Otis Pia Rafa Sara Theo Una Vera Walt Yara Zane Abel Bree'.split(' ');
const KNOWN = [['Bo T.', 'CS 160 Section 1'], ['Cam L.', 'CS 160 Section 1'], ['Dee R.', 'CS 210'], ['Eli P.', 'CS 107'], ['Fay K.', 'CS 210'], ['Gus N.', 'CS 210'], ['Hana W.', 'CS 160 Section 2'], ['Ivy S.', 'CS 107'], ['Jo M.', 'CS 250'], ['Nia J.', 'CS 370'], ['Omar V.', 'CS 250'], ['Pia C.', 'CS 107']], DCS = ['CS 107', 'CS 160 Section 1', 'CS 210', 'CS 250', 'CS 370'];
const everyone = () => [...KNOWN, ...FIRST.map((n, i) => [`${n} ${'BDFGHKMNPRSTW'[(i * 5) % 13]}.`, DCS[i % 5]])].slice(0, 63).map(([n, c]) => ({ n, c, end: (db.ends.find(e => e[0] === n) || [])[1] || '2027-05-14' })).concat(db.roster.slice(1).map(hiredP));
const endsSoon = p => p.end < '2027-03-01';
let personRow = p => it('D06', p.n, `ISA, ${p.c}`, endsSoon(p) ? `Ends ${label(p.end).slice(5)}` : 'Active', endsSoon(p) ? 'warn' : 'plain', F(['Helps with', p.c], ['Access until', label(p.end)], ['Exams ahead', String(db.ex.filter(e => e.seats.includes(p.n)).length)], ['Backup places', String(db.ex.filter(e => e.bk.some(b => b.n === p.n)).length)]), endsSoon(p) ? A(['Renew until May 14', 'main', () => { const e = db.ends.find(q => q[0] === p.n); if (e) e[1] = SEM.finals[1]; return `${p.n} is renewed until ${label(SEM.finals[1])}. HR gets a copy.`; }]) : null);
const DIR = { coord: ['people', 'Team', 'Search people', () => DCS.concat('Ending soon')], admin: ['dept', 'Departments', 'Search departments', () => ['Live', 'Setup']], owner: ['unis', 'Universities', 'Search universities', () => ['Live', 'Setup']] };
const canDir = () => { const d = DIR[st.role], n = here(); return !!d && n.page === d[0] && (tree.pages[n.page].tabs[n.tab] || [])[0] === d[1] && st.show === 'normal'; };
const isRec = i => i.id === 'O02' && i.tag !== 'New' || i.id === 'U02' && i.tag !== 'New' || i.id === 'D06' && !/^(Shared with|Dana.s hours)/.test(i.title);
function dirFind(l) {
  if (!canDir()) return l; const q = (st.f.dq || '').trim().toLowerCase(), f = st.f.df0 || '';
  if (!q && !f) return st.f.dall || st.role !== 'coord' ? l : l.filter(i => !isRec(i)).concat(l.filter(isRec).slice(0, 12));
  return l.filter(i => isRec(i) && (!q || `${i.title} ${i.sub} ${i.tag}`.toLowerCase().includes(q)) && (!f || (f === 'Ending soon' ? /^Ends /.test(i.tag) : `${i.sub} ${i.tag}`.includes(f))));
}
function dirBar() {
  if (!canDir()) return ''; const d = DIR[st.role], f = st.f.df0 || '', all = listOf(here().page, here().tab).filter(isRec), n = dirFind(all).length;
  return `<div class="finder"><label class="fq">${svg('M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14M16 16l5 5', 19)}<span class="sr">${d[2]}</span><input id="f-dq" data-f="dq" type="search" autocomplete="off" placeholder="${d[2]}" value="${esc(st.f.dq || '')}"></label></div><div class="subj" role="group" aria-label="Filter">${tabB('All', !f, () => { st.f.df0 = ''; })}${d[3]().map(x => tabB(x, f === x, () => { st.f.df0 = f === x ? '' : x; })).join('')}</div><p class="dirn" role="status">${f || (st.f.dq || '').trim() ? `${n} of ${all.length}` : st.role === 'coord' && !st.f.dall && all.length > 12 ? `12 of ${all.length}` : `${all.length} in total`}</p>`;
}
const dirMore = () => { if (!canDir() || st.role !== 'coord' || st.f.dall || st.f.dq || st.f.df0) return ''; const n = listOf(here().page, here().tab).filter(isRec).length; return n > 12 ? `<button type="button" class="btn dirm" data-a="${act(() => { st.f.dall = 1; draw(); })}">Show all ${n}</button>` : ''; };
const clearDir = () => ['dq', 'df0', 'dall'].forEach(k => delete st.f[k]);
// Universities on Quarters, made up. Sign-in shows where you'll be sent before you go there.
const UNIS = () => [['Demo University', 'demo.edu', 'DU'], ['Northfield University', 'nfu.edu', 'NFU'], ['North Coast State University', 'ncsu-demo.edu', 'NCS'], ['Lakeside College', 'lakeside-demo.edu', 'LC'], ...db.unis.map(u => [u[0], u[1].split('@')[1] || '', ''])];
const uniHits = () => { const q = (v('unq') || '').trim().toLowerCase(); return q.length < 2 ? [] : UNIS().filter(u => u.join(' ').toLowerCase().includes(q)).slice(0, 6); };
