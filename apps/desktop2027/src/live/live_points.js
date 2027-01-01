// One starter's live line, from the league's own live-scores answer. What is missing stays null: not started is not 0, and no answer is not 0.
//   notStarted  his game hasn't begun            playing  his clock is running
//   over        his clock reads zero and nothing else confirms the end (overtime looks the same)
//   final       his clock reads zero and the game kicked off long enough ago that it is over
//   noGame      his NFL team doesn't play this week            unknown  the answer doesn't say
// What is left of a projection runs down with the clock. MFL's projection is used as published: a questionable, doubtful or holdout listing is shown beside him and never
// lowers it, here or in Optimal Lineup. A player MFL lists as out, on injured reserve or suspended has none left; which listings those are is the phone app's own list (live_scoring.js).
import liveScoring from './phone/live_scoring.js';
import { listingOf } from './listing.js';
const box = {}; liveScoring(box);
const { injuryFactor } = box.UPSLive;
const GAME = 3600, SURELY_OVER_MS = 5 * 60 * 60 * 1000;   // the league server's own limit for a game whose clock lags

/** True only when an NFL game is confirmed over. The league server says "final" as soon as the clock reads zero, so that word alone is not enough. */
export const confirmedFinal = (game, at) => game?.status === 'final' && game.kickoff > 0 && at - game.kickoff * 1000 >= SURELY_OVER_MS;

/** games: this week's NFL games by team, or null when they weren't read. at: when the scores were read. */
export function stateOf({ points, secondsLeft, nflTeam, bye }, { games, week, at }) {
  const game = games && nflTeam ? games[nflTeam] ?? null : null;
  if (secondsLeft === null) return 'unknown';
  if (secondsLeft >= GAME) return points ? 'playing' : 'notStarted';   // points can arrive before the clock moves
  if (secondsLeft > 0) return 'playing';
  if (!points && (bye === week || (games && nflTeam && !game))) return 'noGame';
  if (!points && game?.status === 'scheduled') return 'notStarted';
  if (confirmedFinal(game, at)) return 'final';
  return game || points ? 'over' : 'unknown';
}

/** What he is on course for: his points, plus what the clock leaves of his projection. injury: MFL's word for him, '' for none, null when the list wasn't read. */
export function finishOf({ points, secondsLeft, state, projected, injury }) {
  if (['final', 'over'].includes(state)) return points;
  if (!['playing', 'notStarted'].includes(state) || injury === null || (state === 'playing' && points === null)) return null;
  const listed = listingOf(injury);
  if (listed !== 'Holdout' && injuryFactor(listed) === 0) return state === 'playing' ? points : null;
  const sofar = state === 'playing' ? points : 0;
  return projected === null ? null : Math.round((sofar + projected * (Math.min(secondsLeft, GAME) / GAME)) * 100) / 100;
}

/** who: {nflTeam, bye, projected, injury} for one player */
export function liveLine(p, who, about) {
  const state = stateOf({ ...p, nflTeam: who.nflTeam, bye: who.bye }, about);
  const points = ['notStarted', 'noGame'].includes(state) || (state === 'unknown' && !p.points) ? null : p.points;
  return { playerId: p.id, points, state, secondsLeft: p.secondsLeft, finish: finishOf({ points, secondsLeft: p.secondsLeft, state, projected: who.projected, injury: who.injury }) };
}
