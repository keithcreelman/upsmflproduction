// Rulings and owed picks: what the league has decided, and whether every original pick is still accounted for. Only what is on record is shown.
// Rulings about this owner's lineups, and picks held back for one, come from the league's own answer. A ruling is in it only once its notice is posted. Until
// the league has that answer, or when it can't be read, that is said, never taken as "none".
import { h } from '../../lib/dom.js';
import { RULEBOOK } from '../../data/rulebook.js';
import { SIM_FRANCHISES } from '../../data/sim_franchises.js';
import { dayLabel, easternDay } from '../../data/cap_team.js';
import { nth } from '../../data/taxi_rule.js';
import { heldRead, askLeague } from '../kit/act.js';
import { sectionHref } from '../kit/kit.js';
import { plural } from '../../format/index.js';
import { H, Go, table, small } from './desk.js';

const ROUNDS = [1, 2, 3, 4, 5];
/** Where a team's own picks are: {kept, away: [{round, holder}], missing: [round]} or null when the picks aren't loaded. A missing one isn't in MFL's list at all. */
export function ownPicks(inventory, franchiseId, year) {
  const all = (inventory ?? []).filter((p) => p.year === year); if (!all.length) return null;
  const mine = ROUNDS.map((round) => all.find((p) => p.round === round && p.originalFranchiseId === franchiseId) ?? { round, holderFranchiseId: null });
  return { kept: mine.filter((p) => p.holderFranchiseId === franchiseId).map((p) => p.round), away: mine.filter((p) => p.holderFranchiseId && p.holderFranchiseId !== franchiseId).map((p) => ({ round: p.round, holder: p.holderFranchiseId })), missing: mine.filter((p) => !p.holderFranchiseId).map((p) => p.round) };
}
const rounds = (l) => (l.length ? l.map((r) => `Round ${r}`).join(', ') : 'None');
const LIMIT = 'Lineup rulings against a team, and picks held back for one, can’t be read here yet. This page can’t tell you that you owe nothing.';
const HELD = { reserved: 'Held for the penalty, so it can’t be traded.', obligation: 'Owed. MFL doesn’t list that year’s picks yet.', needs_selection: 'More than one pick fits. The commissioner chooses which.', traded_away: 'It was traded on MFL after it was held. The commissioner has to settle it.', secured: 'Given up.', released: 'Released. It’s yours again.' };
/** The league's answer about one team's lineups, in words: { rulings: [{ day, text }], picks: [text], none }. nameOf(team) names another team's pick. */
export function rulingWords(data, me, nameOf) {
  return { none: !data.rulings.length,
    rulings: data.rulings.map((r) => ({ day: Date.parse(r.day) ? easternDay(Date.parse(r.day) / 1000) : null, text: r.upheld ? `Week ${r.week}: lineup violation${r.offense ? `, your ${nth(r.offense)} this season` : ''}. ${r.applied ? 'The penalty has been applied.' : 'The penalty hasn’t been marked as applied yet.'}` : `Week ${r.week}: excused. No penalty.` })),
    picks: data.picks.map((p) => `${p.from && p.from !== me ? `${nameOf(p.from)}’s` : 'Your'}${p.year ? ` ${p.year}` : ''} ${p.round ? `Round ${p.round} pick` : 'pick'}, for Week ${p.week}. ${HELD[p.state]}`) };
}
function Lineups(d) {
  const box = h('div', { class: 'fo-lineup-rulings' });
  const fill = () => { const data = heldRead('lineupRulings')?.data; if (!data || data.franchiseId !== d.me || data.season !== d.team.season) return box.replaceChildren(h('p', { class: 'muted' }, LIMIT));
    const w = rulingWords(data, d.me, d.teamOf); return box.replaceChildren(h('p', null, h('b', null, `Your lineup rulings in ${data.season}`)), w.none ? h('p', null, 'None has been posted.') : h('ul', { class: 'fo-rulings' }, w.rulings.map((r) => h('li', null, r.day ? [small(dayLabel(r.day)), ' '] : null, r.text))),
      ...(w.picks.length ? [h('p', null, h('b', null, 'Picks held for them')), h('ul', { class: 'fo-rulings' }, w.picks.map((x) => h('li', null, x)))] : []), h('p', { class: 'muted' }, 'A ruling appears here once its notice is posted. Picks held for an earlier season’s ruling aren’t shown.')); };
  fill(); askLeague(d.me, 'lineupRulings', {}, fill); return box;
}
export function Rulings(d) {
  const { next, me } = d, picks = ownPicks(d.snapshot.draft?.inventory, me, next), decided = RULEBOOK.changes.filter((c) => c.result === 'Commissioner ruling');
  return [H('Rulings and owed picks'),
    picks ? h('p', null, picks.missing.length ? `MFL doesn’t list your own ${next} pick in ${rounds(picks.missing)}. This page can’t say why.` : `MFL lists all ${plural(ROUNDS.length, 'pick')} you started with for ${next}. ${picks.away.length ? `You traded ${plural(picks.away.length, 'pick')}: ${picks.away.map((p) => `Round ${p.round} to ${d.teamOf(p.holder)}`).join(', ')}.` : 'You still have all of them.'}`) : h('p', { class: 'muted' }, 'Draft picks aren’t available right now.'),
    Lineups(d),
    decided.length ? [h('p', null, h('b', null, 'League-wide rulings on record')), h('ul', { class: 'fo-rulings' }, decided.map((c) => h('li', null, small(dayLabel(c.date)), ' ', c.title)))] : null,
    h('p', null, Go('Every decision, with its vote', sectionHref('rules-help', 'Proposals and changes')))];
}
/** Every team's own picks for next season. */
export function OwedPicks(d) {
  const { next, me } = d, inventory = d.snapshot.draft?.inventory; if (!ownPicks(inventory, me, next)) return null;
  return [H(`Every team’s own ${next} picks`), table(`Every team’s own ${next} picks`, [['Team', 'l'], ['Still has', 'l'], ['Traded away', 'l'], ['Not in MFL’s list', 'l']], SIM_FRANCHISES.map((f) => { const p = ownPicks(inventory, f.id, next); return { class: f.id === me ? 'is-mine' : null, cells: [f.name, rounds(p.kept), p.away.length ? p.away.map((x) => h('span', { class: 'gd-block' }, `Round ${x.round} to ${d.teamOf(x.holder)}`)) : 'None', rounds(p.missing)] }; }), { stack: true }),
    h('p', { class: 'muted' }, 'A pick given up as a penalty can still be in MFL’s list. This table can’t show which picks are held back for a lineup ruling.')];
}
