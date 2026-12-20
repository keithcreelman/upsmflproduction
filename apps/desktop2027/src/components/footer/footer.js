// Footer: Classic MFL (leaves Desktop 2.0, so it carries the external mark, XA-3), the phase list, the build, Messages, Report an issue.
// Classic MFL has no address in F0: a league address is a league value (GC-1) and arrives from configuration, so it reads "Not available".
import { h } from '../../lib/dom.js';
import { icon } from '../icons.js';

export function Footer({ build, messageCount = 0, onMessages, onReport }) {
  return h('footer', { class: 'ufoot ufoot-shell' },
    h('div', { class: 'ufoot-links' },
      h('span', { class: 'muted', title: 'Not connected in this test site' }, 'Classic MFL ', icon('external'), ' · unavailable'),
      h('a', { href: '#/ups-center' }, 'UPS Center'),
      h('span', { class: 'muted', title: 'Not connected in this test site' }, 'Discord ', icon('external'), ' · unavailable'),
      h('span', { class: 'muted', title: 'Not connected in this test site' }, 'Mobile 2.0 · unavailable'),
      h('a', { href: '#/build' }, 'About this data')),
    h('div', { class: 'ufoot-review' },
      h('a', { href: '#/phases' }, 'Phase list'),
      h('a', { href: '#/library' }, 'Components'),
      h('a', { href: '#/reports' }, 'My reports'),
      h('button', { type: 'button', class: 'ubtn sm', id: 'ups-messages', on: { click: (e) => onMessages && onMessages(e.currentTarget) } }, `Messages (${messageCount})`),
      h('button', { type: 'button', class: 'ubtn sm', id: 'ups-report-issue', on: { click: (e) => onReport && onReport(e.currentTarget) } }, 'Report an issue'),
      h('a', { class: 'r', href: '#/build' }, `Build ${build.short} · ${build.dateLabel}`)));
}
