// Phone numbers of every country, typed in any way. The library knows the length and the pattern of each country.
const LPN = window.libphonenumber, CTRY = (() => { const n = new Intl.DisplayNames(['en'], { type: 'region' }); return LPN.getCountries().map(c => [c, n.of(c), `+${LPN.getCountryCallingCode(c)}`]).filter(q => q[1] !== q[0]).sort((a, b) => a[1].localeCompare(b[1])); })();
const ctryOf = k => CTRY.find(q => q[0] === (st.f[k + 'c'] || 'US')) || CTRY[0];
function phoneAt(k) { try { const p = LPN.parsePhoneNumberFromString(String(v(k) || '').trim().replace(/^(00|011)(?=[\s-]?[1-9])/, '+'), ctryOf(k)[0]); return p && p.isValid() ? p : null; } catch { return null; } }
const phoneSay = p => p.countryCallingCode === '1' ? `+1 ${p.nationalNumber.replace(/(\d{3})(\d{3})(\d{4})/, '$1 $2 $3')}` : p.formatInternational();
const TEL = (key, label1) => html(() => { const c = ctryOf(key); return `<div class="form telf"><label for="f-${key}c">Country<select id="f-${key}c" data-f="${key}c">${CTRY.map(q => `<option value="${q[0]}"${q[0] === c[0] ? ' selected' : ''}>${esc(q[1])} (${q[2]})</option>`).join('')}</select></label>${field([key, label1, 'tel', '']).replace('autocomplete="off"', 'autocomplete="tel" placeholder="Any format"')}</div>${LIVEP(() => { const p = phoneAt(key); return p ? `We will use ${phoneSay(p)}.` : 'Spaces, dashes and brackets are all fine.'; })}`; });
const LIVEP = f => { lives.push(f); return `<p class="tip" data-live="${lives.length - 1}" role="status">${esc(f())}</p>`; };
const phoneNo = (k, what = 'mobile number') => { const p = phoneAt(k), c = ctryOf(k); return p ? null : { keep: String(v(k) || '').trim() ? `This is not a complete number for ${c[1]}. Check the country and the number.` : `Enter your ${what}.`, at: k }; };
// A number that starts with + brings its own country
const phoneSave = k => { const p = phoneAt(k); if (p && p.country) st.f[k + 'c'] = p.country; return p ? phoneSay(p) : ''; };
