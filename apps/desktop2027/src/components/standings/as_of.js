// One short line saying what is live and what is a dated copy. The live update marks each part it used (`live`) or couldn't use (`notUpdated`);
// a page never calls a part live on its own.
import { etClock } from '../../live/when.js';
import { snapshotDateLabel } from '../../format/index.js';
import { lastFinalWeek, lastRegular } from '../league/season_model.js';
import { readsOf } from '../../data/player_index.js';
const day = (s) => snapshotDateLabel(s.snapshotDate);
export const weeksText = (from, to) => (to < from ? 'no finished weeks yet' : from === to ? 'Week ' + from : 'Weeks ' + from + '–' + to);
/** When the weeks were read: "read Dec 23, 2026", or "Weeks 1–15 read Dec 23, 2026; Week 16 read Dec 29, 2026" when they weren't all read the same day. */
export const readText = (reads) => (reads.length === 1 ? 'read ' + snapshotDateLabel(reads[0].day) : reads.map((r) => weeksText(r.from, r.to) + ' read ' + snapshotDateLabel(r.day)).join('; '));
/** Finished weeks the player figures leave out because every player's scores for them didn't load, or null. The same words on every page. */
export const missingLine = (index) => (index?.missing ? weeksText(index.missing.from, index.missing.to) + (index.missing.from === index.missing.to ? ' is' : ' are') + ' final, but not every player’s scores loaded, so ' + (index.missing.from === index.missing.to ? 'it isn’t' : 'they aren’t') + ' counted yet' : null);
/** How far the player scores behind a page go, when they were read, and any finished week that is missing. */
export const scoresLine = (index, what = 'Scores') => [index.through < 1 ? what + ': no finished weeks yet' : what + ' through Week ' + index.through, index.everyoneReads ? readText(index.everyoneReads) : null, missingLine(index)].filter(Boolean).join(' · ');
/** How far the standings go. Once the regular season is over they are final and live only confirms them; before that they go through the newest week in the
 *  league's own table, and a finished week that isn't in it yet is named. */
export function standingsLine(s) {
  const over = s.throughWeek === lastRegular(s), later = Math.min(lastFinalWeek(s), lastRegular(s));
  if (!over && !later) return 'No week is final yet, so every team is level';
  const what = over ? 'Regular season final, Weeks 1 to ' + s.throughWeek : 'Standings through Week ' + s.throughWeek + (later > s.throughWeek ? ' · Week ' + later + ' is final but not in them yet' : '');
  if (s.live?.standings) return what + ' · checked against MFL ' + etClock(s.live.standings);
  return what + ' · from MFL as of ' + day(s) + (s.notUpdated?.standings === 'standings differ' ? ' · MFL’s standings read differently now, so this is still the earlier copy' : '');
}
/** When the league results on file were read: the saved weeks on the saved date, later weeks when each came in. */
export const resultReads = (s) => readsOf(lastFinalWeek(s), s.snapshotDate, s.resultReads);
/** The day one week's results were read. */
export const weekReadDay = (s, week) => (resultReads(s).find((r) => week >= r.from && week <= r.to) ?? s).day ?? s.snapshotDate;
/** Finished weeks: how far they go, when MFL last said so, and when the weeks themselves were read. */
export function resultsLine(s, what = 'Results') {
  const week = lastFinalWeek(s), missed = /^week (\d+) /.exec(s.notUpdated?.weeks ?? '')?.[1];
  if (!week) return what + ': no week is final yet';
  return what + ' final through Week ' + week + (s.live?.weeks && !missed ? ' as of ' + etClock(s.live.weeks) : '') + ' · ' + readText(resultReads(s)) + (missed ? ' · Week ' + missed + ' is final but didn’t load' : '');
}
/** Scores of the week being played, only while the league is answering for it. */
export const liveWeekLine = (s) => (s.live?.week ? 'Week ' + s.liveWeek.week + ' scores as of ' + etClock(s.live.week) : null);
/** The date line of a page of games: this week's live scores, else how far the results go, else the saved copy's date. */
export const gamesLine = (s) => liveWeekLine(s) ?? (s.live ? resultsLine(s) : 'Updated ' + day(s));
