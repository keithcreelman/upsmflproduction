// What time it is for a rule that opens or closes by date. The connected site uses the clock, even when the league can't be read: a window that closed
// yesterday is closed, however old the copy is. Every other build is a dated copy and is judged on its own date.
import { etDay } from '../live/when.js';
import { leagueNow } from '../live/league_clock.js';
const connected = () => globalThis.__UPS_BUILD__?.network === 'read-only';
/** Milliseconds: now on the connected site, never earlier than the data; otherwise the data's own time. */
export const nowOr = (dataMs) => (connected() ? Math.max(leagueNow(), dataMs) : dataMs);
/** The Eastern date: today on the connected site, never earlier than the data; otherwise the data's own date. */
export const todayOr = (dataDay) => { if (!connected()) return dataDay; const day = etDay(leagueNow()); return day > dataDay ? day : dataDay; };
