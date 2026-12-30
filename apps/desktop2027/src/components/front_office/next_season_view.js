// The team next season, in short: what is signed, what it leaves open at each position, and what is only an assumption. It stands above the roster's Next Season view.
// Every figure is Decisions & Cap Plan's own calculation with no moves in it, so the two can't disagree. Choices are made there, not here.
import { h } from '../../lib/dom.js';
import { plural } from '../../format/index.js';
import { reviewWords } from '../../data/tag_status.js';
import { add } from '../../data/planner.js';
import { roomBasis, rolledBasis } from '../../data/cap_room.js';
import { positionStrength, superflexChoices } from '../../data/roster_strength.js';
import { weeksText } from '../standings/as_of.js';
import { TagNote } from '../kit/act.js';
import { openStarts } from './plan_board.js';
import { ActionTag } from './action_tag.js';
import { endingOf, planHref, pickWords, words, Amount, Go, NameLink, table, small, LIM } from './desk.js';
import { halfUpText } from '../../data/half_up.js';

const ORDER = ['QB', 'RB', 'WR', 'TE', 'PK', 'PN', 'DL', 'LB', 'DB'], SOME = 3;
/**
 * One position next season: who is signed, who is on the taxi squad, whose contract ends, and how many starters it needs. x: the team as committed, or a scenario worked out.
 * In a scenario: added are the players it keeps who weren't signed, and gone the signed ones it cuts.
 */
export function depthOf(d, x = d.none) {
  const { state, lineup } = x, pay = (r, s = state) => s.get(r.id)?.y?.[1] ?? null, best = (a, b) => (b.ppg ?? -1) - (a.ppg ?? -1), was = d.none.state;
  return ORDER.map((pos) => { const all = d.team.rows.filter((r) => r.pos === pos).sort(best), on = all.filter((r) => pay(r) !== null), sits = (r) => !!state.get(r.id)?.taxi, signed = on.filter((r) => !sits(r)), taxi = on.filter(sits), off = all.filter((r) => pay(r) === null && was.get(r.id)?.y);
    return { pos, signed, taxi, ending: off.filter((r) => pay(r, was) === null), gone: off.filter((r) => pay(r, was) !== null), added: on.filter((r) => pay(r, was) === null), need: lineup.need[pos], short: lineup.short[pos] > 0 ? lineup.short[pos] : null, cost: signed.map((r) => pay(r)).reduce((a, v) => (a === null || v == null ? null : add(a, v)), 0) }; });
}
const Names = (d, rows) => (rows.length ? [rows.slice(0, SOME).map((r, i) => [i ? ', ' : '', NameLink(d, r.id), r.ppg == null ? null : small(` ${halfUpText(r.ppg)}`)]), rows.length > SOME ? small(` and ${rows.length - SOME} more`) : null] : small('Nobody'));
/** What each limit counts, from the rulings on record: three-year contracts by years left in each season (December 23, 2026), and loaded ones for as long as they run. */
const LimitNotes = (d, now, lim) => h('details', { class: 'fo-how mx-read', 'data-more': 'nx-limits' }, h('summary', { 'data-fk': 'nx-limits' }, 'How the two contract limits are counted'), h('dl', { class: 'fo-box-d fo-means' },
  h('dt', null, `Three-year contracts, ${LIM.three} at most`), h('dd', null, `A contract counts only in a season when it still has three years left, whatever length it was signed for. With two years left it no longer counts. So this team’s ${now.three} in ${d.team.season} have all stopped counting by ${d.next}: no contract runs longer than three years, so every team starts ${d.next} at 0 and fills it with the deals it signs then. A two-year extension of a veteran in his last year counts the day it is signed. Rookie contracts never count.`),
  h('dt', null, `Loaded contracts, ${LIM.loaded} at most`), h('dd', null, `Front-loaded and back-loaded together, for every season they still run, with two years left or one. Injured reserve doesn’t free the spot; a cut or a trade does. ${now.loaded} count in ${d.team.season}, and ${lim.loaded} of them still run in ${d.next}.`)));
/** How a position's best signed players have scored this season (data/roster_strength.js): the one answer Home, the Roster and the Cap Plan all show. */
export const strengthOf = (row, index) => positionStrength(row.pos, row.signed, row.need, index);
const pct = (z) => `${Math.round(z.share)}%`, one = (v) => halfUpText(v);
/** One quarterback, in his own figures: a second one is never averaged into the first. */
const Passer = (d, p, label) => h('span', { class: 'nx-qb' }, small(`${label} `), h('b', null, d.nameOf(p.row.id)), small(p.ppg == null ? ' no games' : ` ${one(p.ppg)} PPG`), p.top12 ? small(`, top-12 weeks ${pct(p.top12)}${p.top12.few ? ` of ${p.top12.games}` : ''}`) : null, p.split ? small(`, boom ${Math.round(p.split.share.boom)}%, bust ${Math.round(p.split.share.bust)}%`) : null);
/** What a position's strength cell says. Quarterbacks: the best and the second best. Any other: how often the ones who would start were startable, beside UPS starters. */
export function Strength(d, r) {
  const g = strengthOf(r, d.index); if (!g || !g.looked.some((p) => p.ppg != null)) return small(r.signed.length ? 'No games' : '–');
  if (r.pos === 'QB') return g.looked.map((p, i) => Passer(d, p, i ? 'Second' : 'Best'));
  const ppg = g.looked.filter((p) => p.ppg != null);
  return [g.share === null ? null : [h('b', null, `${g.share}%`), small(` startable${g.few ? `, ${plural(g.games, 'game')}` : ''}`)], small(`${g.share === null ? '' : ', '}${ppg.map((p) => one(p.ppg)).join(' and ')} PPG`), g.usual === null || g.share === null ? null : h('small', { class: 'nx-usual' }, `UPS starters ${g.usual}%`)];
}
/** Who could take the superflex. A quarterback, RB, WR or TE all can, so no second quarterback is ever called missing. */
export function Superflex(d, rows, open) {
  const { choices } = superflexChoices(rows.flatMap((r) => r.signed), Object.fromEntries(rows.map((r) => [r.pos, r.need])), d.index); if (open) return h('span', null, 'Nobody signed is left for it. A QB, RB, WR or TE can fill it.'); if (!choices.length) return h('span', null, 'A player this scenario adds fills it.');
  return choices.map((p, i) => h('span', { class: 'nx-qb' }, i ? small('or ') : null, NameLink(d, p.row.id), small(` ${p.row.pos}${p.ppg == null ? ', no games' : `, ${one(p.ppg)} PPG`}${p.top12 ? `, top-12 weeks ${pct(p.top12)}` : p.weeks ? `, startable ${pct(p.weeks)}` : ''}`)));
}
/** How many of a position's own starting spots are filled only by counting players on injured reserve now. Whether they will be healthy isn't known, so it is said, never assumed. */
export const needsHurt = (r) => Math.max(0, Math.min(r.need, r.signed.length) - r.signed.filter((q) => q.status !== 'ir').length);
/** Whether a position's starting spots can be filled, in words. */
export const CoverCell = (r) => { const n = needsHurt(r), hurt = n ? `${n} on IR now` : null; return r.short ? [h('b', { class: 'nx-short' }, `${r.short} to find`), hurt ? small(`, and relies on ${hurt}`) : null] : hurt ? h('span', { class: 'nx-hurt' }, 'Covered, ', small(`relies on ${hurt}`)) : small('Covered'); };
export function NextSeasonSummary(d, { open: opened = false, onOpen = () => {} } = {}) {
  const x = d.none, { next, team } = d, tags = endingOf(d).tags, lim = x.lim[1], now = d.E.cur ? null : x.lim[0], rows = depthOf(d), open = openStarts(x), ending = rows.flatMap((r) => r.ending).length, signed = rows.flatMap((r) => r.signed).length, drafted = lim.players - signed;
  const fact = (k, v, note) => h('div', null, h('dt', null, k), h('dd', null, h('b', null, v), note ? small(note) : null)), shorts = CoverCell, relies = rows.reduce((n, r) => n + needsHurt(r), 0);
  const also = (r) => [r.signed.some((q) => q.status === 'ir') ? `${r.signed.filter((q) => q.status === 'ir').length} on IR` : null, r.taxi.length ? `+${r.taxi.length} taxi` : null].filter(Boolean).join(', ');
  return h('section', { class: 'nx-sum', 'aria-label': `The team in ${next}` },
    h('p', { class: 'nx-line' }, h('b', null, `${lim.players} of ${LIM.min} players ${drafted > 0 ? '' : 'signed '}for ${next}. `), drafted > 0 ? small(`${signed} signed and ${plural(drafted, 'first-round pick')}. `) : null, small('Room '), Amount(x.room[1]), small(`, ${d.E.cur ? rolledBasis(d.team.cap.atMost) : roomBasis(1, x.caps[1])}. `), Go('Decisions & Cap Plan', planHref('plan'))),
    h('h4', null, 'Roster coverage and strength ', small(`${x.lineup.filled} of 18 starting spots can be filled by signed players${relies ? `, ${relies} of them only by ${relies === 1 ? 'a player' : 'players'} on IR now` : ''}.${open.length ? ` Still to find: ${open.join(', ')}.` : ''}`)),
    h('ul', { class: 'nx-strip' }, rows.map((r) => h('li', { class: r.short ? 'is-short' : null }, h('b', null, r.pos), h('span', null, `${r.signed.length} signed`, also(r) ? small(`, ${also(r)}`) : null), shorts(r), h('span', { class: 'nx-strong' }, Strength(d, r)))), h('li', { class: `nx-sf${x.lineup.sf ? ' is-short' : ''}` }, h('b', null, 'Superflex'), h('span', null, small('QB, RB, WR or TE')), x.lineup.sf ? h('b', { class: 'nx-short' }, '1 to find') : small('Covered'), h('span', { class: 'nx-strong' }, Superflex(d, rows, x.lineup.sf > 0)))),
    h('p', { class: 'nx-key' }, h('b', null, 'Coverage'), ' is whether the starting spots can be filled. One QB has to start; a second is a choice for the superflex. ', h('b', null, 'Strength'), ` is how the players who would fill them scored in ${d.index.season}, ${weeksText(1, team.regularThrough)}: PPG, and how often they were startable beside every UPS starter. Quarterbacks also show Top-12 Weeks and Boom or Bust. It isn’t a forecast, and it doesn’t assume an injured player returns healthy.`),
    h('details', { class: 'nx-more', open: opened || null, on: { toggle: (e) => onOpen(e.target.open) } }, h('summary', { 'data-fk': 'nx-depth' }, 'Who is signed and whose contract is expiring, by position'), table(`Depth in ${next} by position`, [['Position', 'l'], 'Starters', ['Still needed', 'l'], 'Signed', [`Signed for ${next}, best PPG first`, 'l wrap'], `${next} salary`, [`Expiring after ${next - 1}`, 'l wrap']], rows.map((r) => [h('b', null, r.pos), String(r.need), shorts(r), [String(r.signed.length), r.taxi.length ? small(` +${r.taxi.length} taxi`) : null], Names(d, r.signed), r.signed.length ? Amount(r.cost) : '–', Names(d, r.ending)]), { stack: true, cls: 'nx-depth' })),
    h('details', { class: 'nx-more' }, h('summary', { 'data-fk': 'nx-maybe' }, 'Salaries, limits and what isn’t decided'), h('dl', { class: 'nx-facts' }, fact('Signed salaries', Amount(x.base[1])), fact('Contracts ending', String(ending), `after ${next - 1}`), fact('Three-year limit', `${lim.three} of ${LIM.three} used`, now ? `${now.three} in ${team.season}` : null), fact('Loaded limit', `${lim.loaded} of ${LIM.loaded} used`, [now ? `${now.loaded} in ${team.season}` : null, lim.unknown ? `${lim.unknown} not known` : null].filter(Boolean).join('; ') || null)),
      h('ul', { class: 'nx-maybe' }, h('li', null, h('b', null, 'Draft picks: '), x.picks.map((p, i) => [i ? ', ' : '', pickWords(d, p.key).replace(`${next} `, ''), small(` ${words(p.cost)}`)]), '. ', small(`Together ${words(x.rook)}, not counted above.`)), h('li', null, ActionTag('tag', 'can', 'Tags'), ` ${tags.total} could be tagged${reviewWords(tags.review)}, one on each side at most. `), TagNote('p', 'dc-note')), now ? LimitNotes(d, now, lim) : null));
}
