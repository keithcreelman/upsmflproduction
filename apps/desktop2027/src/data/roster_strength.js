// How strong a team's signed players have been at each position, which is a different question from whether its starting spots can be filled. The planner counts the
// spots (planner.js lineup); this says who would fill them and how they scored this season. One calculation for Home, the Roster and the Cap Plan. Not a grade, not a
// forecast, and never one score made of several. A player with no games has no strength: it is never 0. Pure data.
import { startersAWeek, startableWeeks, topTwelveWeeks, scoringSplit, usualSplit, STARTABLE_LEAST } from './starter_level.js';

/** The spots an offense starts beside its set positions: two flex (RB, WR or TE), then one superflex, which a quarterback may fill too. */
export const FLEX = Object.freeze({ spots: 2, from: Object.freeze(['RB', 'WR', 'TE']) });
/** A quarterback room is judged on two: one has to start, and a second may take the superflex. The second is never required. */
export const QB_LOOKED_AT = 2;
const best = (a, b) => (b.ppg ?? -1) - (a.ppg ?? -1), ppgOf = (r) => r.ppg ?? r.player?.ppg ?? null;
/** One player's own record: { row, ppg, rank, weeks, top12, split }. top12 is a quarterback's only. rank: among his position by points a game, null with too few games. */
const recordOf = (row, index) => { const p = row.player ?? null; return Object.freeze({ row, ppg: ppgOf(row), rank: p?.ppgRank?.rank ?? null, weeks: p ? startableWeeks(p, index) : null, top12: p ? topTwelveWeeks(p, index) : null, split: p ? scoringSplit(p, index) : null }); };
/**
 * One position. rows: its signed players, each { id, pos, ppg, player }. need: how many the lineup must start there. Nobody signed: null.
 *   players    everyone, best points a game first
 *   looked     the ones the strength is about: as many as must start, and for quarterbacks the best two
 *   strong     how many of everyone rank among the players UPS teams start in a week at that position; unranked: how many have too few games to say
 *   share      the startable share of the looked-at players' games together, or null with none. For quarterbacks read each one's own instead: a second one is a choice
 *   usual      the same share for every UPS starter at the position
 */
export function positionStrength(pos, rows, need, index) {
  if (!rows.length) return null;
  const line = startersAWeek(index)?.[pos] ?? null, players = [...rows].sort((a, b) => best({ ppg: ppgOf(a) }, { ppg: ppgOf(b) })).map((r) => recordOf(r, index)), looked = players.slice(0, pos === 'QB' ? QB_LOOKED_AT : Math.max(1, need));
  const got = looked.map((p) => p.weeks).filter(Boolean), top = got.reduce((a, g) => a + g.top, 0), games = got.reduce((a, g) => a + g.games, 0), usual = usualSplit(pos, index);
  return Object.freeze({ pos, need, line, players, looked, strong: line === null ? null : players.filter((p) => p.rank !== null && p.rank <= line).length, unranked: players.filter((p) => p.rank === null).length,
    top, games, share: games ? Math.round((100 * top) / games) : null, usual: usual ? Math.round(usual.share.boom + usual.share.start) : null, few: games < STARTABLE_LEAST });
}
/**
 * Who could take the superflex, by points a game, once every set spot and both flex spots have the best signed players left: { choices: [record, …], best }.
 * A second quarterback and the best RB, WR or TE still free are both named, so a team without a second quarterback isn't read as short of one. Empty when nobody is left.
 */
export function superflexChoices(rows, need, index) {
  const of = (pos) => rows.filter((r) => r.pos === pos).sort((a, b) => best({ ppg: ppgOf(a) }, { ppg: ppgOf(b) })), spare = FLEX.from.flatMap((pos) => of(pos).slice(need[pos])).sort((a, b) => best({ ppg: ppgOf(a) }, { ppg: ppgOf(b) }));
  const choices = [of('QB')[need.QB], spare[FLEX.spots]].filter(Boolean).map((r) => recordOf(r, index)).sort(best);
  return Object.freeze({ choices, best: choices[0] ?? null });
}
