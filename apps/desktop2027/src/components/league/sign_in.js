// Sign-in, one panel everywhere: who you are, how to sign in, how to sign out. It never shows or asks for a password.
import { h } from '../../lib/dom.js';
import { openDialog } from '../dialog/dialog.js';
import { signInBookmark } from '../../live/client.js';
import { SIM_FRANCHISES } from '../../data/sim_franchises.js';

export const teamName = (fid) => SIM_FRANCHISES.find((f) => f.id === fid)?.name || null;
export function sessionLine(s) {
  if (s.state === 'signed_in') return `Signed in as ${teamName(s.fid) || 'your team'}`;
  return s.why || 'Not signed in.';
}
export function openSignIn({ live, opener, site = location.origin }) {
  const s = live.session.current();
  const steps = h('ol', { class: 'ulist' },
    h('li', null, h('span', null, 'Drag this to your bookmarks bar: ', h('a', { class: 'ubtn', href: signInBookmark(site), on: { click: (e) => e.preventDefault() } }, 'Open UPS signed in'))),
    h('li', null, h('span', null, 'Open the UPS league on MFL, signed in as usual.')),
    h('li', null, h('span', null, 'Click the bookmark. You come back here as your own team.')));
  const body = !live.connected ? [h('p', null, 'This copy isn’t connected to the league, so there is nothing to sign in to.')]
    : s.signedIn ? [h('p', null, sessionLine(s) + '.'), h('p', { class: 'muted' }, 'Lineups, bids and trades can’t be sent from here yet.')]
      : [s.state === 'signed_out' ? null : h('p', { role: 'status' }, sessionLine(s)), steps, h('p', { class: 'muted' }, 'You never type your password here.')];
  const actions = live.connected && s.signedIn ? [{ label: 'Sign out', onClick: () => live.session.signOut() }, { label: 'Close', reason: 'cancel' }]
    : [{ label: 'Close', reason: 'cancel' }, ...(live.connected && s.state === 'check_failed' ? [{ label: 'Try again', variant: 'pri', onClick: () => live.session.check() }] : [])];
  return openDialog({ title: s.signedIn ? 'Your sign-in' : 'Sign in with MFL', returnFocus: opener, body: body.filter(Boolean), actions });
}
