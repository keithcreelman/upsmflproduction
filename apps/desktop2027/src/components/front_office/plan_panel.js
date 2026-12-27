// My plan, beside every Front Office page: open, a slim strip, or a bar along the bottom where there is no room beside the page.
// Also the pieces the plan page shares with it: the list of moves and what the rules say about them.
import { actionMark } from './action_tag.js';
import { h, $ } from '../../lib/dom.js';
import { store } from '../../core/store.js';
import { openDialog } from '../dialog/dialog.js';
import { askSignIn, session } from '../kit/act.js';
import { SavedLine, Elsewhere, savedAccount } from '../kit/saved.js';
import { whose } from '../../core/whose.js';
import { Face } from '../player/portrait.js';
import { dayLabel, easternDay } from '../../data/cap_team.js';
import { planHref, NameLink, Tag, Amount, moveWords, tradeWords, changeWords, countWords, shortWords, button, select, at, words, midway, LIM, tagCounted, tagTotals } from './desk.js';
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
const Away = (d) => { if (!d.book.away) return null; const s = session(), checking = s.state === 'checking'; return h('div', { class: 'fo-check fo-away' }, h('b', null, checking ? 'Checking your sign-in…' : 'Sign in to see your saved plans'),
  h('p', null, `${s.state === 'signed_out' || checking ? '' : `${s.why} `}Plans show only to the person who made them. What you plan now is gone when you close or reload this page.`), checking ? null : button('Sign in with MFL', (e) => askSignIn(e.currentTarget), { fk: 'fo-sign-in' })); };
const TwoTabs = (d) => (d.book.news.length ? h('div', { class: 'fo-check fo-tabs' }, h('b', null, 'Changed in two tabs'), h('ul', null, d.book.news.map((t) => h('li', null, t))), button('Got it', () => d.book.seenNews(), { fk: 'fo-tabs' })) : null);
/** Somebody signed in, looking at a team that isn't theirs. Plans belong to the person who made them, so nothing beside that team's page may read as its plan. */
export const looking = (d) => { const who = whose(); return !!who && who !== d.me; };
/** The page can't be shown as the reader's own team: it is somebody else's, or nobody is signed in and whose it is isn't known. "My plan" is said only where it is theirs. */
export const notMine = (d) => { const who = whose(); return who !== null && who !== d.me; };
/** On the plan pages of a team that isn't the reader's: whose work this is. */
export const WhosePlan = (d) => (looking(d) ? h('div', { class: 'fo-check fo-whose' }, h('b', null, `Your own what-if for ${d.teamOf(d.me)}`), h('p', null, 'An owner’s plans and scenarios are private to them. Nothing here comes from theirs, and they can’t see this.')) : null);
/** What the owner should know about the plans shown here before working in them. */
export const Notices = (d) => [Away(d), Lost(d), TwoTabs(d), Elsewhere(inBook(d))];
/** The things kept in this plan book: only the signed-in owner's own are on the account. */
const inBook = (d) => (u) => whose() === d.me && u.for_season === String(d.next) && ['plan', 'scenario', 'check'].includes(u.kind);
const Lost = (d) => (d.book.lost.length ? h('div', { class: 'fo-check fo-lost' }, h('b', null, 'Not everything you saved could be kept'), h('ul', null, d.book.lost.map((t) => h('li', null, t))), button('Got it', () => d.change(() => d.book.seenLost()), { fk: 'fo-lost' })) : null);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** The moves in the plan, in order. editTrade(i): opens a trade to change it. */
export function MoveList(d, { editTrade } = {}) {
  const { items } = d.x;
  if (!items.length) return h('p', { class: 'fo-none' }, 'No moves yet. Open a player and choose Plan next to a cut, extension, tag or restructure.');
  return h('ol', { class: 'fo-mv' }, items.map((z, i) => {
    const { m } = z, trade = m.k === 'trade', p = trade ? null : d.player(m.id), was = z.ok && !z.done && !trade && m.was && !same(m.was[1], z.d[1]), notes = [typeof z.by === 'number' ? `Closes ${at(z.by)}` : null, z.later, ...[z.note ?? []].flat()].filter(Boolean);
    const others = (o, j) => j !== i && o.k !== 'trade' && o.id === m.id, rename = () => { const out = d.book.plan.moves.filter(others).map((o) => moveWords(d, o)); d.change(() => d.book.setMoves(d.book.plan.moves.filter((o, j) => !others(o, j))), `Changed. Taken out: ${out.join('; ')}.`); };
    return h('li', { class: z.done ? 'is-done' : z.ok ? null : 'is-off' }, p ? Face(p) : h('span', { class: 'fo-swap', 'aria-hidden': 'true' }, trade ? '⇄' : ''),
      h('div', null, h('b', null, trade ? moveWords(d, m) : NameLink(d, m.id, m.n)), trade ? h('small', null, tradeWords(d, m)) : h('span', actionMark(m.k), moveWords(d, m)),
        z.done ? h('small', null, `Done ${dayLabel(easternDay(z.done))}. Your roster and cap already show it.`) : z.ok ? (notes.length ? h('small', null, notes.join('. ')) : null) : h('small', { class: 'fo-warn' }, `Not counted. ${z.why}`), was ? h('small', { class: 'fo-warn' }, `Was ${changeWords(m.was[1])} when you added it.`) : null,
        (z.ok && z.ask?.length) || z.kind === 'unclear' ? h('small', { class: 'fo-ask' }, 'Rule not settled') : null, !z.ok && z.kind === 'conflict' && !trade ? h('button', { type: 'button', class: 'fo-nm', on: { click: rename } }, 'Use this one instead') : null,
        trade && editTrade && !z.done ? h('button', { type: 'button', class: 'fo-nm', on: { click: () => editTrade(i) } }, 'Change the trade') : null),
      h('div', { class: 'fo-mv-a' }, z.done ? Tag('Done', 'is-kept') : z.ok ? [h('b', null, changeWords(z.d[1])), h('small', null, String(d.next))] : h('small', null, 'No effect')),
      button('×', () => d.takeOut(i), { name: `Remove: ${trade ? '' : `${d.nameOf(m.id, m.n)} `}${moveWords(d, m)}` }));
  }));
}
/** Every plan by name, with its number of moves and what is wrong with it, so one that breaks a rule can't be picked unawares. */
/** A plan's name. The one every plan starts with says "My", which nobody can say of another owner's team, or when nobody is signed in. */
export const planName = (d, p) => (p.n === 'My plan' && notMine(d) ? 'What-if' : p.n);
export const PlanSelect = (d, id) => select(id, 'Plan', d.book.plans.map((p) => { const all = d.statusOf(p), s = p.moves.length || all?.key !== 'unknown' ? all : null; return [p.id, `${planName(d, p)} (${p.moves.length})${s ? `, ${midway(s.text)}` : ''}`]; }), d.book.plan.id, (v) => d.change(() => d.book.open(v), () => `“${d.book.plan.n}” is open.`));
export const UndoRedo = (d) => [button('Undo', d.undo, { disabled: !d.book.canUndo, fk: 'fo-undo' }), button('Redo', d.redo, { disabled: !d.book.canRedo, fk: 'fo-redo' })];
export const keptWords = (d) => [SavedLine(d.book.kept ? 'Saved in this browser.' : 'This browser won’t keep it after this visit.', inBook(d)), savedAccount() ? ' None of these moves is sent to MFL.' : ' Nothing here is sent.'];

/** Beside the plan: who can read it, how to delete it, and what this privacy can't do. */
export const Privacy = (d) => { const who = whose(), account = savedAccount(); return h('details', { class: 'fo-how fo-private' }, h('summary', null, 'Who can see this plan'),
  h('p', null, who === null ? 'Nobody is signed in here, so anyone who uses this browser sees it.' : 'On this site, only the person who made it, signed in. No other owner sees it, and neither does the commissioner.'),
  h('p', null, `To delete it, open the plan and choose Plan options, then Delete. ${d.book.kept ? 'Undo brings it back until you close or reload the page. ' : ''}Saved scenarios are separate copies: delete each one under Saved scenarios.`),
  h('p', null, `${account ? 'It’s also kept on the league’s server for your sign-in, where the person who runs the server could reach it. ' : ''}In this browser it isn’t locked with a password, so somebody else using the same browser profile could find it. Clearing this site’s data in the browser deletes it there.`)); };

function Box(d, hide, { id }) {
  const { x } = d;
  return [h('div', { class: 'fo-box-h' }, PlanSelect(d, id), hide), h('div', { class: 'fo-box-r' }, h('b', null, words(x.room[1])), h('small', null, `room in ${d.next}, before rookies`)), tagTotals(x, d.next),
    h('dl', { class: 'fo-box-d' }, h('dt', null, `${d.team.season} room`), h('dd', null, d.team.cap.room === null ? 'Not known' : words(x.room[0])), h('dt', null, `${d.next} room, after rookies${x.buy[1] ? ' and auction' : ''}`), h('dd', null, words(x.after[1])), h('dt', null, `Players for ${d.next}`), h('dd', null, `${x.n} of ${LIM.min} to ${LIM.max}`)),
    Notices(d), Checks(d), MoveList(d), h('p', { class: 'fo-row' }, h('a', { class: 'ubtn pri', href: planHref('plan') }, 'Open the plan'), UndoRedo(d)), h('p', { class: 'muted' }, keptWords(d)), Privacy(d)];
}

// ---------- beside the page ----------
const STRIP = 46, USUAL = 340, LEAST = 300, MOST = 560, STEP = 30, SHARE = 0.4, BESIDE_FROM = 1100, OPEN_FROM = 1500, BOTH_FROM = 1700, WIDTH = 'office.rail', SHOWN = 'office.railOpen';
let sheet = null, sheetOpen = null, forNow = null;
const put = (width, top) => { if (!sheet) { sheet = new CSSStyleSheet(); document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]; } sheet.replaceSync(`:root{--ups-office-rail:${width}px;--ups-office-top:${top}px}`); };
const docked = () => !!$('#ups-app')?.classList.contains('is-docked'), clamp = (v, a, b) => Math.max(a, Math.min(v, b));
export const besideRoom = () => innerWidth > BESIDE_FROM;
// With Quick look open there is room for both only on a very wide screen, so the panel folds and unfolds with it. A choice made then lasts until Quick look closes.
const open = () => besideRoom() && (docked() && innerWidth < BOTH_FROM ? forNow === true : store.get(SHOWN, null) ?? innerWidth >= OPEN_FROM);
const width = () => (!besideRoom() ? 0 : open() ? Math.round(clamp(store.get(WIDTH, USUAL) || USUAL, LEAST, Math.min(MOST, innerWidth * SHARE))) : STRIP);
const setOpen = (on) => { if (docked() && innerWidth < BOTH_FROM) forNow = on; else store.set(SHOWN, on); };

/** Keeps the plan beside `page`. get(): the desk as it is now. shown: false on the pages that are the plan. -> { draw() } */
export function PlanPanel(page, get, { shown, bar = false }) {
  const host = h('div', { class: 'fo-side' }); let state = '';
  const top = () => Math.round(Math.max(0, ...['#ups-header', '#ups-ribbon'].map((id) => $(id)).filter(Boolean).map((n) => n.getBoundingClientRect().bottom)));
  const hidden = () => !(shown || (bar && !besideRoom())) || notMine(get());   // bar: My plan itself, where the summary scrolls away and only the line along the bottom stays. No plan beside another owner's team, or when nobody is signed in
  const place = () => put(hidden() ? 0 : width(), top());
  const flip = (on) => { setOpen(on); draw(); $(on ? '[data-fk="fo-hide"]' : '.fo-strip button', host)?.focus({ preventScroll: true }); };
  const size = (to) => { store.set(WIDTH, Math.round(clamp(to, LEAST, Math.min(MOST, innerWidth * SHARE)))); place(); $('.fo-grip', host)?.setAttribute('aria-valuenow', String(width())); };
  function Grip() {
    const grip = h('button', { type: 'button', class: 'fo-grip', role: 'separator', 'aria-orientation': 'vertical', 'aria-label': 'Resize my plan. Use the left and right arrow keys.', 'aria-valuemin': LEAST, 'aria-valuemax': MOST, 'aria-valuenow': width(), on: { keydown: (e) => { const by = { ArrowLeft: STEP, ArrowRight: -STEP }[e.key]; if (!by) return; e.preventDefault(); size(width() + by); } } });
    grip.addEventListener('pointerdown', (e) => { e.preventDefault(); grip.setPointerCapture(e.pointerId); const edge = host.getBoundingClientRect().right; grip.onpointermove = (m) => size(edge - m.clientX); grip.onpointerup = grip.onpointercancel = () => { grip.onpointermove = grip.onpointerup = grip.onpointercancel = null; }; });
    return grip;
  }
  function draw() {
    if (hidden()) { state = ''; host.replaceChildren(); place(); return; }
    const d = get(), n = d.book.plan.moves.length, count = n ? countWords(n) : 'no moves', status = d.statusOf(d.book.plan), wrong = status && (n || status.key !== 'unknown') ? `, ${midway(status.text)}` : '';   // with no moves, what isn’t known is the season’s, and the room says “at most”
    state = !besideRoom() ? 'bar' : open() ? 'open' : 'strip';
    keepPlace(host, $('.fo-panel-box', host), () => host.replaceChildren(...(state === 'open' ? [Grip(), h('aside', { class: 'fo-panel-box', 'aria-label': 'My plan' }, Box(d, button('Hide', () => flip(false), { fk: 'fo-hide', name: 'Hide my plan' }), { id: 'fo-cur' }))]
      : state === 'strip' ? [h('aside', { class: 'fo-strip', 'aria-label': 'My plan' }, h('button', { type: 'button', 'aria-expanded': 'false', on: { click: () => flip(true) } }, h('span', null, `My plan, ${count}${wrong}`), h('b', null, shortWords(d.x.room[1])), h('span', { class: 'sr-only' }, ' Show my plan')))]
        : [h('button', { type: 'button', class: 'fo-bottom', on: { click: (e) => openSheet(e.currentTarget) } }, h('span', null, h('b', null, d.book.plan.n), h('small', null, count + wrong)), h('span', null, h('b', null, shortWords(d.x.room[1])), h('small', null, `room in ${d.next}${tagCounted(d.x) ? ', tag estimated' : ''}`)))])));
    place(); if (sheetOpen?.isConnected) fillSheet();
  }
  const fillSheet = () => keepPlace(sheetOpen, sheetOpen, () => sheetOpen.replaceChildren(...Box(get(), null, { id: 'fo-cur-sheet' }).flat(3).filter(Boolean)));
  function openSheet(opener) { sheetOpen = h('div', { class: 'fo-sheet' }); fillSheet(); openDialog({ title: 'My plan', returnFocus: opener, body: sheetOpen, actions: [{ label: 'Close' }], onClose: () => { sheetOpen = null; } }); }
  // the panel's shape follows the window and Quick look; its place follows the header as the page scrolls
  let was = docked();
  const shape = () => { if (!page.isConnected) return stop(); if (docked() !== was) { was = docked(); forNow = null; } const now = !besideRoom() ? 'bar' : open() ? 'open' : 'strip'; if (hidden() ? state !== '' : now !== state) draw(); else place(); };
  const watch = new MutationObserver(shape), app = $('#ups-app');
  const stop = () => { watch.disconnect(); removeEventListener('resize', shape); removeEventListener('scroll', scrolled); };
  const scrolled = () => (page.isConnected ? place() : stop());
  if (app) watch.observe(app, { attributes: true, attributeFilter: ['class'] });
  addEventListener('resize', shape); addEventListener('scroll', scrolled, { passive: true });
  return { host, draw };
}
