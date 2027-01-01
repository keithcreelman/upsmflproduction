// Rulings and owed picks: what the league has decided, and whether every original pick is still accounted for. Only what is on record is shown.
// Rulings about this owner's lineups, and picks held back for one, come from the league's own answer. A ruling is in it only once its notice is posted. Until
// the league has that answer, or when it can't be read, that is said, never taken as "none".
import { ownOr, your } from '../kit/own.js';
import { h } from '../../lib/dom.js';
import { RULEBOOK } from '../../data/rulebook.js';
import { SIM_FRANCHISES } from '../../data/sim_franchises.js';
import { dayLabel, easternDay } from '../../data/cap_team.js';
import { nth } from '../../data/taxi_rule.js';
import { heldRead, askLeague } from '../kit/act.js';
import { sectionHref } from '../kit/kit.js';
import { plural } from '../../format/index.js';
import { LADDER, LADDER_FROM, LEVEL_WORDS, NOT_READ, EXAMPLE, standing, consequences, openPicks, rulingHistory, leagueStandings } from '../../data/penalty_ladder.js';
import { H, Go, Tag, button, table, small } from './desk.js';
import { openReviewRequest } from './review_request.js';
import { store } from '../../core/store.js';
import { placeFor } from '../../core/whose.js';

const ROUNDS = [1, 2, 3, 4, 5];
/** Where a team's own picks are: {kept, away: [{round, holder}], missing: [round]} or null when the picks aren't loaded. A missing one isn't in MFL's list at all. */
export function ownPicks(inventory, franchiseId, year) {
  const all = (inventory ?? []).filter((p) => p.year === year); if (!all.length) return null;
  const mine = ROUNDS.map((round) => all.find((p) => p.round === round && p.originalFranchiseId === franchiseId) ?? { round, holderFranchiseId: null });
  return { kept: mine.filter((p) => p.holderFranchiseId === franchiseId).map((p) => p.round), away: mine.filter((p) => p.holderFranchiseId && p.holderFranchiseId !== franchiseId).map((p) => ({ round: p.round, holder: p.holderFranchiseId })), missing: mine.filter((p) => !p.holderFranchiseId).map((p) => p.round) };
}
const rounds = (l) => (l.length ? l.map((r) => `Round ${r}`).join(', ') : 'None');
const LIMIT = 'Lineup rulings against a team, and picks held back for one, can’t be read here yet. This page can’t say that nothing is owed.';
const HELD = { reserved: 'Held for the penalty, so it can’t be traded.', obligation: 'Owed. MFL doesn’t list that year’s picks yet.', needs_selection: 'More than one pick fits. The commissioner chooses which.', traded_away: 'It was traded on MFL after it was held. The commissioner has to settle it.', secured: 'Given up.', released: 'Released. It’s yours again.' };
/** The league's answer about one team's lineups, in words: { rulings: [{ day, text }], picks: [text], none }. nameOf(team) names another team's pick. */
export function rulingWords(data, me, nameOf) {
  return { none: !data.rulings.length,
    rulings: data.rulings.map((r) => ({ day: Date.parse(r.day) ? easternDay(Date.parse(r.day) / 1000) : null, text: r.upheld ? `Week ${r.week}: lineup violation${r.offense ? `, the ${nth(r.offense)} this season` : ''}. ${r.applied ? 'The penalty has been applied.' : 'The penalty hasn’t been marked as applied yet.'}` : `Week ${r.week}: excused. No penalty.` })),
    picks: data.picks.map((p) => `${p.from && p.from !== me ? `${nameOf(p.from)}’s` : your(me, 'Your')}${p.year ? ` ${p.year}` : ''} ${p.round ? `Round ${p.round} pick` : 'pick'}, for Week ${p.week}. ${HELD[p.state]}`) };
}
// ---------- the league's answer, asked for once for the whole page ----------
const answer = (d) => { const data = heldRead('lineupRulings')?.data; return data && data.franchiseId === d.me && data.season === d.team.season ? data : null; };
/** parts: [(data or null) -> Node[]]. -> one box for each, filled again when the league's answer arrives. */
function filled(d, parts) {
  const boxes = parts.map(([cls]) => h('div', { class: cls })), fill = () => parts.forEach(([, draw], i) => boxes[i].replaceChildren(...[draw(answer(d))].flat(4).filter(Boolean)));
  fill(); askLeague(d.me, 'lineupRulings', {}, fill); return boxes;
}
const STAGE = { Assessed: 'is-off', Owed: 'is-off', Reserved: 'is-off', Applied: 'is-kept', Forfeited: 'is-kept', Released: 'is-open', [NOT_READ]: 'is-closed' };
const card = (title, day, rows, more) => h('div', { class: 'fo-ruling' }, h('p', { class: 'fo-ruling-h' }, h('b', null, title), day ? small(day) : null), rows.length ? h('dl', { class: 'fo-facts' }, rows.map(([what, value, stage]) => h('div', null, h('dt', null, what), h('dd', null, value, stage ? [' ', Tag(stage, STAGE[stage])] : null)))) : null, more);
/** Where this team stands. Nothing is counted, and no zero shown, until the league's record has been read. */
function Standing(d, data) {
  const s = standing(data, d.me, d.team.season), box = (...x) => h('div', { class: 'fo-standing' }, x);
  if (!s) return box(h('p', null, h('b', null, 'Confirmed lineup violations this season: '), Tag(NOT_READ, 'is-off')), h('p', { class: 'muted' }, 'The standing and the next consequence show once the posted rulings can be read. A zero appears only then.'));
  if (s.count === null) return box(h('p', null, h('b', null, 'Confirmed lineup violations this season: '), Tag(NOT_READ, 'is-off')), h('p', { class: 'muted' }, 'The posted rulings don’t agree with their own numbering, so no count is shown.'));
  return box(h('p', null, h('b', null, `Confirmed lineup violations this season: ${s.count}`)), h('p', null, h('b', null, 'If there is another: '), s.next.words), h('p', { class: 'muted' }, 'That is only what would come next. What is already owed is on Adjustments & Penalties.'));
}
const Ladder = (count) => table('What each confirmed violation leads to', [['Confirmed violation', 'l'], ['Consequence', 'l wrap']], LADDER.map((l) => ({ class: count !== null && l.level === count ? 'is-on' : null, cells: [[LEVEL_WORDS[l.level], count !== null && l.level === count ? small(' the standing now') : null], l.words] })));
const History = (r) => { const l = rulingHistory(r); return l === null ? ['History', 'Later corrections can’t be read here yet'] : ['History', h('ol', { class: 'fo-steps' }, l.map((x) => h('li', null, x.day && Date.parse(x.day) ? [small(dayLabel(easternDay(Date.parse(x.day) / 1000))), ' '] : null, x.words)))]; };
/** The posted rulings about this owner's lineups, each with what it led to. */
function Posted(d, data) {
  if (!data) return h('p', { class: 'muted' }, LIMIT);
  const w = rulingWords(data, d.me, d.teamOf);
  return [h('p', null, h('b', null, `Lineup rulings in ${data.season}`)), w.none ? h('p', null, 'None has been posted.') : data.rulings.map((r, i) => card(w.rulings[i].text.split('. ')[0].replace(/\.$/, ''), w.rulings[i].day ? dayLabel(w.rulings[i].day) : null,
    [...(r.upheld ? consequences(r, data.picks, data.season).map((c) => [c.what, c.value, c.stage]) : [['Penalty', 'None']]), History(r), ['Review request', 'Its status can’t be read here yet']])),
  h('p', { class: 'muted' }, 'A ruling appears here once its notice is posted. Picks held for an earlier season’s ruling aren’t shown.')];
}
const Sample = (season) => h('details', { class: 'fo-how', open: true }, h('summary', null, 'How a posted ruling appears ', Tag(EXAMPLE, 'is-soon')), card('Week 9: lineup violation, the second this season', 'An example, not yours', [
  ...consequences({ upheld: true, offense: 2, week: 9, applied: false }, [{ week: 9, year: null, round: 4, state: 'obligation' }], season).map((c) => [c.what, c.value, c.stage]), ['Review request', 'None open. If one is sent, only you and the commissioner see it, its status and the decision.']]),
  card('Week 6: excused', 'An example, not yours', [History({ offense: 1, day: null, changes: [{ kind: 'excused', day: null }] }), ['Penalty', 'None'], ['Later rulings', 'Week 9 was posted as the second. It now counts as the first, so its charge and pick are released.', 'Released']]));
/** Every team's posted rulings: official results only. A request for a review is never in it, not even as a count. */
function EveryTeam(d) {
  const { season } = d.team, box = h('div'), ids = SIM_FRANCHISES.map((f) => f.id), list = (l) => (l.length ? l.map((t) => h('span', { class: 'gd-block' }, t)) : 'None');
  const fill = () => { const own = answer(d), rows = leagueStandings(heldRead('leagueRulings')?.data ?? null, own, ids, season), unread = rows.filter((r) => r.count === null).length;
    box.replaceChildren(table(`Lineup rulings for every team, ${season}`, [['Team', 'l'], ['Confirmed violations', 'l'], ['Cap charges', 'l'], ['Picks owed', 'l'], ['Excused', 'l']], rows.map((r) => ({ class: r.id === d.me ? 'is-mine' : null, cells: [d.teamOf(r.id), ...(r.count === null ? [Tag(NOT_READ, 'is-closed'), small('Not known'), small('Not known'), small('Not known')] : [String(r.count), list(r.charges), list(r.picks), String(r.excused)])] })), { stack: true }),
      h('p', { class: 'muted' }, `${unread ? `Posted rulings can’t be read here yet for ${unread === ids.length ? 'any team' : plural(unread, 'team')}. That doesn’t mean there are none. ` : ''}Only posted rulings are listed. A request for a review is private to its team and the commissioner.`)); };
  fill(); askLeague(d.me, 'lineupRulings', {}, fill); return [H(`Lineup rulings, every team, ${season}`), box];
}
/** The page in Rules & Help: the ladder and where this owner's team stands on it, what has been posted, a private way to ask for another look, and every team. */
export const RULINGS_TAB = 'Lineup rulings', RULINGS_HREF = () => sectionHref('rules-help', RULINGS_TAB);
export function RulingsPage(d) {
  const decided = RULEBOOK.changes.filter((c) => c.result === 'Commissioner ruling'), { season } = d.team;
  const [top, posted] = filled(d, [[null, (data) => { const s = standing(data, d.me, season); return [Standing(d, data), Ladder(s ? s.count : null)]; }], ['fo-lineup-rulings', (data) => [Posted(d, data), data?.rulings.length ? null : Sample(season)]]]);
  return h('div', { class: 'ut-changes lr-page' }, h('h2', { id: 'help-heading', tabindex: '-1' }, 'Lineup rulings'), h('p', { class: 'ut-summary' }, `What an illegal lineup leads to, and where ${d.teamOf(d.me)} stands in ${season}. What is still owed is on `, Go('Adjustments & Penalties', sectionHref('front-office', 'Adjustments & Penalties')), '.'),
    top, h('p', { class: 'muted cap' }, `${LADDER_FROM}. The count starts again each season; charges, owed picks and the record don’t. If a team owns more than one pick in the round, its own goes first.`), posted, h('p', null, AskReview(d)),
    h('p', { class: 'muted' }, 'Each consequence has its own stage, and “Applied” shows only after MFL does. Asking for a review never pauses or changes a penalty by itself. Cases that aren’t posted are never shown.'), EveryTeam(d),
    decided.length ? [h('h3', null, 'League-wide rulings on record'), h('ul', { class: 'fo-rulings' }, decided.map((c) => h('li', null, small(dayLabel(c.date)), ' ', c.title)))] : null, h('p', null, Go('Every decision, with its vote', sectionHref('rules-help', 'Proposals and changes'))));
}
/** A private request to have one posted ruling looked at again. */
const AskReview = (d) => button('Ask for a review', (e) => { const data = answer(d), w = data && rulingWords(data, d.me, d.teamOf); openReviewRequest({ opener: e.currentTarget, blocked: placeFor(store, d.me).away ? 'You can ask only about your own team.' : null, rulings: data ? data.rulings.flatMap((r, i) => (r.upheld ? [{ value: String(r.week), words: w.rulings[i].text.split('. ')[0] }] : [])) : null }); }, { variant: 'sm', fk: 'ask-review' });
/** What this season's posted rulings still leave open, for the page of what is owed: the rulings with any charge MFL doesn't have yet, and the picks held or owed. Never "none" until it has been read. */
export function LineupStanding(d) {
  const [rulings, picks] = filled(d, [[null, (data) => { if (!data) return [Tag(NOT_READ, 'is-off'), ' ', LIMIT]; const w = rulingWords(data, d.me, d.teamOf); return [w.none ? `None has been posted in ${data.season}.` : h('ul', { class: 'fo-rulings' }, data.rulings.map((r, i) => { const charge = r.upheld && !r.applied ? consequences(r, [], data.season).find((c) => c.what === 'Cap charge') : null; return h('li', null, w.rulings[i].text, charge ? ` Owed: ${charge.value}. Not on MFL yet.` : ''); })), ' ', AskReview(d)]; }],
    [null, (data) => { if (!data) return [Tag(NOT_READ, 'is-off'), ' Picks held for a ruling can’t be read here yet. That doesn’t mean there are none.']; const open = openPicks(data.picks); return open.length ? h('ul', { class: 'fo-rulings' }, rulingWords({ rulings: [], picks: open }, d.me, d.teamOf).picks.map((x) => h('li', null, x))) : 'None from this season’s posted rulings. Earlier seasons’ rulings aren’t in this answer.'; }]]);
  return { rulings, picks };
}
/** Whether MFL still lists every pick this team started with for next season, and where the traded ones went. */
export function OwnPicks(d) {
  const { next, me } = d, picks = ownPicks(d.snapshot.draft?.inventory, me, next); if (!picks) return 'Draft picks aren’t available right now.';
  return [picks.missing.length ? `MFL doesn’t list ${ownOr(me, 'your', 'this team’s')} own ${next} pick in ${rounds(picks.missing)}. This page can’t say why.` : `MFL lists all ${plural(ROUNDS.length, 'pick')} ${ownOr(me, 'you', 'this team')} started with for ${next}. ${picks.away.length ? `${ownOr(me, 'You', 'This team')} traded ${plural(picks.away.length, 'pick')}: ${picks.away.map((p) => `Round ${p.round} to ${d.teamOf(p.holder)}`).join(', ')}.` : ownOr(me, 'You still have all of them.', 'It still has all of them.')}`, ' ', Go(ownOr(me, 'My picks', 'Picks held'), '#/rookie-draft/my-picks')];
}
/** Your picks in a list of plan pick keys (year-round-original team) that are held for a penalty or still owed, in words. [] also when the league's answer isn't here: the page says separately that it can't be read. */
export function owedAmong(d, keys, data = answer(d)) {
  const open = data ? openPicks(data.picks) : []; return keys.filter((k) => { const [year, round, from] = k.split('-'); return open.some((p) => p.round === Number(round) && (p.year == null || p.year === Number(year)) && (p.from ?? d.me) === from); }).map((k) => { const [year, round] = k.split('-'); return `${your(d.me, 'Your')} ${year} Round ${round} pick is held or owed for a lineup ruling, so it can’t be traded until that is settled.`; });
}
/** Every team's own picks for next season. */
export function OwedPicks(d) {
  const { next, me } = d, inventory = d.snapshot.draft?.inventory; if (!ownPicks(inventory, me, next)) return null;
  return [H(`Every team’s own ${next} picks`), table(`Every team’s own ${next} picks`, [['Team', 'l'], ['Still has', 'l'], ['Traded away', 'l'], ['Not in MFL’s list', 'l']], SIM_FRANCHISES.map((f) => { const p = ownPicks(inventory, f.id, next); return { class: f.id === me ? 'is-mine' : null, cells: [f.name, rounds(p.kept), p.away.length ? p.away.map((x) => h('span', { class: 'gd-block' }, `Round ${x.round} to ${d.teamOf(x.holder)}`)) : 'None', rounds(p.missing)] }; }), { stack: true }),
    h('p', { class: 'muted' }, 'A pick given up as a penalty can still be in MFL’s list. This table can’t show which picks are held back for a lineup ruling.')];
}
