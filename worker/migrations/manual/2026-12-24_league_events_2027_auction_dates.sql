-- 2026-12-24_league_events_2027_auction_dates.sql
-- Corrects two 2027 dates in the league calendar. RUN BY HAND, once, only on Keith's go for this exact file:
--   cd worker && npx wrangler d1 execute ups-mfl-db --remote --file migrations/manual/2026-12-24_league_events_2027_auction_dates.sql
--
--   Expired Rookie Auction nominations open   Sat 2027-05-29 -> Mon 2027-05-31 (6:00 AM ET, Memorial Day)
--   Last day for cuts before the FA Auction   Wed 2027-07-28 -> Thu 2027-07-29 (closes 12:00 PM ET)
--
-- RULINGS: nominations open Memorial Day Monday at 6 AM ET (Keith 2026-05-27, canon A3; DR-ERA-CALENDAR-01, 2026-12-16).
-- Cuts close 48 hours before the configured FA Auction opening (DR-FAA-CUTDOWN-48H-01, 2026-12-17); it opens
-- Saturday 2027-07-31 at noon ET (DR-FAA-CALENDAR-01).
--
-- WHY NOT COMMISH SETTINGS > UPDATE LEAGUE CALENDAR: its saved settings hold ONE season and still hold 2026's. Saving 2027
-- dates there now would replace dates the 2026 season still uses, such as the FA Auction opening that decides which cap
-- year a cut's charge belongs to. When those settings move to 2027, "ERA opens" must be 2027-05-31 06:00 and "Roster
-- lock" 2027-07-29 12:00; the push then writes these same two dates.
--
-- This table stores days, not times, so the time is in the description. Nothing watches this table for changes: running
-- this sends no message. MFL is not touched.
--
-- Each UPDATE carries the wrong date as a guard, so a row that was already fixed, or holds something nobody expected, is
-- left alone. Safe to run twice. WRITES: 2 rows. No schema, contract, cap or settings change.
-- KEEP THE "BEFORE" OUTPUT: it is what the rollback restores.

SELECT 'BEFORE' AS phase, event, date, description, source FROM league_events WHERE nfl_season = '2027' ORDER BY date, event;

UPDATE league_events
   SET date = '2027-05-31',
       description = 'Expired Rookie Auction nominations open Monday, May 31, 2027 at 6:00 AM ET (Memorial Day)',
       source = 'keith_ruling@2026-12-24'
 WHERE event = 'ups_expired_rookie_auction_start' AND nfl_season = '2027' AND date = '2027-05-29';

UPDATE league_events
   SET date = '2027-07-29',
       description = 'Last day for cuts before the Free Agent Auction: closes Thursday, July 29, 2027 at 12:00 PM ET, 48 hours before it opens',
       source = 'keith_ruling@2026-12-24'
 WHERE event = 'ups_last_day_for_cuts' AND nfl_season = '2027' AND date = '2027-07-28';

SELECT 'AFTER' AS phase, event, date, description, source FROM league_events WHERE nfl_season = '2027' ORDER BY date, event;
