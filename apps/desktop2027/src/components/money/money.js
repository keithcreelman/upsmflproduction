// Money cells and cap figures (CR4, CR-A3, C1-Q3, G2-02). The one rule: an unknown amount is never $0.
// Money({ value, compact?, unknown? })     value: finite number (a real 0 reads $0) or anything else -> Not available / Not verified
// CapFigure({ label, value, year, status, bound?, unknown?, linkTo? })
//   status: confirmed | provisional | projected | notAvailable ("Estimate" is never a cap status, XA-2)
//   bound: 'atLeast' | 'atMost' for incomplete data and upper bounds ("At most $41,500")
//   linkTo: { label, route }  shown when the figure cannot be answered, so the page links to Front Office instead (XA-19)
import { h } from '../../lib/dom.js';
import { amountOrUnknown, capFigure, isAmount, SEP } from '../../format/index.js';
import { Label } from '../label/label.js';

export function Money({ value, compact = false, unknown = 'notAvailable' }) {
  const known = isAmount(value);
  return h('span', { class: `num money${known ? '' : ' is-unknown'}`, 'data-known': known ? 'yes' : 'no' }, amountOrUnknown(value, { compact, unknown }));
}
export function CapFigure({ label, value, year, status, bound, unknown = 'notAvailable', linkTo, compact = false, href }) {
  const text = capFigure(value, { status, year, bound, unknown, compact });
  const parts = text.split(SEP);
  const known = isAmount(value) && status !== 'notAvailable';
  const cls = known ? (status === 'projected' ? 'projected' : '') : 'notavail';
  const word = { confirmed: 'actual', provisional: 'provisional', projected: 'provisional' }[status];
  const ctx = h('span', { class: 'ctx' }, String(year), known ? Label({ family: 'data', value: word, text: parts[2] }) : null,
    !known && linkTo ? h('a', { class: 'ulink', href: href || '#/' + linkTo.route }, `${linkTo.label} `, '→') : null);
  return h('span', { class: `capfig ${cls}`.trim() }, h('span', { class: 'lbl' }, label), h('span', { class: 'amt' }, parts[0]), ctx);
}
