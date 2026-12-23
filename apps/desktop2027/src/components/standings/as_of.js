// One short line saying what is live and what is a dated copy. The live update marks each part it used (`live`) or couldn't use (`notUpdated`);
// a page never calls a part live on its own.
import { etClock } from '../../live/when.js';
import { snapshotDateLabel } from '../../format/index.js';
import { lastFinalWeek } from '../league/season_model.js';
const day = (s) => snapshotDateLabel(s.snapshotDate);
export const weeksText = (from, to) => (from === to ? 'Week ' + from : 'Weeks ' + from + '–' + to);
/** The regular season is over, so its standings are final. Live only confirms them. */
export function standingsLine(s) {
  const what = 'Regular season final, Weeks 1 to ' + s.throughWeek;
  if (s.live?.standings) return what + ' · checked against MFL ' + etClock(s.live.standings);
  return what + ' · from MFL as of ' + day(s) + (s.notUpdated?.standings === 'standings differ' ? ' · MFL’s standings read differently now, so this is still the earlier copy' : '');
}
/** Finished weeks: how far they go and when that was last checked. */
export function resultsLine(s, what = 'Results') {
  const week = lastFinalWeek(s), missed = /^week (\d+) /.exec(s.notUpdated?.weeks ?? '')?.[1];
  return what + ' final through Week ' + week + (s.live?.weeks ? ' · checked ' + etClock(s.live.weeks) : ' · from MFL as of ' + day(s)) + (missed ? ' · Week ' + missed + ' is final but didn’t load' : '');
}
/** Scores of the week being played, only while the league is answering for it. */
export const liveWeekLine = (s) => (s.live?.week ? 'Week ' + s.liveWeek.week + ' scores as of ' + etClock(s.live.week) : null);
