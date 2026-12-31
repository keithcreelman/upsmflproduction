// Rushing near the goal line for quarterbacks and running backs, from the league's saved play-by-play: how often he ran, how often he scored, and his part of his team's chances.
// It describes his role. It isn't a grade or a forecast. Kneel-downs are out of every count here and kept beside them, because the official carries in the box score include them.
// This season is kept week by week. An earlier one is its whole UPS regular season and nothing smaller. Pure data; unknown stays null, never 0.
/** The fewest team chances a share is shown for, about five games. Under it even a half share could be far off, so a page gives the two counts and no percent. */
export const TEAM_LEAST = 20;
/** What the counts are, for a help text. */
export const RED_ZONE_NOTE = 'A rush that started at the opponent’s 20, 10 or 5-yard line or closer, scrambles included, so each count holds the closer ones. Kneel-downs are left out here, and official rushing statistics still include them.';
const FIELDS = ['in20', 'in10', 'in5', 'td', 'team20', 'kneels'], kept = new WeakMap();
/** sums: in the order of FIELDS. A place past the end of a saved line is a recorded zero. */
const at = (v, i) => (i < v.length ? v[i] : 0);
/** Someone who had games and no box score in them had no such rush. His team's chances in those games aren't kept, so there is no share. */
export const NO_RUSHES = Object.freeze({ in20: 0, in10: 0, in5: 0, td: 0, kneels: 0, team20: null, lines: 0, share: null });
const line = (sums, lines) => Object.freeze({ in20: sums[0], in10: sums[1], in5: sums[2], td: sums[3], kneels: sums[5], team20: sums[4], lines, share: sums[4] >= TEAM_LEAST ? (100 * sums[0]) / sums[4] : null });
function work(book, season, from, to) {
  const s = book?.red_zone; if (!s || s.fields.join() !== FIELDS.join()) return null;
  if (season !== s.season) {
    const rows = s.past?.[season], regular = book.seasons?.[season]?.regular; if (!rows || from !== 1 || to !== regular) return null;
    return new Map(rows.map(([number, games, ...v]) => [String(number), line(FIELDS.map((_, i) => at(v, i)), games)]));
  }
  if (!(from >= 1 && from <= to && to <= s.through)) return null;
  // the weeks he has a box score for: one whose plays aren't saved would make the rest read as all of it, so his sums aren't known
  const boxes = new Map(book.seasons?.[season]?.players ?? []), inside = (w) => w[0] >= from && w[0] <= to, out = new Map();
  for (const [number, weeks] of s.players) {
    const mine = weeks.filter(inside), games = boxes.get(number)?.filter(inside).length ?? mine.length;
    if (mine.length && mine.length === games) out.set(String(number), line(FIELDS.map((_, i) => mine.reduce((a, w) => a + at(w, i + 1), 0)), games));
  }
  return out;
}
/** The last week there is anything for: `to`, or an earlier one when this season's plays stop sooner than its scores. The figures then say through which week they run. null: none are here. */
export const zoneTo = (book, season, to) => { const s = book?.red_zone; return !s ? null : Number(season) === s.season ? (Math.min(to, s.through) >= 1 ? Math.min(to, s.through) : null) : to; };
/**
 * Red-zone rushing over some weeks: Map(id -> { in20, in10, in5, td, kneels, team20, games, share }), or null when this copy doesn't hold those weeks.
 * in20 holds in10, and in10 holds in5. td: rushing touchdowns on runs that started inside the 20, so a long one isn't in it. team20: his team's runs inside the 20 in the games he played.
 * lines: how many box scores the sums hold; a figure a game never divides by it (games.js). share: percent of team20 that were his, null under TEAM_LEAST. A player with nothing on record isn't in the map: that is unknown. One in it with 0 played and had none.
 */
export function redZoneSums(book, season, from, to) {
  if (!book?.red_zone) return null;
  if (!kept.has(book)) kept.set(book, new Map()); const mine = kept.get(book), key = [season, from, to].join();
  if (!mine.has(key)) mine.set(key, work(book, Number(season), from, to));
  return mine.get(key);
}
