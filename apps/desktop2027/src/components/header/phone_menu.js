// What Menu in the phone's bottom bar opens: the nine destinations in the approved order, grouped as in the header, each with its marker and what it is for; then the
// utilities. The page the reader is in is marked.
import { h } from '../../lib/dom.js';
import { Marker, kindOf, markerSays } from '../marker/marker.js';
import { NAV, NAV_GROUPS } from '../../data/nav.js';
import { routeOf } from './header.js';

export function PhoneMenu({ destinations, current, markers = {}, utilities = [], page = null, onGo, onCalendar = null }) {
  const place = (d) => h('li', null, h('a', { class: 'ulink-row', href: '#/' + routeOf(d), 'aria-current': d === current ? 'page' : null, on: { click: onGo } }, h('b', null, d),
    (markers[d] || []).map((m) => [' ', Marker({ kind: kindOf(m), onSurface: true }), m.note ? h('span', { class: 'sr-only' }, markerSays(m)) : null]), NAV[d] ? h('small', null, NAV[d].purpose) : null));
  const group = (name, rows, cls = '') => h('div', { class: `phone-menu-g ${cls}`.trim() }, name ? h('p', { class: 'phone-menu-h', 'aria-hidden': 'true' }, name) : null, h('ul', { class: 'umenu', role: 'list', 'aria-label': name || null }, rows));
  return h('nav', { class: 'upn phone-menu', 'aria-label': 'Primary' },
    NAV_GROUPS.map(([name, all]) => { const list = all.filter((d) => destinations.includes(d)); return list.length ? group(name, list.map(place)) : null; }),
    utilities.length ? group('More', utilities.map((u) => h('li', null, u.id === 'calendar' && onCalendar ? h('button', { type: 'button', class: 'ulink-row', on: { click: onCalendar } }, h('b', null, u.label)) : h('a', { class: 'ulink-row', href: '#/' + u.id, 'aria-current': u.id === page ? 'page' : null, on: { click: onGo } }, h('b', null, u.label)))), 'is-more') : null);
}
