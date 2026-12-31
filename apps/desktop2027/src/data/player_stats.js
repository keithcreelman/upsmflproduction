// What the player pages say about how a player produces and what he is worth: season statistics with ranks, the game log, where his production comes from,
// recent scoring, pay against scoring, and the season's NFL games. Pure data, no page code and no reads: the answers from src/live/reads.js are passed in.
//
// The rules are the approved ones (scouting calculations, December 23, 2026):
//   ranks compare every player at the position, and a rate needs a least number of chances (minimums.js); a value of 0 is never ranked
//   "recent" needs eight scored weeks and is an average of what happened, never a forecast
//   pay and scoring ranks use one list: players on a UPS roster with a salary, at his position, regular season
//   "score like him" is up to ten veterans within 20% of his points a game, at least five, with one above and one below; rookie contracts are left out
// Unknown stays null, never 0.
import { RATE_LEAST, rateLeast } from './minimums.js';
import { nflTeam as fromMfl } from '../format/index.js';
import { isShare, isTeamTotal, shareKey } from './shares.js';

export const STAT_GROUPS = Object.freeze(['QB', 'RB', 'WR', 'TE', 'DL', 'LB', 'DB', 'PK', 'PN']);
export const POSITION_WORDS = Object.freeze({ QB: 'quarterbacks', RB: 'running backs', WR: 'receivers', TE: 'tight ends', DL: 'defensive linemen', LB: 'linebackers', DB: 'defensive backs', PK: 'kickers', PN: 'punters' });
export const LAST_WEEK = 17;            // the league's last week
const PRICE_GAMES = 7, PRICE_BAND = 0.2, PRICE_MOST = 10, PRICE_LEAST = 5, RECENT_LEAST = 8, RECENT_SHARE = 0.1;

// the weekly log writes the Rams as "LA" and Washington as "WSH"; everything else is MFL's or the usual code
const OTHER = { LA: 'LAR', RAM: 'LAR', WSH: 'WAS' };
const nflTeam = (code) => OTHER[code] ?? fromMfl(code);

// ---------- statistics ----------
const n = (o, k) => (typeof o[k] === 'number' && Number.isFinite(o[k]) ? o[k] : null);
const per = (a, b, times = 1) => (o) => { const x = n(o, a), y = n(o, b); return x === null || !y ? null : x / y * times; };
// 50 yards and up: two ranges in the season totals, one in the weekly log
const either = (parts, whole) => (o) => { const got = parts.map((k) => n(o, k)).filter((v) => v !== null); return got.length ? got.reduce((a, b) => a + b, 0) : n(o, whole); };
const made50 = either(['fg_made_50_59', 'fg_made_60plus'], 'fg_made_50plus'), tried50 = either(['fg_att_50_59', 'fg_att_60plus'], 'fg_att_50plus');
// [group, label, value, decimals, ranked, USUAL or [field, a week], suffix]
const count = (group, label, key, ranked = true) => [group, label, typeof key === 'function' ? key : (o) => n(o, key), 0, ranked, null, ''];
const rate = (group, label, value, decimals, least, suffix = '', ranked = true) => [group, label, value, decimals, ranked, least, suffix];
/** This rate's least is the position's own, in minimums.js. */
const USUAL = 'usual';
const passing = [count('Passing', 'Passing yards', 'pass_yds'), count('Passing', 'Passing TD', 'pass_tds'), count('Passing', 'Interceptions', 'pass_ints', false),
  rate('Passing', 'Completion rate', per('pass_cmp', 'pass_att', 100), 1, USUAL, '%'), rate('Passing', 'Yards per attempt', per('pass_yds', 'pass_att'), 1, USUAL),
  count('Passing', 'Attempts', 'pass_att'), count('Passing', 'Sacks taken', 'pass_sacks', false), count('Passing', 'Air yards', 'passing_air_yards'), count('Passing', 'First downs', 'pass_first_downs'),
  rate('Passing', 'Average pass depth', per('passing_air_yards', 'pass_att'), 1, null, '', false), rate('Passing', 'Interception rate', per('pass_ints', 'pass_att', 100), 1, null, '%', false)];
// sums of two fields: null unless both are here, so a missing one never reads as nothing
const both = (a, b) => (o) => { const x = n(o, a), y = n(o, b); return x === null || y === null ? null : x + y; };
const lostFumbles = (group) => count(group, 'Fumbles lost', both('rush_fumbles_lost', 'rec_fumbles_lost'), false);
const allTouchdowns = count('Scoring', 'Total TD', both('rush_tds', 'rec_tds'));
const rushing = (back) => [count('Rushing', 'Rushing yards', 'rush_yds'), count('Rushing', 'Carries', 'rush_att'),
  ...(back ? [rate('Rushing', 'Yards per carry', per('rush_yds', 'rush_att'), 1, USUAL)] : []), count('Rushing', 'Rushing TD', 'rush_tds')];
const receiving = (least) => [count('Receiving', 'Receiving yards', 'rec_yds'), count('Receiving', 'Targets', 'targets'), count('Receiving', 'Receptions', 'receptions'), count('Receiving', 'Receiving TD', 'rec_tds'),
  rate('Receiving', 'Catch rate', per('receptions', 'targets', 100), 1, least, '%'), rate('Receiving', 'Yards per target', per('rec_yds', 'targets'), 1, least), rate('Receiving', 'Yards per reception', per('rec_yds', 'receptions'), 1, least),
  rate('Receiving', 'Average target depth', per('receiving_air_yards', 'targets'), 1, least)];
// worked out in shares.js, from every game he played and his team's own totals
const shares = (...list) => list.map(([label, field]) => rate('Share of his team', label, (o) => n(o, shareKey(field)), 1, null, '%'));
const near = (...list) => list.map(([label, key]) => count('Near the goal line', label, key));
const catcher = [...receiving(USUAL), count('Receiving', 'Air yards', 'receiving_air_yards'), count('Receiving', 'First downs', 'rec_first_downs'),
  ...shares(['Targets', 'targets'], ['Air yards', 'receiving_air_yards'], ['Receptions', 'receptions']),
  ...near(['Red-zone targets', 'targets_i20'], ['End-zone targets', 'targets_ez'], ['Red-zone catches', 'rec_i20'], ['Red-zone TD catches', 'rec_tds_i20'], ['Targets inside the 10', 'targets_i10'], ['Targets inside the 5', 'targets_i5']),
  count('Rushing', 'Carries', 'rush_att'), count('Rushing', 'Rushing yards', 'rush_yds'), count('Rushing', 'Rushing TD', 'rush_tds'), allTouchdowns, lostFumbles('Scoring')];
const DEFENSE = { tackles: ['Tackling', 'Tackles', 'def_tackles_total'], solo: ['Tackling', 'Solo tackles', 'def_tackles_solo'], assists: ['Tackling', 'Assists', 'def_tackles_ast'], loss: ['Tackling', 'Tackles for loss', 'def_tfl'],
  sacks: ['Pass rush', 'Sacks', 'def_sacks'], hits: ['Pass rush', 'QB hits', 'def_qb_hits'], sackYards: ['Pass rush', 'Sack yards', 'def_sack_yds'], broken: ['Coverage and takeaways', 'Passes defended', 'def_pass_def'], picks: ['Coverage and takeaways', 'Interceptions', 'def_ints'],
  forced: ['Coverage and takeaways', 'Forced fumbles', 'def_ff'], recovered: ['Coverage and takeaways', 'Fumble recoveries', 'def_fr'], scores: ['Coverage and takeaways', 'Defensive TD', 'def_tds'] };
const defense = (...order) => order.map((k) => { const row = count(...DEFENSE[k]); if (k === 'sacks') row[3] = 1; return row; });
const STATS = Object.freeze({
  QB: [...passing, ...rushing(false), ...near(['Red-zone attempts', 'pass_att_i20'], ['Red-zone TD passes', 'pass_tds_i20'], ['End-zone attempts', 'pass_att_ez'], ['Red-zone completions', 'pass_cmp_i20']), lostFumbles('Rushing')],
  RB: [...rushing(true), count('Rushing', 'First downs', 'rush_first_downs'), ...receiving(['targets', 1.5]), ...shares(['Carries', 'rush_att'], ['Targets', 'targets']),
    ...near(['Red-zone carries', 'rush_att_i20'], ['Carries inside the 5', 'rush_att_i5'], ['Red-zone targets', 'targets_i20'], ['Carries inside the 10', 'rush_att_i10'], ['Red-zone rushing TD', 'rush_tds_i20'], ['Targets inside the 10', 'targets_i10'], ['Targets inside the 5', 'targets_i5'], ['Red-zone TD catches', 'rec_tds_i20']), allTouchdowns, lostFumbles('Scoring')],
  WR: catcher, TE: catcher,
  DL: defense('sacks', 'sackYards', 'hits', 'loss', 'tackles', 'solo', 'assists', 'forced', 'recovered', 'broken', 'picks', 'scores'),
  LB: defense('tackles', 'solo', 'assists', 'loss', 'sacks', 'sackYards', 'hits', 'broken', 'picks', 'forced', 'recovered', 'scores'),
  DB: defense('tackles', 'solo', 'assists', 'broken', 'picks', 'forced', 'recovered', 'loss', 'sacks', 'sackYards', 'hits', 'scores'),
  PK: [count('Field goals', 'Field goals made', 'fg_made'), rate('Field goals', 'Field goal rate', per('fg_made', 'fg_att', 100), 1, ['fg_att', 1], '%'), count('Field goals', 'Attempts', 'fg_att'), count('Field goals', 'Made from 50+', made50),
    rate('Field goals', 'Average make, yards', per('fg_distance_sum_made', 'fg_made'), 1, ['fg_att', 1]), count('Extra points', 'Extra points made', 'xp_made'), rate('Extra points', 'Extra point rate', per('xp_made', 'xp_att', 100), 1, ['fg_att', 1], '%')],
  PN: [count('Punting', 'Punts', 'punts'), rate('Punting', 'Average, yards', per('punt_yds', 'punts'), 1, ['punts', 2]), count('Punting', 'Inside the 20', 'punt_inside20'), rate('Punting', 'Inside-the-20 rate', per('punt_inside20', 'punts', 100), 1, ['punts', 2], '%'),
    // no net average: the recorded one leaves out touchbacks, and the official one can't be checked here (approved December 17, 2026)
    count('Punting', 'Inside the 10', 'punt_inside10'), count('Punting', 'Inside the 5', 'punt_inside5'), count('Punting', 'Touchbacks', 'punt_tb', false), count('Punting', 'Punt yards', 'punt_yds')],
});
export const STATS_ORDER = STAT_GROUPS;
/** Every statistic a position's page has, in order: [{group, label}]. */
export const statNames = (pos) => (STATS[pos] ?? []).map(([group, label]) => ({ group, label }));
/** 1 + how many are higher; of how many; and the share of the others who are lower (null when he is alone). */
export function place(value, all) {
  return { rank: 1 + all.filter((x) => x > value + 1e-9).length, of: all.length, above: all.length > 1 ? Math.round(100 * all.filter((x) => x < value - 1e-9).length / (all.length - 1)) : null };
}
const shown = (v, decimals, suffix) => (v === null ? null : v.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + suffix);
/** One row a statistic: { group, label, value, text, rank, sample }. sample: { had, least, field } for a rate with a least number of chances, else null. part: the share of the usual least an owner chose. totals: his own sums. pool: every player's sums at the position, or null for no ranks. weeks: how many the sums cover. */
export function statRows(pos, totals, pool, weeks, part = 1) {
  return (STATS[pos] ?? []).map(([group, label, value, decimals, ranked, least, suffix]) => {
    const field = least === USUAL ? RATE_LEAST[pos].field : least?.[0], needs = !least ? null : least === USUAL ? rateLeast(pos, weeks, part) : least[1] * weeks;
    const enough = (o) => { const had = least ? n(o, field) : null; return !least || (had !== null && had >= needs); };
    const mine = totals ? value(totals) : null;
    // rounded here the way the approved page rounds, so a printed value and its rank can't disagree
    const rank = mine !== null && ranked && mine !== 0 && pool && enough(totals) ? place(mine, pool.filter(enough).map(value).filter((v) => v !== null)) : null;
    return Object.freeze({ group, label, value: mine, text: shown(mine, decimals, suffix), rank, sample: least && totals ? { had: n(totals, field), least: Math.ceil(needs), field } : null });
  });
}
/** His own sums over some weeks of the weekly log. null when there are none. A share is never added up: ask for the weeks together (profile_saved.js, savedChances). */
export function sumBoxes(boxes) {
  const out = {}; let any = false;
  for (const box of boxes) for (const [k, v] of Object.entries(box ?? {})) if (typeof v === 'number' && !isShare(k) && !isTeamTotal(k)) { out[k] = k in out ? out[k] + v : v; any = true; }
  return any ? out : null;
}
/** { totals, pool, players } for one player out of a position's season answer. */
export function inPool(answer, playerId) {
  if (!answer) return null;
  const me = answer.players.find((p) => String(p.mfl_id) === String(playerId));
  return { totals: me?.s ?? null, games: me?.games ?? null, pool: answer.players.map((p) => p.s) };
}

/** Where his production comes from: { kind: 'share'|'made', unit, parts: [{label, value, of}] }, or null. */
export function signature(pos, o) {
  if (!o) return null;
  const parts = (list) => list.map(([label, value, of = null]) => ({ label, value, of })).filter((p) => p.value !== null);
  if (pos === 'PK') return made(parts([['Under 40', n(o, 'fg_made_0_39'), n(o, 'fg_att_0_39')], ['40 to 49', n(o, 'fg_made_40_49'), n(o, 'fg_att_40_49')], ['50 and up', made50(o), tried50(o)]]));
  if (pos === 'PN') return made(parts([['Inside the 20', n(o, 'punt_inside20'), n(o, 'punts')]]));
  let list = [], unit = 'yards';
  if (pos === 'QB' || pos === 'RB') list = parts([['Passing', n(o, 'pass_yds')], ['Rushing', n(o, 'rush_yds')], ['Receiving', n(o, 'rec_yds')]]).filter((p) => p.value > 0);
  if (pos === 'WR' || pos === 'TE') {
    const all = n(o, 'targets'), red = n(o, 'targets_i20'), end = n(o, 'targets_ez'); unit = 'targets';
    if (all !== null && red !== null && end !== null) list = parts([['End zone', end], ['Rest of red zone', Math.max(0, red - end)], ['Rest of the field', all - Math.max(red, end)]]);
  }
  const total = list.reduce((a, p) => a + p.value, 0);
  return total > 0 && list.length > 1 ? { kind: 'share', unit, total, parts: list } : null;
}
const made = (parts) => { const list = parts.filter((p) => p.of); return list.length ? { kind: 'made', unit: null, total: null, parts: list } : null; };

// ---------- the game log ----------
const CATCH = [['Targets', 'targets'], ['Rec', 'receptions'], ['Yds', 'rec_yds'], ['TD', 'rec_tds'], ['Long', 'rec_long'], ['Rush yds', 'rush_yds']];
export const LOG_COLUMNS = Object.freeze({
  QB: [['Comp', 'pass_cmp'], ['Pass att', 'pass_att'], ['Yds', 'pass_yds'], ['TD', 'pass_tds'], ['INT', 'pass_ints'], ['Rush yds', 'rush_yds'], ['Rush TD', 'rush_tds']],
  RB: [['Rush att', 'rush_att'], ['Yds', 'rush_yds'], ['TD', 'rush_tds'], ['Targets', 'targets'], ['Rec', 'receptions'], ['Rec yds', 'rec_yds'], ['Rec TD', 'rec_tds']],
  WR: CATCH, TE: CATCH,
  DL: [['Sacks', 'def_sacks'], ['QB hits', 'def_qb_hits'], ['TFL', 'def_tfl'], ['Tkl', 'def_tackles_total'], ['Solo', 'def_tackles_solo'], ['FF', 'def_ff'], ['PD', 'def_pass_def']],
  LB: [['Tkl', 'def_tackles_total'], ['Solo', 'def_tackles_solo'], ['TFL', 'def_tfl'], ['Sacks', 'def_sacks'], ['PD', 'def_pass_def'], ['INT', 'def_ints'], ['FF', 'def_ff']],
  DB: [['Tkl', 'def_tackles_total'], ['Solo', 'def_tackles_solo'], ['PD', 'def_pass_def'], ['INT', 'def_ints'], ['FF', 'def_ff'], ['TFL', 'def_tfl'], ['Sacks', 'def_sacks']],
  PK: [['FG', 'fg_made'], ['FG att', 'fg_att'], ['50+', made50], ['Long', 'fg_long'], ['XP', 'xp_made'], ['XP att', 'xp_att']],
  PN: [['Punts', 'punts'], ['Yds', 'punt_yds'], ['In 20', 'punt_inside20'], ['Long', 'punt_long']],
});
const inShare = (field) => (o) => { const v = n(o, shareKey(field)); return v === null ? null : Math.round(v); };
/** The game log's other views. A view a position has nothing for is left out: how often a defender is used needs snap counts, and no source for those is cleared. */
export const LOG_VIEWS = Object.freeze({
  Usage: { QB: [['Pass att', 'pass_att'], ['Rush att', 'rush_att'], ['Air yds', 'passing_air_yards'], ['Sacked', 'pass_sacks'], ['1st downs', 'pass_first_downs']],
    RB: [['Rush att', 'rush_att'], ['Targets', 'targets'], ['Both', both('rush_att', 'targets')], ['Rush share %', inShare('rush_att')], ['Target share %', inShare('targets')]],
    WR: [['Targets', 'targets'], ['Target share %', inShare('targets')], ['Air yds', 'receiving_air_yards'], ['% of air yds', inShare('receiving_air_yards')], ['1st downs', 'rec_first_downs'], ['Rush att', 'rush_att']],
    PK: [['FG att', 'fg_att'], ['XP att', 'xp_att']] },
  'Red zone': { QB: [['Att', 'pass_att_i20'], ['TD', 'pass_tds_i20'], ['End-zone att', 'pass_att_ez']], RB: [['Rush in 20', 'rush_att_i20'], ['Rush in 5', 'rush_att_i5'], ['Targets in 20', 'targets_i20']], WR: [['Targets in 20', 'targets_i20'], ['Rec', 'rec_i20'], ['End-zone tgt', 'targets_ez']] },
});
/** [[heading, value(box)]] for one view at one position, or null when there is nothing to show. */
export function viewColumns(view, pos) { const list = view === 'Statistics' ? LOG_COLUMNS[pos] : LOG_VIEWS[view]?.[pos === 'TE' ? 'WR' : pos]; return list ? list.map(([label, key]) => [label, (b) => (typeof key === 'function' ? key(b) : n(b, key))]) : null; }
/** One row a finished week: UPS score and finish, the NFL game and result, who had him, and his line. box: the weekly answer, or null while it isn't here. games: seasonGames(), or null. */
export function logRows(player, box, games) {
  const weeks = new Map((box?.weeks ?? []).map((w) => [w.week, w.box])), columns = LOG_COLUMNS[player.pos] ?? [];
  const teams = (box?.weeks ?? []).filter((w) => w.box?.team).map((w) => [w.week, nflTeam(w.box.team)]).sort((x, y) => x[0] - y[0]);
  // Which NFL team he was on in a week he didn't play: the one that listed him, for a player who changed teams; else the one he played for before and after it. When those differ, nobody here knows.
  // The NFL's weekly lists leave out a team on its bye: the same team the week before and the week after one it had no game in is that team. A longer gap is a release.
  const listedIn = (week) => { const at = box.clubs[week - 1]; if (at || !games) return at || null; const before = box.clubs[week - 2] || null, after = week < box.clubs.length ? box.clubs[week] || null : player.team; return before && after && nflTeam(before) === nflTeam(after) && games.byTeam[nflTeam(before)] && !games.byTeam[nflTeam(before)].some((g) => g.week === week) ? before : null; };
  const teamIn = (week) => { const b = weeks.get(week); if (b) return b.team ? nflTeam(b.team) : null; if (box?.clubs && week <= box.clubs.length) { const at = listedIn(week); return at ? nflTeam(at) : null; } const before = teams.filter(([w]) => w < week).at(-1)?.[1] ?? null, after = teams.find(([w]) => w > week)?.[1] ?? player.team; return before && before !== after ? null : after; };
  return player.finishes.map((f, i) => {
    const b = weeks.get(f.week) ?? null, team = teamIn(f.week), game = team && games ? games.byTeam[team]?.find((g) => g.week === f.week) ?? null : null, line = player.lineups[i];
    // a bye is the one his team of that week had, not today's team's; between two teams nobody here knows
    const bye = f.points === null && !game && (games ? Boolean(team && games.byTeam[team]) : f.bye);
    return Object.freeze({ week: f.week, points: f.points, place: f.place, of: f.of, bye, game, teamUnknown: !team, result: game ? resultOf(game) : null, franchiseId: line?.franchiseId ?? null, started: line ? line.started : null, nflTeam: team, box: b,
      line: b && columns.length ? columns.map(([, key]) => (typeof key === 'function' ? key(b) : n(b, key))) : null });
  });
}
/** A regular-season, playoff or whole-season summary of those rows. null when he has no score in them. */
export function sumWeeks(rows) {
  const got = rows.filter((r) => r.points !== null); if (!got.length) return null;
  const points = got.map((r) => r.points), total = points.reduce((a, b) => a + Math.round(b * 10), 0) / 10;
  return { games: got.length, total, average: total / got.length, top: got.filter((r) => r.place && r.place <= 12).length, best: Math.max(...points), lowest: Math.min(...points), median: middle(points) };
}

// ---------- NFL games ----------
const list = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);
const num = (x) => (x == null || String(x).trim() === '' || !Number.isFinite(Number(x)) ? null : Number(x));
/** MFL's whole-season schedule as { byTeam: { NE: [{ week, opponent, home, kickoff, us, them, final }] } }, or null when it can't be read. */
export function seasonGames(answer) {
  const weeks = list(answer?.fullNflSchedule?.nflSchedule); const byTeam = {};
  for (const w of weeks) for (const m of list(w?.matchup)) {
    const pair = list(m?.team), week = num(w.week); if (pair.length !== 2 || !week) continue;
    for (const [me, other] of [pair, [pair[1], pair[0]]]) {
      const us = num(me.score), them = num(other.score);
      (byTeam[nflTeam(me.id)] ??= []).push(Object.freeze({ week, opponent: nflTeam(other.id), home: String(me.isHome) === '1', kickoff: num(m.kickoff), us, them, final: num(m.gameSecondsRemaining) === 0 && us !== null && them !== null }));
    }
  }
  return Object.keys(byTeam).length ? { byTeam } : null;
}
export const opponentText = (game) => (game.home ? 'vs ' : 'at ') + game.opponent;
const resultOf = (g) => (g.final ? `${g.us > g.them ? 'W' : g.us < g.them ? 'L' : 'T'} ${g.us}–${g.them}` : null);
/** What each defense allows a game to each position: { NE: { QB: { rank, of, perGame } } }. rank 1 allows the most. null when there are no ratings. */
export function pointsAllowed(answer) {
  const out = {};
  for (const [team, row] of Object.entries(answer?.defRatings ?? {})) for (const [pos, c] of Object.entries(row ?? {})) {
    const rank = num(c?.ppgRank), of = num(c?.ppgOf), perGame = num(c?.perGame);
    if (rank && of && perGame !== null) (out[nflTeam(team)] ??= {})[pos] = Object.freeze({ rank, of, perGame });
  }
  if (!Object.keys(out).length) return null;
  const weeks = list(answer.weeksUsed).map(Number).filter(Number.isInteger);
  return { teams: out, prior: answer.priorSeason === true, season: num(answer.ratingYear), from: weeks.length ? Math.min(...weeks) : null, to: weeks.length ? Math.max(...weeks) : null };
}
/** Each NFL team's spread (its own line: minus is favored), the game's total and the forecast, by team code. null where the answer has none. */
export function gameNotes(answer, week) {
  if (answer?.week != null && Number(answer.week) !== week) return null;
  const teams = {}, sky = (w) => { if (!w || typeof w !== 'object') return null; if (w.neutral) return null; if (w.dome) return 'Indoors';
    const temp = num(w.tempF), wind = num(w.windMph), words = typeof w.summary === 'string' && w.summary ? w.summary : null, out = [temp === null ? null : temp + '°F', words, wind === null ? null : 'wind ' + wind + ' mph'].filter(Boolean); return out.length ? out.join(', ') : null; };
  for (const [team, g] of Object.entries(answer?.matchups ?? {})) teams[nflTeam(team)] = Object.freeze({ spread: num(g?.spread), total: num(g?.total), sky: sky(answer.weather?.[team]) });
  return Object.keys(teams).length ? { week, teams } : null;
}
/** The games he still has in this fantasy season, each with what that defense allows to his position (null when it isn't known). */
/** after: the last finished week. now (ms): a game that has kicked off isn't next, even while its week is still being played. */
export function nextGames(player, games, allowed, after, now = null) {
  if (!player.team || !games) return [];
  return (games.byTeam[player.team] ?? []).filter((g) => g.week > after && g.week <= LAST_WEEK && !(now !== null && g.kickoff && g.kickoff * 1000 <= now)).sort((a, b) => a.week - b.week).map((game) => ({ game, allows: allowed?.teams[game.opponent]?.[player.pos] ?? null }));
}

// ---------- scouting ----------
export function middle(values) {
  const a = [...values].sort((x, y) => x - y), k = a.length;
  return k ? (k % 2 ? a[(k - 1) / 2] : (a[k / 2 - 1] + a[k / 2]) / 2) : null;
}
/** His last four scored games against the ones before. null under eight games. turn: 1 up, -1 down, 0 no clear change: how rare the latest four are among every group of four he has. */
export function recentForm(player) {
  const scored = player.finishes.filter((f) => f.points !== null); if (scored.length < RECENT_LEAST) return null;
  const x = scored.map((f) => f.points), k = x.length, latest = x.slice(-4).reduce((a, b) => a + b, 0); let high = 0, low = 0, groups = 0;
  for (let a = 0; a < k; a++) for (let b = a + 1; b < k; b++) for (let c = b + 1; c < k; c++) for (let d = c + 1; d < k; d++) {
    const sum = x[a] + x[b] + x[c] + x[d]; groups++; if (sum >= latest - 1e-9) high++; if (sum <= latest + 1e-9) low++;
  }
  return { turn: high / groups <= RECENT_SHARE ? 1 : low / groups <= RECENT_SHARE ? -1 : 0, lately: latest / 4, before: x.slice(0, -4).reduce((a, b) => a + b, 0) / (k - 4), weeks: scored.slice(-4).map((f) => f.week), games: k };
}
const lists = new WeakMap();
function payList(index, pos) {
  if (!lists.has(index)) lists.set(index, new Map());
  const kept = lists.get(index);
  if (!kept.has(pos)) {
    const all = index.players.filter((p) => p.pos === pos && p.franchiseId && p.contract?.currentSalary > 0), played = all.filter((p) => p.games >= PRICE_GAMES);
    kept.set(pos, { all, played, veterans: played.filter((p) => !/^Rookie/.test(p.contract.contractStatus ?? '')), perThousand: middleOf(played.map((p) => p.points / (p.contract.currentSalary / 1000))) });
  }
  return kept.get(pos);
}
export const PER_THOUSAND = 'Points per $1,000';
const middleOf = (values) => { const a = [...values].sort((x, y) => x - y); return a[Math.floor(a.length / 2)] ?? null; };
/** Pay against scoring. Each part is null when its rule isn't met.
 *  pay, scoring: {rank, of}   like: {salary, low, high, players}   perThousand, usualPerThousand: points for each $1,000   betterThan: percent of rostered players at his position with a lower average */
export function payFacts(index, player) {
  const none = { pay: null, scoring: null, like: null, perThousand: null, usualPerThousand: null, betterThan: null }; if (!player.pos) return none;
  const g = payList(index, player.pos), salary = player.contract?.currentSalary ?? null, in_ = g.all.includes(player);
  const near = player.games >= PRICE_GAMES ? g.veterans.filter((x) => x.id !== player.id && Math.abs(x.ppg - player.ppg) <= player.ppg * PRICE_BAND)
    .sort((a, b) => Math.abs(a.ppg - player.ppg) - Math.abs(b.ppg - player.ppg) || a.id - b.id).slice(0, PRICE_MOST) : [];
  const like = near.length >= PRICE_LEAST && near.some((x) => x.ppg > player.ppg) && near.some((x) => x.ppg < player.ppg)
    ? { salary: middle(near.map((x) => x.contract.currentSalary)), low: Math.min(...near.map((x) => x.ppg)), high: Math.max(...near.map((x) => x.ppg)), players: near.length } : null;
  return { pay: in_ ? { rank: 1 + g.all.filter((x) => x.contract.currentSalary > salary).length, of: g.all.length } : null,
    scoring: in_ && player.games ? { rank: 1 + g.all.filter((x) => (x.points ?? -Infinity) > player.points + 1e-9).length, of: g.all.length } : null, like,
    perThousand: salary > 0 && player.games ? player.points / (salary / 1000) : null, usualPerThousand: g.perThousand,
    betterThan: player.games >= PRICE_GAMES && g.played.length > (player.franchiseId ? 1 : 0) ? Math.round(100 * g.played.filter((x) => x.ppg < player.ppg - 1e-9).length / (g.played.length - (player.franchiseId ? 1 : 0))) : null };
}
/** The first players at his position by points, with him added when he isn't among them. */
export function beside(index, player, count_ = 8) {
  if (!player.pointsRank) return [];
  const all = index.players.filter((p) => p.pos === player.pos && p.pointsRank).sort((a, b) => a.pointsRank.rank - b.pointsRank.rank || String(a.name).localeCompare(String(b.name))), top = all.slice(0, count_);
  return top.some((p) => p.id === player.id) ? top : [...top, player];
}

// ---------- who he is ----------
/** MFL's own details for one player, or null. Birth dates are whole days, so the age can't be a day off by time zone. */
export function bioOf(row, now = Date.now()) {
  if (!row) return null;
  const born = num(row.birthdate), height = num(row.height), year = num(row.draft_year), round = num(row.draft_round), pick = num(row.draft_pick);
  let age = null;
  if (born !== null) { const b = new Date(born * 1000), t = new Date(now); age = t.getUTCFullYear() - b.getUTCFullYear(); if (t.getUTCMonth() < b.getUTCMonth() || (t.getUTCMonth() === b.getUTCMonth() && t.getUTCDate() < b.getUTCDate())) age--; }
  const word = (x) => { const s = String(x ?? '').trim(); return s || null; };
  return { number: word(row.jersey), age, height: height ? `${Math.floor(height / 12)}′${height % 12}″` : null, weight: num(row.weight), college: word(row.college),
    draft: year ? (round ? `${year}, round ${round}, pick ${pick}` : `${year}, undrafted`) : null, draftYear: year, espnId: /^\d{1,9}$/.test(String(row.espn_id ?? '')) ? String(row.espn_id) : null, xName: /^\w{1,15}$/.test(String(row.twitter_username ?? '')) ? String(row.twitter_username) : null };
}
