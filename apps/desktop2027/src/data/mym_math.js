// What a multi-year contract (MYM) on a pickup would come to at a bid the owner picks: the salary, the whole contract, what is guaranteed, what letting him go would
// cost at a few points along the way, and which season's cap each part lands on. League rules: league_context_v1.md §C3 (the same salary every year, never loaded, two or
// three years, 14 days from the pickup, four a team a season) and §D1 (75% guaranteed less what he has earned; a contract of $4,000 or less in all costs a flat $1,000
// with more than one year left and nothing in its last). The price of a cut comes from the one calculator every page uses (cap_cut.js).
// It answers "what if". It never says a player is eligible, and nothing here can send anything.
import { firstRunFor } from './market_facts.js';
import { SEASON_WEEKS, cutCost } from './cap_cut.js';

export const MYM_YEARS = Object.freeze([2, 3]), MYM_DAYS = 14, MYM_A_SEASON = 4, CHEAP_TOTAL = 4000, LEAST_BID = 1000, FLAT_CUT = 1000;
const DAY = 86400;
/** A bid is whole thousands, $1,000 or more. */
export const bidOk = (bid) => Number.isInteger(bid) && bid >= LEAST_BID && bid % 1000 === 0;
/**
 * One choice at one bid. years 1: no MYM, he stays a one-year pickup. startWeek: the NFL week the pickup counts from.
 * -> { years, salary, total, small, guaranteed, seasons, cuts: [{ key, cost, earned, season, frees }] } or null for a bid that can't be made.
 * small: $4,000 or less in all. guaranteed: null for a small contract, whose cost is flat and not a guarantee to earn down.
 * cuts: 'soon', before another week is finished; 'summer', after this season and before next year's Free Agent Auction; then for each later season 'midN', after Week 8, and
 * 'summerN', before the auction that follows it. season: the cap the cost lands on. frees: the seasons whose salary comes off.
 */
export function mymCase({ bid, years, season, startWeek }) {
  if (!bidOk(bid) || ![1, ...MYM_YEARS].includes(years) || !(startWeek >= 1 && startWeek <= SEASON_WEEKS)) return null;
  const total = bid * years, status = years === 1 ? 'Vet-WW' : 'Vet-MYM', seasons = Array.from({ length: years }, (_, i) => season + i);
  // `into`: seasons already finished. After the first, the full year is earned and the weeks count from Week 1 again.
  const at = (key, into, completedWeeks, lands) => { const left = years - into, r = cutCost({ contractStatus: status, currentSalary: bid, tcv: total, term: years, remainingYears: left, salarySchedule: Array(left).fill(bid) }, { completedWeeks, startWeek: into ? 1 : startWeek, taxi: false }); return Object.freeze({ key, cost: r.cost, earned: r.earned, season: lands, frees: Object.freeze(seasons.slice(into)) }); };
  const cuts = [at('soon', 0, startWeek - 1, season + 1)];
  for (let i = 1; i < years; i += 1) cuts.push(at(i === 1 ? 'summer' : `summer${i}`, i, 0, season + i), at(`mid${i}`, i, 8, season + i + 1));
  return Object.freeze({ years, salary: bid, total, small: total <= CHEAP_TOTAL, guaranteed: total <= CHEAP_TOTAL ? null : Math.floor(total * 0.75), seasons: Object.freeze(seasons), cuts: Object.freeze(cuts) });
}
/** What each season's cap carries for him: his salary while he is here, and the cost of letting him go in the season it lands on. cut: one of the case's own, or null to keep him to the end. */
export function capBySeason(c, cut = null) {
  const span = c.seasons.concat(c.seasons.at(-1) + 1); return span.map((s) => ({ season: s, salary: c.seasons.includes(s) && !cut?.frees.includes(s) ? c.salary : 0, penalty: cut && cut.season === s ? cut.cost : 0 })).map((x) => ({ ...x, all: x.salary + x.penalty })).filter((x) => x.season <= c.seasons.at(-1) || x.all > 0);
}
/** Finished winning blind bids at a position this season: { bids, middle, low, high }, or null with none. What others paid, not a price. */
export function winningBids(index, pos) {
  const got = index.players.filter((p) => p.pos === pos).flatMap((p) => p.moves.filter((m) => m.side === 'added' && m.kind === 'blindBid' && Number.isFinite(m.amount)).map((m) => m.amount)).sort((a, b) => a - b), m = got.length >> 1;
  return got.length ? { bids: got.length, middle: got.length % 2 ? got[m] : (got[m - 1] + got[m]) / 2, low: got[0], high: got.at(-1) } : null;
}
/** Until when a pickup made at `at` (seconds) can be given an MYM. A trade doesn't start it again. */
export const mymUntil = (at) => at + MYM_DAYS * DAY;
/** This team let him go this season: he has to go unclaimed through a full run open to everybody before this team can pick him up and give him an MYM. The latest time, or null. */
const letGoBy = (player, franchiseId) => player.moves.find((m) => m.side === 'removed' && m.franchiseId === franchiseId && m.kind !== 'trade')?.at ?? null;
/**
 * The run he still has to go unclaimed in before the team that let him go could pick him up and give him an MYM, or null when nothing is left to wait for
 * (league_context_v1.md §C3, reacquisition cooldown: he clears one full run open to the whole league, and the run after that is the first that counts).
 */
export function mymWait(player, franchiseId, run) { const at = letGoBy(player, franchiseId), first = at === null ? null : firstRunFor(at); return first !== null && first >= run ? first : null; }
