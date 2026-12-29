// The platform owner runs Quarters itself and belongs to no university. This person has a separate sign-in and own settings.
const TEAMMAIL = 'robin.vale@quarters.example';
AUTH.S20 = ['Quarters team', 'For the people who run Quarters.', () => [F(['Account', TEAMMAIL]), A(['Sign in with a passkey', 'main', { auth: '' }])]];
// ---- the sign-in of everyone else: one big button, the rest is small
AUTH.S01 = ['Welcome', 'Sign in with your university account.', () => {
  const other = v('uni') === 1, l = other ? uniHits() : [], u = other ? l[v('unp')] : UNIS()[0], typed = (v('unq') || '').trim().length > 1, set = n => () => { st.f.uni = n; delete st.f.unp; st.err = ''; draw(); };
  const small = html(() => `<div class="au-s"><button type="button" class="lnk" data-a="${act(set(other ? 0 : 1))}">${other ? 'Back to Demo University' : 'Another university'}</button><button type="button" class="lnk" data-a="${act(() => { st.auth = 'S02'; st.err = ''; draw(); })}">I can't sign in</button></div>`);
  return [other ? I(['unq', 'Your university', 'text', 'Name or web address']) : null, other && typed ? l.length ? P('unp', 'Which one?', ...l.map(q => [q[0], q[1]])) : N('warn', 'No university matches. Check the spelling, or ask your coordinator.') : null,
    A([other ? 'Continue' : `Continue with ${u[0]}`, 'main', () => u ? { auth: 'S03' } : { keep: 'Search for your university and choose it.' }]), small].filter(Boolean); }];
// ---- the right sign-in for the right person, wherever it is opened from
function rightAuth() { if (!st.auth) return; if (st.role === 'owner' && st.auth !== 'S20') st.auth = 'S20'; else if (st.role !== 'owner' && st.auth === 'S20') { st.auth = 'L01'; st.landAt = Date.now(); } }
{ const f = draw; draw = function () { rightAuth(); return f(); }; }
{ const f = jump; jump = id => { if (id === 'S20') st.role = 'owner'; else if (AUTH[id] && st.role === 'owner') st.role = 'isa'; return f(id); }; }
{ const f = control; control = (c, x) => { if (c === 'show' && x === 'landing' && st.role === 'owner') st.role = 'isa'; return f(c, x); }; }
// ---- settings: a photo is checked at exams only for people who work exams
{ Object.entries(PEOPLE).forEach(([r, p]) => { if (r === 'isa') return; const f = p.f; p.f = () => { const t = f(); t.pages.set.tabs.forEach(q => q[1].forEach(i => i.b.forEach(b => { if (b && b.k === 'FILE' && /checked at exams/.test(b.hint || '')) b.hint = r === 'owner' ? 'Universities see it when they invite you for support.' : 'The people you work with see it next to your name.'; }))); return t; }; }); }
const OWNSET = {
  'Photo and contact': i => i.b.forEach(b => { if (b.k === 'I') b.r.forEach(r => { if (r[2] === 'email') r[3] = TEAMMAIL; }); }),
  'Who sees my profile': i => { i.b = i.b.map(b => b.k === 'F' ? F(['Your access', 'Checked every 3 months'], ['University records', 'Only when invited']) : b); },
  Times: i => { i.sub = 'Your own time'; i.tag = 'Los Angeles'; i.b = [F(['Your screens', 'Los Angeles time'], ['Universities', 'Keep their own time']), N('info', 'Exams and deadlines always stay in the time of their university.')]; },
  'Sign-in accounts': i => { i.sub = 'Quarters team account'; i.b = [F(['Account', TEAMMAIL], ['Sign-in', 'Passkey'], ['Status', 'Active']), N('info', 'This account belongs to no university. It is separate from any campus account you have.')]; },
  'Switch or sign out': i => i.b.forEach(b => { if (b.k === 'A') b.r.forEach(r => { if (r[0] === 'Sign out') r[2] = { auth: 'S20' }; }); }),
  Notifications: i => { i.b = i.b.map(b => b.k === 'N' ? N('info', 'Alerts marked "Always on" also come during quiet hours.') : b); },
  'Latest alert': i => { i.b = i.b.map(b => b.k === 'HTML' ? { ...b, f: (...a) => b.f(...a).replace('You have an update about your work.', 'A job needs a look.').replace(/You get this because[^<]*/, 'You get this because you run Quarters.') } : b.k === 'N' ? N('info', 'The lock screen never names a university.') : b); },
  'Privacy and policies': i => { i.sub = 'What you may see, and what never'; i.b = i.b.map(b => b.k !== 'L' ? b : { ...b, h: 'Rules for you', r: [['Names, hours and pay', 'Closed to you, unless a university invites you'], ['Support visits', 'They end by themselves, and each one is written down'], ['Export or delete', 'Only the university can ask, and two people confirm'], ['Never stored', 'Student names, IDs, grades, or anyone\'s visa status'], ['Where it\'s kept', 'Google Cloud, in the United States']].map(r => [...r, 0]) }).map(b => b.k === 'F' ? F(['You read this', b.r.find(r => r[0] === 'You read this')?.[1] || 'Not yet']) : b); },
};
{ const f = PEOPLE.owner.f; PEOPLE.owner.f = () => { const t = f(); t.pages.set.tabs.forEach(q => { q[1] = q[1].filter(i => i.title !== 'Report a concern'); q[1].forEach(i => { if (OWNSET[i.title]) OWNSET[i.title](i); }); }); return t; }; }
// ---- the sign-in pages look like the first page: soft hills, one calm card
{ const f = auth; auth = () => f().replace('data-sc="auth">', () => `data-sc="auth">${HILLS}`); }
