// What a team can still spend and which spots it still has to fill in the Free Agent Auction. Plain arithmetic. The same as the page's
// (the Desktop app's own copy, its live_rooms/money.js): change both together. A part that isn't known makes the answer unknown, never a number.
import { AUCTION_RULES, LINEUP, POSITIONS } from "./rules.js";
const NONE = Object.freeze(Object.fromEntries(POSITIONS.map((p) => [p, 0])));
const over = (n, least) => Math.max(0, n - least), short = (n, least) => Math.max(0, least - n);
/** How many more players a legal lineup needs. counts: {QB: 2, ...}, players who can start. */
export function lineupNeeds(counts) {
  const c = { ...NONE, ...counts };
  const fixed = POSITIONS.reduce((n, p) => n + short(c[p], LINEUP[p]), 0);
  const flexible = over(c.RB, LINEUP.RB) + over(c.WR, LINEUP.WR) + over(c.TE, LINEUP.TE);
  return fixed + short(flexible, LINEUP.flex) + short(over(c.QB, LINEUP.QB) + over(flexible, LINEUP.flex), LINEUP.superflex)
    + short(over(c.DL, LINEUP.DL) + over(c.LB, LINEUP.LB) + over(c.DB, LINEUP.DB), LINEUP.defense);
}
/** roster: [{pos, status, salary}]. Taxi players don't count; injured reserve counts half its salary and no spot. */
export function rosterFacts(roster) {
  const counts = { ...NONE }; let size = 0, taxi = 0, ir = 0, unknown = 0, salary = 0, blank = 0;
  for (const p of roster) {
    if (p.status === "TAXI_SQUAD") { taxi++; continue; }
    if (p.salary === null || p.salary === undefined) blank++; else salary += p.salary * (p.status === "INJURED_RESERVE" ? 0.5 : 1);
    if (p.status === "INJURED_RESERVE") { ir++; continue; }
    size++; if (POSITIONS.includes(p.pos)) counts[p.pos]++; else unknown++;
  }
  return { counts, size, taxi, ir, unknown, salary: blank ? null : salary };
}
/** leading: [{holds, pos}], what each leading bid ties up: the team's own maximum for itself, the public price for anyone else. */
export function standing({ roster, adjustments = null, leading = [], limit = AUCTION_RULES.faa.capLimit }) {
  const facts = rosterFacts(roster), known = leading.every((l) => Number.isFinite(l.holds)), committed = known ? leading.reduce((n, l) => n + l.holds, 0) : null;
  const available = facts.salary === null || !Number.isFinite(adjustments) || committed === null ? null : limit - facts.salary - adjustments - committed;
  const countsIfWon = { ...facts.counts }; for (const l of leading) if (POSITIONS.includes(l.pos)) countsIfWon[l.pos]++;
  return { ...facts, adjustments, committed, available, withLeads: facts.size + leading.length, countsIfWon };
}
/**
 * What the roster would be if this team won him and everyone it leads. THE ONE PLACE that decides whether the player being bid on counts toward the 27 (and toward
 * the lineup) that money is kept back for. Today he does. The commissioner's ruling is pending: if he shouldn't, change it here, and in the page's copy, only.
 */
export function ifWon(team, pos, leads) {
  const him = leads ? 0 : 1;   // someone it already leads is in withLeads and countsIfWon
  return { size: team.withLeads + him, counts: { ...team.countsIfWon, [pos]: team.countsIfWon[pos] + him } };
}
/**
 * How many players this team would have if it won him and everyone it leads. THE ONE PLACE that decides whether leading bids count toward the most a roster can hold
 * (35 during the auction). Today they do, so a team can't win its way past the limit. The commissioner's ruling is pending: if they shouldn't, return
 * team.size + (leads ? 0 : 1) here instead, and count the lineup's spots in mostFor from team.counts to match.
 */
export const rosterIfWon = (team, leads) => team.withLeads + (leads ? 0 : 1);
/**
 * The most this team can bid on this player: {known, most, code}. $1,000 is kept back for every spot it would still have to fill afterward, up to 27 players and a
 * legal lineup. current: its own maximum on him now, because a raise replaces it. leads: whether he is already among its leading bids.
 * rosterLimit: the most players a roster can hold now (rules.js rosterMost), or null when that isn't known.
 */
export function mostFor(team, { pos, current = 0, leads = false, rosterLimit = null }) {
  const rules = AUCTION_RULES.faa, no = (code) => ({ known: true, most: 0, code });
  if (team.available === null) return { known: false, most: null, code: "money_unknown" };
  if (!POSITIONS.includes(pos)) return { known: false, most: null, code: "position_unknown" };
  if (!Number.isInteger(rosterLimit)) return { known: false, most: null, code: "roster_limit_unknown" };
  if (rosterIfWon(team, leads) > rosterLimit) return no("roster_full");
  // everyone it leads takes a spot, exactly as in the line above, and fills one of the lineup's
  if (lineupNeeds({ ...team.countsIfWon, [pos]: team.countsIfWon[pos] + (leads ? 0 : 1) }) > rosterLimit - rosterIfWon(team, leads)) return no("spots_needed");
  const { size, counts } = ifWon(team, pos, leads), keep = Math.max(0, rules.rosterLeast - size, lineupNeeds(counts));
  return { known: true, most: Math.max(0, team.available + current - keep * rules.reserve), code: null };
}
