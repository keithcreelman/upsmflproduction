// SIMULATED FIXTURES for Home and the shell. Round numbers, sample player names, no owner names. Unknown values stay unknown (null).
// Nothing here is league data. Every figure that reaches the screen is labeled Sample by the component that draws it, and the
// page ribbon names the tier (Simulated). The clock is fixed so tests and screenshots repeat.
import { SIM_FRANCHISES } from './sim_franchises.js';

export const SIMULATED = true;
/** Fri Dec 18, 2026, 3:14 PM ET. The simulated "now". */
export const SIM_NOW = new Date('2026-12-18T20:14:00Z');
const MIN = 60000, HOUR = 60 * MIN;
const at = (ms) => new Date(SIM_NOW.getTime() + ms);
const OPP = SIM_FRANCHISES[2].id, OPP2 = SIM_FRANCHISES[5].id;

export const DESTINATIONS = Object.freeze(['Home', 'Front Office', 'Game Day', 'Players', 'Market', 'Rookie Draft', 'Auctions', 'Statistics', 'League']);
export const UTILITIES = Object.freeze([
  { id: 'calendar', label: 'Calendar', fold: 'f-cal' },
  { id: 'rules-help', label: 'Rules & Help', fold: 'f-rh' },
  { id: 'ups-center', label: 'UPS Center', fold: 'f-ups' },
]);

const injury = { key: 'injury:player-z:q', source: 'Game Day', kind: 'injury', text: 'Injury update: Sample Player Z (starter) is Questionable', link: { label: 'Game Day › My Matchup', route: 'game-day' }, atMs: -70 * MIN };
const injuryDup = { ...injury, source: 'Injury report', atMs: -64 * MIN };
const outbid = { key: 'outbid:player-m', source: 'Auctions', kind: 'outbid', text: 'Outbid update: Sample Player M, current bid $15,000', link: { label: 'Auctions › My bids', route: 'auctions' }, atMs: -20 * MIN };
const lineup = { key: 'lineup:wk13:flex', source: 'Game Day', kind: 'required', text: 'Lineup: a starting slot is empty', link: { label: 'Game Day › My Matchup', route: 'game-day' }, dueMs: 90 * MIN, why: 'a rule-defined obligation' };
const lineupDup = { ...lineup, source: 'Home' };
const roster = { key: 'roster:active-limit', source: 'Front Office', kind: 'required', text: 'Roster: one player over the active limit after an injured reserve return', link: { label: 'Front Office › Roster', route: 'front-office' }, dueMs: 26 * HOUR, why: 'a rule-defined obligation' };
const contract = { key: 'contract:deadline', source: 'Front Office', kind: 'required', text: 'Contract deadline: two decisions are due', link: { label: 'Front Office › Decisions & Cap Plan', route: 'front-office' }, dueMs: 20 * HOUR, why: 'a deadline set in the calendar' };
const otc = { key: 'draft:otc', source: 'Rookie Draft', kind: 'required', text: 'Rookie Draft: you are on the clock', link: { label: 'Rookie Draft › Draft Room', route: 'rookie-draft' }, dueMs: 8 * MIN, why: 'a live event that needs you now' };

const okChecks = [
  { id: 'lineup', name: 'Lineup', ok: true, note: 'saved lineup checked' },
  { id: 'roster', name: 'Roster limits', ok: true, note: 'within limits or listed above' },
  { id: 'deadlines', name: 'Contract deadlines', ok: true, note: 'none due in the next 7 days' },
];

/** `lead` feeds the editorial lead rule: liveWithinHours = hours until the nearest live game, draft clock or auction closing (0 = happening now, null = none).
 *  Each scenario drives the shell (markers), the Alerts service, the Home spotlight and the editorial lead rule inputs. */
export const SCENARIOS = Object.freeze([
  { id: 'week', label: 'Regular season, Week 13', blurb: 'A matchup week with two required actions and two updates.',
    markers: { 'Game Day': ['live'] }, spotlight: 'matchup', events: [lineup, lineupDup, roster, injury, injuryDup, outbid], checkFailsFirst: false,
    lead: { issueAgeHours: 20, nextDueHours: 1.5, liveWithinHours: 0 } },
  { id: 'deadline', label: 'Contract deadline day', blurb: 'A deadline within 24 hours; Market and Front Office show Deadline today.',
    markers: { Market: ['dl'], 'Front Office': ['dl'] }, spotlight: 'deadline', events: [contract, injury], checkFailsFirst: false,
    lead: { issueAgeHours: 20, nextDueHours: 20, liveWithinHours: null } },
  { id: 'draft', label: 'Rookie Draft live', blurb: 'You are on the clock. The editorial lead rule cannot apply during a live event.',
    markers: { 'Rookie Draft': ['otc'] }, spotlight: 'live', events: [otc], checkFailsFirst: false,
    lead: { issueAgeHours: 20, nextDueHours: 0.1, liveWithinHours: 0 } },
  { id: 'quiet', label: 'Quiet day', blurb: 'No required actions, one update, and a fresh issue: the editorial lead rule holds.',
    markers: {}, spotlight: 'matchup', events: [outbid], checkFailsFirst: false,
    lead: { issueAgeHours: 20, nextDueHours: 100, liveWithinHours: null } },
  { id: 'clear', label: 'All clear', blurb: 'Every check ran; nothing is required and there are no updates.',
    markers: {}, spotlight: 'matchup', events: [], checkFailsFirst: false,
    lead: { issueAgeHours: 80, nextDueHours: 100, liveWithinHours: null } },
  { id: 'unavailable', label: 'A check could not run', blurb: 'The roster check cannot run. Alerts never say "No alerts" then.',
    markers: {}, spotlight: 'matchup', events: [injury], checkFailsFirst: true,
    lead: { issueAgeHours: 80, nextDueHours: 100, liveWithinHours: null } },
]);
export const DEFAULT_SCENARIO = 'week';
export const scenarioById = (id) => SCENARIOS.find((s) => s.id === id) || SCENARIOS.find((s) => s.id === DEFAULT_SCENARIO);
export const baseChecks = () => okChecks.map((c) => ({ ...c }));
export const resolveWhen = (ev) => ({ ...ev, due: ev.dueMs != null ? ev.dueMs : undefined, at: ev.atMs != null ? at(ev.atMs) : undefined });
export const simAt = at;

/** Spotlight, snapshot, UPS Center and pulse fixtures. Franchise ids come from the franchise list. */
export function homeFixtures(viewingId) {
  const me = viewingId;
  return {
    matchup: { week: 'Week 13', myProjected: 116, opponents: [{ franchiseId: me === OPP ? OPP2 : OPP, projected: 112, kickoff: at(26 * HOUR) }], stakes: 'Win and you hold your place in the seeding. This is the seeding rule, not a prediction.' },
    live: { event: 'Rookie Draft', round: 2, clockMs: 8 * MIN, note: 'No automatic pick is made for you. The draft clock follows the league vote.' },
    deadline: { title: 'Contract deadline checklist', items: [
      { text: 'Review two expiring contracts', dueMs: 20 * HOUR, state: 'open' },
      { text: 'Confirm your tag decision', dueMs: 20 * HOUR, state: 'open' },
      { text: 'Check your roster against the limit', dueMs: 26 * HOUR, state: 'done' },
    ] },
    center: { lead: { section: 'Analysis', headline: 'Week 13 · The race for the postseason', dek: 'The playoff picture is taking shape. This sample edition explores the matchups that could change the standings, the moves worth following and the draft stakes ahead.', read: '6 min read', issued: at(-20 * HOUR) },
      more: [{ section: 'Matchups and the race for seeding', headline: 'Who’s hot, who’s fading' }, { section: 'This week’s roster developments', headline: 'The injury report' }, { section: 'Championship contenders', headline: 'The playoff picture' }, { section: 'The race for draft position', headline: 'Placement games' }, { section: 'What the next result means', headline: 'Picks and payouts' }, { section: 'Around the league', headline: 'The weekly rundown' }, { section: 'Position-by-position research', headline: 'Quarterback watch' }, { section: 'Recent transaction activity', headline: 'The trade desk' }] },
    snapshot: {
      record: { w: 7, l: 5, t: 0 },
      cap: { room: 8000, year: 2027, status: 'provisional' },
      deadMoney: { room: null, year: 2027 },                       // unknown stays unknown
      contracts: { count: 18, endYear: 2026, tagCandidates: 2 },
      lineup: { saved: true },
      market: { nextRunMs: 44 * HOUR, pendingBids: 2, roster: { have: 30, max: 30 }, bidWarning: { capRoom: 8000 } },
      news: [
        { player: 'Sample Player Z', text: 'injury designation changed to Questionable', kind: 'Observed' },
        { player: 'Sample Player Q', text: 'placed on injured reserve', kind: 'Observed' },
        { player: 'Sample Player R', text: 'signed by an NFL team', kind: 'Observed' },
      ],
    },
    pulse: [
      { franchiseId: SIM_FRANCHISES[1].id, text: 'won Sample Player P at auction', amount: 12000, atMs: -35 * MIN },
      { franchiseId: SIM_FRANCHISES[3].id, text: 'extended Sample Player S', amount: 20000, atMs: -2 * HOUR },
      { franchiseId: OPP2, text: 'traded Sample Player T and a 2027 pick', amount: null, atMs: -5 * HOUR },
      { franchiseId: me === SIM_FRANCHISES[7].id ? SIM_FRANCHISES[8].id : SIM_FRANCHISES[7].id, text: 'signed Sample Player U', amount: 5000, atMs: -9 * HOUR },
      { franchiseId: SIM_FRANCHISES[10].id, text: 'released Sample Player V', amount: null, atMs: -22 * HOUR },
    ],
  };
}
