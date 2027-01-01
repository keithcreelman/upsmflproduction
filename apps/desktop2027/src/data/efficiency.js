// How well a player has done with each chance he got, and how many chances he had: this season only, from the league's saved play-by-play and box scores.
// EPA is what a play was worth to the offense in expected NFL points. It describes what happened. It isn't UPS points, a forecast, or xFP.
// Every rate carries the count it was worked out from. Under the least a rate needs (minimums.js) it is null and says so: a few plays can put anybody on top of a list.
// Earlier seasons are never added in: the league's figures for 2023 to 2025 were made another way. Pure data; unknown stays null, never 0.

const over = (a, b) => (typeof a === 'number' && b > 0 ? a / b : null);
/** Under this many plays there is no figure to look at in any view, only the count: at ten, a receiver's EPA per target could be 0.8 off either way. */
export const FLOOR = 10;
/**
 * The figures, by column. e: his play-by-play sums; b: his box score sums. Each is a rate: it has `count`, what it is a rate of, and `unit`.
 * play: how far one play's result usually is from the average, in the figure's own units, over the 2026 plays saved here; a catch is yes or no, so its own is worked out from the middle catch rate, 66%. A rate is usually off by about that over the square root of its plays.
 * [positions, name, short name, what it counts]
 */
export const FIGURES = Object.freeze({
  qepa: { pos: ['QB'], label: 'EPA per dropback', short: 'EPA', unit: 'dropbacks', play: 1.25, digits: 2, signed: true, of: (e) => over(e.dropback_epa, e.dropbacks), count: (e) => e.dropbacks },
  qcpoe: { pos: ['QB'], label: 'CPOE', short: 'CPOE', unit: 'throws', play: 43.8, digits: 1, signed: true, mark: ' pts', of: (e) => over(e.over_expected, e.rated_throws), count: (e) => e.rated_throws },
  rsucc: { pos: ['RB'], label: 'Rushing success', short: 'Success', unit: 'rushes', play: 49.1, digits: 0, mark: '%', of: (e) => { const v = over(e.good_runs, e.runs); return v === null ? null : 100 * v; }, count: (e) => e.runs },
  ypr: { pos: ['RB'], label: 'Yds per rush', short: 'Yds/rush', unit: 'rushes', digits: 1, of: (e, b) => over(b.rush_yds, b.rush_att), count: (e, b) => b.rush_att },
  cepa: { pos: ['WR', 'TE'], label: 'EPA per target', short: 'EPA', unit: 'targets', play: 1.32, digits: 2, signed: true, of: (e) => over(e.look_epa, e.looks), count: (e) => e.looks },
  ropp: { pos: ['RB'], label: 'EPA per opp.', short: 'EPA/opp.', name: 'EPA per opportunity', unit: 'opps', play: 0.79, digits: 2, signed: true, of: (e) => (typeof e.run_epa === 'number' && typeof e.look_epa === 'number' ? over(e.run_epa + e.look_epa, e.runs + e.looks) : null), count: (e) => (typeof e.runs === 'number' && typeof e.looks === 'number' ? e.runs + e.looks : undefined) },
  ypt: { pos: ['WR', 'TE'], label: 'Yds per target', short: 'Yds/tgt', unit: 'targets', digits: 1, of: (e, b) => over(b.rec_yds, b.targets), count: (e, b) => b.targets },
  catchp: { pos: ['WR', 'TE'], label: 'Catch rate', short: 'Catch rate', unit: 'targets', play: 47.4, digits: 0, mark: '%', of: (e, b) => { const v = over(b.receptions, b.targets); return v === null ? null : 100 * v; }, count: (e, b) => b.targets },
});
/** The rates each position has, the one that sums him up first. The amounts beside them are in football_stats.js, one name for each. */
export const SHOWS = Object.freeze({ QB: ['qepa', 'qcpoe'], RB: ['rsucc', 'ypr'], WR: ['cepa', 'catchp'], TE: ['cepa', 'catchp'] });

/** Counts from the same plays that no box score has: [positions, name, short name, what it counts]. A field goal's steps are the league's own scoring steps, and a blocked kick is a try. Definitions approved December 30, 2026. */
export const COUNTS = Object.freeze({
  ez: { pos: ['RB', 'WR', 'TE'], label: 'EZ targets', short: 'EZ targets', name: 'End-zone targets, thrown to the goal line or past it from anywhere', chance: 'targets', made: null, of: (e) => e.end_zone },
  fgu45: { pos: ['PK'], label: 'FG under 45', short: 'Under 45', name: 'Field goals from under 45 yards, made of tried', chance: 'fg_att', made: 'near_made', of: (e) => e.near_tries },
  fg4559: { pos: ['PK'], label: 'FG 45–59', short: '45–59', name: 'Field goals from 45 to 59 yards, made of tried', chance: 'fg_att', made: 'mid_made', of: (e) => e.mid_tries },
  fg60: { pos: ['PK'], label: 'FG 60+', short: '60+', name: 'Field goals from 60 yards or more, made of tried', chance: 'fg_att', made: 'far_made', of: (e) => e.far_tries },
});
/** Play-by-play sums over a run of this season's weeks: Map(id -> sums), or null when this copy hasn't got every one of those weeks. */
export function efficiencySums(book, season, from, to, positionOf) {
  const s = book?.efficiency; if (!s || s.season !== season || s.through < to) return null;
  const out = new Map();
  for (const [number, weeks] of s.players) {
    const id = String(number), fields = s.fields[positionOf(id)], mine = weeks.filter((w) => w[0] >= from && w[0] <= to); if (!fields) continue;
    out.set(id, Object.fromEntries(fields.map((k, i) => [k, mine.reduce((a, w) => a + w[i + 1], 0)])));
  }
  return out;
}
const NOTHING = Object.freeze({});
/**
 * The ±: roughly how much a rate from this many plays moves around by chance alone. Two standard errors of an average, or null for a rate whose spread hasn't been measured.
 * It is an approximate measure of sampling uncertainty, not a 95% guarantee of what he really is or what he will do: it leaves out opponents, his role and injuries. The check of
 * December 27, 2026 (each player's odd weeks against his even weeks) supports its size and nothing more.
 */
export const margin = (key, count) => (FIGURES[key].play && count > 0 ? 2 * FIGURES[key].play / Math.sqrt(count) : null);
/** One figure for one player: { value, count, enough }, or null when there is nothing on record. value is null when the count is under the least; count is null for an amount. least: how many plays it needs. small: show a rate from FLOOR plays up; enough still says whether it can be compared. */
export function figureOf(key, pos, sums, box, { least, small = false }) {
  const f = FIGURES[key]; if (!f?.pos.includes(pos) || !box) return null; if (f.unit && f.count(sums ?? NOTHING, box) === undefined) return null;
  const count = f.unit ? f.count(sums ?? NOTHING, box) : null, enough = count === null || count >= least, value = enough || (small && count >= FLOOR) ? f.of(sums ?? NOTHING, box) : null;
  return typeof value === 'number' || !enough ? { value: value ?? null, count, enough } : null;
}
/** The middle one of every NFL player at the position with enough plays, so a figure has something to stand against: { value, players }, or null. */
export function middleOf(key, pos, sums, boxes, positionOf, least) {
  const got = [...boxes].filter(([id]) => positionOf(id) === pos).map(([id, b]) => figureOf(key, pos, sums?.get(id), b.totals, { least })?.value ?? null).filter((v) => v !== null).sort((a, b) => a - b), m = got.length >> 1;
  return got.length ? { value: got.length % 2 ? got[m] : (got[m - 1] + got[m]) / 2, players: got.length } : null;
}
