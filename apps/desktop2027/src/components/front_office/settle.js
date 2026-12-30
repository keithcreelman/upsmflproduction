// The one button a pending send has: MFL is read once more, and what it shows decides. Nobody can clear one by saying so, and nothing is sent again from here.
import { openDialog } from '../dialog/dialog.js';
import { h } from '../../lib/dom.js';
import { liveRead, readAgain } from '../kit/act.js';
import { pending, sortOf } from '../../live/pending.js';
import { button, say } from './desk.js';

const of = (d, id) => pending.list(d.me).find((r) => r.id === id) ?? null;
/** What an owner can do about one MFL never shows. */
const ELSE = { contract: 'If MFL never shows it, the commissioner settles it. Tell them what you sent and when.', own: 'If MFL never shows how it ended, the commissioner settles it.', other: 'If two checks well apart both show it didn’t happen, it comes off by itself and you can send it again.' };
export const wayOut = (send) => (send.deal?.kind === 'accept' ? ELSE.own : ELSE[(send.sort ?? sortOf(send)) === 'contract' ? 'contract' : 'other']);
/** What one more look at MFL came to, in words. */
const ended = (send, now) => (!now ? `${send.title}: this player is on another team now, so it’s off your list. Nothing says it went through.` : now.state === 'completed' ? `Completed. MFL shows it: ${send.title}.` : now.state === 'not_made' ? `It didn’t happen: ${send.title}. MFL still shows it as it was, so you can send it again.` : null);
export function CheckButton(d, send) {
  const look = async (e) => {
    const opener = e.currentTarget; opener.disabled = true; opener.setAttribute('aria-busy', 'true');
    const read = await Promise.all([readAgain(), ...(send.bids ? [liveRead('myBids', {}, { force: true })] : []), ...(send.offerId || send.deal ? [liveRead('myOffers', {}, { force: true })] : [])]).then(() => true, () => false);
    opener.disabled = false; opener.removeAttribute('aria-busy'); const now = of(d, send.id), text = ended(send, now); if (text) { say(text); return; }
    openDialog({ title: `Still pending: ${send.title}`, returnFocus: opener, body: [h('p', null, read ? 'MFL was read just now and doesn’t show how it ended. That doesn’t mean it failed.' : 'MFL couldn’t be read just now, so nothing has changed here.'), h('p', { class: 'muted' }, wayOut(send))], actions: [{ label: 'Close', reason: 'cancel' }] });
  };
  return button('Check MFL again', look, { variant: 'sm', fk: `pl-check-${send.id}`, name: `Check MFL again: ${send.title}` });
}
