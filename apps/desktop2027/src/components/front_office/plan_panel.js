// The pieces every page of the plan shares: what the rules say about it, whose it is, where it is kept, and the line along the bottom of a phone.
import { h, $ } from '../../lib/dom.js';
import { openDialog } from '../dialog/dialog.js';
import { askSignIn, session } from '../kit/act.js';
import { SavedLine, Elsewhere, savedAccount } from '../kit/saved.js';
import { whose } from '../../core/whose.js';
import { countWords, shortWords, button, select, at, midway, tagCounted } from './desk.js';
import { keepPlace } from '../../lib/keep_place.js';

// ---------- what the rules say ----------
export const Checks = (d) => {
  const { stop, asks, warn, info } = d.x, list = (l) => h('ul', null, l.map((t) => h('li', null, t)));
  return [stop.length ? h('div', { class: 'fo-check is-bad' }, h('b', null, 'This can’t stand as it is'), list(stop)) : null,
    asks.length ? h('details', { class: 'fo-check is-ask', open: (asks.length < 3 && innerWidth > 820) || null }, h('summary', null, asks.length === 1 ? 'One rule isn’t settled' : `${asks.length} rules aren’t settled`), list(asks)) : null,
    warn.length ? h('div', { class: 'fo-check' }, h('b', null, 'Check'), list(warn)) : null,
    info.length ? h('div', { class: 'fo-check is-info' }, h('b', null, 'For information'), list(info)) : null];
};
/** What was left out or changed when the plans were read back, until the owner has seen it. */
/** Nobody is signed in, so nothing anyone saved is shown. */
const Away = (d) => { if (!d.book.away) return null; const s = session(), checking = s.state === 'checking'; return h('div', { class: 'fo-check fo-away' }, h('b', null, checking ? 'Checking your sign-in…' : 'Sign in to see your saved scenarios'),
  h('p', null, `${s.state === 'signed_out' || checking ? '' : `${s.why} `}Scenarios show only to the person who made them. What you plan now is gone when you close or reload this page.`), checking ? null : button('Sign in with MFL', (e) => askSignIn(e.currentTarget), { fk: 'fo-sign-in' })); };
const TwoTabs = (d) => (d.book.news.length ? h('div', { class: 'fo-check fo-tabs' }, h('b', null, 'Changed in two tabs'), h('ul', null, d.book.news.map((t) => h('li', null, t))), button('Got it', () => d.book.seenNews(), { fk: 'fo-tabs' })) : null);
/** Somebody signed in, looking at a team that isn't theirs. Plans belong to the person who made them, so nothing beside that team's page may read as its plan. */
export const looking = (d) => { const who = whose(); return !!who && who !== d.me; };
/** The page can't be shown as the reader's own team: it is somebody else's, or nobody is signed in and whose it is isn't known. "My plan" is said only where it is theirs. */
export const notMine = (d) => { const who = whose(); return who !== null && who !== d.me; };
/** On the plan pages of a team that isn't the reader's: whose work this is. */
export const WhosePlan = (d) => (looking(d) ? h('div', { class: 'fo-check fo-whose' }, h('b', null, `Your own what-if for ${d.teamOf(d.me)}`), h('p', null, 'An owner’s scenarios are private to them. Nothing here comes from theirs, and they can’t see this.')) : null);
/** What the owner should know about the plans shown here before working in them. */
export const Notices = (d) => [Away(d), Lost(d), TwoTabs(d), Elsewhere(inBook(d))];
/** The things kept in this plan book: only the signed-in owner's own are on the account. */
const inBook = (d) => (u) => whose() === d.me && u.for_season === String(d.next) && ['plan', 'scenario', 'check'].includes(u.kind);
const Lost = (d) => (d.book.lost.length ? h('div', { class: 'fo-check fo-lost' }, h('b', null, 'Not everything you saved could be kept'), h('ul', null, d.book.lost.map((t) => h('li', null, t))), button('Got it', () => d.change(() => d.book.seenLost()), { fk: 'fo-lost' })) : null);
/** A plan's name. The one every plan starts with says "My", which nobody can say of another owner's team, or when nobody is signed in. */
export const planName = (d, p) => (p.n === 'My plan' && notMine(d) ? 'What-if' : p.n);
/** The same scenarios as a menu, for the auction page. The Cap Plan has its own selector (workspace.js). */
export const PlanSelect = (d, id) => select(id, 'Scenario', d.book.plans.map((p) => { const all = d.statusOf(p), s = p.moves.length || all?.key !== 'unknown' ? all : null; return [p.id, `${planName(d, p)} (${d.counted(p).moves.length})${s ? `, ${midway(s.text)}` : ''}`]; }), d.book.plan.id, (v) => d.change(() => d.book.open(v), () => `“${d.book.plan.n}” is open.`));
export const UndoRedo = (d) => [button('Undo', d.undo, { disabled: !d.book.canUndo, fk: 'fo-undo' }), button('Redo', d.redo, { disabled: !d.book.canRedo, fk: 'fo-redo' })];
export const keptWords = (d) => [SavedLine(d.book.kept ? 'Saved in this browser.' : 'This browser won’t keep it after this visit.', inBook(d)), savedAccount() ? ' None of these moves is sent to MFL.' : ' Nothing here is sent.'];

/** Beside the plan: who can read it, how to delete it, and what this privacy can't do. */
export const Privacy = (d) => { const who = whose(), account = savedAccount(); return h('details', { class: 'fo-how fo-private' }, h('summary', null, 'Who can see this scenario'),
  h('p', null, who === null ? 'Nobody is signed in here, so anyone who uses this browser sees it.' : 'On this site, only the person who made it, signed in. No other owner sees it, and neither does the commissioner.'),
  h('p', null, `To delete it, press the scenario’s name at the top, then Delete. ${d.book.kept ? 'Undo brings it back until you close or reload the page. ' : ''}Saved versions are separate copies: delete each one under Saved versions.`),
  h('p', null, `${account ? 'It’s also kept on the league’s server for your sign-in, where the person who runs the server could reach it. ' : ''}In this browser it isn’t locked with a password, so somebody else using the same browser profile could find it. Clearing this site’s data in the browser deletes it there.`)); };

// ---------- along the bottom of a phone ----------
// There is no room for a plan beside a page here, so one line stays along the bottom while the owner decides, and opens the whole plan.
const ROOM_FROM = 1000;
let sheet = null, sheetOpen = null;
const put = (top) => { if (!sheet) { sheet = new CSSStyleSheet(); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]; } sheet.replaceSync(`:root{--ups-office-top:${top}px}`); };
/** get(): the desk as it is now. fill(d): the plan itself, for the sheet. shown: whether this page has a plan to keep in view. -> { host, draw } */
export function PlanBarBelow(page, get, { shown, fill }) {
  const host = h('div', { class: 'fo-below' }), top = () => Math.round(Math.max(0, ...['#ups-header', '#ups-ribbon'].map((id) => $(id)).filter(Boolean).map((n) => n.getBoundingClientRect().bottom)));
  const wanted = () => shown && innerWidth <= ROOM_FROM && !notMine(get()); let on = false;
  function draw() {
    put(top()); on = wanted(); if (!on) { host.replaceChildren(); return; }
    const d = get(), plan = d.counted(d.book.plan), n = plan.moves.length, status = d.statusOf(d.book.plan), wrong = status && (n || status.key !== 'unknown') ? `, ${midway(status.text)}` : '';
    keepPlace(host, null, () => host.replaceChildren(h('button', { type: 'button', class: 'fo-bottom', 'data-fk': 'fo-bottom', on: { click: (e) => openSheet(e.currentTarget) } }, h('span', null, h('b', null, d.book.plan.n), h('small', null, (n ? countWords(n) : 'no moves') + wrong)), h('span', null, h('b', null, shortWords(d.x.room[1])), h('small', null, `room in ${d.next}${tagCounted(d.x) ? ', tag estimated' : ''}`)))));
    if (sheetOpen?.isConnected) fillSheet();
  }
  const fillSheet = () => keepPlace(sheetOpen, sheetOpen, () => sheetOpen.replaceChildren(...[fill(get())].flat(5).filter(Boolean)));
  function openSheet(opener) { sheetOpen = h('div', { class: 'fo-sheet' }); fillSheet(); const leave = () => dlg.close('moved'), dlg = openDialog({ title: `In “${get().book.plan.n}”`, returnFocus: opener, body: sheetOpen, actions: [{ label: 'Close' }], onClose: () => { sheetOpen = null; removeEventListener('hashchange', leave); } }); addEventListener('hashchange', leave); }
  const stop = () => { removeEventListener('resize', shape); removeEventListener('scroll', scrolled); }, shape = () => { if (!page.isConnected) return stop(); if (wanted() !== on) draw(); else put(top()); }, scrolled = () => (page.isConnected ? put(top()) : stop());
  addEventListener('resize', shape); addEventListener('scroll', scrolled, { passive: true });
  return { host, draw };
}
