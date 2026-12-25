// What a phone's Menu button opens: the nine destinations in the approved order, each with its marker, the page the reader is in, then the utilities.
import { h } from '../../lib/dom.js';
import { Marker, kindOf, markerSays } from '../marker/marker.js';
import { routeOf } from './header.js';

export function PhoneMenu({ destinations, current, markers = {}, utilities = [], onGo, onCalendar = null }) {
  const row = (...x) => h('li', null, x);
  return h('nav', { class: 'upn is-narrow phone-menu', 'aria-label': 'Primary' },
    h('ul', { class: 'umenu', role: 'list' }, destinations.map((d) => row(h('a', { class: 'ulink-row', href: '#/' + routeOf(d), 'aria-current': d === current ? 'page' : null, on: { click: onGo } }, d,
      (markers[d] || []).map((m) => [Marker({ kind: kindOf(m), onSurface: true }), m.note ? h('span', { class: 'sr-only' }, markerSays(m)) : null]))))),
    h('ul', { class: 'umenu phone-menu-more', role: 'list' }, utilities.map((u) => row(u.id === 'calendar' && onCalendar ? h('button', { type: 'button', class: 'ulink-row', on: { click: onCalendar } }, u.label) : h('a', { class: 'ulink-row', href: '#/' + u.id, on: { click: onGo } }, u.label)))));
}
