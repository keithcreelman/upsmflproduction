// The team next season, in short: what is signed, what it leaves open at each position, and what is only an assumption. It stands above the roster's Next Season view.
// Every figure is the Cap Plan's own calculation with no moves in it, so the two can't disagree. Choices are made in the Cap Plan, not here.
import { h } from '../../lib/dom.js';
import { plural } from '../../format/index.js';
import { tagStatus, reviewWords } from '../../data/tag_status.js';
import { add } from '../../data/planner.js';
import { roomBasis } from '../../data/cap_room.js';
import { notMine } from './plan_panel.js';
import { openStarts } from './plan_board.js';
import { ActionTag } from './action_tag.js';
import { planHref, pickWords, words, Amount, Go, NameLink, table, small, countWords, LIM } from './desk.js';

const ORDER = ['QB', 'RB', 'WR', 'TE', 'PK', 'PN', 'DL', 'LB', 'DB'], SOME = 3;
/** One position next season: who is signed, who is on the taxi squad, whose contract ends, and how many starters it needs. */
export function depthOf(d) {
  const { state, lineup } = d.none, pay = (r) => state.get(r.id)?.y?.[1], best = (a, b) => (b.ppg ?? -1) - (a.ppg ?? -1);
  return ORDER.map((pos) => { const all = d.team.rows.filter((r) => r.pos === pos).sort(best), signed = all.filter((r) => r.years[1] != null && r.status !== 'taxi'), taxi = all.filter((r) => r.years[1] != null && r.status === 'taxi'), ending = all.filter((r) => r.contract && r.years[1] == null);
    return { pos, signed, taxi, ending, need: lineup.need[pos], short: lineup.short[pos] > 0 ? lineup.short[pos] : null, cost: signed.map(pay).reduce((a, v) => (a === null || v == null ? null : add(a, v)), 0) }; });
}
const Names = (d, rows) => (rows.length ? [rows.slice(0, SOME).map((r, i) => [i ? ', ' : '', NameLink(d, r.id), r.ppg == null ? null : small(` ${r.ppg.toFixed(1)}`)]), rows.length > SOME ? small(` and ${rows.length - SOME} more`) : null] : small('Nobody'));
/** What each limit counts, from the rulings on record: three-year contracts by years left in each season (December 23, 2026), and loaded ones for as long as they run. */
const LimitNotes = (d, now, lim) => h('details', { class: 'fo-how mx-read', 'data-more': 'nx-limits' }, h('summary', { 'data-fk': 'nx-limits' }, 'How the two contract limits are counted'), h('dl', { class: 'fo-box-d fo-means' },
  h('dt', null, `Three-year contracts, ${LIM.three} at most`), h('dd', null, `A contract counts only in a season when it still has three years left, whatever length it was signed for. With two years left it no longer counts. So this team’s ${now.three} in ${d.team.season} have all stopped counting by ${d.next}: no contract runs longer than three years, so every team starts ${d.next} at 0 and fills it with the deals it signs then. A two-year extension of a veteran in his last year counts the day it is signed. Rookie contracts never count.`),
  h('dt', null, `Loaded contracts, ${LIM.loaded} at most`), h('dd', null, `Front-loaded and back-loaded together, for every season they still run, with two years left or one. Injured reserve doesn’t free the spot; a cut or a trade does. ${now.loaded} count in ${d.team.season}, and ${lim.loaded} of them still run in ${d.next}.`)));
export function NextSeasonSummary(d, { open: opened = false, onOpen = () => {} } = {}) {
  const x = d.none, { next, team } = d, tags = tagStatus(team), lim = x.lim[1], now = x.lim[0], rows = depthOf(d), open = openStarts(x), ending = rows.flatMap((r) => r.ending).length, taxi = rows.flatMap((r) => r.taxi).length;
  const fact = (k, v, note) => h('div', null, h('dt', null, k), h('dd', null, h('b', null, v), note ? small(note) : null)), counted = d.x.items.filter((i) => i.ok).length, shorts = (r) => (r.short ? h('b', { class: 'nx-short' }, `${r.short} to find`) : small('Covered'));
  return h('section', { class: 'nx-sum', 'aria-label': `The team in ${next}` },
    h('div', { class: 'nx-part is-sure' }, h('h4', null, `Confirmed for ${next} `, small('contracts already signed, with nothing assumed')), h('dl', { class: 'nx-facts' },
      fact('Players signed', `${lim.players} of ${LIM.min} needed`, taxi ? `and ${taxi} on the taxi squad` : null), fact('Contracts ending', String(ending), `after ${team.season}`), fact('Signed salaries', Amount(x.base[1])),
      fact('Cap room', Amount(x.room[1]), roomBasis(1, x.caps[1])), fact('Three-year limit', `${lim.three} of ${LIM.three} used`, `counts deals with 3 years left; ${now.three} in ${team.season}`), fact('Loaded limit', `${lim.loaded} of ${LIM.loaded} used`, `still running in ${next}; ${now.loaded} in ${team.season}${lim.unknown ? `; ${lim.unknown} not known` : ''}`)), LimitNotes(d, now, lim)),
    h('div', { class: 'nx-part' }, h('h4', null, 'Depth and starting needs ', small(`${x.lineup.filled} of 18 starting spots can be filled by signed players. ${open.length ? `Still to find: ${open.join(', ')}.` : 'Every one has somebody signed.'}`)),
      h('ul', { class: 'nx-strip' }, rows.map((r) => h('li', { class: r.short ? 'is-short' : null }, h('b', null, r.pos), h('span', null, `${r.signed.length} signed`), shorts(r)))),
      h('details', { class: 'nx-more', open: opened || null, on: { toggle: (e) => onOpen(e.target.open) } }, h('summary', { 'data-fk': 'nx-depth' }, 'Who is signed and whose contract ends, by position'), table(`Depth in ${next} by position`, [['Position', 'l'], 'Starters', ['Still needed', 'l'], 'Signed', [`Signed for ${next}, best PPG first`, 'l wrap'], `${next} salary`, [`Contract ends after ${team.season}`, 'l wrap']], rows.map((r) => [h('b', null, r.pos), String(r.need), shorts(r), [String(r.signed.length), r.taxi.length ? small(` +${r.taxi.length} taxi`) : null], Names(d, r.signed), r.signed.length ? Amount(r.cost) : '–', Names(d, r.ending)]), { stack: true, cls: 'nx-depth' }))),
    h('details', { class: 'nx-part is-maybe nx-more' }, h('summary', { 'data-fk': 'nx-maybe' }, h('b', null, 'Not decided yet: '), `${plural(x.picks.length, 'draft pick')}, ${tags.total} possible ${tags.total === 1 ? 'tag' : 'tags'}`, small(' estimates and choices; none of it is counted above')), h('ul', { class: 'nx-maybe' },
      h('li', null, h('b', null, 'Draft picks: '), x.picks.map((p, i) => [i ? ', ' : '', pickWords(d, p.key).replace(`${next} `, ''), small(` ${words(p.cost)}`)]), '. ', small(`Together ${words(x.rook)} a season. The first round is a range until the order is set, and a later pick counts nothing if he goes to the taxi squad.`)),
      h('li', null, ActionTag('tag', 'can', 'Tags'), ` ${tags.total} could be tagged${reviewWords(tags.review)}. At most two: one on offense, one on defense, kicker or punter. Prices are estimates.`),
      counted && !notMine(d) ? h('li', null, h('b', null, `Your Cap Plan, ${countWords(counted)}: `), `would make it ${d.x.n} players and `, Amount(d.x.room[1]), ' of room. Nothing has been sent.') : null),
      h('p', null, Go('Try the choices in the Cap Plan', planHref('plan')))));
}
