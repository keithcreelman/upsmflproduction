// The saved team weeks of 2010 to 2026 and a second way to find a best lineup, for tests/hindsight_history.check.mjs. Nothing here uses the code being tested.
import { readFileSync } from 'node:fs';

export const TEXT = readFileSync(new URL('../fixtures/hindsight_history.txt', import.meta.url), 'utf8');
/** [{season, week, team, total, mfl, players: [{id, pos, bye, points, starter, mflPick}]}] */
export function teamWeeks(text = TEXT) {
  const out = []; let season = null, info = new Map();
  for (const line of text.split('\n')) {
    if (!line || line.startsWith('#')) continue; const part = line.split('|');
    if (part[0] === 'season') { season = Number(part[1]); info = new Map(); } else if (part.length === 2) for (const x of part[1].split(' ')) { const [id, bye] = x.split(':'); info.set(id, { pos: part[0], bye: bye === '' ? null : Number(bye) }); } else {
      const [week, team, total, mfl, list] = part;
      out.push({ season, week: Number(week), team, total: Number(total), mfl: Number(mfl), players: list.split(' ').map((x) => { const [, id, points, marks] = /^(\d+):(-?[\d.]*)([*^]*)$/.exec(x); return { id, ...info.get(id), points: points === '' ? null : Number(points), starter: marks.includes('*'), mflPick: marks.includes('^') }; }) });
    }
  }
  return out;
}
// MFL's lineup settings for each run of seasons, typed from its league settings: starters, then offense and defense as [spots, [position, least, most]...]. One PK always, one PN from 2011.
const OLD = { spots: 14, offense: [7, ['QB', 1, 1], ['RB', 1, 3], ['WR', 2, 4], ['TE', 1, 3]], defense: [5, ['DL', 1, 3], ['LB', 1, 3], ['DB', 1, 3]] };
const FLEX2 = [8, ['QB', 1, 1], ['RB', 2, 4], ['WR', 2, 4], ['TE', 1, 3]], IDP7 = [7, ['DL', 2, 3], ['LB', 2, 3], ['DB', 2, 3]], PN = [1, ['PN', 1, 1]], PK = [1, ['PK', 1, 1]];
export const settingsOf = (season) => (season === 2010 ? { spots: 9, sides: [[7, ['QB', 1, 1], ['RB', 2, 3], ['WR', 2, 3], ['TE', 1, 2]], PK, [1, ['DEF', 1, 1]]] }
  : season <= 2014 ? { spots: 14, sides: [OLD.offense, OLD.defense, PK, PN] } : season <= 2017 ? { spots: 15, sides: [FLEX2, OLD.defense, PK, PN] } : season <= 2021 ? { spots: 17, sides: [FLEX2, IDP7, PK, PN] }
    : { spots: 18, sides: [[9, ['QB', 1, 2], ['RB', 2, 5], ['WR', 2, 5], ['TE', 1, 4]], IDP7, PK, PN] });
const GROUP = { DE: 'DL', DT: 'DL', CB: 'DB', S: 'DB', Def: 'DEF' };
export const group = (pos) => GROUP[pos] ?? pos;
const tenth = (v) => Math.round(v * 10);
/** Every mix of positions a side may start, short of its least only when a place is kept open for each one missing. */
function mixes([spots, ...limits]) {
  const out = []; const go = (i, left, short, mix) => { if (i === limits.length) { if (short <= left) out.push(mix); return; } for (let n = 0; n <= Math.min(left, limits[i][2]); n++) go(i + 1, left - n, short + Math.max(0, limits[i][1] - n), [...mix, [limits[i][0], n]]); };
  go(0, spots, 0, []); return out;
}
const known = new Map(), mixesOf = (season) => { const s = settingsOf(season); if (!known.has(s.spots)) known.set(s.spots, s.sides.map(mixes)); return known.get(s.spots); };
/** Is this list of positions a full or partly filled legal lineup? */
export const legal = (season, positions) => { const n = {}; for (const p of positions) n[group(p)] = (n[group(p)] ?? 0) + 1; const s = settingsOf(season), all = s.sides.flatMap((x) => x.slice(1).map((l) => l[0])); return Object.keys(n).every((p) => all.includes(p)) && mixesOf(season).every((list) => list.some((mix) => mix.every(([p, k]) => (n[p] ?? 0) === k))); };
/** The most spots, then the most points: for each side, every mix of positions with the best players at each. players: [{pos, points}], a blank counts nothing. → {filled, total, mix: how many at each position} */
export function bestByMix(season, players) {
  const by = {}; for (const p of players) (by[group(p.pos)] ??= []).push(tenth(p.points ?? 0)); for (const list of Object.values(by)) list.sort((a, b) => b - a);
  let filled = 0, total = 0; const used = {};
  for (const list of mixesOf(season)) { let best = [-1, 0, []]; for (const mix of list) { if (mix.some(([p, n]) => (by[p]?.length ?? 0) < n)) continue; let n = 0, sum = 0; for (const [p, k] of mix) { n += k; for (let i = 0; i < k; i++) sum += by[p][i]; } if (n > best[0] || (n === best[0] && sum > best[1])) best = [n, sum, mix]; } filled += best[0]; total += best[1]; for (const [p, k] of best[2]) used[p] = k; }
  return { filled, total: total / 10, mix: used };
}
/** Can a lineup of exactly this many legal spots come to exactly these points? Every total each mix can make, side by side. */
export function canReach(season, players, points, filled) {
  const by = {}; for (const p of players) (by[group(p.pos)] ??= []).push(tenth(p.points ?? 0));
  const picks = (list, n) => { let at = Array.from({ length: n + 1 }, () => new Set()); at[0].add(0); for (const v of list) for (let k = n; k > 0; k--) for (const s of at[k - 1]) at[k].add(s + v); return at[n]; };
  const cross = (a, b) => { const out = new Set(); for (const x of a) for (const y of b) out.add(x + y); return out; };
  let all = new Map([[0, new Set([0])]]);
  for (const list of mixesOf(season)) {
    const side = new Map(); for (const mix of list) { let sums = new Set([0]), n = 0; for (const [p, k] of mix) { n += k; sums = cross(sums, picks(by[p] ?? [], k)); } if (sums.size) { if (!side.has(n)) side.set(n, new Set()); for (const s of sums) side.get(n).add(s); } }
    const next = new Map(); for (const [n, a] of all) for (const [k, b] of side) { if (!next.has(n + k)) next.set(n + k, new Set()); for (const s of cross(a, b)) next.get(n + k).add(s); } all = next;
  }
  return all.get(filled)?.has(tenth(points)) ?? false;
}
/**
 * What MFL's own best lineup turns out to be. It leaves out everyone whose listed NFL team has a bye that week, even when he played for another team then and scored.
 * When that leaves a position short, it adds the best player left on that side of the ball at a position still under its own limit, and when there is none, the best one anywhere, although the lineup is then short at one position and breaks the league's limits.
 */
export function mflWay(season, week, players) {
  const s = settingsOf(season), pool = players.filter((p) => p.bye !== week), base = bestByMix(season, pool), most = Object.fromEntries(s.sides.flatMap((x) => x.slice(1).map((l) => [l[0], l[2]]))), n = { ...base.mix };
  const by = {}; for (const p of pool) (by[group(p.pos)] ??= []).push(tenth(p.points ?? 0)); for (const list of Object.values(by)) list.sort((a, b) => b - a);
  let sum = tenth(base.total), left = s.spots - base.filled; const room = (list) => list.filter((p) => (n[p] ?? 0) < most[p] && by[p]?.length > (n[p] ?? 0)).sort((a, b) => by[b][n[b] ?? 0] - by[a][n[a] ?? 0])[0];
  const add = (list) => { const p = room(list); if (!p) return false; sum += by[p][n[p] ?? 0]; n[p] = (n[p] ?? 0) + 1; left--; return true; };
  for (const side of s.sides) { const own = side.slice(1).map((l) => l[0]); let open = side[0] - own.reduce((t, p) => t + (n[p] ?? 0), 0); while (open-- > 0 && add(own)); }
  while (left > 0 && add(Object.keys(most)));
  return sum / 10;
}
