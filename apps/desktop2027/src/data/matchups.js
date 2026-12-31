// A player's games and the teams he plays, for a lineup decision: which games are over, which one is this week's, what is still to come, and how good the other
// team has been. Everything is counted from finished games. None of it is a forecast, and nothing here rates a matchup. Pure data; unknown stays null, never 0.
import { LAST_WEEK, logRows } from './player_stats.js';
import { ranks } from './statistics_model.js';
import { formatOf } from './playoffs_rules.js';

/** The week being played, or null once the season is over. */
export const openWeek = (index) => (index.through < LAST_WEEK ? index.through + 1 : null);
/** The first UPS playoff week of a season, or null when its format isn't on record. */
export const playoffsFrom = (season) => formatOf(season)?.firstWeek ?? null;
/** Where this week's game stands: 'over', 'playing', 'ahead', or null when the kickoff isn't known and there is no final score. now: ms. */
export const phaseOf = (game, now) => (!game ? null : game.final ? 'over' : !game.kickoff ? null : game.kickoff * 1000 <= now ? 'playing' : 'ahead');

/**
 * Every week of his UPS season, in order: { week, state: 'done' | 'now' | 'later', bye, teamUnknown (a finished week: which NFL team he was on isn't on file), game, points, place, of, phase, allows, playoffs }.
 * games: seasonGames() or the saved ones, or null. allowed: pointsAllowed() or null. box: his weekly NFL lines, which say what team he was on, or null.
 * A finished game never carries the opponent's rank: that game is part of what the rank is made of. before: what each team gave up before the week being played,
 * for that week's own game. Without it that game carries `allowed`, which may already count some of the week.
 */
export function schedule(player, index, { games, allowed = null, before = null, box = null, now }) {
  if (!games) return [];
  const open = openWeek(index), first = playoffsFrom(index.season), past = logRows(player, box, games), list = player.team ? games.byTeam[player.team] ?? [] : [];
  return Array.from({ length: LAST_WEEK }, (_, i) => {
    const week = i + 1, playoffs = first !== null && week >= first, old = past.find((r) => r.week === week);
    if (week <= index.through) return Object.freeze({ week, state: 'done', bye: Boolean(old?.bye), teamUnknown: Boolean(old?.teamUnknown), game: old?.game ?? null, points: old?.points ?? null, place: old?.place ?? null, of: old?.of ?? null, phase: 'over', allows: null, playoffs });
    const game = list.find((g) => g.week === week) ?? null, state = week === open ? 'now' : 'later', scored = state === 'now' ? player.later?.find((w) => w.week === week)?.points ?? null : null;
    return Object.freeze({ week, state, bye: player.bye === week, game, points: scored, place: null, of: null, phase: state === 'now' ? phaseOf(game, now) : 'ahead', allows: game ? (state === 'now' && before ? before : allowed)?.teams[game.opponent]?.[player.pos] ?? null : null, playoffs });
  });
}

/** The next game he has still to play, with the byes on the way to it: { ...line, byes: [week] }, or null when none is left. lines: schedule(). A game that has begun isn't next. */
export function nextGame(lines) {
  const byes = [];
  for (const w of lines) { if (w.state === 'done' || w.phase === 'over' || w.phase === 'playing') continue; if (w.game) return { ...w, byes }; if (w.bye) byes.push(w.week); }
  return null;
}
/**
 * What each defense had given up a game before one week, in UPS points, from the finished weeks before it and nothing later: the shape pointsAllowed() gives, or
 * null when those weeks aren't all here. The league's own answer always counts every finished week, so an older week would be ranked with games not yet played.
 */
export function allowedBefore(book, index, week) {
  const s = book && book.season === index.season ? book.seasons[book.season] : null, last = week - 1; if (!s?.allowed || last < 1 || s.through < last) return null;
  const rows = Object.entries(s.allowed).map(([team, weeks]) => { const got = weeks.slice(0, last), games = sum(got.map((w) => w[0])); return { team, by: book.groups.map((_, i) => (games ? sum(got.map((w) => w[i + 1])) / games : null)) }; });
  const places = book.groups.map((_, i) => ranks(rows.map((r) => r.by[i])));
  return { prior: false, season: index.season, from: 1, to: last, teams: Object.fromEntries(rows.map((r, k) => [r.team, Object.fromEntries(book.groups.flatMap((pos, i) => (places[i][k] ? [[pos, { ...places[i][k], perGame: r.by[i] }]] : [])))])) };
}
const against = new WeakMap();
/**
 * The same ranks, allowing for who each team has faced: what it gave up in each game less what that opponent scored at the position in its other games, averaged. Above 0, it gave up more than
 * its opponents usually score. The same shape as allowedBefore, with { rank, of, by, games } for each position, or null when a week or an opponent isn't here. An opponent with no other game
 * before this week has nothing to compare with, so that one game is left out and `games` says how many were counted. Context for the plain rank: a test on December 23, 2026 found it no better at saying what comes next.
 */
export function adjustedBefore(book, index, week) {
  const s = book && book.season === index.season ? book.seasons[book.season] : null, last = week - 1; if (!s?.allowed || !s.games || last < 1 || s.through < last) return null;
  if (!against.has(s)) against.set(s, new Map()); const kept = against.get(s); if (kept.has(last)) return kept.get(last);
  const foe = new Map(); for (const [w, away, home] of s.games) if (w <= last) { foe.set(`${away} ${w}`, home); foe.set(`${home} ${w}`, away); }
  const weeks = Array.from({ length: last }, (_, i) => i + 1), gave = (team, w) => { const x = s.allowed[team]?.[w - 1]; return x?.[0] ? x : null; };
  // what an offense scored is what the team it played gave up
  const scored = (team, w, i) => { const to = foe.get(`${team} ${w}`), x = to ? gave(to, w) : null; return x ? x[i + 1] : null; };
  const rows = Object.keys(s.allowed).map((team) => ({ team, by: book.groups.map((_, i) => { const got = weeks.flatMap((w) => { const x = gave(team, w), other = foe.get(`${team} ${w}`); if (!x || !other) return []; const rest = weeks.filter((y) => y !== w).map((y) => scored(other, y, i)).filter((v) => v !== null); return rest.length ? [x[i + 1] - sum(rest) / rest.length] : []; }); return got.length ? { by: sum(got) / got.length, games: got.length } : null; }) }));
  const places = book.groups.map((_, i) => ranks(rows.map((r) => r.by[i]?.by ?? null)));
  const out = { from: 1, to: last, teams: Object.fromEntries(rows.map((r, k) => [r.team, Object.fromEntries(book.groups.flatMap((pos, i) => (r.by[i] && places[i][k] ? [[pos, Object.freeze({ ...places[i][k], ...r.by[i] })]] : [])))])) };
  kept.set(last, out); return out;
}
/** Did he play? true: he has an NFL line for that week. false: the week's box scores are here and he isn't in them. null: they aren't here. MFL lists 0 either way. */
export const playedIn = (lines, week) => (!lines || lines.through < week ? null : lines.weeks.some((w) => w.week === week));
/** His UPS points a game, last four games and place at his position, from the weeks before one week only. index: his season; before: indexForWeeks(index, 1, week - 1). */
export function formBefore(player, before, week) {
  const p = before?.byId.get(player.id); if (!p) return null; const four = player.allWeeks.slice(0, week - 1).filter((v) => v !== null).slice(-4);
  return { ppg: p.ppg, rank: p.pointsRank, games: p.games, lastFour: four.length ? sum(four) / four.length : null };
}

// ---------- how good the other team is ----------
const sum = (list) => list.reduce((a, b) => a + b, 0);
/** { most, least } of each value among all: 1 is the most, and 1 is the fewest. The same value has the same place. */
const places = (values) => values.map((v) => (v === null ? null : { most: 1 + values.filter((x) => x !== null && x > v + 1e-9).length, least: 1 + values.filter((x) => x !== null && x < v - 1e-9).length, of: values.filter((x) => x !== null).length }));
/** Wins, losses and points a game in finished games before a week: { NE: { games, wins, losses, ties, scored, allowed } }, each average with its place. */
export function records(games, before) {
  if (!games) return null;
  const rows = Object.entries(games.byTeam).map(([team, list]) => { const got = list.filter((g) => g.final && g.week < before), n = got.length;
    return { team, games: n, wins: got.filter((g) => g.us > g.them).length, losses: got.filter((g) => g.us < g.them).length, ties: got.filter((g) => g.us === g.them).length, scored: n ? sum(got.map((g) => g.us)) / n : null, allowed: n ? sum(got.map((g) => g.them)) / n : null }; });
  if (!rows.some((r) => r.games)) return null;
  for (const k of ['scored', 'allowed']) places(rows.map((r) => r[k])).forEach((p, i) => { rows[i][k] = rows[i][k] === null ? null : { value: rows[i][k], ...p }; });
  return Object.fromEntries(rows.map((r) => [r.team, Object.freeze(r)]));
}
// [what is added up, whose line it comes from]. 'mine' is the team's own offense, 'theirs' is what the other team did against it.
const BOX = { passYards: ['pass_yds', 'theirs'], rushYards: ['rush_yds', 'theirs'], sacks: ['pass_sacks', 'theirs'], picks: ['pass_ints', 'theirs'], punts: ['punts', 'theirs'], sacked: ['pass_sacks', 'mine'], runs: ['rush_att', 'mine'], passes: ['pass_att', 'mine'], thrown: ['pass_ints', 'mine'] };
const made = new WeakMap();
/**
 * What each team's opponents, and its own offense, did a game, added up from the saved NFL box scores: { through, readAt, teams: { NE: { passYards: { value, most, least, of }, … } } }.
 * Null without the saved statistics, or when a player with a line has no known position: a sum with somebody missing would be too low without saying so.
 */
export function boxFacts(book, index, before) {
  const s = book && book.season === index.season ? book.seasons[book.season] : null; if (!s) return null;
  const last = Math.min(s.through, before - 1); if (last < 1) return null;
  const kept = made.get(book) ?? new Map(), had = kept.get(last); made.set(book, kept); if (had?.index === index) return had.out;
  const lines = new Map(), keys = [...new Set(Object.values(BOX).map(([k]) => k))]; let unknown = false;
  for (const [id, weeks] of s.players) {
    const pos = index.byId.get(String(id))?.pos, fields = book.fields[pos]; if (!fields) { if (weeks.some((w) => w[0] <= last)) unknown = true; continue; }
    const at = keys.map((k) => fields.indexOf(k)); if (at.every((i) => i < 0)) continue;
    for (const w of weeks) { if (w[0] > last) continue; const key = `${w[0]}|${w[1]}`, line = lines.get(key) ?? keys.map(() => 0); at.forEach((i, k) => { if (i >= 0 && typeof w[i + 2] === 'number') line[k] += w[i + 2]; }); lines.set(key, line); }
  }
  let out = null;
  if (!unknown) {
    const total = {};
    for (const [week, away, home, ...score] of s.games) if (week <= last && score.length === 2) for (const [team, other] of [[away, home], [home, away]]) {
      const mine = lines.get(`${week}|${team}`), theirs = lines.get(`${week}|${other}`), t = total[team] ??= { games: 0, short: false, by: keysOf(() => 0) }; t.games += 1; if (!mine || !theirs) { t.short = true; continue; }
      for (const [name, [field, whose]] of Object.entries(BOX)) t.by[name] += (whose === 'mine' ? mine : theirs)[keys.indexOf(field)];
    }
    const teams = Object.keys(total), rows = Object.fromEntries(teams.map((t) => [t, {}]));
    for (const name of Object.keys(BOX)) { const values = teams.map((t) => (total[t].short ? null : total[t].by[name] / total[t].games)); places(values).forEach((p, i) => { rows[teams[i]][name] = p ? Object.freeze({ value: values[i], ...p }) : null; }); }
    out = Object.freeze({ through: last, readAt: book.read?.box ? Date.parse(book.read.box) : null, teams: rows });
  }
  kept.set(last, { index, out }); return out;
}
const keysOf = (f) => Object.fromEntries(Object.keys(BOX).map((k) => [k, f()]));
/** The team figures that bear on one position, most useful first: [[key, words before, words after]]. For a defender the other team's offense is the opponent. */
export const FOE_FACTS = Object.freeze({
  QB: [['passYards', 'Allows', 'passing yards'], ['sacks', 'Makes', 'sacks'], ['picks', 'Makes', 'interceptions']], RB: [['rushYards', 'Allows', 'rushing yards']],
  WR: [['passYards', 'Allows', 'passing yards'], ['sacks', 'Makes', 'sacks']], TE: [['passYards', 'Allows', 'passing yards'], ['sacks', 'Makes', 'sacks']],
  DL: [['sacked', 'Gives up', 'sacks'], ['runs', 'Runs', 'times']], LB: [['runs', 'Runs', 'times'], ['passes', 'Throws', 'passes']], DB: [['passes', 'Throws', 'passes'], ['thrown', 'Throws', 'interceptions']], PN: [['punts', 'Forces', 'punts']],
});
