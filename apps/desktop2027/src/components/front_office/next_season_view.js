// The team next season, in short: what is signed, what it leaves open at each position, and what is only an assumption. It stands above the roster's Next Season view.
// Every figure is Decisions & Cap Plan's own calculation with no moves in it, so the two can't disagree. Choices are made there, not here.
import { h } from '../../lib/dom.js';
import { plural } from '../../format/index.js';
import { reviewWords } from '../../data/tag_status.js';
import { add } from '../../data/planner.js';
import { roomBasis, rolledBasis } from '../../data/cap_room.js';
import { startableWeeks, usualSplit, STARTABLE_LEAST } from '../../data/starter_level.js';
import { weeksText } from '../standings/as_of.js';
import { TagNote } from '../kit/act.js';
import { openStarts } from './plan_board.js';
import { ActionTag } from './action_tag.js';
import { endingOf, planHref, pickWords, words, Amount, Go, NameLink, table, small, LIM } from './desk.js';

const ORDER = ['QB', 'RB', 'WR', 'TE', 'PK', 'PN', 'DL', 'LB', 'DB'], SOME = 3;
/** One position next season: who is signed, who is on the taxi squad, whose contract ends, and how many starters it needs. */
export function depthOf(d) {
  const { state, lineup } = d.none, pay = (r) => state.get(r.id)?.y?.[1], at = d.next - d.team.season, best = (a, b) => (b.ppg ?? -1) - (a.ppg ?? -1);
  return ORDER.map((pos) => { const all = d.team.rows.filter((r) => r.pos === pos).sort(best), signed = all.filter((r) => r.years[at] != null && r.status !== 'taxi'), taxi = all.filter((r) => r.years[at] != null && r.status === 'taxi'), ending = all.filter((r) => r.ended || (r.contract && r.years[at] == null));
    return { pos, signed, taxi, ending, need: lineup.need[pos], short: lineup.short[pos] > 0 ? lineup.short[pos] : null, cost: signed.map(pay).reduce((a, v) => (a === null || v == null ? null : add(a, v)), 0) }; });
}
const Names = (d, rows) => (rows.length ? [rows.slice(0, SOME).map((r, i) => [i ? ', ' : '', NameLink(d, r.id), r.ppg == null ? null : small(` ${r.ppg.toFixed(1)}`)]), rows.length > SOME ? small(` and ${rows.length - SOME} more`) : null] : small('Nobody'));
/** What each limit counts, from the rulings on record: three-year contracts by years left in each season (December 23, 2026), and loaded ones for as long as they run. */
const LimitNotes = (d, now, lim) => h('details', { class: 'fo-how mx-read', 'data-more': 'nx-limits' }, h('summary', { 'data-fk': 'nx-limits' }, 'How the two contract limits are counted'), h('dl', { class: 'fo-box-d fo-means' },
  h('dt', null, `Three-year contracts, ${LIM.three} at most`), h('dd', null, `A contract counts only in a season when it still has three years left, whatever length it was signed for. With two years left it no longer counts. So this team’s ${now.three} in ${d.team.season} have all stopped counting by ${d.next}: no contract runs longer than three years, so every team starts ${d.next} at 0 and fills it with the deals it signs then. A two-year extension of a veteran in his last year counts the day it is signed. Rookie contracts never count.`),
  h('dt', null, `Loaded contracts, ${LIM.loaded} at most`), h('dd', null, `Front-loaded and back-loaded together, for every season they still run, with two years left or one. Injured reserve doesn’t free the spot; a cut or a trade does. ${now.loaded} count in ${d.team.season}, and ${lim.loaded} of them still run in ${d.next}.`)));
/**
 * How a position's best signed players have scored this season, which is a different question from how many there are. As many as the lineup starts there, by points a game:
 * the share of their games that were startable, beside the same share for every UPS starter. A count of games that happened, not a grade and not a forecast.
 */
export function strengthOf(row, index) {
  const best = row.signed.slice(0, Math.max(1, row.need)), got = best.map((r) => startableWeeks(r.player, index)).filter(Boolean), games = got.reduce((a, g) => a + g.games, 0), usual = usualSplit(row.pos, index);
  return got.length ? { top: got.reduce((a, g) => a + g.top, 0), games, share: Math.round((100 * got.reduce((a, g) => a + g.top, 0)) / games), usual: usual ? Math.round(usual.share.boom + usual.share.start) : null, few: games < STARTABLE_LEAST } : null;
}
export function NextSeasonSummary(d, { open: opened = false, onOpen = () => {} } = {}) {
  const x = d.none, { next, team } = d, tags = endingOf(d).tags, lim = x.lim[1], now = d.E.cur ? null : x.lim[0], rows = depthOf(d), open = openStarts(x), ending = rows.flatMap((r) => r.ending).length, signed = rows.flatMap((r) => r.signed).length, drafted = lim.players - signed;
  const fact = (k, v, note) => h('div', null, h('dt', null, k), h('dd', null, h('b', null, v), note ? small(note) : null)), shorts = (r) => (r.short ? h('b', { class: 'nx-short' }, `${r.short} to find`) : small('Covered'));
  const also = (r) => [r.signed.some((q) => q.status === 'ir') ? `${r.signed.filter((q) => q.status === 'ir').length} on IR` : null, r.taxi.length ? `+${r.taxi.length} taxi` : null].filter(Boolean).join(', ');
  const strength = (r) => { const g = strengthOf(r, d.index); return g ? [h('b', null, `${g.share}%`), small(` startable${g.few ? `, ${plural(g.games, 'game')}` : ''}`), g.usual === null ? null : h('small', { class: 'nx-usual' }, `UPS starters ${g.usual}%`)] : small(r.signed.length ? 'No games' : '–'); };
  return h('section', { class: 'nx-sum', 'aria-label': `The team in ${next}` },
    h('p', { class: 'nx-line' }, h('b', null, `${lim.players} of ${LIM.min} players ${drafted > 0 ? '' : 'signed '}for ${next}. `), drafted > 0 ? small(`${signed} signed and ${plural(drafted, 'first-round pick')}. `) : null, small('Room '), Amount(x.room[1]), small(`, ${d.E.cur ? rolledBasis(d.team.cap.atMost) : roomBasis(1, x.caps[1])}. `), Go('Decisions & Cap Plan', planHref('plan'))),
    h('h4', null, 'Roster coverage and strength ', small(`${x.lineup.filled} of 18 starting spots can be filled by signed players.${open.length ? ` Still to find: ${open.join(', ')}.` : ''}`)),
    h('ul', { class: 'nx-strip' }, rows.map((r) => h('li', { class: r.short ? 'is-short' : null }, h('b', null, r.pos), h('span', null, `${r.signed.length} signed`, also(r) ? small(`, ${also(r)}`) : null), shorts(r), h('span', { class: 'nx-strong' }, strength(r))))),
    h('p', { class: 'nx-key' }, h('b', null, 'Coverage'), ' is how many are signed. ', h('b', null, 'Strength'), ` is how often the best of them were startable in ${d.index.season}, ${weeksText(1, team.regularThrough)}, beside every UPS starter. It isn’t a forecast, and it doesn’t assume an injured player returns healthy.`),
    h('details', { class: 'nx-more', open: opened || null, on: { toggle: (e) => onOpen(e.target.open) } }, h('summary', { 'data-fk': 'nx-depth' }, 'Who is signed and whose contract ends, by position'), table(`Depth in ${next} by position`, [['Position', 'l'], 'Starters', ['Still needed', 'l'], 'Signed', [`Signed for ${next}, best PPG first`, 'l wrap'], `${next} salary`, [`Contract ends after ${next - 1}`, 'l wrap']], rows.map((r) => [h('b', null, r.pos), String(r.need), shorts(r), [String(r.signed.length), r.taxi.length ? small(` +${r.taxi.length} taxi`) : null], Names(d, r.signed), r.signed.length ? Amount(r.cost) : '–', Names(d, r.ending)]), { stack: true, cls: 'nx-depth' })),
    h('details', { class: 'nx-more' }, h('summary', { 'data-fk': 'nx-maybe' }, 'Salaries, limits and what isn’t decided'), h('dl', { class: 'nx-facts' }, fact('Signed salaries', Amount(x.base[1])), fact('Contracts ending', String(ending), `after ${next - 1}`), fact('Three-year limit', `${lim.three} of ${LIM.three} used`, now ? `${now.three} in ${team.season}` : null), fact('Loaded limit', `${lim.loaded} of ${LIM.loaded} used`, [now ? `${now.loaded} in ${team.season}` : null, lim.unknown ? `${lim.unknown} not known` : null].filter(Boolean).join('; ') || null)),
      h('ul', { class: 'nx-maybe' }, h('li', null, h('b', null, 'Draft picks: '), x.picks.map((p, i) => [i ? ', ' : '', pickWords(d, p.key).replace(`${next} `, ''), small(` ${words(p.cost)}`)]), '. ', small(`Together ${words(x.rook)}, not counted above.`)), h('li', null, ActionTag('tag', 'can', 'Tags'), ` ${tags.total} could be tagged${reviewWords(tags.review)}, one on each side at most. `), TagNote('p', 'dc-note')), now ? LimitNotes(d, now, lim) : null));
}
