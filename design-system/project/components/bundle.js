/* @ds-bundle: {"format":4,"namespace":"Scheduler","components":[{"name":"GlassSurface"},{"name":"NavBar"},{"name":"Button"},{"name":"TextField"},{"name":"StatusBadge"},{"name":"SlotCard"},{"name":"WarningBanner"},{"name":"CheckInCode"}]} */
(function () {
  var React = window.React, h = React.createElement;
  var ICONS = {
    check: ['M20 6 9 17l-5-5'],
    x: ['M18 6 6 18', 'M6 6l12 12'],
    lock: ['M7 11V7a5 5 0 0 1 10 0v4', 'M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z'],
    alert: ['m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3', 'M12 9v4', 'M12 17h.01'],
    circle: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z'],
    user: ['M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2', 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z'],
    ban: ['M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20z', 'm4.9 4.9 14.2 14.2'],
    pin: ['M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0', 'M15 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0z'],
    external: ['M15 3h6v6', 'M10 14 21 3', 'M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6']
  };
  function Icon(props) {
    return h('svg', { className: 'sc-icon', viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' },
      ICONS[props.name].map(function (d, i) { return h('path', { key: i, d: d }); }));
  }
  var uid = 0;
  function nextId(prefix) { return prefix + (++uid); }
  function cx() { return Array.prototype.filter.call(arguments, Boolean).join(' '); }

  function Button(p) {
    var variant = p.variant || 'primary';
    var rest = Object.assign({}, p); delete rest.variant; delete rest.block; delete rest.className;
    return h('button', Object.assign({ type: 'button' }, rest, { className: cx('sc-btn', 'sc-btn--' + variant, p.block && 'sc-btn--block', p.className) }), p.children);
  }

  function TextField(p) {
    var id = React.useRef(p.id || nextId('sc-field-')).current;
    var helpId = id + '-help', errId = id + '-err';
    var describedBy = [p.error ? errId : null, p.help ? helpId : null].filter(Boolean).join(' ') || undefined;
    var rest = Object.assign({}, p); ['label', 'help', 'error', 'id', 'className'].forEach(function (k) { delete rest[k]; });
    return h('div', { className: cx('sc-field', p.className) },
      h('label', { className: 'sc-label', htmlFor: id }, p.label),
      h('input', Object.assign({ className: 'sc-input', id: id, 'aria-invalid': p.error ? 'true' : undefined, 'aria-describedby': describedBy }, rest)),
      p.help ? h('p', { className: 'sc-help', id: helpId }, p.help) : null,
      p.error ? h('p', { className: 'sc-error', id: errId }, h(Icon, { name: 'alert' }), h('span', null, p.error)) : null);
  }

  var STATUS = {
    open: ['Open', 'circle'], assigned: ['Assigned', 'user'], 'checked-in': ['Checked in', 'check'],
    'no-show': ['No check-in recorded', 'x'], cancelled: ['Cancelled', 'ban'], locked: ['Locked', 'lock']
  };
  function StatusBadge(p) {
    var s = STATUS[p.status] || STATUS.open;
    return h('span', { className: cx('sc-badge', 'sc-badge--' + p.status, p.className) }, h(Icon, { name: s[1] }), p.label || s[0]);
  }

  function GlassSurface(p) {
    var rest = Object.assign({}, p); ['as', 'strength', 'className', 'children'].forEach(function (k) { delete rest[k]; });
    return h(p.as || 'div', Object.assign({}, rest, { className: cx('sc-glass', p.strength === 'strong' && 'sc-glass--strong', p.className) }), p.children);
  }

  function NavBar(p) {
    return h(GlassSurface, { as: 'header', strength: 'strong', className: cx('sc-navbar', p.className) },
      h('h1', { className: 'sc-navbar__title' }, p.title),
      p.actionLabel ? h('button', { type: 'button', className: 'sc-navbar__action', onClick: p.onAction }, p.actionLabel) : null);
  }

  function SlotCard(p) {
    var left = p.slotsLeft;
    var hasLeft = typeof left === 'number';
    var openState = React.useState(false), open = openState[0], setOpen = openState[1];
    var headId = React.useRef(nextId('sc-slot-')).current;
    var leftText = hasLeft ? h('strong', null, left > 0 ? left + (left === 1 ? ' slot left' : ' slots left') : 'No slots left') : null;
    var place = p.place;
    var actions = p.actions || (p.onClaim && left > 0 ? [{ label: 'Claim slot', onClick: p.onClaim, ariaLabel: 'Claim a slot for ' + p.name }] : []);
    var chip = p.courseCode ? h('span', { className: 'sc-chip' }, h('span', { className: 'sc-chip__dot', 'aria-hidden': 'true' }), p.courseCode) : null;
    var inner = [
      h('div', { className: 'sc-card__head', key: 'h' },
        h('h3', { className: 'sc-card__title', id: headId }, p.name),
        p.status ? h(StatusBadge, { status: p.status, label: p.statusLabel }) : null),
      chip ? h('p', { className: 'sc-card__meta', key: 'c' }, chip) : null,
      h('p', { className: 'sc-card__meta', key: 'w' }, p.when),
      place
        ? h('p', { className: 'sc-card__meta sc-card__place', key: 'p' }, h(Icon, { name: 'pin' }), h('span', null, place.text),
            place.mapHref ? h('a', { className: 'sc-card__map', href: place.mapHref, target: '_blank', rel: 'noopener noreferrer', 'aria-label': place.mapAria }, place.mapLabel || 'Map', h(Icon, { name: 'external' })) : null,
            leftText ? h('span', { className: 'sc-card__slots' }, ' \u00b7 ', leftText) : null)
        : p.truncateRoom
        ? h('p', { className: 'sc-card__meta sc-card__meta--row', key: 'r' }, h('button', { type: 'button', className: 'sc-truncate-toggle', 'aria-expanded': open ? 'true' : 'false', title: p.room, onClick: function () { setOpen(!open); } }, h('span', { className: 'sc-truncate', 'aria-hidden': 'true' }, p.room), h('span', { className: 'sc-visually-hidden' }, p.room + (open ? '' : ', show full name'))), leftText ? h('span', { className: 'sc-card__slots' }, ' \u00b7 ', leftText) : null)
        : h('p', { className: 'sc-card__meta', key: 'r' }, p.room, leftText ? ' \u00b7 ' : null, leftText),
      p.children
    ].concat(actions.map(function (a, i) {
      return h(Button, { key: 'a' + i, block: true, variant: a.variant, disabled: a.disabled, onClick: a.onClick, 'aria-label': a.ariaLabel }, a.label);
    }));
    var attrs = { className: cx('sc-card', p.courseTone && 'sc-card--course', p.className), 'aria-labelledby': headId, 'data-course': p.courseTone ? String(p.courseTone) : undefined };
    if (p.variant === 'glass') return h(GlassSurface, Object.assign({ as: 'article', strength: 'strong' }, attrs), inner);
    return h('article', attrs, inner);
  }

  function WarningBanner(p) {
    var id = React.useRef(p.id || nextId('sc-warn-')).current;
    var checked = p.checked;
    return h('section', { className: cx('sc-banner', p.className), 'aria-labelledby': id + '-t' },
      h('div', { className: 'sc-banner__head' }, h(Icon, { name: 'alert' }),
        h('p', { className: 'sc-banner__text', id: id + '-t' }, p.children)),
      h('label', { className: 'sc-check' },
        h('input', { type: 'checkbox', checked: !!checked, onChange: p.onChange }),
        h('span', null, p.confirmLabel || 'I understand and still want to claim this slot.')),
      h(Button, { block: true, disabled: !checked, onClick: p.onConfirm }, p.actionLabel || 'Claim anyway'));
  }

  function CheckInCode(p) {
    var total = p.totalSeconds || 60;
    var s = p.secondsLeft == null ? total : p.secondsLeft;
    var code = String(p.code);
    var shown = code.slice(0, 3) + ' ' + code.slice(3);
    var expired = s <= 0;
    var label = p.label || (p.isaName ? 'Check-in code for ' + p.isaName : 'Check-in code');
    return h('section', { className: cx('sc-code', p.className), 'aria-label': label },
      h('p', { className: 'sc-code__label' }, label),
      h('p', { className: 'sc-code__digits', role: 'img', 'aria-label': p.digitsLabel || code.split('').join(' ') }, shown),
      p.children ? h('div', { className: 'sc-code__extra' }, p.children) : null,
      h('div', { className: 'sc-code__track', role: 'progressbar', 'aria-label': 'Time left', 'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': Math.max(0, s), 'aria-valuetext': expired ? 'Expired' : s + ' seconds left' },
        h('div', { className: 'sc-code__bar', style: { width: Math.max(0, s) / total * 100 + '%' } })),
      h('p', { className: 'sc-code__time' }, p.timeText || (expired ? 'This code has expired. Get a new one.' : 'This code expires in ' + s + ' seconds.')));
  }

  window.Scheduler = Object.assign(window.Scheduler || {}, { GlassSurface: GlassSurface, NavBar: NavBar, Button: Button, TextField: TextField, StatusBadge: StatusBadge, SlotCard: SlotCard, WarningBanner: WarningBanner, CheckInCode: CheckInCode });
})();
