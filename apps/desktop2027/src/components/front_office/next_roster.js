// Next season's roster in the scenario that is open: who is signed at each position, who it adds and takes off, whose contract ends without it, what is still to find,
// and how strong the ones who would start have been. Coverage is the planner's own count of starting spots; strength is data/roster_strength.js, as on Home and the Roster.
import { h } from '../../lib/dom.js';
import { plural } from '../../format/index.js';
import { weeksText } from '../standings/as_of.js';
import { depthOf, Strength, Superflex } from './next_season_view.js';
import { openStarts } from './plan_board.js';
import { openDecision } from './decision.js';
import { planName } from './plan_panel.js';
import { words, small, table, Go, LIM } from './desk.js';
import { halfUpText } from '../../data/half_up.js';

const MOST = 6;
export function NextRoster(d) {
  const { x, next } = d, rows = depthOf(d, x), name = planName(d, d.book.plan), starts = openStarts(x), ends = d.next - 1, pay = (r, s = x.state) => s.get(r.id)?.y?.[1];
  const choose = (r) => (e) => openDecision(d.snapshot, d.me, r.id, e.currentTarget);
  const who = (r) => h('button', { type: 'button', class: 'fo-nm', 'aria-haspopup': 'dialog', 'data-player': r.id, 'data-fk': `nr-${r.id}`, on: { click: choose(r) } }, d.nameOf(r.id), h('span', { class: 'sr-only' }, ', all contract options'));
  const line = (r, cls, note) => h('span', { class: `nr-p${cls ? ` ${cls}` : ''}` }, who(r), small(` ${note}`)), changed = (r) => d.movesOf(r.id).length > 0;
  const some = (list, of) => (list.length > MOST ? [list.slice(0, MOST).map(of), h('details', { class: 'fo-how' }, h('summary', null, `${list.length - MOST} more`), list.slice(MOST).map(of))] : list.map(of));
  const signed = (r) => [some(r.signed, (q) => line(q, r.added.includes(q) ? 'is-in' : null, [words(pay(q)), r.added.includes(q) ? ', added' : changed(q) ? ', changed' : '', q.status === 'ir' ? ', on IR now' : ''].join(''))), r.gone.map((q) => line(q, 'is-out', `${words(pay(q, d.none.state))}, cut`)), r.taxi.map((q) => line(q, null, `${words(pay(q))}, taxi`)), r.signed.length || r.gone.length || r.taxi.length ? null : small('Nobody')];
  const covers = (r) => (r.short ? h('b', { class: 'nx-short' }, `${r.short} to find`) : small('Covered')), cost = (r) => (r.signed.length ? words(r.cost) : '–');
  const buys = d.book.plan.buys, open = x.lineup.sf > 0;
  return h('section', { class: 'nr', 'aria-label': `${next} roster` }, h('p', { class: 'dc-note' }, h('b', null, `${x.lineup.filled} of 18 starting spots can be filled. `), starts.length ? `Still to find: ${starts.join(', ')}. ` : '', `${plural(x.n, 'player')} counted for ${next}, and a team needs ${LIM.min} to ${LIM.max}.`, buys.length ? ` That includes ${plural(buys.length, 'planned auction buy')} in “${name}”.` : ''),
    table(`Signed for ${next} in “${name}”`, [['Position', 'l'], ['Starting spots', 'l'], [`Signed for ${next}`, 'l wrap'], `${next} salary`, ['How strong they have been', 'l wrap'], [`Contract ends after ${ends}`, 'l wrap']],
      [...rows.map((r) => [[h('b', null, r.pos), small(` starts ${r.need}`)], covers(r), signed(r), cost(r), Strength(d, r), r.ending.length ? some(r.ending, (q) => line(q, null, q.ppg == null ? '' : `${halfUpText(q.ppg)} PPG`)) : small('Nobody')]),
        [[h('b', null, 'Flex'), small(' starts 2')], x.lineup.flex ? h('b', { class: 'nx-short' }, `${x.lineup.flex} to find`) : small('Covered'), small('RB, WR or TE beyond the ones above'), '', '', ''],
        [[h('b', null, 'Superflex'), small(' starts 1')], open ? h('b', { class: 'nx-short' }, '1 to find') : small('Covered'), small('QB, RB, WR or TE'), '', Superflex(d, rows, open), ''],
        [[h('b', null, 'Defensive flex'), small(' starts 1')], x.lineup.df ? h('b', { class: 'nx-short' }, '1 to find') : small('Covered'), small('DL, LB or DB beyond the ones above'), '', '', '']], { stack: true, cls: 'fo-top nr-t' }),
    h('p', { class: 'muted cap' }, `Starting spots say whether a lineup can be filled. How strong is ${d.index.season} scoring, ${weeksText(1, d.index.regularThrough)}, by the players who would start: PPG, the share of games that were startable beside UPS starters, and for quarterbacks Top-12 Weeks and Boom or Bust. One QB has to start; a second is a choice for the superflex. It isn’t a forecast.`),
    h('p', null, Go('Roster, Next Season view', '#/front-office/roster/next-season')));
}
