// How many active players a team may have right now. The one answer: no page keeps its own number. Taxi squad and injured reserve players don't count.
//
// docs/league_context_v1.md §B1: "35 until the September contract deadline, then 30." §G4: before the Free Agent Auction there is no roster limit at all.
// The date is the league calendar's and the time is the league clock's. When either is missing the limit is null and `why` says so. A move is then held to
// `hold`, the smaller number, so an unknown date never lets one through.
import { ceilingApplies } from './cap_room.js';
import { etDay } from '../live/when.js';
import { lockTime } from '../live/league_clock.js';

/** The most a team may have during an auction, which always comes before the contract deadline (§A2, §B1). */
export const AUCTION_LIMIT = 35;
/** The most from the contract deadline on, so in every week of the season. */
export const SEASON_LIMIT = 30;
const UNSURE = `The active roster limit is ${AUCTION_LIMIT} until the contract deadline and ${SEASON_LIMIT} after it. Which one applies right now can’t be confirmed.`;
const PARTS = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const eastern = (ms) => PARTS.format(new Date(ms)).replace(', ', ' ');
/** When the data was read. Time only goes forward, so whatever had closed by then is closed. */
const readAt = (s) => { const ms = s.live?.teams ?? Date.parse(s.sourceCommitUtc ?? s.snapshotDate); return Number.isFinite(ms) ? ms : null; };
/** Now, for a rule: the league's clock on the connected site (null until the league has said the time), the data's own time in a dated copy. */
const timeNow = (read) => { if (globalThis.__UPS_BUILD__?.network !== 'read-only') return read; const now = lockTime(); return now === null ? null : Math.max(now, read ?? now); };

/**
 * -> { limit, hold, applies, why }
 *   limit    35, 30, or null when it can't be confirmed
 *   hold     the number to hold a move to: the limit, or 30 while it isn't confirmed
 *   applies  false in the off-season, null when the auction or title game date isn't known
 * at: milliseconds, to ask about another moment.
 */
export function rosterLimit(snapshot, { at } = {}) {
  const read = snapshot ? readAt(snapshot) : null, now = snapshot ? at ?? timeNow(read) : null;
  const deadline = snapshot?.calendar?.rows?.find((r) => r.season === snapshot.season && r.key === 'contractDeadline' && r.start) ?? null;
  // Before or after the deadline? The hour isn't always set, and then nothing is said about the day itself.
  const side = (ms) => { const t = eastern(ms), day = t.slice(0, 10); return day !== deadline.start ? (day > deadline.start ? 'after' : 'before') : !deadline.time ? null : t >= `${deadline.start} ${deadline.time}` ? 'after' : 'before'; };
  // The deadline is the last Sunday before Week 1 (§C2), so a finished week proves it has passed. An earlier time than now can prove that too, but never that it is still to come.
  const passed = snapshot?.throughWeek >= 1 && !(at < read) || deadline && now === null && read !== null && side(read) === 'after';
  const where = passed ? 'after' : deadline && now !== null ? side(now) : null, limit = where === null ? null : where === 'after' ? SEASON_LIMIT : AUCTION_LIMIT;
  return Object.freeze({ limit, hold: limit ?? SEASON_LIMIT, applies: now === null ? null : ceilingApplies(snapshot, snapshot.season, etDay(now)), why: limit === null ? UNSURE : null });
}
/** Is there no spot left for one more? */
export const rosterFull = (active, l) => active >= l.hold;
/** Whether an add needs a drop: false, 'full', or 'unsure' when only the smaller number says so. */
export const needsDrop = (active, l) => (!rosterFull(active, l) ? false : l.limit === null && active < AUCTION_LIMIT ? 'unsure' : 'full');
export const dropText = (need) => (need === 'unsure' ? `Choose a player to drop. ${UNSURE}` : 'Your active roster is full. Choose a player to drop.');
/** "31 of 35", or "31, limit not confirmed". */
export const ofLimit = (active, l) => (l.limit === null ? `${active}, limit not confirmed` : `${active} of ${l.limit}`);
