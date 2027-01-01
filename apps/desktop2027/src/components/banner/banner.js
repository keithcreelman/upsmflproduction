// Banners. ViewingAsBanner: a read-only banner naming the franchise being viewed (NA8 viewing). In F0 the franchise is a SIMULATED one
// chosen from a picker; it is never a real session, so the banner says so. PageBanner: stale / error / info / success lines.
import { h } from '../../lib/dom.js';
import { Identity } from '../identity/identity.js';

export function ViewingAsBanner({ franchise, onChange, recorded=false }) {
  return h('div', { class: 'uvab', role: 'region', 'aria-label': 'Viewing as' },
    Identity({ franchise, slot: 'accountMark' }),
    h('span', null, 'Viewing as ', h('b', null, franchise.name)),
    h('span', { class: 'ro' }, recorded?'Snapshot franchise · no owner sign-in':'Simulated franchise · read only'),
    h('span', { class: 'sp' }),
    onChange ? h('button', { type: 'button', class: 'ubtn sm', on: { click: onChange } }, 'Change franchise') : null);
}
/**
 * The band under the header on league data. The header above it always keeps the reader's own identity; this says whose team the page shows.
 *   kind 'viewing'  signed in, another team      'guest'  a team chosen with no sign-in      'out'  a team page with no sign-in and no choice
 * onStop, onChoose, onSignIn(opener). hidden: what is private to that team's owner and isn't shown.
 */
export function ViewingBand({ kind, franchise, hidden = [], tools = null, mine = '', onStop, onChoose, onSignIn }) {
  const own = kind !== 'out', btn = (label, run, key) => run ? h('button', { type: 'button', class: 'ubtn sm', dataset: { key }, on: { click: (e) => run(e.currentTarget) } }, label) : null;
  const small = own && globalThis.innerWidth < 600, asks = [btn('Choose a team', onChoose, 'band-choose'), btn('Sign in', onSignIn, 'band-signin'), btn(kind === 'viewing' ? 'Back to my team' : 'Stop viewing', onStop, 'band-stop')];
  return h('div', { class: `uvab uvab-band${small ? ' is-small' : ''}`, role: 'region', 'aria-label': own ? `Visiting ${franchise.name}, not your team` : 'Not signed in', dataset: { kind } },
    own ? h('span', { class: 'uvab-who' }, 'Visiting ', Identity({ franchise, slot: 'accountMark' }), ' ', h('b', null, franchise.name), kind === 'guest' ? h('span', { class: 'uvab-out' }, ' (you’re not signed in)') : small ? ' (not yours)' : mine ? ` (not your team: yours is ${mine})` : ' (not your team)') : h('span', { class: 'uvab-who' }, 'You’re not signed in. This page shows ', Identity({ franchise, slot: 'accountMark' }), ' ', h('b', null, franchise.name), ' as the whole league can see it.'),
    own ? h('span', { class: 'ro' }, 'Read-only') : null,
    own && (hidden.length || small) ? h('details', { class: 'uvab-hidden' }, h('summary', null, small ? 'Options' : 'What isn’t shown'), small ? [mine && kind !== 'guest' ? h('p', null, `This isn’t your team. Yours is ${mine}.`) : null, h('div', { class: 'uvab-asks' }, asks)] : null, hidden.length ? h('p', null, `Private to ${franchise.name}’s owner, so never shown here: `, hidden.map((x, i) => (i ? x[0].toLowerCase() + x.slice(1) : x)).join('; '), '. This page has only what the whole league can see.') : null) : null,
    tools, small ? null : h('span', { class: 'sp' }), small ? null : asks);
}
export const BANNER_KINDS = Object.freeze(['stale', 'error', 'unavail', 'success', 'info', 'proto']);
export function PageBanner({ kind = 'info', title, text, right }) {
  if (!BANNER_KINDS.includes(kind)) throw new Error(`PageBanner: unknown kind ${kind}`);
  return h('div', { class: `uban st-${kind}`, role: kind === 'error' ? 'alert' : null }, title ? h('span', { class: 't' }, title) : null, h('span', null, text), right ? h('span', { class: 'r' }, right) : null);
}
