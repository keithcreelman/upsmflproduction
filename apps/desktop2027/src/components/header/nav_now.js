// The one fact that is useful now about a destination, for its menu: the next league date that matters there, or the week being played. From the league's own calendar
// only. When the copy can't say what applies today, or nothing is ahead, there is no line; it is never estimated.
import { calendarGroups, EVENT_NAMES, whenLabel } from '../standings/calendar_verified.js';
import { currentWeek } from '../league/season_model.js';
import { copyGap } from '../../data/alerts_league.js';
import { playerIndex } from '../../data/player_index.js';
import { phaseOf, homeNow, PLAYING } from '../home/phase.js';
const DATES = Object.freeze({ 'Front Office': ['mymDeadline', 'extensionDeadline', 'tagDeadline', 'cutDeadline', 'contractDeadline'], Market: ['tradeDeadline'], 'Rookie Draft': ['orderReveal', 'rookieDraft'], Auctions: ['expiredRookieAuction', 'freeAgentAuction'], League: null });
const SOON_DAYS = 30, DAY_MS = 86400000;   // a date further off isn't something to act on now; the calendar has it
/** '' or one short line. */
export function navNow(snapshot, name) {
  if (!snapshot?.calendar || copyGap(snapshot)) return '';
  if (name === 'Statistics' || name === 'Players') { const index = playerIndex(snapshot), week = index?.everyoneThrough ?? index?.through; return week ? `Scores are in through Week ${week}.` : ''; }   // the week the pages themselves state, playoff weeks included
  if (name === 'Game Day') { const phase = phaseOf(snapshot, homeNow(snapshot)), week = currentWeek(snapshot); return PLAYING.includes(phase.id) && week ? `Week ${week}${phase.id === 'playoffs' ? ', UPS playoffs' : ''}.` : ''; }
  if (!(name in DATES)) return '';
  const row = calendarGroups(snapshot.calendar).next.find((r) => (!DATES[name] || DATES[name].includes(r.key)) && Date.parse(r.start) - homeNow(snapshot) <= SOON_DAYS * DAY_MS);
  return row ? `${EVENT_NAMES[row.key]}: ${whenLabel(row)}` : '';
}
