// The first week a free agent picked up now could really start for a UPS team. Everything "Help my lineup" shows is about that one week. Pure data; unknown stays null.
// How he can be had decides it. A first-come add counts only when the league's own answer says Add. Otherwise he comes from a blind-bid run, and a player who was
// just let go waits for the first run he can be claimed in. A lineup spot locks at a player's own kickoff, so his game has to start after he arrives
// (league_context_v1.md §A4, §A5 and §B).
import { firstRunFor, lockedAfterDrop } from './market_facts.js';
import { weekOf } from './cap_cut.js';
import { release } from './player_index.js';
import { openWeek } from './matchups.js';

const LAST = 17;
/** When he would arrive: { at, by: 'add' | 'run' }, in seconds, or null when nothing more is run this season. adds: the league's answer, or null. run: the next blind-bid run, or null. closes: when bidding ends, or null. */
export function arrival(player, { now, run, closes = null, adds = null }) {
  const ready = adds?.state === 'ready' ? adds.data : null; if (ready?.players[player.id] === 'add') return { at: now, by: 'add' };
  const gone = release(player), next = ready?.nextRunAt ?? run; if (!next) return null;
  const at = !ready && gone && lockedAfterDrop(gone.at, now) ? Math.max(next, firstRunFor(gone.at)) : next;
  return closes !== null && at > closes ? null : { at, by: 'run' };
}
/**
 * { week, by, at, sure } for one free agent, or null when no game is left for him. games: the NFL schedule, or null. sure: his kickoff is known; without it the week
 * the run falls in is used, and a game played before the run that week can't be ruled out.
 */
export function usableWeek(player, { index, games, ...when }) {
  const got = arrival(player, when); if (!got || !player.team || !games) return null;
  const from = Math.max(openWeek(index) ?? LAST + 1, 1), base = weekOf(got.at, index.season);
  for (const g of (games.byTeam[player.team] ?? []).slice().sort((a, b) => a.week - b.week)) {
    if (g.week < from || g.week > LAST || g.final) continue;
    if (g.kickoff ? g.kickoff > got.at : base > 0 && g.week >= base) return { week: g.week, by: got.by, at: got.at, sure: Boolean(g.kickoff) };
  }
  return null;
}
/** The weeks a list could be about, soonest first: [{ week, players, adds }]. players: how many free agents could first play then. adds: how many of them by a first-come add. */
export function usableWeeks(found) {
  const by = new Map(); for (const u of found) if (u) { const w = by.get(u.week) ?? { week: u.week, players: 0, adds: 0 }; w.players += 1; if (u.by === 'add') w.adds += 1; by.set(u.week, w); }
  return [...by.values()].sort((a, b) => a.week - b.week);
}
/**
 * A free agent against one UPS team's active players at his position, by the projections for one week: { above, of, best }, or null when he has none.
 * points(id): that week's projection, or null. open(p): his lineup spot can still change that week. best: the highest-projected of the ones he is above, { player, by }.
 */
export function againstTeam(player, index, franchiseId, { points, open = () => true }) {
  const his = points(player.id); if (his === null) return null;
  const mine = index.players.filter((p) => p.franchiseId === franchiseId && p.rosterStatus === 'ROSTER' && p.pos === player.pos && p.id !== player.id && points(p.id) !== null && open(p)), under = mine.filter((p) => points(p.id) < his).sort((a, b) => points(b.id) - points(a.id));
  return { above: under.length, of: mine.length, best: under.length ? { player: under[0], by: his - points(under[0].id) } : null };
}
