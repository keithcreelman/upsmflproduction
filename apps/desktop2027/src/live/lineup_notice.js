// What the league's rules (G3) say about starting someone who is listed out, on injured reserve or doubtful. It turns on notice: was he listed by his deadline?
// The one place that deadline is worked out on Desktop. tests/lineup_notice.check.mjs compares it with the league server's own check.
import { etDay, etDayClock, etHour } from './when.js';
import { lockTime } from './league_clock.js';
import { listingOf } from './listing.js';
const HOUR = 3600e3, DAY = 24 * HOUR, CAP_HOUR = 20;

/** The listings that make starting him a lineup violation by themselves: Out, and injured reserve of any kind. The rule names no other. Doubtful is one only if he then doesn't play. */
export const outViolation = (status) => /^(Out|IR)\b/.test(listingOf(status) ?? '');
const isDoubtful = (status) => listingOf(status) === 'Doubtful';

/** 24 hours before his own kickoff. For a game on Sunday, Monday or Tuesday it is never later than 8 PM ET that Saturday. Milliseconds in and out; null when the kickoff isn't known. */
export function noticeDeadline(kickoff) {
  if (!(kickoff > 0)) return null;
  const day = Date.parse(`${etDay(kickoff)}T00:00:00Z`), weekday = new Date(day).getUTCDay(), plain = kickoff - DAY; if (weekday > 2) return plain;
  const saturday = day - (weekday + 1) * DAY, cap = [4, 5].map((behind) => saturday + (CAP_HOUR + behind) * HOUR).find((ms) => etHour(ms) === CAP_HOUR);   // Eastern time is 4 or 5 hours behind
  return Math.min(plain, cap);
}
/**
 * p: the player. ctx: the lineup rules' shared input. injuriesAt: when the injury list was read; without it, now.
 * inTime: he is known to have been listed by his deadline, because the list that has him was read by then. MFL doesn't say when it listed him, so after that it isn't known.
 */
export function noticeOf(p, { games = null, now = lockTime(), injuriesAt = null } = {}) {
  const team = String(p?.nflTeam ?? '').trim().toUpperCase(), g = team && Object.hasOwn(games ?? {}, team) ? games[team] : null, deadline = noticeDeadline(g?.kickoff * 1000);
  return { deadline, inTime: deadline !== null && now !== null && Math.min(now, injuriesAt ?? now) <= deadline };
}
/** The rule in one line, after "He is listed …". Empty when the rules say nothing about that listing. */
export function listingRule(status, { deadline, inTime }) {
  const out = outViolation(status); if (!out && !isDoubtful(status)) return '';
  const start = out ? '' : ' If he doesn’t play, it’s a lineup violation'; if (inTime) return out ? ' Starting him is a lineup violation.' : `${start}.`;
  return `${out ? ' It’s a lineup violation' : start} if he was ${/^IR/.test(listingOf(status)) ? 'on injured reserve,' : 'listed'} out or doubtful by ${deadline === null ? 'his notice deadline' : etDayClock(deadline)}; later news isn’t.${deadline === null ? ' His kickoff isn’t known.' : ''}`;
}
