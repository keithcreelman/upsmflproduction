// How many players at each position the UPS actually starts in a week, so "good enough to start" can mean something different for a kicker and a receiver.
// Counted from the lineups on record, not from the rule: the flexible spots are filled as owners filled them. Pure data.
const kept = new WeakMap();
/** { QB: 22, … }: starters a week at each position over the regular-season weeks played, to the nearest whole player. null when a week's lineups aren't all here. */
export function startersAWeek(index, spots = 18, teams = 12) {
  if (kept.has(index)) return kept.get(index);
  const last = index.regularThrough, spots_ = index.players.flatMap((p) => p.lineups?.slice(0, last).filter((l) => l?.started).map(() => p.pos) ?? []), all = spots_.length, total = new Map([...new Set(spots_)].filter(Boolean).map((pos) => [pos, spots_.filter((x) => x === pos).length]));
  // a team may leave a spot empty, so a few can be missing; a whole team's lineup can't
  const out = last && all > last * spots * (teams - 1) ? Object.freeze(Object.fromEntries([...total].map(([pos, n]) => [pos, Math.round(n / last)]))) : null;
  kept.set(index, out); return out;
}
/** The regular-season weeks he finished among that many at his position: { top, games, line }, or null when either isn't known. */
export function starterWeeks(player, index) {
  const line = startersAWeek(index)?.[player?.pos], got = player?.finishes?.filter((f) => f.week <= index.regularThrough && f.points !== null) ?? [];
  return line && got.length ? { top: got.filter((f) => f.place && f.place <= line).length, games: got.length, line } : null;
}
