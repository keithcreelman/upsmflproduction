// The phone's bottom bar (Step 2, approved December 26, 2026): the four places an owner opens most and Menu, under the thumb. It takes the place of the header's nine
// destinations wherever they don't fit on the header's one row (fold.js), so phones, small tablets and high zoom all get it.
import { h } from '../../lib/dom.js';
import { barIcon } from '../icons.js';
import { destinationLabel } from '../marker/marker.js';
import { BAR } from '../../data/nav.js';
import { routeOf } from './header.js';

export function PhoneBar({ destinations, current, markers = {}, menuOpen = false, onMenu }) {
  if (!destinations.length) return null;
  const rest = destinations.filter((d) => !BAR.includes(d)), away = rest.includes(current), waiting = rest.some((d) => markers[d]?.length);
  return h('nav', { class: 'ubar', 'aria-label': 'Main pages' },
    BAR.filter((d) => destinations.includes(d)).map((d) => { const ms = markers[d] ?? []; return h('a', { class: 'ubar-i', href: '#/' + routeOf(d), 'aria-current': d === current ? 'page' : null, 'aria-label': ms.length ? destinationLabel(d, ms) : null, dataset: { key: 'b:' + d } }, barIcon(d), h('span', null, d), ms.length ? h('span', { class: 'ubar-dot', 'aria-hidden': 'true' }) : null); }),
    h('button', { type: 'button', class: `ubar-i${away ? ' is-here' : ''}`, 'aria-expanded': String(menuOpen), 'aria-label': away ? `Menu, you’re in ${current}` : null, dataset: { key: 'menu' }, on: { click: (e) => onMenu(e.currentTarget) } }, barIcon('Menu'), h('span', null, away ? current : 'Menu'), !away && waiting ? h('span', { class: 'ubar-dot', 'aria-hidden': 'true' }) : null));
}
