// Cap Plan and its pages: My plan, Saved scenarios, Compare, Plan a trade, Teams, Every contract and Dates. Each has its own address.
import { h } from '../../lib/dom.js';
import { DataTable } from '../table/table.js';
import { offseason, allTeams, dayLabel, openingWords, RULES } from '../../data/cap_team.js';
import { add } from '../../data/planner.js';
import { SIM_FRANCHISES } from '../../data/sim_franchises.js';
import { NEXT_SEASON_LEAVES_OUT } from '../../data/cap_room.js';
import { rosterLimit, ofLimit } from '../../data/roster_limit.js';
import { plural } from '../../format/index.js';
import { Meter } from '../../lib/svg.js';
import { viewParts } from '../kit/kit.js';
import { money, block, facts } from './parts.js';
import { ChargesAhead, Deadlines } from './league_facts.js';
import { ContractsTable, openTeam } from './contracts_table.js';
import { MyPlan } from './plan_page.js';
import { Notices, WhosePlan, notMine } from './plan_panel.js';
import { Saved } from './scenarios.js';
import { Compare } from './compare_plans.js';
import { PlanTrade } from './trade_plan.js';
import { SpendingTable, LengthTable } from './team_spread.js';
import { PLAN_PAGES, planHref, Choice, table, select, small, words, usd, lo, hi, CAP } from './desk.js';

const OLD = { 'what-if': 'plan', 'off-season': 'dates', seasons: 'plan', 'compare-teams': 'teams' };   // addresses from earlier versions of this page
/** The Cap Plan page named in the address. */
export const planPage = () => { const asked = viewParts()[0], key = OLD[asked] ?? asked; return PLAN_PAGES.some((p) => p[0] === key) ? key : 'plan'; };
/** The pages that are the plan itself, so the plan isn't shown again beside them. */
export const IS_PLAN = Object.freeze(['plan', 'saved', 'compare', 'trade']);
export const PlanNav = (d, page) => { const label = (k, t) => (k === 'plan' && notMine(d) ? 'Your what-if' : k === 'saved' && d.book.saved.length ? `${t} (${d.book.saved.length})` : t); return [h('nav', { class: 'fo-sub', 'aria-label': 'Cap Plan pages' }, PLAN_PAGES.map(([k, t]) => h('a', { href: planHref(k), 'aria-current': k === page ? 'page' : null }, label(k, t)))), h('div', { class: 'fo-sub-menu' }, select('fo-plan-page', 'Cap Plan page', PLAN_PAGES.map(([k, t]) => [k, label(k, t)]), page, (k) => { location.hash = planHref(k); }))]; };

/** The most the room could be, which is the room itself when it is known. */
const most = (v) => hi(v) ?? lo(v);
const TEAM_VIEWS = [['cap', 'Cap'], ['position', 'By position'], ['length', 'By contract length']];
function Teams(d) {
  const view = d.view.teams ?? 'cap', pick = h('div', { class: 'fo-row fo-planbar' }, Choice('What to compare', TEAM_VIEWS, view, (k) => d.show({ teams: k })));
  const Other = { position: SpendingTable, length: LengthTable }[view];
  if (Other) return [pick, ...Other(d, allTeams(d.snapshot, SIM_FRANCHISES.map((f) => f.id)))];
  const all = allTeams(d.snapshot, SIM_FRANCHISES.map((f) => f.id)).map((t) => ({ t, z: d.of(t.franchiseId) })).sort((a, b) => most(b.z.room[1]) - most(a.z.room[1])), league = (of) => words(all.reduce((a, x) => add(a, of(x)), 0)), count = (of) => String(all.reduce((a, x) => a + of(x), 0));
  const open = (id) => { openTeam(d, id); location.hash = planHref('contracts'); };
  return [pick, table('Every team’s cap', [['Team', 'l'], `${d.team.season} room`, `${d.next} room so far`, [h('span', { class: 'sr-only' }, 'Share of the limit left'), 'l'], `Signed for ${d.next}`, `${d.next} salary`, `${d.next} penalties`, 'Rookies', 'Loaded', 'Active', 'IR', 'Taxi'], [...all.map(({ t, z }) => ({ class: t.franchiseId === d.me ? 'is-mine' : null, cells: [h('button', { type: 'button', class: 'fo-nm', 'aria-label': `${d.teamOf(t.franchiseId)}: every contract`, on: { click: () => open(t.franchiseId) } }, d.teamOf(t.franchiseId)), t.cap.room === null ? 'Not known' : usd(t.cap.room), words(z.room[1]), Meter((most(z.room[1]) / CAP) * 100, 'fo-meter'), String(z.lim[1].players), words(z.base[1]), d.D.booked[t.franchiseId] == null ? small('Not known') : words(d.D.booked[t.franchiseId]), small(words(z.rook)), [String(z.lim[1].loaded), z.lim[1].unknown ? small(` +${z.lim[1].unknown} not known`) : null], String(t.counts.active), String(t.counts.ir), String(t.counts.taxi)] })),
    { class: 'fo-total', cells: ['The whole league', league((x) => x.t.cap.room), league((x) => x.z.room[1]), '', count((x) => x.z.lim[1].players), league((x) => x.z.base[1]), '', '', count((x) => x.z.lim[1].loaded), count((x) => x.t.counts.active), count((x) => x.t.counts.ir), count((x) => x.t.counts.taxi)] }], { stack: true }),
  h('p', { class: 'muted' }, `Room is before rookies, against today’s ${usd(CAP)} limit. It counts signed contracts and penalties already charged to ${d.next}. The league shows each owner only their own penalties, so another team’s room is the most it could be.`)];
}
const later = (text) => h('span', { class: 'muted' }, text);
function Dates(d) {
  const { team, snapshot } = d, next = team.off.season, y = team.plan[team.off.ahead], ending = team.rows.filter((r) => r.finalYear).length, active = ofLimit(team.counts.active, rosterLimit(snapshot));
  return [h('div', { class: 'fo-two' }, block(`Your ${next} off-season, in date order`, DataTable({ caption: `Dates for the ${next} off-season`, tableClass: 'dt-text fo-wide', rows: offseason(snapshot, team), columns: [
    { key: 'day', label: 'When', render: (r) => (r.day ? h('span', null, r.key === 'opens' ? openingWords(team.off) : dayLabel(r.day), h('small', { class: 'muted gd-block' }, r.basis === 'rule' ? 'From the league’s date rule' : 'Set')) : later('Date not set')) }, { key: 'title', label: 'What happens', id0: true, render: (r) => h('span', null, h('strong', null, r.title), h('small', { class: 'muted gd-block' }, r.detail)) },
    { key: 'days', label: 'Days left', num: true, render: (r) => (r.days === null ? h('span', { class: 'muted' }, h('span', { 'aria-hidden': 'true' }, '–'), h('span', { class: 'sr-only' }, 'Not known')) : r.days < 0 ? later('Passed') : r.days === 0 ? 'Today' : String(r.days)) }] })),
  block(`Where you stand for ${next}`, facts([[`${next} salaries`, money(y.salary), `${plural(y.players, 'player')} on the cap, ${team.rows.filter((r) => r.status === 'taxi' && r.years.length > 1).length} on taxi`], ['Room so far', money(y.room), y.room !== null && y.room < 0 ? 'Over. You have until the auction to get under.' : NEXT_SEASON_LEAVES_OUT], ['Loaded contracts', `${team.loaded.count} of ${team.loaded.limit}`, team.loaded.unknown ? `${team.loaded.unknown} more can’t be told.` : `Counting contracts that run into ${next}.`],
    [`Ending with ${team.season}`, plural(ending, 'contract')], ['Active roster', active, `The minimum is ${RULES.rosterMin}.`], ['Cap floor', money(RULES.floor), 'Reach it during the auction or by the contract deadline.']]))), ChargesAhead(team), Deadlines(team)];
}
export const PlanTab = (d, page) => [IS_PLAN.includes(page) ? WhosePlan(d) : null, ({ plan: MyPlan, saved: Saved, compare: (x) => [Notices(x), Compare(x)], trade: (x) => [Notices(x), PlanTrade(x)], teams: Teams, contracts: (x) => ContractsTable(x, 'league'), dates: Dates })[page](d)];
