// The suggested lineup as changes an owner can take one at a time, and what any choice of them really adds up to. Pure.
import { positionsFit, placeInSlots } from './lineup_core.js';
import { read, startersOf, checkLineup, projectedOf, barred, movable, benchable, unlikelyToPlay } from './lineup_check.js';

/** Largest matching of outs to ins, taking each out's options in the order given. → Map out → in */
function pairUp(outs, options) {
  const taken = new Map();
  const seat = (x, seen) => { for (const y of options(x)) if (!seen.has(y)) { seen.add(y); if (!taken.has(y) || seat(taken.get(y), seen)) { taken.set(y, x); return true; } } return false; };
  for (const x of outs) seat(x, new Set());
  return new Map([...taken].map(([y, x]) => [x, y]));
}
/**
 * suggested: the slots of optimalLineup(). → [{id, moves: [{out, in}], out: [id], in: [id], gain, why, needs: [id]}]
 * One change is one player for another, an empty spot filled, or a player taken out. needs: changes that have to be accepted with it, because the lineup now holds someone who can't start.
 *
 * Why the rest never depend on each other: the empty spots go first to players who fit beside everyone now starting. After that both lineups fill the same number of spots, and any mix of
 * swaps keeps each position between its count in one and its count in the other. Both counts are inside the limits, so the mix is too. A position short of its least is short in
 * both by the same number, since every player there is already starting. Players on different sides of the ball never share a spot. tests/lineup_rules.check.mjs tries every subset.
 */
export function suggestionChanges(slots, suggested, ctx) {
  const c = read(ctx), pos = (id) => c.byId.get(id)?.pos ?? null, now = startersOf(slots), next = startersOf(suggested), inNext = new Set(next), inNow = new Set(now);
  const stuck = c.submitted ? new Set(c.submitted) : inNow;
  // Players who can't start at all (a bye, the taxi squad, traded away, a game that started before he was added) come out first: nothing else is legal beside them.
  const unusable = (id) => barred(c, id) !== null || c.lock(id).state === 'bye' || (!stuck.has(id) && !movable(c.lock(id)));
  const bad = now.filter((id) => !inNext.has(id) && unusable(id)), stay = now.filter((id) => !bad.includes(id)), ins = next.filter((id) => !inNow.has(id));
  const fits = (ids) => positionsFit(ids.map(pos), c.rules), points = (id) => c.points(id) ?? -1;
  const groupFor = (id) => c.rules.groups.findIndex((g) => g.positions.includes(pos(id)));
  // Spots to fill: as many as the suggestion has beyond the players staying. Prefer someone at the position being vacated, or one nobody is leaving.
  const leaving = stay.filter((id) => !inNext.has(id)), room = next.length - stay.length, fill = [], badPos = bad.map(pos), leavingPos = new Set(leaving.map(pos));
  const byUse = [...ins].sort((a, b) => badPos.includes(pos(b)) - badPos.includes(pos(a)) || leavingPos.has(pos(a)) - leavingPos.has(pos(b)) || points(b) - points(a));
  for (const id of byUse) if (fill.length < room && fits([...stay, ...fill, id])) fill.push(id);
  const swapsIn = ins.filter((id) => !fill.includes(id)).sort((a, b) => points(b) - points(a)), pairs = [];
  // A pair is offered only when putting the old player back in the suggestion would be legal too, so no single change costs points that another one earns.
  const same = pairUp(leaving.sort((a, b) => points(b) - points(a)), (x) => swapsIn.filter((y) => pos(x) === pos(y)));
  const restOut = leaving.filter((x) => !same.has(x)), used = new Set(same.values()), restIn = swapsIn.filter((y) => !used.has(y));
  const cross = pairUp(restOut, (x) => restIn.filter((y) => fits([...next.filter((id) => id !== y), x])));
  for (const [x, y] of [...same, ...cross]) pairs.push({ out: x, in: y });
  const doneIn = new Set(pairs.map((p) => p.in)), doneOut = new Set(pairs.map((p) => p.out)), looseOut = leaving.filter((x) => !doneOut.has(x)), looseIn = restIn.filter((y) => !doneIn.has(y));
  while (looseOut.length || looseIn.length) pairs.push({ out: looseOut.shift() ?? null, in: looseIn.shift() ?? null });
  const spare = [...fill];
  for (const x of bad) { let i = spare.findIndex((y) => pos(y) === pos(x)); if (i < 0) i = spare.findIndex((y) => groupFor(y) === groupFor(x)); if (i < 0 && spare.length) i = 0; pairs.push({ out: x, in: i < 0 ? null : spare.splice(i, 1)[0] }); }
  for (const y of spare) pairs.push({ out: null, in: y });
  const why = (m) => (m.out === null ? 'empty' : c.lock(m.out).state === 'bye' && barred(c, m.out) === null ? 'bye' : bad.includes(m.out) ? 'ineligible' : unlikelyToPlay(c.listed(m.out)) ? 'out' : 'points');
  const RANK = ['ineligible', 'bye', 'empty', 'out', 'points'];
  const idOf = (m) => `${m.out ?? ''}>${m.in ?? ''}`, first = pairs.filter((m) => bad.includes(m.out)).map(idOf);
  const tenths = (list) => list.reduce((n, id) => n + Math.round(c.points(id) * 10), 0);
  return pairs.map((m) => {
    const out = m.out === null ? [] : [m.out], into = m.in === null ? [] : [m.in], known = [...out, ...into].every((id) => c.points(id) !== null);
    return { id: idOf(m), moves: [m], out, in: into, gain: known ? (tenths(into) - tenths(out)) / 10 : null, why: why(m), needs: first.filter((x) => x !== idOf(m)) };
  }).sort((x, y) => RANK.indexOf(x.why) - RANK.indexOf(y.why) || (y.gain ?? -Infinity) - (x.gain ?? -Infinity) || x.id.localeCompare(y.id));
}
/**
 * The lineup as it stands with only the accepted changes made, checked again from scratch.
 * → {slots, starters, total, without, gain, check, needs}. needs: the fewest other changes that would make it legal, or null when it is already, or when none would.
 */
export function applyChanges(slots, changes, acceptedIds, ctx) {
  const c = read(ctx), accepted = new Set(acceptedIds), first = result(slots, changes.filter((x) => accepted.has(x.id)), c);
  if (first.check.state !== 'illegal') return { ...first, needs: null };
  const rest = changes.filter((x) => !accepted.has(x.id)), taken = changes.filter((x) => accepted.has(x.id)), ok = (more) => result(slots, [...taken, ...more], c).check.state !== 'illegal';
  let needs = null;
  for (const x of rest) if (ok([x])) { needs = [x]; break; }
  if (!needs && rest.length && ok(rest)) { needs = [...rest]; for (const x of rest) { const less = needs.filter((y) => y !== x); if (ok(less)) needs = less; } }
  return { ...first, needs: needs ? needs.map((x) => x.id) : null };
}
function result(slots, taken, c) {
  const was = startersOf(slots), gone = new Set(taken.flatMap((x) => x.out)), ids = [...was.filter((id) => !gone.has(id)), ...taken.flatMap((x) => x.in)];
  const { slots: out, lost } = seatAll(slots, ids, c), check = checkLineup(out, c), sum = projectedOf(ids, c), before = projectedOf(was, c);
  return { slots: out, starters: ids, total: sum.total, without: sum.without, gain: sum.total === null || before.total === null ? null : Math.round((sum.total - before.total) * 10) / 10,
    check: lost.length ? withoutRoom(check, lost, c) : check };
}
/** Seats every id, keeping anyone who can't be placed by rule (traded, a position that can't be read) in the slot he has now. */
export function seatAll(slots, ids, c) {
  const want = new Set(ids), known = ids.filter((id) => c.byId.has(id)).map((id) => c.byId.get(id)), odd = Object.entries(slots ?? {}).filter(([key, id]) => want.has(id) && !(c.byId.has(id) && c.rules.slots.find((s) => s.key === key)?.allowed.includes(c.byId.get(id).pos)));
  const held = new Set(odd.map(([key]) => key)), stuck = new Set(odd.map(([, id]) => id)), rules = held.size ? { ...c.rules, slots: c.rules.slots.filter((s) => !held.has(s.key)) } : c.rules;
  const placed = placeInSlots(known.filter((p) => !stuck.has(p.id)), slots, { rules, pinned: (id) => !benchable(c.lock(id)) });
  return { slots: { ...Object.fromEntries(c.rules.slots.map((s) => [s.key, null])), ...placed.slots, ...Object.fromEntries(odd) }, lost: [...placed.unplaced, ...ids.filter((id) => !c.byId.has(id) && !stuck.has(id))] };
}
/** A lineup check with the players who found no spot added as problems, so they are never left out quietly. */
export function withoutRoom(check, lost, c) {
  return { ...check, state: 'illegal', problems: [...check.problems, ...lost.map((id) => ({ code: 'no_room', slot: null, playerId: id, text: `${c.byId.get(id)?.name ?? `Player ${id}`} has no spot in this lineup.` }))] };
}
