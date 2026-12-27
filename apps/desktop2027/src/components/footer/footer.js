// Footer (R01 N8; shell board 1): Classic MFL, UPS Center, Discord, Mobile 2.0, About this data, Report an issue. Classic MFL (leaves Desktop 2.0, so it carries the external mark, XA-3), the phase list, the build, Messages, Report an issue.
// League addresses come from data/league_links.js. The review links (phase list, components, messages) appear only in the sample build.
import { h } from '../../lib/dom.js';
import { icon } from '../icons.js';
import { LEAGUE_LINKS } from '../../data/league_links.js';
import { classicFor } from '../rules/help_more.js';
import { LEAGUE as LOCAL_STANDINGS } from '../../data/league_now.js';

const out = (l) => h('a', { href: l.href, target: '_blank', rel: 'noopener noreferrer' }, l.label, ' ', icon('external'), h('span', { class: 'sr-only' }, ' (opens outside Desktop 2.0)'));
/** What was said on this page since it opened. Nothing here comes from another owner, and nothing is kept: signing in or out clears it. */
export const noticesWords = (n) => `Notices on this page (${n})`;
export function Footer({ build, messageCount = 0, onMessages, onReport }) {
  const report = h('button', { type: 'button', class: 'ubtn sm', id: 'ups-report-issue', on: { click: (e) => onReport && onReport(e.currentTarget) } }, 'Report an issue');
  const messages = h('button', { type: 'button', class: 'ubtn sm', id: 'ups-messages', on: { click: (e) => onMessages && onMessages(e.currentTarget) } }, noticesWords(messageCount));
  const about = h('a', { class: 'r', href: '#/build' }, `Build ${build.short} · ${build.dateLabel}`);
  const same = LOCAL_STANDINGS ? classicFor(location.hash) : null;
  const links = [out(LEAGUE_LINKS.lite), same && out({ label: `${same.label} on MFL`, href: same.href }), h('a', { href: '#/ups-center' }, 'UPS Center'), out(LEAGUE_LINKS.discord), out(LEAGUE_LINKS.mobile), h('a', { href: '#/build' }, 'About this data')];
  if (LOCAL_STANDINGS) return h('footer', { class: 'ufoot ufoot-shell' }, h('div', { class: 'ufoot-links' }, links, report, messageCount ? messages : null));
  return h('footer', { class: 'ufoot ufoot-shell' }, h('div', { class: 'ufoot-links' }, links),
    h('div', { class: 'ufoot-review' }, h('a', { href: '#/phases' }, 'Phase list'), h('a', { href: '#/library' }, 'Components'), h('a', { href: '#/reports' }, 'My reports'), messages, report, about));
}
