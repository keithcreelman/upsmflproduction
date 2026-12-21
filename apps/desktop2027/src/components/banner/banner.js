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
export const BANNER_KINDS = Object.freeze(['stale', 'error', 'unavail', 'success', 'info', 'proto']);
export function PageBanner({ kind = 'info', title, text, right }) {
  if (!BANNER_KINDS.includes(kind)) throw new Error(`PageBanner: unknown kind ${kind}`);
  return h('div', { class: `uban st-${kind}`, role: kind === 'error' ? 'alert' : null }, title ? h('span', { class: 't' }, title) : null, h('span', null, text), right ? h('span', { class: 'r' }, right) : null);
}
