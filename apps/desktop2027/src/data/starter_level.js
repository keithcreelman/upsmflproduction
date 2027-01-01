// How many players at each position the UPS actually starts in a week, so "good enough to start" can mean something different for a kicker and a receiver.
// Counted from the lineups on record, not from the rule: the superflex, flex and defensive flex spots are filled as owners filled them. The method was approved on
// December 27, 2026. An index stops where its `regularThrough` does, so one made for an earlier week counts no later lineup or score. Pure data.
import { NO_SNAPS, neverPlayed } from './no_snap_weeks.js';

/** The lineup each season's MFL rules asked for: the spots a team starts and how many teams. A season that isn't here has no line, because another year's rules would give a wrong one. */
export const LINEUPS = Object.freeze({ 2026: Object.freeze({ spots: 18, teams: 12 }) });
/** Under this many games a share says what happened and isn't a pattern yet. A caution beside the figure: it doesn't decide who is ranked. */
export const SMALL_SAMPLE = 7, SMALL_WORDS = 'Small sample. This is what happened, not a pattern yet.';
/** Where a fixed seven games still decides: the Market lists, the "more than UPS starters" filters and how strong a position is. */
export const STARTABLE_LEAST = 7;
/** How many regular-season weeks a stretch has. span: { from, to }, or { weeks: Set, size } for weeks that differ from player to player. None: every one the index covers. */
export const weeksIn = (index, span = null) => (!span ? index.regularThrough : span.weeks ? span.size : Math.max(0, Math.min(span.to, index.regularThrough) - span.from + 1));
/** The games a share needs to be ranked: half of those weeks, rounded up, the same rule as PPG (approved December 31, 2026). span.least: the number an owner chose instead. */
export const shareLeast = (index, span = null) => span?.least ?? Math.ceil(weeksIn(index, span) / 2);
const within = (span) => (f) => !span || (span.weeks ? span.weeks.has(f.week) : f.week >= span.from && f.week <= span.to);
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
 * anybody started him. { top, games, line, share, few, small }, or null when either isn't known. Players tied at the line all count. share: percent of the games he played,
 * so a missed game never lowers it: that is what availability() says. few: under shareLeast(), so he is shown but not ranked. small: under SMALL_SAMPLE.
 * span: only those weeks are counted (weeksIn). The line stays the one for the season so far, so what a week was never depends on the weeks chosen.
 */
export function startableWeeks(player, index, span = null) {
  const line = startersAWeek(index)?.[player?.pos], got = playedWeeks(player, index).filter(within(span)), top = got.filter((f) => f.place && f.place <= line).length;
  return line && got.length ? { top, games: got.length, line, share: (100 * top) / got.length, few: got.length < shareLeast(index, span), small: got.length < SMALL_SAMPLE } : null;
}
/** Top-12, for a quarterback only (approved December 30, 2026; ranked like the other shares since December 31): a fixed place, whatever UPS teams start. The startable line above is a different question and stays its own figure. */
export const TOP_TWELVE = 12;
/**
 * The games in which a quarterback finished among the week's top 12 NFL quarterbacks in UPS points, whether or not a UPS team started him, had him, or had room for him:
 * { top, games, share, few, small }, or null for another position or with no game on record. share: percent of the games he played, so a missed game never lowers it. Players tied at 12th all count.
 * span, few, small: as in startableWeeks.
 * It isn't one of the four categories, changes none of them, and is never set against another position.
 */
export function topTwelveWeeks(player, index, span = null) {
  if (player?.pos !== 'QB') return null;
  const got = playedWeeks(player, index).filter((f) => (f.place || f.points === 0) && within(span)(f)), top = got.filter((f) => f.place && f.place <= TOP_TWELVE).length;
  return got.length ? Object.freeze({ top, games: got.length, share: (100 * top) / got.length, few: got.length < shareLeast(index, span), small: got.length < SMALL_SAMPLE }) : null;
}
/** The four categories a game falls in, best first: [key, name, its rule in a few words]. Approved December 28, 2026. Together they are every game he played. */
export const CATEGORIES = Object.freeze([['boom', 'Boom', 'the top quarter of the startable places'], ['start', 'Startable only', 'the startable places under a boom'], ['below', 'Below starter level', 'under the startable line, but at least half its points'], ['bust', 'Bust', 'less than half the points of the last startable score']]);
const tenths = (v) => Math.round(v * 10), ladders = new WeakMap();
/**
 * One ladder for each position: { WR: { line: 39, boom: 10, weeks: [{ boom, line }, …] } }, or null when the starters a week aren't known. line, boom: places.
 * weeks: the points of the last boom and the last startable score, for each regular-season week the index covers, null for a week with no score at the position.
 */
export function scoreLadder(index) {
  if (ladders.has(index)) return ladders.get(index);
  const starts = startersAWeek(index), out = starts && Object.fromEntries(Object.entries(starts).map(([pos, line]) => {
    const boom = Math.round(line / 4), group = index.players.filter((p) => p.pos === pos), last = (week, place) => { const got = group.map((p) => p.finishes[week - 1]).filter((f) => f?.place && f.place <= place).map((f) => f.points); return got.length ? Math.min(...got) : null; };
    return [pos, Object.freeze({ line, boom, weeks: Object.freeze(Array.from({ length: index.regularThrough }, (_, i) => Object.freeze({ boom: last(i + 1, boom), line: last(i + 1, line) }))) })];
  }));
  ladders.set(index, out); return out;
}
/** Which of the four one of his weeks was, or null when it can't be said. By place first, so players tied at a line are all in, and a score can never be two things. */
export function categoryOf(finish, pos, index) {
  const ladder = scoreLadder(index)?.[pos], at = ladder?.weeks[finish.week - 1]; if (!at || !finish.place || at.line === null) return null;
  return finish.place <= ladder.boom ? 'boom' : finish.place <= ladder.line ? 'start' : 2 * tenths(finish.points) < tenths(at.line) ? 'bust' : 'below';
}
const split = (list) => { const count = Object.fromEntries(CATEGORIES.map(([k]) => [k, list.filter((c) => c === k).length])), games = list.length; return Object.freeze({ count: Object.freeze(count), games, share: Object.freeze(Object.fromEntries(CATEGORIES.map(([k]) => [k, games ? (100 * count[k]) / games : null]))) }); };
/** Whether this season's 0.0 weeks have been checked against NFL snap counts. Until they are, a week a player only dressed for would be called a bust. */
export const splitReady = (index) => Boolean(NO_SNAPS[index.season]);
/** His games in the four categories: { count, share, games, few, small, weeks: [[week, category]] }, or null, as in a season whose 0.0 weeks haven't been checked. share: percent of the games he played. Boom and startable together are his startable weeks. span, few, small: as in startableWeeks. */
export function scoringSplit(player, index, span = null) {
  const weeks = splitReady(index) && scoreLadder(index)?.[player?.pos] ? playedWeeks(player, index).filter(within(span)).map((f) => [f.week, categoryOf(f, player.pos, index)]) : [];
  return weeks.length && weeks.every(([, c]) => c) ? Object.freeze({ ...split(weeks.map(([, c]) => c)), few: weeks.length < shareLeast(index, span), small: weeks.length < SMALL_SAMPLE, weeks }) : null;
}
const usuals = new WeakMap();
const started = (pos, index, span) => { const list = splitReady(index) && scoreLadder(index)?.[pos] ? index.players.filter((p) => p.pos === pos).flatMap((p) => playedWeeks(p, index).filter((f) => within(span)(f) && p.lineups?.[f.week - 1]?.started).map((f) => categoryOf(f, pos, index))) : []; return list.length ? split(list) : null; };
/** What UPS starters at a position did over the same weeks, for something to stand a player against: { count, share, games }: every game a UPS team started, or null. span: only those weeks. */
export function usualSplit(pos, index, span = null) {
  if (!usuals.has(index)) usuals.set(index, new Map()); const kept_ = usuals.get(index);
  if (span) return started(pos, index, span);
  if (!kept_.has(pos)) { kept_.set(pos, started(pos, index, null)); }
  return kept_.get(pos);
}
/** What an NFL weekly roster can say of a week he didn't play: the ones that count against him, and the ones left out of the sum and said beside it. The files give no reason for a listing, so no word here does. */
export const AWAY = Object.freeze({ A: 'active, no score', I: 'inactive', R: 'reserve list', S: 'suspended', E: 'exempt list' }), LEFT_OUT = Object.freeze({ N: 'no team', Q: 'practice squad', U: 'status unknown' });
/** His weeks on the NFL rosters, a letter each (scripts/capture_availability.py): null when no roster has him, undefined when the copy has none for this season. */
export const rosterWeeks = (book, index, id) => (book?.availability?.season === index.season ? book.availability.weeks[id] ?? null : undefined);
/**
 * How often he was there to play (approved December 31, 2026): { played, of, share, small, missed: [[week, letter]], left: { N, Q, U } } over the regular season, or null without his roster weeks.
 * of: the games he played and the ones an AWAY letter covers. A game he played always counts, whatever the roster called him. His team's bye is neither. share: null when nothing applies.
 * It changes no PPG and no minimum, and it is never a rank. span: only those weeks are counted.
 */
export function availability(player, index, weeks, span = null) {
  if (!weeks || !player) return null;
  const played = new Set(playedWeeks(player, index).map((f) => f.week)), missed = [], left = { N: 0, Q: 0, U: 0 }; let got = 0;
  for (let week = 1; week <= index.regularThrough; week++) {
    if (!within(span)({ week })) continue; if (played.has(week)) { got++; continue; }
    const c = weeks[week - 1] ?? 'U'; if (Object.hasOwn(AWAY, c)) missed.push([week, c]); else if (Object.hasOwn(left, c)) left[c]++;
  }
  const of = got + missed.length; return Object.freeze({ played: got, of, share: of ? (100 * got) / of : null, small: of < SMALL_SAMPLE, missed, left });
}
/** "no team 8, practice squad 2", or '' when nothing was left out. */
export const leftOutWords = (a) => Object.entries(LEFT_OUT).filter(([k]) => a.left[k]).map(([k, word]) => `${word} ${a.left[k]}`).join(', ');
/** The games he missed, by what the roster said: "suspended Weeks 1, 2, 3; inactive Week 9". */
export const missedWords = (a) => Object.entries(AWAY).map(([k, word]) => [word, a.missed.filter(([, c]) => c === k).map(([w]) => w)]).filter(([, w]) => w.length).map(([word, w]) => `${word} ${w.length === 1 ? 'Week' : 'Weeks'} ${w.join(', ')}`).join('; ');
/** Did he do better than UPS starters at his own position? k: 'boom', 'top' (boom and startable together) or 'bust'. way: 1 for more often, -1 for less. False with few games: that is unknown, not worse. */
export function beatsUsual(player, index, k, way = 1) {
  const t = scoringSplit(player, index), u = usualSplit(player?.pos, index), v = (z) => (k === 'top' ? z.share.boom + z.share.start : z.share[k]);
  return Boolean(t && u && t.games >= STARTABLE_LEAST && (v(t) - v(u)) * way > 0);
}
