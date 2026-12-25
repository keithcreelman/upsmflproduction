// The one step where an owner accepts that a trade puts the team over the cap. It never blocks: it names the exact amount, and the answer holds for that amount only.
// Used before a review when the page or the league asks, and after a send when the league's own figure turned out to be another one.
import { h } from '../../lib/dom.js';
import { openDialog } from '../dialog/dialog.js';
import { moneyExact } from '../../format/index.js';

export const acceptText = (year, amount) => `I accept being over the ${year} cap by ${moneyExact(amount)}`;
/** ask: { year, amount, was, off, may }. was: the other amount accepted before, if any. off: the cap doesn't apply now and the league asks anyway. may: whether it applies now isn't settled.
 *  go(amount) runs once the box is ticked. */
export function acceptOver({ ask, opener, go }) {
  const box = h('input', { type: 'checkbox', id: 'accept-over', 'aria-describedby': 'accept-over-error' }), error = h('p', { class: 'bid-error', id: 'accept-over-error', role: 'alert' });
  const sheet = openDialog({ title: 'Accept being over the cap', returnFocus: opener, initial: '#accept-over', body: h('div', { class: 'kit-action' },
    h('p', null, `This trade puts your team over the ${ask.year} cap by `, h('strong', null, moneyExact(ask.amount)), '. It can still go through.'),
    ask.was ? h('p', null, `You accepted ${moneyExact(ask.was)} before. The league’s amount is ${moneyExact(ask.amount)}, so it’s asked again.`) : null,
    ask.off ? h('p', null, 'The cap doesn’t apply now, but the league still asks for this.') : null,
    ask.may ? h('p', null, 'The cap may apply during the Free Agent Auction, so this is still asked.') : null,
    h('label', { class: 'check' }, box, ` ${acceptText(ask.year, ask.amount)}`), error),
  actions: [{ label: 'Cancel', reason: 'cancel' }, { label: 'Continue', variant: 'pri', keepOpen: true, onClick: () => {
    if (!box.checked) { error.textContent = 'Tick the box to accept this amount first.'; return box.focus(); }
    sheet.close('go'); return go(ask.amount);
  } }] });
  return sheet;
}
