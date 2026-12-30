// The four seasons side by side at the top of the plan, and the starting spots nobody can fill yet. Every figure is data/planner.js.
import { h, $ } from '../../lib/dom.js';
import { StackBar } from '../../lib/svg.js';
import { sub, add } from '../../data/planner.js';
import { roomBasis } from '../../data/cap_room.js';
import { Amount, small, button, words, lo, at, shortWords, CAP } from './desk.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const part = (v) => (typeof v === 'number' ? Math.max(0, Math.min(100, (v / CAP) * 100)) : 0);

// ---------- where each season stands ----------
/** Four seasons side by side: what the team is committed to, and what the plan makes of it. Pressing one shows how its room is made up. */
export function Seasons(d, rows) {
  const { x, none, team } = d, k = d.view.season ?? null, unread = team.cap.room === null, c = d.E.cur;
  const tile = (year, i) => {
    const room = i === c && unread ? [null, null] : x.room[i], was = i === c && unread ? room : none.room[i], changed = !same(room, was);
    return h('button', { type: 'button', class: `fo-yr${changed ? ' is-plan' : ''}`, 'aria-expanded': String(k === i), 'data-fk': `fo-yr-${i}`, on: { click: () => d.show({ season: k === i ? null : i }) } },
      h('span', { class: 'fo-yr-y' }, String(year), small(changed ? 'with your plan' : i === c ? roomBasis(0, null, !!team.cap.atMost) : roomBasis(i, x.caps[i]))), h('span', { class: 'fo-yr-v' }, h('b', null, Amount(room)), small(changed ? `committed: ${shortWords(was)}` : / over$/.test(words(room)) ? 'the limit' : 'room')), h('span', { class: 'sr-only' }, '. How it adds up'));
  };
  const signed = (i) => (i === c ? (team.cap.active === null || team.cap.ir === null ? null : add(team.cap.active, team.cap.ir)) : sub(x.base[i], x.off[i])), owed = (i) => (i === c ? team.cap.adjustments : i === 1 ? (x.booked[1] == null ? x.pen[1] : add(x.booked[1], x.pen[1])) : 0);
  const line = (r) => (r.group || r[2] === 'fo-as' ? null : r[1][k] === null || r[1][k] === undefined ? null : h('div', { class: r[2] ?? null }, h('dt', null, r[0]), h('dd', null, typeof r[1][k] === 'string' ? small(r[1][k]) : Amount(r[1][k]))));
  return h('section', { class: 'fo-yrs', 'aria-label': 'Cap room by season' }, h('div', { class: 'fo-yr-row' }, d.shown.map((i) => tile(d.Y[i], i))), k === null ? null : h('div', { class: 'fo-yr-how' }, h('b', null, `How ${d.Y[k]} adds up`), StackBar([['c1', part(lo(signed(k)))], ['good', part(lo(x.added[k]))], ['c2', part(lo(owed(k)))]], 'fo-stack'),
    h('ul', { class: 'fo-legend' }, [['c1', 'Signed'], ['good', 'Added by this plan'], ['c2', 'Penalties']].map(([c, t]) => h('li', { class: `is-${c}` }, t))), h('dl', null, rows.map(line))));
}
/** Starting spots nobody signed or planned can fill yet: ["2 WR", "1 flex"]. */
export const openStarts = ({ lineup }) => [...Object.entries(lineup.short).map(([q, n]) => `${n} ${q}`), lineup.flex ? `${lineup.flex} flex` : null, lineup.sf ? '1 superflex' : null, lineup.df ? '1 more defender' : null].filter(Boolean);
