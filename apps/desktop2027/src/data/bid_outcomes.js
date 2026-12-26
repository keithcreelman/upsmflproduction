// What a set of waiver bids can do to a team: the lowest and highest cap room, the most players, and one result an owner picks. Pure data.
//
// League rules (docs/league_context_v1.md §A4): each group wins at most one player, and nothing says in advance which one or whether any. A player can be won
// once. A player can be dropped once, so when two bids name the same drop only one of them can go through, and what that drop frees is counted once.
//
//   groups: [{ group, picks: [{ add, amount, drop }] }]        room: this season's cap room now, or null
//   relief(playerId) -> what dropping the player adds to this season's room, or null when that isn't known
const LIMIT = 200000;
const all = (groups) => groups.flatMap((g) => g.picks.map((p) => ({ ...p, group: g.group })));

/** Groups that share a player to add or to drop decide each other; every other group stands alone. */
function clusters(groups) {
  const left = groups.filter((g) => g.picks.length), out = [], refs = (g) => g.picks.flatMap((p) => [`a${p.add}`, ...(p.drop ? [`d${p.drop}`] : [])]);
  while (left.length) {
    const one = [left.shift()], seen = new Set(refs(one[0]));
    for (let i = 0; i < left.length; i++) if (refs(left[i]).some((r) => seen.has(r))) { const [g] = left.splice(i, 1); refs(g).forEach((r) => seen.add(r)); one.push(g); i = -1; }
    out.push(one);
  }
  return out;
}
/** Every way one cluster can end, as calls to `see(wins)`. false when there are too many to go through. */
function each(groups, see) {
  if (groups.reduce((n, g) => n * (g.picks.length + 1), 1) > LIMIT) return false;
  const wins = [], added = new Set(), dropped = new Set();
  (function walk(i) {
    if (i === groups.length) return see(wins);
    walk(i + 1);
    for (const p of groups[i].picks) {
      if (added.has(p.add) || (p.drop && dropped.has(p.drop))) continue;
      added.add(p.add); if (p.drop) dropped.add(p.drop); wins.push({ ...p, group: groups[i].group });
      walk(i + 1);
      wins.pop(); added.delete(p.add); if (p.drop) dropped.delete(p.drop);
    }
  }(0));
  return true;
}
/** One result: { wins, room, players, amount, drops }. room is null when a part of it isn't known. */
export function resultOf(wins, { room, active, relief }) {
  const drops = [...new Set(wins.map((w) => w.drop).filter(Boolean))], freed = drops.map(relief), amount = wins.reduce((n, w) => n + w.amount, 0);
  return { wins: [...wins].sort((a, b) => a.group - b.group), amount, drops, players: active + wins.length - drops.length,
    room: room === null || freed.some((f) => f === null || f === undefined) ? null : freed.reduce((n, f) => n + f, room - amount) };
}
/**
 * The range. { lowest, highest, most } are results as resultOf() gives them; `most` is the one with the most active players. ok is false, with a reason, when
 * the cap room or a drop isn't known ('room'), or when there are too many ways to go through ('many').
 */
export function bidRange(groups, at) {
  const drops = [...new Set(all(groups).map((p) => p.drop).filter(Boolean))];
  if (at.room === null || drops.some((d) => at.relief(d) === null)) return { ok: false, reason: 'room' };
  const best = { lowest: [], highest: [], most: [] };
  for (const part of clusters(groups)) {
    const pick = {}, bare = { room: 0, active: 0, relief: at.relief };
    const went = each(part, (wins) => { const r = resultOf(wins, bare); for (const [k, better] of [['lowest', (a, b) => a.room < b.room], ['highest', (a, b) => a.room > b.room], ['most', (a, b) => a.players > b.players]]) if (!pick[k] || better(r, pick[k])) pick[k] = r; });
    if (!went) return { ok: false, reason: 'many' };
    for (const k of Object.keys(best)) best[k].push(...pick[k].wins);
  }
  return { ok: true, ...Object.fromEntries(Object.entries(best).map(([k, wins]) => [k, resultOf(wins, at)])) };
}
/** The result an owner picks: chosen is { group: playerId won }. clash names what can't happen: the same player won twice, or one drop used twice. */
export function chosenResult(groups, chosen, at) {
  const wins = groups.flatMap((g) => { const p = g.picks.find((x) => x.add === chosen[g.group]); return p ? [{ ...p, group: g.group }] : []; });
  const twice = (key) => wins.find((w, i) => w[key] && wins.findIndex((x) => x[key] === w[key]) !== i)?.[key] ?? null, add = twice('add'), drop = twice('drop');
  return add || drop ? { clash: add ? { kind: 'add', id: add } : { kind: 'drop', id: drop } } : { clash: null, ...resultOf(wins, at) };
}
/** Players named as the drop in more than one group: [{ id, bids: [{ add, group }] }]. */
export function sharedDrops(groups) {
  const by = new Map(); for (const p of all(groups)) if (p.drop) by.set(p.drop, [...(by.get(p.drop) ?? []), { add: p.add, group: p.group }]);
  return [...by].filter(([, bids]) => new Set(bids.map((b) => b.group)).size > 1).map(([id, bids]) => ({ id, bids }));
}
