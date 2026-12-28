// How many players at each position the UPS actually starts in a week, so "good enough to start" can mean something different for a kicker and a receiver.
// Counted from the lineups on record, not from the rule: the superflex, flex and defensive flex spots are filled as owners filled them. Pure data.
const kept = new WeakMap();
/** { QB: 22, … }: starters a week at each position over the regular-season weeks played, to the nearest whole player. null when a week's lineups aren't all here. */
export function startersAWeek(index, spots = 18, teams = 12) {
  if (kept.has(index)) return kept.get(index);
  const last = index.regularThrough, spots_ = index.players.flatMap((p) => p.lineups?.slice(0, last).filter((l) => l?.started).map(() => p.pos) ?? []), all = spots_.length, total = new Map([...new Set(spots_)].filter(Boolean).map((pos) => [pos, spots_.filter((x) => x === pos).length]));
  // a team may leave a spot empty, so a few can be missing; a whole team's lineup can't
  const out = last && all > last * spots * (teams - 1) ? Object.freeze(Object.fromEntries([...total].map(([pos, n]) => [pos, Math.round(n / last)]))) : null;
  kept.set(index, out); return out;
}
/**
 * Startable weeks: the regular-season weeks he finished among that many at his position, whoever he belonged to and whether or not anybody started him.
 * { top, games, line, share, few }, or null when either isn't known. games: the weeks MFL has a score for him. A 0.0 is one, because he played; a bye or a missed game has no score and isn't.
 * Players tied at the line all count. share: percent of his games. few: under half the season's weeks, the same least a PPG rank needs, so he is shown but not put in order.
 */
export function startableWeeks(player, index) {
  const line = startersAWeek(index)?.[player?.pos], got = player?.finishes?.filter((f) => f.week <= index.regularThrough && f.points !== null) ?? [];
  const top = got.filter((f) => f.place && f.place <= line).length;
  return line && got.length ? { top, games: got.length, line, share: (100 * top) / got.length, few: got.length < index.ppgMinimum } : null;
}
