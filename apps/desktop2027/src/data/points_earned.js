// How a player's points were earned in one week, from MFL's own scoring report (/api/mfl-detailed). Pure: nothing is asked here.
// MFL's report is the breakdown; the points a page shows come from MFL's scores. The two are compared, and a page never shows the lines as the whole answer
// when they don't add up. No answer, no game and no scoring yet are three different things, and none of them is zero points.
const text = (x) => (x == null ? '' : String(x).trim()), num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const cents = (n) => Math.round(n * 100);
/** MFL's words for a count, in plain words: [one, many]. Anything not listed is shown in MFL's own words. */
const WORDS = {
  'Interceptions': ['interception thrown', 'interceptions thrown'], 'Sack Yards Lost': ['yard lost on sacks', 'yards lost on sacks'], 'Fumbles Lost (to Opponent)': ['fumble lost', 'fumbles lost'], 'First Downs': ['first down', 'first downs'],
  'Passing Yards': ['passing yard', 'passing yards'], 'Rushing Yards': ['rushing yard', 'rushing yards'], 'Receiving Yards': ['receiving yard', 'receiving yards'], 'Receptions': ['reception', 'receptions'],
  'Tackles': ['tackle', 'tackles'], 'Assists': ['assisted tackle', 'assisted tackles'], 'Tackles for a Loss': ['tackle for a loss', 'tackles for a loss'], 'Sacked a QB': ['sack', 'sacks'], 'QB Hits': ['quarterback hit', 'quarterback hits'], 'Passes Defended': ['pass defended', 'passes defended'],
  'Had Pass Ints Returned TDs': ['interception returned for a touchdown', 'interceptions returned for touchdowns'], 'Had Lost Fumble Returned TDs': ['lost fumble returned for a touchdown', 'lost fumbles returned for touchdowns'], 'Blocked Field Goal TDs': ['blocked field goal returned for a touchdown', 'blocked field goals returned for touchdowns'],
  'Extra Points': ['extra point', 'extra points'], 'Punts Inside 20': ['punt inside the 20', 'punts inside the 20'], 'Avg Punt Yards': ['yards a punt', 'yards a punt'],
};
/** A play's own words after its length: "50 yd Passing TD". */
const PLAYS = { 'Field Goal': 'field goal', 'Field Goal Miss': 'missed field goal', 'Passing TD': 'passing touchdown', 'Rushing TD': 'rushing touchdown', 'Receiving TD': 'receiving touchdown' };
/** One stat of the report in plain words, with nothing about it changed. points: MFL writes a pass thrown to the other team and one caught from it the same way; only the sign tells them apart. */
export function statWords(stat, points = 0) {
  const caught = points > 0 && /^(\d+) Interceptions$/.exec(stat); if (caught) return `${caught[1]} ${caught[1] === '1' ? 'interception' : 'interceptions'} caught`;
  const play = /^(-?\d+) yd (.+)$/.exec(stat); if (play) return `${play[1]}-yard ${PLAYS[play[2]] ?? play[2]}`;
  const count = /^(-?[\d.]+) (.+)$/.exec(stat), said = count && WORDS[count[2]]; if (!said) return stat;
  const n = Number(count[1]), shown = Number.isInteger(n) ? n.toLocaleString('en-US') : String(n);
  return `${shown} ${said[n === 1 ? 0 : 1]}`;
}
/**
 * MFL's report for one player and week -> { playerId, week, lines: [{ words, points, bonus }], total, bye, game } or null when it isn't a usable answer for exactly that player and week.
 * A second line with the same yards is the bonus for reaching a mark. Lines worth nothing because nothing happened ("0 Fumbles Lost") are left out.
 */
export function pointsFrom(body, { playerId, week, season }) {
  if (body?.ok !== true || body.found !== true || !Array.isArray(body.lines) || text(body.player_id) !== String(playerId) || Number(body.week) !== week || Number(body.year) !== season) return null;
  const rows = body.lines.map((l) => ({ stat: text(l?.stat), points: num(l?.points) })); if (rows.some((l) => !l.stat || l.points === null)) return null;
  const total = num(body.subtotal), seen = new Set(), game = text(body.player?.game), added = rows.reduce((n, l) => n + cents(l.points), 0);
  if (total === null || cents(total) !== added) return null;   // a report that doesn't add up to its own total can't be read
  const lines = rows.filter((l) => l.points !== 0 || !/^0(\.0+)? /.test(l.stat)).map((l) => { const bonus = / Yards$/.test(l.stat) && seen.has(l.stat); seen.add(l.stat); return { words: bonus ? `Bonus for ${statWords(l.stat, l.points)}` : statWords(l.stat, l.points), points: l.points, bonus }; });
  return Object.freeze({ playerId: String(playerId), week, lines: Object.freeze(lines), total, bye: /^bye$/i.test(game), game: game || null });
}
/**
 * What may be said about a report beside the points MFL's scores have for him. official: that number, or null when none was read. live: his game may still be on.
 * same: they agree, so the lines are the whole answer.   differs: they don't.   moving: they don't, and the two were read at different moments of a live game.
 * unchecked: no score to compare with.   bye, none: nothing to show.
 */
export function checkPoints(report, official, { live = false } = {}) {
  if (!report) return 'none';
  if (!report.lines.length) return report.bye ? 'bye' : official ? (live ? 'moving' : 'differs') : 'none';
  if (official === null || official === undefined) return 'unchecked';
  return Math.abs(cents(report.total) - cents(official)) <= 1 ? 'same' : live ? 'moving' : 'differs';
}

// ---------- the league's scoring rules ----------
const GROUPS = [['QB', ['QB']], ['RB', ['RB']], ['WR', ['WR']], ['TE', ['TE']], ['PK', ['PK']], ['PN', ['PN']], ['DL', ['DT', 'DE']], ['LB', ['LB']], ['DB', ['CB', 'S']]];
const points = (v) => `${v < 0 ? '−' : ''}${Math.abs(v)} ${Math.abs(v) === 1 ? 'point' : 'points'}`;
/** MFL's scoring settings (/api/scoring-rules) by UPS position: { season, readAt, byPosition: { QB: [{ code, label, when, worth, detail }] } }, or null. Every rule MFL has is kept, in its order. */
export function rulesFrom(body, season) {
  if (body?.ok !== true || !Array.isArray(body.rules) || !body.rules.length || Number(body.year) !== season) return null;
  const list = body.rules.map((r) => {
    const kind = r?.points?.kind, v = num(r?.points?.value), label = text(r?.label), range = text(r?.range?.text); if (!label || !Array.isArray(r.positions)) return null;
    // MFL's one rule that counts down: a missed field goal costs a tenth for each yard short of 45. Its settings write that as "per 1"; its own reports show the loss.
    const miss = r.code === 'MG' && kind === 'per' && r.range?.hi === 44;
    const worth = miss ? `−${v} for each yard under 45` : kind === 'each' && v !== null ? `${points(v)} each` : kind === 'per' && v !== null ? `${points(v)} for every ${r.points.per}` : kind === 'flat' && v !== null ? points(v) : text(r?.points?.text) || 'Not recorded';
    return { positions: r.positions.map(text), code: text(r.code), label, when: !range || range === 'any' ? null : range, worth, detail: text(r.detail) || null };
  });
  if (list.some((r) => !r)) return null;
  const at = Date.parse(body.fetched_at);
  return { season, readAt: Number.isFinite(at) ? at : null, byPosition: Object.fromEntries(GROUPS.map(([pos, codes]) => [pos, list.filter((r) => codes.some((c) => r.positions.includes(c)))])) };
}
