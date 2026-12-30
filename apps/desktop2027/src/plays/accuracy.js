// How well our own count of a player's points agrees with MFL's, kept so it can be checked later. Three counts of ours can stand for one player's week, each kept as it was:
//   live       from the plays as they came in, taken when his game ended
//   postgame   from the official play file after the games
//   corrected  from the official play file after the league's stat corrections
// MFL's score stands beside them and never replaces one. Where a page showed MFL's number because ours was missing or wrong, that is still a miss here: only our own count can match.
import { lines, sum, tenth, count } from './scoring.js';
export const STAGES = ['live', 'postgame', 'corrected'];
const near = (a, b) => Math.abs(a - b) < 0.0501;
/** ours: our count or null. official: MFL's or null. -> 'match' | 'differs' | 'no count' | 'no score' */
export const grade = (ours, official) => (official == null ? 'no score' : ours == null ? 'no count' : near(ours, official) ? 'match' : 'differs');
/** Everything counted for a season's players. Nothing kept is ever changed: a second count for the same stage is refused, and an MFL correction is one more entry. */
export function createRecord(saved = null) {
  const men = new Map((saved?.rows ?? []).map((r) => [`${r.week}|${r.id}`, structuredClone(r)])), row = (week, id, pos) => { const k = `${week}|${id}`; if (!men.has(k)) men.set(k, { week, id, pos: pos ?? null, ours: {}, mfl: [] }); const m = men.get(k); if (pos) m.pos ??= pos; return m; };
  return {
    /** Our count. T: his running totals (scoring.js), or null when none of his plays could be counted. Returns false when that stage is already kept. */
    keep(week, id, pos, stage, rules, T, at) {
      if (!STAGES.includes(stage)) throw new RangeError('unknown stage'); const m = row(week, id, pos); if (stage in m.ours) return false;
      const by = T ? lines(rules, pos, T) : null; m.ours[stage] = { points: by ? tenth(sum(by)) : null, by, at }; return true;
    },
    /** MFL's score as read. waited: seconds from a play to MFL showing it, when both are known. */
    official(week, id, pos, value, at, waited = null) { const m = row(week, id, pos), last = m.mfl.at(-1); if (last?.value !== value) m.mfl.push({ value, at }); if (waited !== null) (m.waits ??= []).push(waited); },
    /** One stage as rows for card(). MFL's score is its latest, so an official correction is judged by what it became. */
    rows: (stage) => [...men.values()].map((m) => ({ week: m.week, id: m.id, pos: m.pos, ours: m.ours[stage]?.points ?? null, by: m.ours[stage]?.by ?? null, official: m.mfl.at(-1)?.value ?? null, kept: stage in m.ours })).filter((r) => r.kept),
    waits: () => [...men.values()].flatMap((m) => m.waits ?? []), save: () => ({ v: 1, rows: structuredClone([...men.values()]) }),
  };
}
/** Which kinds of scoring two counts disagree on: [[event, points between them]], largest first. */
export function between(a, b) {
  const out = []; for (const e of new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})])) { const d = tenth(count(a ?? {}, e) - count(b ?? {}, e)); if (d) out.push([e, d]); } return out.sort((x, y) => Math.abs(y[1]) - Math.abs(x[1]));
}
export const SIZES = [['Exactly right', 0.0501], ['Up to half a point', 0.5001], ['Up to 1 point', 1.0001], ['Up to 3 points', 3.0001], ['More than 3 points', Infinity]];
const tally = (rows) => { const d = rows.map((r) => Math.abs(r.ours - r.official)); return { n: rows.length, exact: d.filter((x) => x < 0.0501).length, within: d.filter((x) => x < 1.0001).length, off: tenth(d.reduce((a, b) => a + b, 0)) }; };
/** A scorecard. rows: [{pos, ours, official}]. Rows with no count of ours are listed apart and never counted as right. */
export function card(rows) {
  const judged = rows.filter((r) => r.ours !== null && r.official !== null), pos = {}; for (const r of judged) (pos[r.pos] ??= []).push(r); let low = -1;
  return { all: tally(judged), noCount: rows.filter((r) => r.ours === null && r.official !== null).length, pos: Object.fromEntries(Object.entries(pos).map(([p, list]) => [p, tally(list)])),
    sizes: SIZES.map(([, top]) => { const n = judged.filter((r) => { const d = Math.abs(r.ours - r.official); return d > low && d < top; }).length; low = top; return n; }) };
}
/** How long MFL took to show a play: {n, half, most, last} in seconds, or null with nothing to go on. half: half were in by then. most: 95 in 100 were. */
export function delays(waits) { if (!waits.length) return null; const s = [...waits].sort((a, b) => a - b), at = (q) => s[Math.min(s.length - 1, Math.ceil(q * s.length) - 1)]; return { n: s.length, half: at(0.5), most: at(0.95), last: s.at(-1) }; }
