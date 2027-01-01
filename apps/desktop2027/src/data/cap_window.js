// When the cap limit is on, for a trade in a plan. Two dates decide it, and only one of them is ruled.
//   The end:    the end of the title game's week, the same day cap_room.js uses.
//   The return: with the next Free Agent Auction. Whether that is when the auction starts or when it ends is not ruled, so between the two the cap "may" apply.
// That open answer is held once, in trade_season.js (CAP_DATES.returns), so every page changes together. 'open' is this file's word for 'unsettled'.
import { CAP_DATES } from './trade_season.js';
export const CAP_RETURNS = { unsettled: 'open', start: 'start', end: 'end' }[CAP_DATES.returns];

const DAY = 86400000, ANSWERS = ['open', 'start', 'end'];
/**
 * day, finals, opens and closes are Eastern days ("2027-07-31") or null when nobody has set them. finals: the title game's week. opens, closes: the next auction.
 * -> { ahead, state }. ahead: 0 when this season's limit is the one to look at, 1 for next season's.
 *    state: 'on', 'off', 'may' (the auction is running and the return isn't ruled) or null when the dates can't say, which never means there is no limit.
 */
export function capWindow({ day, season, finals = null, opens = null, closes = null }, returns = CAP_RETURNS) {
  if (!ANSWERS.includes(returns)) throw new Error(`cap_window: the cap can't return at ${returns}`);
  if (!day) return { ahead: 0, state: null };
  if (opens && day >= opens) {
    // contracts have rolled over by now, so next season's room is the one that matters whatever the answer is
    return { ahead: 1, state: returns === 'start' || (closes && day > closes) ? 'on' : returns === 'end' && closes ? 'off' : 'may' };
  }
  if (!finals) return { ahead: 0, state: null };
  if (Date.parse(day) <= Date.parse(finals) + 4 * DAY) return { ahead: 0, state: 'on' };
  // the auction is never before June, so with no date set the cap is off until then and unknown after
  return { ahead: 0, state: opens || day <= `${season + 1}-05-31` ? 'off' : null };
}
