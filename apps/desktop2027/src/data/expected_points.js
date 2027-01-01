// Expected points, worked out once for every page: what an average NFL player would score in UPS points from the same throws, carries, targets and returns.
// Three figures always go together, over the same weeks:
//   comparable  (Comparable PPG) his actual points a game from exactly the scoring that is priced
//   expected    (xFP/G) the expected points a game
//   over        (vs. xFP) comparable as shown, less expected as shown, so a row always adds up
// PPG stays the official figure and is never set against xFP: it holds scoring nobody prices, such as a receiver's tackles. Lists sort and rank on the exact difference, not
// the shown one. The figures and each position's status are saved with the private build (expected_points_book.js); no page works out either for itself.
// It describes what happened. It isn't a forecast. Pure data; unknown stays null, never 0.
import { EXPECTED_POINTS_TEXT } from './expected_points_book.js';
import { scoredWeeks } from './games.js';
import { snapshotDateLabel } from '../format/format.js';

export const XFP_POSITIONS = Object.freeze(['QB', 'RB', 'WR', 'TE']);
/** The three columns, in order. A table shows all three or none. */
export const XFP_KEYS = Object.freeze(['cppg', 'xfp', 'xpm']);
const FIELD = Object.freeze({ cppg: 'comparable', xfp: 'expected', xpm: 'over' });
/** From here on the scoring that isn't priced is worth saying. */
export const UNPRICED = 0.5;

let parsed = null;
/** The saved copy, read the first time it is asked for. null when this build has none. */
export const expectedBook = () => (EXPECTED_POINTS_TEXT === null ? null : parsed ??= JSON.parse(EXPECTED_POINTS_TEXT));
/** One tenth, the one way these figures are rounded: a half goes up, so −0.25 is −0.2. A computer can hold an exact half a hair under itself; the hair is added back, as in half_up.js, so every page rounds a figure alike. */
export const tenth = (v) => { const r = Math.round(v * 10 + 1e-8); return r === 0 ? 0 : r / 10; };
/** 'validated', 'provisional' or 'suspended'. No status, or one nobody knows, is suspended. */
export const xfpStatus = (pos, book = expectedBook()) => { const s = book?.status?.[pos]; return s === 'validated' || s === 'provisional' ? s : 'suspended'; };

const mean = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
const bySeason = new WeakMap();
function linesOf(book, season) {
  if (!bySeason.has(book)) bySeason.set(book, new Map());
  const kept = bySeason.get(book);
  if (!kept.has(season)) kept.set(season, new Map((book.seasons?.[season]?.players ?? []).map(([id, pos, weeks]) => [String(id), { pos, weeks: new Map(weeks.map((w) => [w[0], w])) }])));
  return kept.get(season);
}
/**
 * One player over the weeks an index covers. null: not a position it is made for, or this copy has none. Otherwise
 * { games, used, comparable, expected, over, unpriced, shown: { comparable, expected, over }, differs: [week] }.
 * games: his weeks with an MFL score. used: the ones that have a saved line. The others are left out of all three figures, which are null when there are none.
 * unpriced: his actual points a game in those weeks, less comparable. differs: weeks where the source's plays are more than a point off the box score.
 */
export function expectedOf(p, index, book = expectedBook()) {
  if (!book || !p || !XFP_POSITIONS.includes(p.pos) || !book.seasons?.[index.season]) return null;
  const line = linesOf(book, index.season).get(p.id), weeks = scoredWeeks(p, index), got = weeks.map(([w, points]) => { const l = line?.pos === p.pos ? line.weeks.get(w) : null; return l && l.length > 2 ? { week: w, points, comparable: l[1], expected: l[2], differs: l[3] === 1 } : null; }).filter(Boolean);
  const comparable = mean(got.map((w) => w.comparable)), expected = mean(got.map((w) => w.expected)), any = got.length > 0;
  return Object.freeze({ games: weeks.length, used: got.length, comparable, expected, over: any ? comparable - expected : null, unpriced: any ? mean(got.map((w) => w.points)) - comparable : null,
    shown: any ? Object.freeze({ comparable: tenth(comparable), expected: tenth(expected), over: tenth(tenth(comparable) - tenth(expected)) }) : null, differs: got.filter((w) => w.differs).map((w) => w.week) });
}
const readers = new WeakMap();
/**
 * The same for everyone in an index: { here, of(p), enough(p), value(p, key), rank(p, key) }. here: this copy has the season. enough: he can be ranked, which takes a saved
 * line in at least as many weeks as a PPG rank and a position that isn't suspended. value: what a list sorts on, null when he can't be ranked. rank: { rank, of }, or null.
 */
export function expectedReader(index, book = expectedBook()) {
  if (!book) return { here: false, of: () => null, enough: () => false, value: () => null, rank: () => null };
  if (!readers.has(index)) readers.set(index, new Map());
  const made = readers.get(index); if (made.has(book)) return made.get(book);
  const kept = new Map(), of = (p) => { if (!p) return null; if (!kept.has(p.id)) kept.set(p.id, expectedOf(p, index, book)); return kept.get(p.id); };
  const enough = (p) => { const x = of(p); return x !== null && x.used > 0 && x.used >= index.ppgMinimum && xfpStatus(p.pos, book) !== 'suspended'; }, value = (p, key) => (enough(p) ? of(p)[FIELD[key]] : null);
  const orders = new Map(), order = (pos, key) => { const at = `${pos}|${key}`; if (!orders.has(at)) orders.set(at, index.players.filter((p) => p.pos === pos).map((p) => value(p, key)).filter((v) => v !== null)); return orders.get(at); };
  const rank = (p, key) => { const v = p ? value(p, key) : null; if (v === null) return null; const all = order(p.pos, key); return { rank: 1 + all.filter((x) => x > v + 1e-9).length, of: all.length }; };
  const out = Object.freeze({ here: Boolean(book.seasons?.[index.season]), of, enough, value, rank }); made.set(book, out); return out;
}
/** What is shown for a column: a rounded number, or null. */
export const shownOf = (x, key) => x?.shown?.[FIELD[key]] ?? null;
/** "+1.3", "−0.2", "0.0". */
export const overText = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)}`;
export const xfpText = (v) => v.toFixed(1).replace('-', '−');

// ---------- the words, the same on every page ----------
export const XFP_CREDIT = 'Expected points: ffopportunity / nflverse, CC BY-SA 4.0, rescored with UPS rules.';
export const XFP_MEANS = Object.freeze([
  ['xFP/G', 'Expected points a game: the UPS points an average NFL player would score from the same throws, carries, targets and returns. It isn’t a forecast.'],
  ['Comparable PPG', 'His actual points a game from exactly the scoring xFP covers. PPG is still his official figure. It can be higher, because it also counts plays xFP doesn’t cover, such as a receiver’s tackles.'],
  ['vs. xFP', 'Comparable PPG less xFP/G. A plus means he scored more than those chances usually bring. It says little about the weeks ahead.'],
]);
/** What a status means, for the positions that need saying. null for a validated one. */
/** A position that passed its latest check and waits for the league’s approval to come back isn’t said to have failed. */
export const statusWords = (pos, status, waiting = expectedBook()?.waiting?.includes(pos) === true) => ({ provisional: `Provisional: ${pos} xFP is inside the league’s limits, but an outside check hasn’t confirmed it. It can be withdrawn.`, suspended: `Suspended: ${pos} xFP ${waiting ? 'passed its latest check and waits for the league’s approval, so it is still out' : 'hasn’t passed its latest check, so it is out'} of every ranking. Its figures are kept for the commissioner.` })[status] ?? null;
/** The scoring that isn't in these figures, when it is enough to say. null otherwise. */
export const unpricedWords = (x) => (x?.unpriced == null || Math.abs(x.unpriced) < UNPRICED ? null : `${Math.abs(x.unpriced).toFixed(1)} a game of his PPG ${x.unpriced > 0 ? 'comes from' : 'was lost on'} plays xFP doesn’t cover.`);
/** What the small dot says: weeks that are left out, and weeks whose plays don't match the box score. null when neither. */
export function gapWords(x) {
  if (!x?.used) return null; const out = x.games - x.used, n = x.differs.length;
  return [out ? `From ${x.used} of his ${x.games} games. ${out === 1 ? 'One has' : `${out} have`} no expected points.` : null, n ? `In ${n === 1 ? `Week ${x.differs[0]}` : `Weeks ${x.differs.join(', ')}`} the plays it is worked out from differ from the box score by more than a point.` : null].filter(Boolean).join(' ') || null;
}
/** Expected points that stop before the last week a page covers: { through, to }, or null when they reach it. Only for the season being played. */
export function expectedLate(index, book = expectedBook()) {
  const to = index.games ? index.through : index.to ?? index.regularThrough;
  return book && !index.past && book.season === index.season && to > book.through ? { through: book.through, to } : null;
}
/** The weeks of a period these figures really cover, in words, when they stop before its end: "Weeks 13–14". null when they reach it. */
export function lateWords(index, book = expectedBook()) {
  const late = expectedLate(index, book), from = index.from ?? 1; return !late ? null : index.games ? `games through Week ${late.through}` : from > late.through ? 'none of these weeks yet' : from === late.through ? `Week ${from}` : `Weeks ${from}–${late.through}`;
}
/** The last week these figures cover, the day they were checked, and whether the league has finished a week since. null when this copy has none. */
export function expectedWhen(index, book = expectedBook()) {
  if (!book) return null; const last = index.season === book.season && !index.past ? index.everyoneThrough ?? index.through : null, day = book.checkedOn ? `, checked ${snapshotDateLabel(book.checkedOn)}` : '';
  return `Expected points through Week ${book.through}, ${book.season}${day}.${last > book.through ? ` Out of date: scores are in through Week ${last}.` : ''}`;
}
/** Every position that isn't validated, in words, how current the figures are, and the credit. For the notes under a table. */
export const expectedNotes = (positions = XFP_POSITIONS, index = null, book = expectedBook()) => [...(book ? [...positions.map((p) => statusWords(p, xfpStatus(p, book), book.waiting?.includes(p) === true)), index ? expectedWhen(index, book) : null].filter(Boolean) : ['This copy has no expected points.']), XFP_CREDIT];
