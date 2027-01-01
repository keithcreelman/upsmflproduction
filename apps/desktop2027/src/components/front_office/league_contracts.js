// Every team's contracts, on Players › Contracts: each contract, next season's tags, what can still be done and by when, each team's cap, and the limits they have used.
// It is the same for every owner. Nobody's plan is read here, and nothing here changes one.
import { h } from '../../lib/dom.js';
import { allTeams, officeTeam } from '../../data/cap_team.js';
import { add, sub } from '../../data/planner.js';
import { SIM_FRANCHISES } from '../../data/sim_franchises.js';
import { dateTimeLabel } from '../../format/index.js';
import { Meter } from '../../lib/svg.js';
import { viewParts } from '../kit/kit.js';
import { keepPlace } from '../../lib/keep_place.js';
import { ContractsTable, openTeam } from './contracts_table.js';
import { TagTracker } from './tag_tracker_view.js';
import { LeagueActions, Used } from './action_states.js';
import { SpendingTable, LengthTable } from './team_spread.js';
import { openDesk, Choice, table, small, words, usd, lo, hi, CAP, LIM, Amount } from './desk.js';

const LEAGUE_HREF = '#/players/contracts';
const VIEWS = Object.freeze([['', 'Every contract'], ['tags', 'Tags'], ['deadlines', 'Deadlines'], ['teams', 'Team caps'], ['limits', 'Limits used']]);
/** The most the room could be, which is the room itself when it is known. */
const most = (v) => hi(v) ?? lo(v);
const TEAM_VIEWS = [['cap', 'Cap'], ['position', 'By position'], ['length', 'By contract length']];
/** Next season's limit less signed salaries: the one figure that is known the same way for every team. */
const before = (z) => sub(z.caps[1], z.base[1]);
/** Three-year contracts that don't count toward the limit, because they are rookie contracts. */
const rookieThrees = (d, { t, z }) => t.rows.filter((r) => r.contract?.remainingYears === 3).length - z.lim[d.E.cur].three;
/** What a team already owes next season: an amount, the least it can be while something has no price, or that only its owner can see it. Never $0 for unknown. */
function nextCharges(d, id) {
  const v = d.D.booked[id];
  if (v == null) return small(id === d.me ? 'Not known' : 'Owner only');
  return Array.isArray(v) && hi(v) === null ? `At least ${usd(lo(v))}` : words(v);
}
const DEFS = (d) => [[`${d.team.season} penalties and credits`, 'Everything MFL has posted for the team this season: cut penalties and traded salary. A minus is a credit. More can be posted before the season closes.'],
  [`${d.next} room before penalties`, `The limit less the salaries signed for ${d.next}. It is worked out the same way for every team, so it can be compared.`],
  [`Charged to ${d.next}`, `Penalties already owed next season. The league shows each owner only their own, so other teams say “Owner only”. “At least” means a penalty has no price yet. A cut you are only thinking about is never here; it is in your plan.`],
  ['Rookies', 'What the team’s draft picks would cost. A range, because the order isn’t final.'], ['Three-year', `Contracts with three years left, counted toward the limit of ${LIM.three}. Rookie contracts don’t count, so they are shown apart.`], [`Loaded, of ${LIM.loaded}`, `Front-loaded and back-loaded contracts that run into ${d.next}.`]];
function Teams(d) {
  const view = d.view.teams ?? 'cap', pick = h('div', { class: 'fo-row fo-planbar' }, Choice('What to compare', TEAM_VIEWS, view, (k) => d.show({ teams: k })));
  const Other = { position: SpendingTable, length: LengthTable }[view];
  if (Other) return [pick, ...Other(d, allTeams(d.snapshot, SIM_FRANCHISES.map((f) => f.id)))];
  const all = allTeams(d.snapshot, SIM_FRANCHISES.map((f) => f.id)).map((t) => ({ t, z: d.of(t.franchiseId) })).sort((a, b) => lo(before(b.z)) - lo(before(a.z))), league = (of) => words(all.reduce((a, x) => add(a, of(x)), 0)), count = (of) => String(all.reduce((a, x) => a + of(x), 0));
  const open = (id) => { openTeam(d, id); location.hash = LEAGUE_HREF; };
  return [pick, table('Every team’s cap', [['Team', 'l'], `${d.team.season} room`, `${d.team.season} penalties and credits`, `${d.next} room before penalties`, `Charged to ${d.next}`, `Signed for ${d.next}`, `${d.next} salary`, 'Rookies', `Loaded, of ${LIM.loaded}`, `Three-year, of ${LIM.three}`, 'Active', 'IR', 'Taxi'], [...all.map(({ t, z }) => ({ class: t.franchiseId === d.me ? 'is-mine' : null, cells: [h('button', { type: 'button', class: 'fo-nm', 'aria-label': `${d.teamOf(t.franchiseId)}: every contract`, on: { click: () => open(t.franchiseId) } }, d.teamOf(t.franchiseId)), t.cap.room === null ? 'Not known' : usd(t.cap.room), t.cap.adjustments === null ? small('Not known') : usd(t.cap.adjustments), [Amount(before(z)), Meter((lo(before(z)) / Math.max(1, ...all.map((a) => lo(before(a.z))))) * 100, 'fo-meter')], nextCharges(d, t.franchiseId), String(z.lim[1].players), words(z.base[1]), small(words(z.rook)), [String(z.lim[1].loaded), z.lim[1].unknown ? small(` +${z.lim[1].unknown} not known`) : null], [h('b', { class: z.lim[d.E.cur].three > LIM.three ? 'fo-over' : null }, `${z.lim[d.E.cur].three}${z.lim[d.E.cur].three > LIM.three ? ', over' : z.lim[d.E.cur].three === LIM.three ? ', full' : ''}`), h('small', { class: 'gd-block' }, `${rookieThrees(d, { t, z })} rookie`)], String(t.counts.active), String(t.counts.ir), String(t.counts.taxi)] })),
    { class: 'fo-total', cells: ['The whole league', league((x) => x.t.cap.room), league((x) => x.t.cap.adjustments), league((x) => before(x.z)), '', count((x) => x.z.lim[1].players), league((x) => x.z.base[1]), '', count((x) => x.z.lim[1].loaded), [count((x) => x.z.lim[d.E.cur].three), h('small', { class: 'gd-block' }, `${count((x) => rookieThrees(d, x))} rookie`)], count((x) => x.t.counts.active), count((x) => x.t.counts.ir), count((x) => x.t.counts.taxi)] }], { stack: true, cls: 'fo-league' }),
  h('p', { class: 'muted' }, `As of ${dateTimeLabel(new Date(d.D.asOf ?? d.now))}. ${d.next} figures are projections, before rookies, against today’s ${usd(CAP)} limit.`),
  h('details', { class: 'fo-how', 'data-more': 'league-cap' }, h('summary', null, 'What each column counts'), h('dl', { class: 'fo-defs' }, DEFS(d).map(([k, v]) => [h('dt', null, k), h('dd', null, v)])))];
}
/** franchiseId: whose team the page is opened for, which only marks its rows. */
export function LeagueContracts(snapshot, franchiseId) {
  const [asked = ''] = viewParts(), view = VIEWS.some((v) => v[0] === asked) ? asked : '', body = h('div', { class: 'fo-body' });
  const draw = () => { const d = openDesk(snapshot, officeTeam(snapshot, franchiseId), draw); keepPlace(body, null, () => body.replaceChildren(...[({ '': () => ContractsTable(d, 'league'), tags: () => TagTracker(d, draw), deadlines: () => LeagueActions(d), teams: () => Teams(d), limits: () => Used(d) })[view]()].flat(5).filter(Boolean))); };
  draw();
  return h('div', { class: 'fo-page fo-real fo-league-page' }, h('nav', { class: 'fo-sub', 'aria-label': 'Contract pages' }, VIEWS.map(([k, t]) => h('a', { href: LEAGUE_HREF + (k ? `/${k}` : ''), 'aria-current': k === view ? 'page' : null }, t))), h('section', { class: 'fo-panel', 'aria-label': VIEWS.find((v) => v[0] === view)[1] }, body));
}
