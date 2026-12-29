// Facts the Market shows beside a free agent: how often he was used lately, and when a player a UPS team just let go can be claimed. Pure data, no page code
// and no reads. Unknown stays null, never 0.
import { boxTotals, opportunities } from './statistics_model.js';
import { etParts } from '../format/index.js';
import { release } from './player_index.js';

const DAY = 86400, RUN_DAYS = [4, 5, 6, 0], RUN_HOUR = 9;   // blind bids run Thursday, Friday, Saturday and Sunday at 9:00 AM ET (league_context_v1.md §A4)
/** The weeks "recent" covers: the last four finished ones. */
export const recentWeeks = (through) => [Math.max(1, through - 3), through];
/** Fewer earlier games than this say too little to compare with, so no change is shown (approved Market design). */
export const EARLIER_GAMES = 4;
/**
 * How often each player was used: usage(player) -> { now, change, share, games }, or null when this copy has no box scores.
 * now: carries and targets a game over the recent weeks (what counts for a position is opportunities()). change: against his earlier weeks this season.
 * share: his part of his NFL team's targets, in the games he played.
 */
export function usageOf(book, index) {
  if (!book || book.season !== index.season) return null;
  const pos = (id) => index.byId.get(id)?.pos ?? null, through = Math.min(index.through, book.seasons[book.season].through), [from, to] = recentWeeks(through);
  const late = boxTotals(book, index.season, from, to, pos), early = from > 1 ? boxTotals(book, index.season, 1, from - 1, pos) : null;
  const each = (box, p) => { const b = box?.byId.get(p.id), n = b ? opportunities(p.pos, b.totals) : null; return n === null ? null : { games: b.games, value: n / b.games }; };
  const read = (p) => {
    const now = each(late, p), before = each(early, p), t = late?.byId.get(p.id)?.totals;
    return { now: now?.value ?? null, games: now?.games ?? null, change: now && before && before.games >= EARLIER_GAMES ? now.value - before.value : null, share: typeof t?.targets === 'number' && t.team_targets > 0 ? t.targets / t.team_targets : null };
  };
  return Object.assign(read, { from, to });
}

/** 9:00 AM ET on the day a moment falls in, in seconds. Works on both sides of a clock change. */
function runOn(at) { const { y, m, day } = etParts(at * 1000), first = Date.UTC(y, m - 1, day, RUN_HOUR + 4) / 1000; return etParts(first * 1000).h === RUN_HOUR ? first : first + 3600; }
/** The first blind-bid run that starts later than `at`, by the usual schedule. */
export function runAfter(at) { for (let d = 0; ; d += 1) { const run = runOn(at + d * DAY); if (run > at && RUN_DAYS.includes(etParts(run * 1000).wd)) return run; } }
/** When blind bids and first-come adds stop for a season: the league calendar's own shut-off on MFL (read Dec 27, 2026: Mon, Jan 4, 2027, 9:00 PM ET). A season
 *  that isn't listed has none on record, and the usual schedule is then said to be only that. */
const CLOSES = Object.freeze({ 2026: Date.parse('2027-01-04T21:00:00-05:00') / 1000 });
/** When that season's bids and first-come adds stop, in seconds; null when no time is on record. */
export const bidsStop = (season) => CLOSES[season] ?? null;
/**
 * The next blind-bid run that will really happen: { run, last, closes, sure, why }. run: null when there is none on the calendar, and then why says when they
 * start again. last: nothing runs after it this season. sure: the season's shut-off is on record. Waivers open again on the first Thursday after the Free Agent
 * Auction (league_context_v1.md §B); until that auction begins there are no runs, and the day it ends isn't on the calendar.
 */
export function nextBidRun(snapshot, at) {
  const season = snapshot.season, closes = CLOSES[season] ?? null, auction = snapshot.calendar?.rows?.find((r) => r.season === season && r.key === 'freeAgentAuction' && r.start)?.start ?? null;
  const again = (year) => `They open again on the first Thursday after the ${year} Free Agent Auction.`, none = (why) => ({ run: null, last: false, closes, sure: closes !== null, why });
  if (auction && at < Date.parse(`${auction}T04:00:00Z`) / 1000) return none(`Blind bids aren’t open. ${again(season)}`);
  const run = runAfter(at);
  if (closes !== null && run > closes) return none(`${at < closes ? `The last ${season} run is over` : `Blind bids are over for ${season}`}. ${again(season + 1)}`);
  return { run, last: closes !== null && runAfter(run) > closes, closes, sure: closes !== null, why: '' };
}
/** A player who was let go is locked until the first run that starts more than 24 hours later, for every team (league_context_v1.md §B). */
export const firstRunFor = (droppedAt) => runAfter(droppedAt + DAY);
/** Still locked at `now`: the next run comes before the first one he can be claimed in. */
export const lockedAfterDrop = (droppedAt, now) => runAfter(now) < firstRunFor(droppedAt);
/** What his salary was when the team that let him go picked him up this season: { amount } for a winning bid, { least: true } for a first-come add, else null. */
export function pickupPay(player) {
  const gone = release(player), got = gone && player.moves.find((m) => m.side === 'added' && m.at <= gone.at); if (!got || got.franchiseId !== gone.franchiseId) return null;
  return got.kind === 'blindBid' && got.amount !== null ? { amount: got.amount } : got.kind === 'freeAgent' ? { least: true } : null;
}
