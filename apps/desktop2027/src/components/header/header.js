// Header and navigation shell (NA1..NA15, G2-05). One component renders every page's header.
// Nine destinations in the approved order; Search, Alerts, account and (for a verified commissioner only) Commissioner are always visible;
// Calendar, Rules & Help and UPS Center fold into More only when space runs out. Folding is by measured space (see fold.js).
//
// Header({ destinations, current, markers, utilities, franchise, alerts, commissioner, handlers })
//   destinations: string[]            e.g. ['Home', 'Front Office', ...]
//   current: string | null            the destination that carries aria-current="page"
//   page: string | null               the open page's id, so Calendar, Rules & Help or UPS Center is marked while it is the page
//   markers: { [destination]: Array<'live'|'otc'|'open'|'dl' | { kind, note }> }
//   utilities: [{ id, label, fold }]  routes: #/<id>
//   franchise: { id, name }           the franchise being viewed (simulated in F0)
//   alerts: { state: 'pending'|'unchecked'|'none'|'count', n, show, label }       from headerCount()
//   commissioner: null | { n }        Only explicit simulated rehearsal passes {n, simulated:true}; no verified commissioner session exists
//   out: null | { checking }          nobody is signed in: the mark, Search, the utilities and Sign in, with destinations only when they are passed
//   compact: null | { note, name, franchise }  a phone on league data (approved Jan 1, 2027): the account button names the team on the page, says whose it is, and follows the
//                                     mark; Search and Alerts are icons. franchise null: no team was chosen
//   bar: true when the page has the bottom bar (phone_bar.js), which takes the destinations where one row can't hold them
//   handlers: { onSearch, onAlerts, onCalendar, onMore, onAccount, onCommissioner }  receive the clicked button as the opener
// States: signed-in view (simulated), alerts pending / count / unchecked / none, folded (any step), one row with the bottom bar (phones, small tablets and high zoom), or, with no bar, two-row and zoom-wrap.
import { h } from '../../lib/dom.js';
import { icon, barIcon } from '../icons.js';
import { Marker, destinationLabel, kindOf, markerSays } from '../marker/marker.js';
import { Identity } from '../identity/identity.js';
import { foldHeader } from './fold.js';
import { NAV, NAV_GROUPS } from '../../data/nav.js';
import { NAV_HINT, NavHint } from './section_menu.js';

export const routeOf = (name) => name.toLowerCase().replace(/\s+/g, '-');

/** One utility: a link to its page, or, for Calendar when its panel is offered, the button that opens the panel. */
const utilityWith = (handlers, open, page) => (u) => (u.id === 'calendar' && handlers.onCalendar
  ? h('button', { type: 'button', class: `ush-u ${u.fold}${open ? ' is-on' : ''}`, 'aria-expanded': String(open), 'aria-haspopup': 'dialog', 'aria-current': u.id === page ? 'page' : null, dataset: { key: 'u:calendar' }, on: { click: (e) => handlers.onCalendar(e.currentTarget) } }, u.label)
  : h('a', { class: `ush-u ${u.fold}`, href: `#/${u.id}`, 'aria-current': u.id === page ? 'page' : null, dataset: { key: 'u:' + u.id } }, u.label));

export function Header({ destinations, current, page = null, markers = {}, utilities = [], franchise, alerts, commissioner = null, handlers = {}, query = '', moreOpen = false, alertsOpen = false, acctOpen = false, calendarOpen = false, bar = false, out = null, compact = null }) {
  const utility = utilityWith(handlers, calendarOpen, page);
  const first = new Set(NAV_GROUPS.slice(1).map(([, list]) => list.find((d) => destinations.includes(d))));   // a thin line before each group
  const nav = destinations.flatMap((d) => {
    const ms = markers[d] || [];
    return [first.has(d) ? h('span', { class: 'ush-div', 'aria-hidden': 'true' }) : null, h('a', { href: `#/${routeOf(d)}`, 'aria-current': d === current ? 'page' : null, 'aria-expanded': bar && NAV[d] ? 'false' : null, 'aria-describedby': bar && NAV[d] ? NAV_HINT : null, 'aria-label': ms.length ? destinationLabel(d, ms) : null, title: ms.some((m) => m.note) ? ms.map(markerSays).join(', ') : null, dataset: { key: 'd:' + d } }, d, ms.map((m) => Marker({ kind: kindOf(m) })))];
  });
  const chip = compact ? h('button', { type: 'button', class: `ush-acct ush-chip${acctOpen ? ' is-on' : ''}`, 'aria-expanded': String(acctOpen), dataset: { key: 'acct' }, on: { click: (e) => handlers.onAccount && handlers.onAccount(e.currentTarget) } },
    compact.franchise ? h('span', { class: 'u-logo', 'aria-hidden': 'true' }, Identity({ franchise: compact.franchise, slot: 'headerLogo' })) : null,
    h('span', { class: 'ush-who' }, h('span', { class: 'ush-who-name' }, h('span', { class: 'ush-fn' }, compact.name), h('span', { 'aria-hidden': 'true' }, ' ', icon('chevron-down'))), h('small', { class: 'ush-note' }, compact.note)),
    h('span', { class: 'sr-only' }, ', team and account menu')) : null;
  const hdr = h('header', { class: compact ? 'ush is-compact' : 'ush', 'data-fold': '1', 'data-two': '1', 'data-bar': bar && destinations.length ? '1' : null },
    h('a', { class: 'ush-mark', href: '#/home', 'aria-label': 'UPS, Home', dataset: { key: 'mark' } }, 'UPS'),
    chip,
    destinations.length ? h('nav', { class: 'ush-nav', 'aria-label': 'Primary' }, nav, bar ? NavHint() : null) : null,
    h('span', { class: 'ush-brk', 'aria-hidden': 'true' }), h('span', { class: 'ush-sp' }));
  const search = query
    ? h('button', { type: 'button', class: 'ush-search is-query', 'aria-label': `Search: ${query}, esc to clear`, dataset: { key: 'search' }, on: { click: (e) => handlers.onSearch && handlers.onSearch(e.currentTarget) } }, h('b', null, query), h('kbd', null, ' esc'))
    : compact ? h('button', { type: 'button', class: 'ush-search', 'aria-label': 'Search', dataset: { key: 'search' }, on: { click: (e) => handlers.onSearch && handlers.onSearch(e.currentTarget) } }, barIcon('Search'))
    : h('button', { type: 'button', class: 'ush-search', 'aria-label': out && !destinations.length ? 'Search players, teams, rules' : 'Search', dataset: { key: 'search' }, on: { click: (e) => handlers.onSearch && handlers.onSearch(e.currentTarget) } }, icon('search'), h('span', { class: 'ush-st' }, out && !destinations.length ? ' Search players, teams, rules' : ' Search'), h('kbd', null, '/'));
  hdr.append(search);
  if (out) {   // signed out (board f08): no Alerts, no account and no commissioner, only the way in
    utilities.forEach((u) => hdr.append(utility(u)));
    hdr.append(h('button', { type: 'button', class: `ush-more${moreOpen ? ' is-on' : ''}`, 'aria-expanded': String(moreOpen), dataset: { key: 'more' }, on: { click: (e) => handlers.onMore && handlers.onMore(e.currentTarget) } }, 'More ', icon('chevron-down')));
    hdr.append(h('button', { type: 'button', class: 'ush-signin', dataset: { key: 'signin' }, on: { click: (e) => handlers.onSignIn && handlers.onSignIn(e.currentTarget) } }, out.checking ? 'Checking…' : 'Sign in'));
    return hdr;
  }
  const a = alerts || { state: 'pending', n: 0, label: 'Alerts, checking' };
  let cnt = null;
  if (a.state === 'pending') cnt = h('span', { class: 'ush-cnt is-pending', 'aria-hidden': 'true' }, ' …');
  else if (a.state === 'unchecked') cnt = [a.n ? h('span', { class: 'ush-cnt', 'aria-hidden': 'true' }, ' ', a.n) : null, h('span', { class: 'ush-cnt is-unchecked', 'aria-hidden': 'true', title: 'A check couldn’t run' }, ' ?')];
  else if (a.state === 'count') cnt = h('span', { class: 'ush-cnt', 'aria-hidden': 'true' }, ' ', a.show);
  hdr.append(h('button', { type: 'button', class: `ush-alerts${alertsOpen ? ' is-on' : ''}`, 'aria-label': a.label, 'aria-expanded': String(alertsOpen), 'aria-haspopup': 'dialog', dataset: { key: 'alerts' }, on: { click: (e) => handlers.onAlerts && handlers.onAlerts(e.currentTarget) } }, compact ? barIcon('Alerts') : 'Alerts', cnt));
  utilities.forEach((u) => hdr.append(utility(u)));
  hdr.append(h('button', { type: 'button', class: `ush-more${moreOpen ? ' is-on' : ''}`, 'aria-expanded': String(moreOpen), dataset: { key: 'more' }, on: { click: (e) => handlers.onMore && handlers.onMore(e.currentTarget) } }, 'More ', icon('chevron-down')));
  if (!compact) hdr.append(h('button', { type: 'button', class: `ush-acct${acctOpen ? ' is-on' : ''}`, 'aria-expanded': String(acctOpen), dataset: { key: 'acct' }, on: { click: (e) => handlers.onAccount && handlers.onAccount(e.currentTarget) } },
    h('span', { class: 'u-logo', 'aria-hidden': 'true' }, Identity({ franchise, slot: 'headerLogo' })), h('span', { class: 'ush-fn', 'aria-hidden': 'true', title: franchise.name }, ' ', franchise.name), h('span', { class: 'sr-only' }, `${franchise.name}, account menu`), h('span', { 'aria-hidden': 'true' }, ' ', icon('chevron-down'))));
  if (commissioner) {
    const label=commissioner.simulated?'Commissioner rehearsal':'Commissioner';
    const n = commissioner.n ? (commissioner.n > 99 ? '99+' : commissioner.n) : '';
    hdr.append(h('button', { type: 'button', class: `ush-cm${commissioner.here ? ' is-on' : ''}`, 'aria-current': commissioner.here ? 'page' : null, 'aria-label': `${label}${commissioner.n ? ', ' + n + ' items to handle' : ''}`, dataset: { key: 'cm' }, on: { click: (e) => handlers.onCommissioner && handlers.onCommissioner(e.currentTarget) } }, label, n ? h('span', { class: 'ush-cc', 'aria-hidden': 'true' }, ' ', n) : null));
  }
  return hdr;
}

/** Folds the header, and tells the page when the bottom bar has the destinations. */
function foldAndTell(el) { foldHeader(el); document.documentElement.toggleAttribute('data-bar', el.classList.contains('is-phone')); }
/** Replaces the header in `mount`, keeps keyboard focus on the same control, and folds by measured space. */
export function renderHeader(mount, props) {
  const active = document.activeElement && mount.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  const el = Header(props);
  mount.replaceChildren(el);
  if (active) { const t = mount.querySelector(`[data-key="${CSS.escape(active)}"]`); if (t) t.focus({ preventScroll: true }); }
  foldAndTell(el);
  return el;
}
export function installFolding(mount) {
  const run = () => { const el = mount.querySelector('header.ush'); if (el) foldAndTell(el); };
  let t = 0;
  addEventListener('resize', () => { clearTimeout(t); t = setTimeout(run, 30); });
  if (document.fonts) document.fonts.ready.then(run);
  if (window.ResizeObserver) new ResizeObserver(() => { clearTimeout(t); t = setTimeout(run, 30); }).observe(document.documentElement);
  return run;
}
