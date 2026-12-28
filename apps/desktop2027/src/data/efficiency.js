// How well a player has done with each chance he got, and how many chances he had: this season only, from the league's saved play-by-play and box scores.
// EPA is what a play was worth to the offense in expected NFL points. It describes what happened. It isn't UPS points, a forecast, or xFP.
// Every rate carries the count it was worked out from. Under the least a rate needs it is null and says so: a few plays can put anybody on top of a list.
// Earlier seasons are never added in: the league's figures for 2023 to 2025 were made another way. Pure data; unknown stays null, never 0.

const over = (a, b) => (typeof a === 'number' && b > 0 ? a / b : null);
/** What a rate needs before it is shown: the most plays that still leaves enough players to compare. Tested December 27, 2026; the results are in the page's own notes. */
export const LEAST = Object.freeze({ QB: 100, RB: 100, WR: 50, TE: 50 });
/** Under this many plays there is no figure to look at in any view, only the count: at ten, a receiver's EPA per target could be 0.8 off either way. */
export const FLOOR = 10;
/**
 * The figures, by column. e: his play-by-play sums; b: his box score sums. A rate has `count`, what it is a rate of, and `unit`. An amount has neither.
 * play: how far one play's result usually is from the average, in the figure's own units, over the 2026 plays saved here; a catch is yes or no, so its own is worked out from the middle catch rate, 66%. A rate is usually off by about that over the square root of its plays.
 * [positions, name, short name, what it counts]
 */
export const FIGURES = Object.freeze({
  qepa: { pos: ['QB'], label: 'EPA per dropback', short: 'EPA', unit: 'dropbacks', play: 1.25, digits: 2, signed: true, of: (e) => over(e.dropback_epa, e.dropbacks), count: (e) => e.dropbacks },
  qcpoe: { pos: ['QB'], label: 'CPOE', short: 'CPOE', unit: 'throws', play: 43.8, digits: 1, signed: true, mark: ' pts', of: (e) => over(e.over_expected, e.rated_throws), count: (e) => e.rated_throws },
  qatt: { pos: ['QB'], label: 'Pass attempts', short: 'Passes', digits: 0, of: (e, b) => b.pass_att },
  qrun: { pos: ['QB'], label: 'Rush attempts', short: 'Runs', digits: 0, of: (e, b) => b.rush_att },
  rsucc: { pos: ['RB'], label: 'Rushing success', short: 'Success', unit: 'runs', play: 49.1, digits: 0, mark: '%', of: (e) => { const v = over(e.good_runs, e.runs); return v === null ? null : 100 * v; }, count: (e) => e.runs },
  rypc: { pos: ['RB'], label: 'Yards per carry', short: 'Yds/carry', unit: 'carries', digits: 1, of: (e, b) => over(b.rush_yds, b.rush_att), count: (e, b) => b.rush_att },
  rcar: { pos: ['RB'], label: 'Carries', short: 'Carries', digits: 0, of: (e, b) => b.rush_att },
  rtgt: { pos: ['RB'], label: 'Targets', short: 'Targets', digits: 0, of: (e, b) => b.targets },
  cepa: { pos: ['WR', 'TE'], label: 'EPA per target', short: 'EPA', unit: 'targets', play: 1.32, digits: 2, signed: true, of: (e) => over(e.look_epa, e.looks), count: (e) => e.looks },
  ctgt: { pos: ['WR', 'TE'], label: 'Targets', short: 'Targets', digits: 0, of: (e, b) => b.targets },
  cshr: { pos: ['WR', 'TE'], label: 'Target share', short: 'Share', digits: 0, mark: '%', part: true, of: (e, b) => { const v = over(b.targets, b.team_targets); return v === null ? null : 100 * v; } },
  ccat: { pos: ['WR', 'TE'], label: 'Catch rate', short: 'Caught', unit: 'targets', play: 47.4, digits: 0, mark: '%', of: (e, b) => { const v = over(b.receptions, b.targets); return v === null ? null : 100 * v; }, count: (e, b) => b.targets },
});
/** The four each position shows, the rate that sums him up first. */
export const SHOWS = Object.freeze({ QB: ['qepa', 'qcpoe', 'qatt', 'qrun'], RB: ['rsucc', 'rypc', 'rcar', 'rtgt'], WR: ['cepa', 'ctgt', 'cshr', 'ccat'], TE: ['cepa', 'ctgt', 'cshr', 'ccat'] });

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
 * The ±: how far a rate from this many plays can be from the player's own long-run rate, just because it is so few plays. Two standard errors of an average, so about
 * 19 times in 20 the long-run rate is inside it, or null for a rate whose spread hasn't been measured. It counts nothing else: not opponents, his role, an injury, or what
 * happens next. Checked December 27, 2026 on every player's odd weeks against his even weeks: the two halves were inside it 95 times in 100.
 */
export const margin = (key, count) => (FIGURES[key].play && count > 0 ? 2 * FIGURES[key].play / Math.sqrt(count) : null);
/** One figure for one player: { value, count, enough }, or null when there is nothing on record. value is null when the count is under the least; count is null for an amount. small: show a rate from FLOOR plays up; enough still says whether it can be compared. */
export function figureOf(key, pos, sums, box, small = false) {
  const f = FIGURES[key]; if (!f?.pos.includes(pos) || !box) return null; if (f.unit && f.count(sums ?? NOTHING, box) === undefined) return null;
  const count = f.unit ? f.count(sums ?? NOTHING, box) : null, enough = count === null || count >= LEAST[pos], value = enough || (small && count >= FLOOR) ? f.of(sums ?? NOTHING, box) : null;
  return typeof value === 'number' || !enough ? { value: value ?? null, count, enough } : null;
}
/** The middle one of every NFL player at the position with enough plays, so a figure has something to stand against: { value, players }, or null. */
export function middleOf(key, pos, sums, boxes, positionOf) {
  const got = [...boxes].filter(([id]) => positionOf(id) === pos).map(([id, b]) => figureOf(key, pos, sums?.get(id), b.totals)?.value ?? null).filter((v) => v !== null).sort((a, b) => a - b), m = got.length >> 1;
  return got.length ? { value: got.length % 2 ? got[m] : (got[m - 1] + got[m]) / 2, players: got.length } : null;
}
