// The one way a pending transaction leaves the list without MFL showing it: its owner looked, or the commissioner settled it. It changes this list and nothing else.
import { h } from '../../lib/dom.js';
import { openDialog } from '../dialog/dialog.js';
import { readAgain } from '../kit/act.js';
import { pending, CONTRACT_SENDS } from '../../live/pending.js';
import { button, say } from './desk.js';

const still = (d, id) => pending.list(d.me).some((r) => r.id === id && r.state === 'pending');
export function SettleButton(d, send) {
  const contract = CONTRACT_SENDS.includes(send.action), ends = contract ? 'It didn’t go through' : 'Clear it';
  const open = (e) => { const opener = e.currentTarget, box = openDialog({ title: `Still pending: ${send.title}`, returnFocus: opener,
    body: [h('p', null, contract ? 'Clear this only after the commissioner has told you it didn’t go through. Until then, no other contract move can be sent for this player.' : 'Look on MFL first. Clear this once you know whether it’s there. Until then, the same thing can’t be sent again.'), h('p', { class: 'muted' }, 'MFL is read once more before anything is cleared. Clearing it changes only this list.')],
    actions: [{ label: 'Leave it pending', reason: 'cancel' }, { label: ends, variant: 'pri', keepOpen: true, onClick: async () => { box.setBusy(true); try { await readAgain(); } catch { /* MFL can't be read: the owner's own word still stands */ } box.setBusy(false); box.close('go');
      if (still(d, send.id)) { pending.settleByHand(d.me, send.id); say(`Cleared: ${send.title}.`); } else say(`MFL shows it now: ${send.title}.`); } }] }); };
  return button('Settle', open, { variant: 'sm', fk: `pl-settle-${send.id}`, name: `Settle: ${send.title}` });
}
