// The one way any page starts a league action: startAction({ id, args, opener }).
//   not connected → says so            signed out → the sign-in panel
//   checks fail   → the reason         checks pass → review, then one send, then a receipt (openAction in kit.js)
// Sending itself is switched off in src/live/actions.js and refused again by the site's relay; the last step then says so plainly.
import { h } from '../../lib/dom.js';
import { openDialog } from '../dialog/dialog.js';
import { StatePanel } from '../state/state.js';
import { openAction } from './kit.js';
import { openSignIn } from '../league/sign_in.js';

let live = null;
export const setLive = (l) => { live = l; };
/** Whether this copy can ask the league at all. */
export const connected = () => !!live && live.connected;
export const session = () => (live ? live.session.current() : { state: 'not_connected', signedIn: false, fid: '', why: '' });
export const canSend = () => !!live && !!live.actions && live.actions.sending();
/** One live read for a component: { state, data, readAt, why }, or null when this copy isn't connected. */
export const liveRead = (name, args, opts) => (live && live.connected ? live.reads.load(name, args, opts).catch(() => null) : Promise.resolve(null));
/** The one sentence under any group of action buttons. null when nothing needs saying. */
export function actionNote(franchiseId) {
  const s = session();
  if (!live || !live.connected) return 'This copy isn’t connected to the league, so nothing can be checked or sent.';
  if (!s.signedIn) return 'Sign in to use these.';
  if (franchiseId && s.fid !== franchiseId) return 'You’re looking at another team. These work only for your own.';
  return canSend() ? null : 'You can review every step. The final send is still switched off.';
}
/** Whether an action button is live for this team. */
export const canStart = (franchiseId) => !!live && live.connected && (!session().signedIn || !franchiseId || session().fid === franchiseId);

// `estimate` is what this page already worked out ({ title, lines, confirm }). It is shown only when the league's own price can't be read here,
// is labeled as this site's own figure, and can never be sent: its last step is always "sending is off".
export async function startAction({ id, args = {}, opener, estimate = null }) {
  if (!live || !live.connected) return null;
  if (!session().signedIn) { const s = await live.session.check(); if (!s.signedIn) return openSignIn({ live, opener }); }
  const wait = openDialog({ title: 'Checking…', returnFocus: opener, body: StatePanel({ kind: 'loading', title: 'Checking your roster, cap and the league’s rules…' }), actions: [{ label: 'Cancel', reason: 'cancel' }] });
  const plan = await live.actions.prepare(id, args);
  if (!wait.dialog.isConnected) return null;   // canceled while checking
  wait.close('go');
  if (!plan.ok && estimate && /^This can’t be done here yet/.test(plan.why) && !canSend()) return openAction({ title: estimate.title, opener, confirm: estimate.confirm, run: async () => ({ outcome: 'sending_off' }),
    review: [h('ul', { class: 'kit-lines' }, estimate.lines.map((t) => h('li', null, t))), h('p', { class: 'muted' }, (estimate.source || 'Worked out here from MFL’s contract.') + ' The league checks it again before anything is sent. Sending is switched off in this version.')] });
  if (!plan.ok) return openDialog({ title: 'This can’t be done now', returnFocus: opener, body: h('p', null, plan.why), actions: [{ label: 'Close', reason: 'cancel' }] });
  return openAction({ title: plan.title, opener, confirm: plan.confirm, run: () => live.actions.send(plan),
    review: [h('ul', { class: 'kit-lines' }, plan.lines.map((t) => h('li', null, t))), canSend() ? null : h('p', { class: 'muted' }, 'Sending is switched off in this version, so the last step changes nothing.')].filter(Boolean) });
}
