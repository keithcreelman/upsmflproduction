// What a "game" is, once, for every per-game figure in the app: a week MFL has a score for him, 0.0 included. PPG has always divided by that, and since December 30, 2026
// NFL statistics do too, on every page. No page works out its own count. It is the interim standard until games can be counted from NFL snaps, and the words below say so.
//
// A week without a figure can be three different things, and they are never mixed:
//   zero      MFL gave him 0.0, his NFL team's box score for that week is on file, and it has no line for him. He was in the game and did nothing it counts, so each statistic is 0 and the week counts.
//             A 0.0 alone proves nothing: with that box score not here, the week is missing.
//   missing   MFL gave him points and the box scores have no line for him. His statistics exist and aren't here, so the week is left out of both sides.
//   out       MFL has no score for him: a bye, an injury, inactive, or not on a team. It isn't a game, and it says nothing about how he plays.
// Checked December 30, 2026 against the NFL's snap counts: all but 1 of 15,735 weeks with an MFL score in 2026 (Weeks 1-14), and all but 6 of 19,356 in 2025, had a snap; and of the weeks
// without a score, 54 of 8,163 and 80 of 10,326 had one, nearly all on special teams. Pure data. Unknown stays null, never 0.

/** The words for the count, wherever it is named. */
export const GAME_WORDS = 'per week with an MFL score';
export const GAME_COUNT = 'weeks with an MFL score';
export const LINE_COUNT = 'weeks with an NFL statistic';
export const GAME_NOTE = 'A game is a week MFL has a score for him, 0.0 included. A game with no NFL statistic counts as 0. A week with no MFL score isn’t a game. A week whose statistics are missing is left out.';

/** What one week was: 'played', 'zero', 'missing', 'unscored' (he has a line and MFL has no score: kept in totals, never in a figure a game) or 'out'. score: null for none. known: false when none of his box scores can be found although he scored. */
export const weekState = (score, line, known = true) => (typeof score !== 'number' ? (line ? 'unscored' : 'out') : line ? 'played' : score === 0 && known ? 'zero' : 'missing');
/** His MFL scores, a place a week. */
export const scoresOf = (p) => p?.allWeeks ?? p?.weeks ?? [];
/** The weeks PPG is divided by, over what an index covers: [[week, points]]. An index of each player's latest games lists his own weeks. */
export const scoredWeeks = (p, index) => { const all = scoresOf(p), weeks = p.recentWeeks ?? all.map((_, i) => i + 1).slice((index.from ?? 1) - 1, index.to ?? index.regularThrough); return weeks.filter((w) => typeof all[w - 1] === 'number').map((w) => [w, all[w - 1]]); };
const COUNTS = ['played', 'zero', 'missing', 'unscored', 'out'];
/** { played: [week], zero: [week], missing: [...], unscored: [...], out: [...] } over some weeks. lines: the weeks he has a box score for. anyLine: he has one somewhere this season. onFile(week): is the box score here that would have named him? */
export function sortWeeks(scores, lines, weeks, anyLine = lines.size > 0, onFile = () => false) {
  const known = anyLine || !scores.some((v) => typeof v === 'number' && v !== 0), out = Object.fromEntries(COUNTS.map((k) => [k, []]));
  for (const w of weeks) out[weekState(scores[w - 1], lines.has(w), known && onFile(w))].push(w);
  return out;
}
/**
 * The same from a season's sums, where the weeks can't be told apart: scores, his MFL scores for those weeks; lines, how many box scores the sums hold (0: none).
 * { games, zero }, or null when the two counts can't both be right: more box scores than scores, or more weeks with points than box scores. Then no figure a game is shown.
 */
export function sortSums(scores, lines) {
  const got = scores.filter((v) => typeof v === 'number'), points = got.filter((v) => v !== 0).length;
  return got.length && points <= lines && lines <= got.length ? { games: got.length, zero: got.length - lines } : null;
}
/** How many of his games a figure is from, when some of their statistics are missing: { used, of, least }. least: his season is kept as sums, so at least that many. null when nothing is missing. */
export const coverOf = (used, of, least = false) => (used > 0 && used < of ? Object.freeze({ used, of, least }) : null);
export const coverWords = (box) => { const c = box?.cover; return c ? `From ${c.least ? 'at least ' : ''}${c.used} of his ${c.of} games. Statistics for the other ${c.of - c.used === 1 ? 'one' : c.of - c.used} are missing.` : null; };
/** The sums over the same weeks a figure a game counts, for a rate that stands beside one: a rate divides by its own chances, never by games. */
export const gameSums = (box) => box?.counted ?? null;
/** One statistic a game. The only place in the app that divides an NFL statistic by games. box: a player's entry from boxTotals(). read(sums): the amount. null when either isn't known. */
export function aGame(box, read) {
  const v = box?.games && box.counted ? read(box.counted) : null;
  return typeof v === 'number' && Number.isFinite(v) ? v / box.games : null;
}
