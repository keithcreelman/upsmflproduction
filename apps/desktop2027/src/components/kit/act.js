// The one way any page starts a league action: startAction({ id, args, opener }).
//   not connected → says so            signed out → the sign-in panel
//   checks fail   → the reason         checks pass → review, then one send, then a receipt (openAction in kit.js)
// Sending itself is switched off in src/live/actions.js and refused again by the site's relay; the last step then says so plainly.
import { h } from '../../lib/dom.js';
import { openDialog, openedFor } from '../dialog/dialog.js';
import { hereNow, movedOn, notHere } from '../../core/here.js';
import { StatePanel } from '../state/state.js';
import { openAction, LiveNotice } from './kit.js';
import { acceptOver } from './accept_over.js';
import { openSignIn } from '../league/sign_in.js';
import { LEAGUE } from '../../data/league_now.js';
import { setLeagueAnswers } from '../../data/league_answers.js';
import { cutStop, setCutReading } from '../../data/cut_window.js';
import { setWhose, whose, whoseChanged } from '../../core/whose.js';
import { capRoom } from '../../data/cap_room.js';
import { nowOr } from '../../data/today.js';
import { heldBy } from '../../data/tag_limits.js';
import { moneyExact, timeLabel } from '../../format/index.js';
import { HAS_TERMS, changedTerms } from './terms_changed.js';

let live = null, reread = null;
/** l: the page's live session. again: reads the league again and redraws the pages; asked after every send. */
export const setLive = (l, again = null) => {
  live = l; reread = again; setLeagueAnswers(l && l.connected ? held : null); setCutReading(l && l.connected ? () => heldRead('cutWindow') : null);
  setWhose(l?.connected ? () => { const s = l.session.current(); return s.signedIn ? s.fid : ''; } : null); if (l?.connected) l.session.subscribe?.(whoseChanged);
};
/** What was already read under that name, without asking. */
function held(name, args) { try { return live.reads.snapshot(name, args).data ?? null; } catch { return null; } }
/** Whether this copy can ask the league at all. */
export const connected = () => !!live && live.connected;
export const session = () => (live ? live.session.current() : { state: 'not_connected', signedIn: false, fid: '', why: '' });
export const canSend = () => !!live && !!live.actions && live.actions.sending();
/** Checks the sign-in again and, when nobody is signed in, opens the sign-in panel. */
export const askSignIn = async (opener) => { if (!connected()) return null; const s = await live.session.check(); return s.signedIn ? null : openSignIn({ live, opener }); };
/** Reads the league again and draws the pages again, when someone presses Try again. */
export const readAgain = () => (reread ? reread() : Promise.resolve(null));
/** The same read as it stands now, without asking: null when this copy isn't connected or has never read it. */
export function heldRead(name, args) { try { return live?.connected ? live.reads.snapshot(name, args) : null; } catch { return null; } }
/** One live read for a component: { state, data, readAt, why }, or null when this copy isn't connected. */
export const liveRead = (name, args, opts) => (live && live.connected ? live.reads.load(name, args, opts).catch(() => null) : Promise.resolve(null));
/** Asks the league for what a view of this owner's own team needs, once, and calls `then` if something new came back. Until then, and when nothing usable
 *  comes back, the view stays as it is. */
export function askLeague(franchiseId, name, args, then) {
  if (!session().signedIn || session().fid !== franchiseId) return;
  const before = held(name, args);
  liveRead(name, args).then((r) => { if (r?.data && r.data !== before && r.data.franchiseId === franchiseId) then(r.data); });
}
// Whether cuts are open, kept true on a page that stays open: asked when a page that offers a cut is drawn, again each minute there and when the tab is shown
// again. Whoever listens is told only when what would be said about cutting has changed. Until an answer is in, cuts are on hold (data/cut_window.js).
const CUTS_EVERY_MS = 60 * 1000, CUTS_RETRY_MS = 15 * 1000, cutListeners = new Set();
let cutsAsked = -Infinity, cutsAt = '', cutsSaid, cutsWatched = false;
/** fn(page): what can be said about cutting changed; page is the address that last asked. With a node, the listener is dropped once that node has left the page. */
export function onCutChange(fn, node = null) {
  for (const one of cutListeners) if (one.node && one.shown && !one.node.isConnected) cutListeners.delete(one);
  cutListeners.add({ fn, node, shown: false });
}
function readCuts(drawn) {
  cutsAsked = Date.now();
  liveRead('cutWindow').then(() => {
    const says = cutStop(); if (says === drawn && says === cutsSaid) return; cutsSaid = says;
    for (const one of cutListeners) { if (one.node && !one.node.isConnected) continue; one.shown = true; one.fn(cutsAt); }
  });
}
function watchCuts() {
  if (cutsWatched || typeof document === 'undefined') return; cutsWatched = true;
  const look = () => { if (!document.hidden && connected() && (location.hash === cutsAt || document.querySelector('.pp'))) readCuts(cutStop()); };
  setInterval(look, CUTS_EVERY_MS); document.addEventListener('visibilitychange', look);
}
/** Asks whether cuts are open, with nobody signed in. */
export function askCutWindow() {
  if (!connected()) return; watchCuts(); cutsAt = typeof location === 'undefined' ? '' : location.hash;
  const read = heldRead('cutWindow'), missed = read?.failed || read?.state === 'failed' || read?.state === 'unavailable';
  if (missed && Date.now() - cutsAsked < CUTS_RETRY_MS) return;   // a miss isn't asked again on every redraw
  const drawn = cutStop(); cutsSaid ??= drawn; readCuts(drawn);
}
const LOCKS_AGAIN_MS = 2 * 60 * 1000, LOCKS_OLD_MS = 15 * 60 * 1000; let locksAsked = -Infinity, lastNote = null;
/** Asks who is under a tag's limits, for every team and with nobody signed in. then(): who is held, or why, has changed. The note about the reading itself changes where it
 *  stands, so a page is never drawn again only for that. A miss is tried again two minutes on. */
export function askTagLimits(then) {
  if (!connected() || Date.now() - locksAsked < LOCKS_AGAIN_MS) return; locksAsked = Date.now();
  const before = heldBy(heldRead('tagLocks')?.data);
  liveRead('tagLocks').then(() => { const says = tagLimitsNote(); if (typeof document !== 'undefined') for (const el of document.querySelectorAll('[data-tag-note]')) say(el, says); if (heldBy(heldRead('tagLocks')?.data) !== before) then(); });
}
const say = (el, words) => { el.hidden = !words; el.textContent = words ? `${el.dataset.tagNote}${words}` : ''; };
/** tagLimitsNote in its place on a page: hidden while there is nothing to say. lead: what goes before the words, such as a space. */
export function TagNote(tag, cls, lead = '') { const el = h(tag, { class: cls, dataset: { tagNote: lead } }); say(el, tagLimitsNote()); return el; }
/** Said once on a page that offers an extension, an MYM or a tag, when the league's tag limits couldn't be read or are old. null when there is nothing to say. */
export function tagLimitsNote(read = heldRead('tagLocks')) {
  if (!read || read.state === 'not_connected') return null;
  if (read.state === 'loading' && !read.data) return lastNote;   // while it is asked again, what was true of the last try still is
  return lastNote = limitsWords(read);
}
function limitsWords(read) {
  if (!read.data) return 'Tag limits couldn’t be checked, so no extension, MYM or tag can be sent. You can still add one to a plan.';
  return nowOr(read.readAt) - read.readAt > LOCKS_OLD_MS ? `Tag limits were last read at ${timeLabel(read.readAt)} and may be out of date.` : null;
}
/** The one sentence under any group of action buttons. null when nothing needs saying. */
export function actionNote(franchiseId) {
  const s = session();
  if (!live || !live.connected) return 'This page isn’t connected to the league, so nothing can be checked or sent.';
  if (!s.signedIn) return 'Sign in to use these.';
  if (franchiseId && s.fid !== franchiseId) return 'You’re looking at another team. These work only for your own.';
  return canSend() ? null : 'You can review every step. Sending is off for now.';
}
/** Whether an action button is live for this team. */
export const canStart = (franchiseId) => !!live && live.connected && (!session().signedIn || !franchiseId || session().fid === franchiseId);

let effectOf = null;
/** f(id, args, fid, lines) -> what the move does to the contract, the cap and the limits, as nodes, or null. Set once by the Front Office, so every page's last step shows the same sum. */
export const setEffect = (f) => { effectOf = f; };
/** The action's own lines. The table under them already has each season's salary, so it isn't said twice. */
const linesOf = (lines, shown) => h('ul', { class: 'kit-lines' }, (shown ? lines.filter((t) => !/^\d{4}: \$[\d,]+$/.test(t)) : lines).map((t) => h('li', null, t)));
const effect = (id, args, lines) => { try { return effectOf?.(id, args, session().fid, lines) ?? null; } catch { return null; } };

// `estimate` is what this page already worked out ({ title, lines, confirm }). It is shown only when the league's own price can't be read here,
// is labeled as this site's own figure, and can never be sent: its last step is always "sending is off".
// restart: how to begin again once an owner has accepted an amount, for a page that wraps this (trade_parts.js).
// from: what was on the screen when the page or window the button is in was opened (core/here.js). It is compared before anything is checked and again before
// anything is sent, so a button from a page, team or window that has gone starts nothing.
export async function startAction({ id, args = {}, opener, estimate = null, restart = startAction, from = startedFrom(opener) }) {
  if (!live || !live.connected || !from) return null;
  if (notHere(from)) return tooLate(from, opener);
  if (!session().signedIn) {
    const s = await live.session.check(); if (!s.signedIn) return movedOn({ ...from, who: whose() }) ? null : openSignIn({ live, opener });
    if (from.who === '') from = Object.freeze({ ...from, who: whose() });   // who it is has only now become known
    if (notHere(from)) return tooLate(from, opener);
  }
  const wait = openDialog({ title: 'Checking…', returnFocus: opener, from, body: StatePanel({ kind: 'loading', title: 'Checking your roster, cap and the league’s rules…' }), actions: [{ label: 'Cancel', reason: 'cancel' }] });
  const plan = await live.actions.prepare(id, args);
  if (!wait.dialog.isConnected) return null;   // canceled while checking
  wait.close('go'); if (movedOn(from)) return tooLate(from, opener);
  from = hereNow();   // same page, team and person; the review below is made from the data as it is now
  const does = effect(id, args, (plan.ok ? plan : estimate)?.lines);
  // early: right, but MFL hasn't opened that season. The review shows what it would be; it can't be sent, and nothing says a request would be kept.
  if (!plan.ok && estimate && (plan.early || (/^This can’t be done here yet/.test(plan.why) && !canSend()))) return openAction({ title: estimate.title, opener, from, confirm: estimate.confirm, run: async () => (canSend() ? { outcome: 'refused', message: plan.why } : { outcome: 'sending_off' }),
    review: [linesOf(estimate.lines, does), does, plan.early ? h('p', null, h('strong', null, plan.why)) : null, h('p', { class: 'muted' }, (estimate.source || 'Worked out here from MFL’s contract.') + ' The league checks it again before anything is sent.'), LiveNotice(canSend())].flat().filter(Boolean) });
  // the league asks this owner to accept being over the cap by an exact amount: the same review again, with that amount accepted
  const askAgain = (ask) => acceptOver({ ask, opener, go: (accepted) => restart({ id, args: { ...args, accepted }, opener, estimate, from }) });
  if (!plan.ok && plan.ask) return askAgain(plan.ask);
  if (!plan.ok) return openDialog({ title: plan.pending ? 'Still pending' : 'This can’t be done now', returnFocus: opener, body: h('p', null, plan.why), actions: [{ label: 'Close', reason: 'cancel' }] });
  const sheet = openAction({ title: plan.title, opener, from, confirm: plan.confirm, run: async (why) => { const r = await sendAndReport(plan, why, HAS_TERMS.includes(id) ? () => changedTerms(plan, () => live.actions.prepare(id, args), () => restart({ id, args, opener, estimate, from })) : null); if (r.ask) setTimeout(() => { if (!sheet.dialog.isConnected || movedOn(from)) return; sheet.close('go'); askAgain(r.ask); }); return r; },
    review: [linesOf(plan.lines, does), does, LiveNotice(canSend())].flat().filter(Boolean) });
  return sheet;
}

/** What the button that starts a move belongs to: the window it is in, or the page. null when either has gone. */
function startedFrom(opener) { const of = openedFor(opener); return of === undefined ? hereNow() : of; }
const tooLate = (from, opener) => openDialog({ title: 'Open this again', returnFocus: opener, body: h('p', null, `${notHere(from)} Nothing was sent.`), actions: [{ label: 'Close', reason: 'cancel' }] });

// ---------- after a send: read the league again, and say what it changed ----------
const STATUS = [['ROSTER', 'Active roster'], ['INJURED_RESERVE', 'Injured reserve'], ['TAXI_SQUAD', 'Taxi squad']];
/** What a move can change, from the data every page reads: { room, counts }. room is null when it isn't known. */
export function standingOf(snapshot, franchiseId) {
  if (!snapshot || !franchiseId) return null;
  const cap = capRoom({ snapshot, franchiseId }), mine = snapshot.rosters.rows.filter((r) => r.franchiseId === franchiseId);
  return { room: cap && !cap.missing?.length && Number.isFinite(cap.room) ? cap.room : null, counts: STATUS.map(([s]) => mine.filter((r) => r.rosterStatus === s).length) };
}
const amount = (n) => (n === null ? 'not available' : `${n < 0 ? '−' : ''}${moneyExact(Math.abs(n))}`);
/** Receipt lines: only what changed, before and after. */
export function changes(before, after) {
  if (!before || !after) return [];
  return [...(before.room === after.room ? [] : [`Cap room: ${amount(before.room)} before, ${amount(after.room)} now.`]),
    ...STATUS.flatMap(([, name], i) => (before.counts[i] === after.counts[i] ? [] : [`${name}: ${before.counts[i]} before, ${after.counts[i]} now.`]))];
}
async function sendAndReport(plan, why, terms = null) {
  const fid = session().fid, before = standingOf(LEAGUE, fid), r = await live.actions.send(plan, why);
  if (r.outcome === 'refused' && terms && !r.ask) { const more = await terms(); return more ? { ...r, more } : r; }
  if (r.outcome !== 'confirmed' && r.outcome !== 'not_confirmed') return r;
  const read = reread ? await reread().catch(() => null) : null;   // the pages behind the receipt redraw from this same read
  const fresh = read && (read.state === 'ready' || read.state === 'partly'), at = timeLabel(Date.now());
  const lines = fresh ? changes(before, standingOf(LEAGUE, fid)) : ['This page couldn’t be updated afterward. Refresh it before you do anything else.'];
  return { ...r, lines: [...(r.lines ?? []), ...lines, `${r.outcome === 'confirmed' ? 'Confirmed' : 'Checked'} at ${at}.`] };
}
