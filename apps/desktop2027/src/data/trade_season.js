// What a trade's timing depends on that waits on a league ruling: the season it counts in, and when the cap applies to it.
import { nowOr } from './today.js';
import { contractView } from './league_season.js';

// The question about a trade made after the deadline that waits on a league ruling. The answer is here and nowhere else, so a ruling changes this one line.
//   counts   'this'  players and traded salary both count in the season that is ending, until the league's contracts roll over. What the live league does today.
//            'next'  the whole trade is held to next season's cap, the most traded salary is half of next season's salary, and it waits for that league year.
export const AFTER_SEASON = Object.freeze({ counts: 'this' });

const ALLOWED = { counts: ['this', 'next'] };
/** The setting in use, or the one given. An answer nobody defined is an error, never a quiet default. */
export function afterSeason(rules = AFTER_SEASON) {
  for (const [k, allowed] of Object.entries(ALLOWED)) if (!allowed.includes(rules[k])) throw new Error(`trade_season: ${k} can't be ${rules[k]}`);
  return rules;
}

// When the cap applies to a trade. Being over it never blocks one: each team over the cap accepts its own exact amount (ruling of September 28, 2026).
// It goes off at the end of the fantasy season (DR-CAP-OFFSEASON-02). Whether it comes back when the Free Agent Auction starts or when it ends isn't settled,
// so between the two nothing here says yes or no. The answer changes `returns` and nothing else.
//   returns  'unsettled'  from the auction's start to its end the cap may apply: the amount is shown and still accepted
//            'start'      it applies from the auction's start
//            'end'        it stays off until the auction is over
//   ends     the days after the first day of the championship week through which it still applies, so its last game is always inside
export const CAP_DATES = Object.freeze({ returns: 'unsettled', ends: 4 });
const DURING = { unsettled: 'may', start: true, end: false };

const PARTS = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const eastern = (ms) => PARTS.format(new Date(ms)).replace(', ', ' ');
/** The moment a rule is judged at when none is given: now on the connected site, midday of the data's own day in a dated copy. */
const momentOf = (snapshot) => nowOr(Date.parse(`${snapshot.snapshotDate}T17:00:00Z`));
const find = (snapshot, season, key) => snapshot?.calendar?.rows?.find((r) => r.season === season && r.key === key && r.start) ?? null;
const opened = (auction, t) => t >= `${auction.start} ${auction.time ?? '00:00'}`;
/**
 * Does that season's cap apply at that Eastern moment ("2027-07-31 12:00")? true, false, 'may' (not settled), or null when the dates can't say. Only false asks nothing of an owner.
 * An auction with a time opens at that minute. One with no end date is over once the contract deadline has passed or a week is finished: both always come after it.
 */
export function capAt(league, season, t, dates = CAP_DATES) {
  const snapshot = contractView(league);   // the season the contracts are for: last season's results say nothing about the new one's cap
  if (!Object.hasOwn(DURING, dates.returns)) throw new Error(`trade_season: returns can't be ${dates.returns}`);
  if (!t) return null;
  if (season > snapshot.season + 1) return false;
  const day = t.slice(0, 10), ahead = season > snapshot.season, auction = find(snapshot, season, 'freeAgentAuction'), finals = ahead ? null : find(snapshot, season, 'finals');
  if (!auction) return ahead && day <= `${season}-05-31` ? false : null;   // the auction is never before June
  if (!ahead && !finals) return null;
  if (!opened(auction, t)) return false;
  const deadline = find(snapshot, season, 'contractDeadline'), over = auction.end ? day > auction.end : !ahead && snapshot.throughWeek >= 1 || deadline && day > deadline.start ? true : deadline ? false : null;
  if (!over) return over === null && dates.returns !== 'start' ? null : DURING[dates.returns];
  if (ahead || Date.parse(day) <= Date.parse(finals.start) + dates.ends * 86400000) return true;
  const next = find(snapshot, season + 1, 'freeAgentAuction');   // once the next auction may have opened, this season's data can't say
  return (next ? !opened(next, t) : day <= `${season + 1}-05-31`) ? false : null;
}
/** The same at a moment in milliseconds. */
export const capApplies = (snapshot, season, at = momentOf(snapshot), dates) => capAt(snapshot, season, Number.isFinite(at) ? eastern(at) : null, dates);
/** The season whose cap counts at that moment: the next one from the minute its auction opens, or may have opened. */
export function capSeason(league, at = momentOf(league)) {
  const snapshot = contractView(league), next = snapshot.season + 1, auction = find(snapshot, next, 'freeAgentAuction'), t = Number.isFinite(at) ? eastern(at) : null;
  return !t || (auction ? !opened(auction, t) : t.slice(0, 10) <= `${next}-05-31`) ? snapshot.season : next;
}
/** Whether the cap that counts at that moment applies. */
export const capNow = (snapshot, at = momentOf(snapshot), dates) => capApplies(snapshot, capSeason(snapshot, at), at, dates);
/** When the limit comes back, for the line about the auction. */
export const CAP_BACK = { unsettled: 'The cap may apply again from here. Whether it waits for the end of the auction isn’t settled.', start: 'The cap limit applies again from here.', end: 'The cap limit applies again when the auction ends.' }[CAP_DATES.returns];
/** The season a trade's cap is measured in, for the page and for the send alike: the one that counts now, or the one the trade waits for (tradeWindow().money). */
export const capYear = (snapshot, { money = 0 } = {}, at) => Math.max(contractView(snapshot).season + money, capSeason(snapshot, at));

// ---------- when trades are open ----------
const dayAfter = (day, n) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);
/**
 * open: before the deadline · closed: from the deadline until championship week is over · offseason: after it · unknown: the dates aren't here.
 * Trading closes for the season at the deadline and opens again when championship week ends (league_context_v1.md §A6; owners' vote, 2022).
 * ahead: 1 when a trade made next lands after the season, for contracts, picks and roster spots. money: the season its salaries count in, 0 this one, 1 the next
 *   (AFTER_SEASON holds that choice). reopens: the last day of championship week.
 * The deadline is a kickoff. While its time isn't known, trades are closed from the start of that day: `time` is null and `unsure` is true on the day itself.
 */
export function tradeWindow(league, now = nowOr(league.live?.teams ?? Date.parse(league.sourceCommitUtc ?? league.snapshotDate)), rules) {
  const snapshot = contractView(league), { counts } = afterSeason(rules), at = (key) => snapshot.calendar?.rows?.find((r) => r.season === snapshot.season && r.key === key && r.start) ?? null;
  const deadline = at('tradeDeadline'), finals = at('finals'), reopens = finals ? dayAfter(finals.start, 4) : null;
  const base = { deadline: deadline?.start ?? null, time: deadline?.time ?? null, reopens };
  // contracts have rolled over and nobody has set this season's trade deadline yet. It falls during the season, so up to the contract deadline trades are open
  if (!deadline && snapshot !== league && Number.isFinite(now) && at('contractDeadline')?.start >= eastern(now).slice(0, 10)) return { state: 'open', ahead: 0, money: 0, ...base };
  if (!deadline || !Number.isFinite(now)) return { state: 'unknown', ahead: 0, money: 0, ...base };
  const t = eastern(now), closes = `${deadline.start} ${deadline.time ?? '00:00'}`, unsure = !deadline.time && t.slice(0, 10) === deadline.start;
  if (t < closes) return { state: 'open', ahead: 0, money: 0, ...base };
  return { ...(unsure ? { unsure } : {}), state: reopens && t.slice(0, 10) > reopens ? 'offseason' : 'closed', ahead: 1, money: counts === 'next' ? 1 : 0, ...base };
}
