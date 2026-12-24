// The league's calendar day (Eastern) and clock for a moment in time.
import { leagueNow } from './league_clock.js';
const DAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
const CLOCK = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
export const etDay = (ms) => DAY.format(new Date(ms));
const HOUR = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hourCycle: 'h23' }), WEEKDAY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short' });
/** The Eastern hour, 0 to 23. */
export const etHour = (ms) => Number(HOUR.format(new Date(ms)));
/** "Sat 8:00 PM ET", for a time within the week. */
export const etDayClock = (ms) => `${WEEKDAY.format(new Date(ms))} ${CLOCK.format(new Date(ms)).replace(/\u202f/g, ' ')} ET`;
const SHORT = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', month: 'short', day: 'numeric' });
/** "3:14 PM ET", or "Tue Dec 22, 3:14 PM ET" when that isn't today. */
export const etClock = (ms, now = leagueNow()) => `${etDay(ms) === etDay(now) ? '' : SHORT.format(new Date(ms)).replace(', ', ' ') + ', '}${CLOCK.format(new Date(ms)).replace(/\u202f/g, ' ')} ET`;
