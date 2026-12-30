// Trades and the plan. A plan counts only what has happened or what its owner can decide alone, so an offer is never in one. What owners put together here before
// that was so is still theirs: each trade is listed, and opens in the Trade War Room.
import { h } from '../../lib/dom.js';
import { fromPlan, isEmpty } from '../../data/trade_core.js';
import { currentDraft, keepDraft, park, savedDrafts, MOST_SAVED } from '../market/trade_drafts.js';
import { sectionHref } from '../kit/kit.js';
import { notMine } from './plan_panel.js';
import { Go, button, pickWords, say, usd } from './desk.js';

const ROOM = () => sectionHref('market', 'Trade War Room');
/** What the Trade War Room's "Add to my plan" does now: nothing. The trade stays open there, and the page it leads to (Decisions & Cap Plan) says so. */
export const bringTrade = () => {};
const key = (d) => d.kept.key(`plans.trade.${d.me}`), sides = ['out', 'in', 'po', 'pi'];
/** The trade once being put together on the old Plan a trade page, or null. */
const begun = (d) => { const t = d.kept.store.get(key(d), null); return t && sides.every((k) => Array.isArray(t[k])) && (sides.some((k) => t[k].length) || t.cs || t.cg) && t.fid !== d.me ? t : null; };
const alike = (a, b) => JSON.stringify([a.teams, a.gives]) === JSON.stringify([b.teams, b.gives]);
/** The very same draft: its note, its extensions and everything else in it too. */
const whole = ({ saved: _, who: __, ...x }) => JSON.stringify(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))), twin = (a, b) => whole(a) === whole(b);
/** Whatever is open in the War Room is saved among its drafts first. Where it can't be, nothing is opened: a draft is never written over or pushed out of the list. */
export function openIt(d, t) {
  const now = currentDraft(d.me), old = fromPlan(d.me, t), saved = savedDrafts(d.me);
  if (now && !isEmpty(now) && !alike(now, old)) {
    if (now.counterOf) return say('A counteroffer is open in the Trade War Room. Send it or close it first.');
    if (!saved.some((s) => twin(s.draft, now))) { if (saved.length >= MOST_SAVED && !saved.some((s) => s.id === now.saved)) return say('Your saved trades are full. Remove one in the Trade War Room first.'); if (park(d.me, d.snapshot, now)?.kept === false) return say('This browser couldn’t save the trade that’s open, so it was left as it is.'); }
  }
  if (!now || !alike(now, old)) keepDraft(d.me, old); location.hash = ROOM();
}
const listed = (d, ids, picks, cash) => [...ids.map((id) => d.nameOf(id)), ...picks.map((k) => pickWords(d, k)), cash ? `${usd(cash)} in salary` : null].filter(Boolean).join(', ') || 'nothing';
const Line = (d, t, fk, remove) => h('li', null, h('b', null, d.teamOf(t.fid)), ` You send ${listed(d, t.out, t.po ?? [], t.cs)}. You get ${listed(d, t.in, t.pi ?? [], t.cg)}. `, h('span', { class: 'fo-go' }, button('Open in Trade War Room', () => openIt(d, t), { variant: 'sm', fk: `${fk}-open`, name: `Open the trade with ${d.teamOf(t.fid)} in Trade War Room` }), button('Remove', remove, { variant: 'sm', fk: `${fk}-x`, name: `Remove the trade with ${d.teamOf(t.fid)}` })));
/** Trades kept from before: still saved, and counted nowhere. */
export function OldTrades(d) {
  if (notMine(d)) return null; const own = d.book.plan.moves.filter((m) => m.k === 'trade'), open = begun(d); if (!own.length && !open) return null;
  return h('div', { class: 'fo-check is-info fo-oldtrades' }, h('b', null, 'Trades you put together here'), h('p', null, 'Not counted: nobody has accepted them.'), h('ul', null, own.map((t, i) => Line(d, t, `pl-trade-${i}`, () => d.change(() => d.book.setMoves(d.book.plan.moves.filter((m) => m !== t)), 'Removed from this scenario. Undo brings it back.'))),
    open ? Line(d, open, 'pl-trade-begun', () => { d.kept.store.remove(key(d)); d.draw(); }) : null));
}
/** Where the War Room's "Add to my plan" and the old Plan a trade address lead. */
export const NoTrades = (d) => h('div', { class: 'fo-check is-info' }, h('b', null, 'Trades aren’t part of a scenario'), h('p', null, 'Your cap and roster count a trade once it is accepted. ', begun(d) ? 'The one you began here is listed beside your scenario.' : ['Trades are put together in the ', Go('Trade War Room', ROOM()), '.']));
