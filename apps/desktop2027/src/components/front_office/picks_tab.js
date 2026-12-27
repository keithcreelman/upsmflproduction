// Draft Picks: the picks this team holds with their cost, the ones it traded away, who holds every pick, what a pick costs, and past drafts.
// A past pick belongs to the owner who made it. The list is this team's own under its current owner, with the name it had then.
import { ownOr, your } from '../kit/own.js';
import { h } from '../../lib/dom.js';
import { StatePanel } from '../state/state.js';
import { SIM_FRANCHISES } from '../../data/sim_franchises.js';
import { R1, pickCost } from '../../data/planner.js';
import { madeBy } from '../draft/draft_model.js';
import { draftPlan, laterPicks } from '../draft/order_model.js';
import { placesText } from '../game_day/playoffs/words.js';
import { sectionHref } from '../kit/kit.js';
import { H, NameLink, Go, table, select, small, words, usd } from './desk.js';
import { PickRows } from './plan_page.js';

const ROUNDS = [1, 2, 3, 4, 5], spot = (n) => `1.${String(n).padStart(2, '0')}`, by = (a, b) => a.round - b.round || a.originalFranchiseId.localeCompare(b.originalFranchiseId);
const span = (r, n) => (r.min === r.max ? usd(r.min * n) : `${usd(r.min * n)} to ${usd(r.max * n)}`);
export function PicksTab(d) {
  const all = d.snapshot.draft?.inventory; if (!all?.length) return [StatePanel({ kind: 'unavailable', title: 'Draft picks aren’t available right now' })];
  const { me, next } = d, gone = all.filter((p) => p.originalFranchiseId === me && p.holderFranchiseId !== me).sort(by), history = (d.snapshot.draft.history ?? []).filter((p) => madeBy(p, me)), years = [...new Set(history.map((p) => p.year))].sort((a, b) => b - a), year = years.includes(d.view.year) ? d.view.year : years[0];
  const holds = (f, r) => { const list = all.filter((p) => p.holderFranchiseId === f && p.round === r).sort((a, b) => (b.originalFranchiseId === f) - (a.originalFranchiseId === f)); return list.length ? list.map((p) => h('span', { class: 'gd-block' }, p.originalFranchiseId === f ? h('b', null, 'Own') : d.teamOf(p.originalFranchiseId))) : '–'; };
  const past = history.filter((p) => p.year === year).sort((a, b) => a.round - b.round || a.slot - b.slot), then = [...new Set(past.map((p) => p.teamName))].filter((n) => n && n !== d.teamOf(d.me));
  const firsts = draftPlan(d.snapshot, me).rows.filter((p) => p.round === 1 && p.places);
  return [h('div', { class: 'fo-split' }, h('div', null, H(your(d.me, `Your ${next} picks`), small(`${words(d.x.rook)} a season, ${next} to ${next + 2}`)), PickRows(d), h('p', { class: 'muted' }, 'A rookie deal is three years at one salary. Round 1 also has an option for a fourth year. Choose a spot to see its cost in your plan. The draft order is set after the season.'),
    ...firsts.map((p) => h('p', null, `${p.own ? your(d.me, 'Your own') : `${d.teamOf(p.originalFranchiseId)}’s`} first can ${p.places.length > 1 ? 'still land' : 'only land'} at ${placesText(p.places)}, which costs ${span(p.range, 1)} a season.`)),
    h('p', null, Go('Where every pick can land', sectionHref('rookie-draft', 'All picks'))),
    H('Traded away'), gone.length ? table(your(d.me, 'Your picks held by other teams'), [['Pick', 'l'], ['Held by', 'l']], gone.map((p) => [`Round ${p.round}`, d.teamOf(p.holderFranchiseId)])) : h('p', { class: 'muted' }, ownOr(d.me, 'None. You still have all of your own picks.', 'None. This team still has all of its own picks.')),
    H('Every team', small(`who holds each ${next} pick`)), table('Picks held by each team', [['Team', 'l'], ...ROUNDS.map((r) => [`Round ${r}`, 'l'])], SIM_FRANCHISES.map((f) => ({ class: f.id === me ? 'is-mine' : null, cells: [f.name, ...ROUNDS.map((r) => holds(f.id, r))] })), { stack: true }),
    h('p', { class: 'muted' }, `Every team also has its own round 6 pick, which can’t be traded.`),
    H(your(d.me, `Your ${next + 1} picks`), small(ownOr(d.me, 'all your own', 'all its own'))), table(your(d.me, `Your ${next + 1} picks`), [['Pick', 'l'], 'A season', 'Three seasons'], laterPicks(d.snapshot.season).map((p) => [`Round ${p.round}`, span(p.range, 1), span(p.range, 3)])),
    h('p', { class: 'muted' }, `No ${next + 1} pick can be traded until the ${next} season opens, so every team still has its own. A pick given up as a penalty isn’t taken off here.`)),
  h('div', null, H('What a pick costs'), table('What a pick costs', [['Pick', 'l'], 'A season', 'Three seasons'], [...Array.from({ length: 11 }, (_, i) => [i === 10 ? `${spot(11)} and ${spot(12)}` : spot(i + 1), R1(i + 1)]), ['Round 2', pickCost(2)], ['Rounds 3 to 5', pickCost(3)], ['Round 6, defense and kickers', pickCost(6)]].map(([label, v]) => [label, usd(v), usd(v * 3)])),
    H('Past drafts', years.length ? select('fo-draft-year', 'Draft year', years.map((y) => [String(y), String(y)]), String(year), (y) => d.show({ year: Number(y) })) : null), then.length ? h('p', { class: 'muted' }, `Drafted as ${then.join(', ')}.`) : null,
    past.length ? table(your(d.me, `Your ${year} draft`), [['Pick', 'l'], ['Player', 'l'], ['Now', 'l']], past.map((p) => { const now = d.player(p.playerId); return [`${p.round}.${String(p.slot).padStart(2, '0')}`, [now ? NameLink(d, now.id) : p.name, ' ', small(p.position ?? '')], small(now ? (now.franchiseId ? d.teamOf(now.franchiseId) : 'Free agent') : 'Not on a team')]; })) : h('p', { class: 'muted' }, 'No picks by this owner are on record.'), h('p', null, Go('Every draft', sectionHref('rookie-draft', 'Past drafts')))))];
}
