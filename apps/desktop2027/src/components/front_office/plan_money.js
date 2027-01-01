// One line of money for next season, used wherever an owner plans spending: the Cap Plan, the auction page and the plan beside every page.
// The figures are the planner's own (data/planner.js), so two pages can never come to different answers. A part nobody knows makes the total "at most", with the reason.
import { h } from '../../lib/dom.js';
import { plural } from '../../format/index.js';
import { neg } from '../../data/planner.js';
import { Amount, words, known, lo, hi, usd, small, tagCounted, LIM } from './desk.js';

const thousands = (v) => Math.floor(v / 1000) * 1000;
/** Why next season's total is the most it can be, or '' when it is exact. */
export function whyAtMost(d) {
  const { x, next } = d, why = [x.booked[1] == null ? `${next} penalties for players already cut aren’t known here` : !known(x.booked[1]) ? `some ${next} penalties aren’t priced yet` : null, tagCounted(x) ? 'a tag price is still an estimate' : null, ...(known(x.rook) ? [] : [x.picks.some((p) => !known(p.cost)) ? 'a round 1 pick has no spot yet' : null, x.picks.some((p) => p.taxi === null) ? 'a later pick costs nothing on the taxi squad' : null])].filter(Boolean);
  return known(x.after[1]) || !why.length ? '' : `${lo(x.after[1]) === null ? '“At most”' : 'A range'} because ${why.length > 2 ? `${why.slice(0, -1).join(', ')}, and ${why.at(-1)}` : why.join(' and ')}.`;
}
/** { room, rookies, auction, left, spots, each, most, floor }: what is left to spend and what it has to cover. most: the highest price one more player can have. */
export function spendOf(d) {
  const { x } = d, left = x.after[1], top = hi(left), spots = x.need, spent = top === null ? null : x.caps[1] - top;
  return { room: x.room[1], rookies: x.rook, auction: x.buy[1], left, spots, each: top !== null && spots && top > 0 ? thousands(top / spots) : null, most: top === null ? null : thousands(top - Math.max(0, spots - 1) * 1000), floor: spent === null ? null : Math.max(0, LIM.floor - spent) };
}
/** Room, less rookies, less what the plan sets aside, is what is left. */
export function MoneyLine(d) {
  const s = spendOf(d), { next } = d, step = (label, v, cls) => h('div', { class: cls ?? null }, h('dt', null, label), h('dd', null, Amount(v)));
  return h('dl', { class: 'fo-money', 'aria-label': `Money for ${next}` }, step(`${next} room, before rookies`, s.room), step(d.x.picks.length ? `Projected rookies, ${plural(d.x.picks.length, 'pick')}` : 'Projected rookies', known(s.rookies) && s.rookies === 0 ? 0 : hi(s.rookies) === null && !lo(s.rookies) ? null : neg(s.rookies)), step('Auction, planned', s.auction ? neg(s.auction) : 0), step(['Left to spend', h('small', { class: 'gd-block' }, `after rookies${s.auction ? ' and planned auction' : ''}`)], s.left, 'is-sum'));
}
/** What the money left has to cover, in one or two short lines. */
export function MoneyNeeds(d) {
  const s = spendOf(d), top = hi(s.left), most = !known(s.left); if (top === null) return null;
  const over = top < 0 ? h('b', { class: 'fo-over' }, `${usd(-top)} over the limit${s.spots ? ' before adding anyone' : ''}.`) : null;
  return [h('p', { class: 'fo-needs' }, over ?? (s.spots ? [h('b', null, `${plural(s.spots, 'player')} still to add.`), s.each ? ` ${most ? 'At most about' : 'About'} ${usd(s.each)} each, or up to ${usd(Math.max(0, s.most))} for one with ${usd(1000)} for each of the others.` : ' There isn’t enough left for them.'] : [h('b', null, `You have the ${LIM.min} players you need.`), ` ${words(s.left)} is left.`])),
    s.floor ? h('p', { class: 'fo-needs' }, small(`Spend at least ${known(s.left) ? '' : 'about '}${usd(s.floor)} more to reach the ${usd(LIM.floor)} minimum by the end of the auction or the contract deadline, whichever is later.`)) : null];
}
