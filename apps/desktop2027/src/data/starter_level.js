// How many players at each position the UPS actually starts in a week, so "good enough to start" can mean something different for a kicker and a receiver.
// Counted from the lineups on record, not from the rule: the superflex, flex and defensive flex spots are filled as owners filled them. The method was approved on
// December 27, 2026. An index stops where its `regularThrough` does, so one made for an earlier week counts no later lineup or score. Pure data.
import { NFL_BYES } from './player_index.js';
import { neverPlayed } from './no_snap_weeks.js';

/** The lineup each season's MFL rules asked for: the spots a team starts and how many teams. A season that isn't here has no line, because another year's rules would give a wrong one. */
export const LINEUPS = Object.freeze({ 2026: Object.freeze({ spots: 18, teams: 12 }) });
/** The fewest games before a player's share is put in order against others. It is shown under that, and says so. */
export const STARTABLE_LEAST = 7;
const kept = new WeakMap();
/** { QB: 22, … }: starters a week at each position over the regular-season weeks the index covers, to the nearest whole player. null when a week's lineups aren't all here or the season's rules aren't on record. */
export function startersAWeek(index) {
  if (kept.has(index)) return kept.get(index);
  const rule = LINEUPS[index.season], last = index.regularThrough, spots = index.players.flatMap((p) => p.lineups?.slice(0, last).filter((l) => l?.started).map(() => p.pos) ?? []), all = spots.length, total = new Map([...new Set(spots)].filter(Boolean).map((pos) => [pos, spots.filter((x) => x === pos).length]));
  // a team may leave a spot empty, so a few can be missing; a whole team's lineup can't
  const out = rule && last && all > last * rule.spots * (rule.teams - 1) ? Object.freeze(Object.fromEntries([...total].map(([pos, n]) => [pos, Math.round(n / last)]))) : null;
  kept.set(index, out); return out;
}
/** The regular-season weeks he played: the ones MFL has a score for, less any 0.0 confirmed as a game he never entered. */
export const playedWeeks = (player, index) => player?.finishes?.filter((f) => f.week <= index.regularThrough && f.points !== null && !(f.points === 0 && neverPlayed(index.season, player.id, f.week))) ?? [];
/**
 * How well he did when he played. Startable weeks: the regular-season weeks he finished among that many at his position, whoever he belonged to and whether or not
 * anybody started him. { top, games, line, share, few }, or null when either isn't known. Players tied at the line all count. share: percent of the games he played,
 * so a missed game never lowers it: that is what availability() says. few: under STARTABLE_LEAST games, so he is shown but not put in order.
 */
export function startableWeeks(player, index) {
  const line = startersAWeek(index)?.[player?.pos], got = playedWeeks(player, index), top = got.filter((f) => f.place && f.place <= line).length;
  return line && got.length ? { top, games: got.length, line, share: (100 * top) / got.length, few: got.length < STARTABLE_LEAST } : null;
}
/**
 * How often he was there to play: { played, of, missed: [week], share }. of: his NFL team's games in those weeks. null for a player no team has, or one with no score at all.
 * teamsNear(week): the teams he may have been on that week, so the bye of a team he has since left isn't counted as a game he missed. Why he missed one isn't on record.
 */
export function availability(player, index, teamsNear = () => [player.team]) {
  const got = playedWeeks(player, index); if (!got.length || !player.team || !player.bye) return null;
  const played = new Set(got.map((f) => f.week)), byes = NFL_BYES[index.season] ?? {}, missed = [];
  for (let week = 1; week <= index.regularThrough; week++) if (!played.has(week) && !teamsNear(week).some((t) => byes[t] === week)) missed.push(week);
  const of = got.length + missed.length; return { played: got.length, of, missed, share: (100 * got.length) / of };
}
