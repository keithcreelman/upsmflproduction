// Three ways to look at the same trade beyond its cap: this season's production, the seasons after it, and what changed since it was saved or received.
// Facts only: no value, no grade and nobody's better side. The drafts come from trade_core.js. No page code.
import { rulesFor, bestSet, groupOf, mostFirst } from '../live/lineup_core.js';
import { legs, giverOf } from './trade_core.js';

const tenth = (n) => Math.round(n * 10) / 10;
/** Who each team in the trade has after it, as players of the index. Everyone who is traded arrives on the active roster. */
function rosterAfter(index, draft, team) {
  const out = new Set(Object.keys(draft.gives[team].players)), coming = legs(draft).filter((l) => l.to === team).flatMap((l) => l.players);
  const active = index.players.filter((p) => p.franchiseId === team && p.rosterStatus === 'ROSTER');
  return { before: active, after: [...active.filter((p) => !out.has(p.id)), ...coming.map((id) => index.byId.get(id)).filter(Boolean)] };
}
/**
 * The best legal lineup each team could make from its active roster, by what its players have averaged in this season's regular season, before and after.
 * -> { ok, why, teams: { fid: { before: { points, filled, unscored }, after } }, spots }. A player with no score counts for nothing here and is counted in `unscored`.
 */
export function lineupBefore(index, draft) {
  const rules = rulesFor(index.season); if (!rules.ok) return { ok: false, why: rules.reason, teams: {}, spots: null };
  const best = (players) => {
    const scored = players.filter((p) => p.ppg !== null && p.pos).map((p) => ({ id: p.id, pos: groupOf(p.pos), ppg: p.ppg }));
    const set = bestSet(scored, (a, b) => mostFirst(a.ppg, b.ppg) || a.id.localeCompare(b.id), { rules });
    return { points: tenth(set.reduce((n, p) => n + p.ppg, 0)), filled: set.length, unscored: players.length - scored.length };
  };
  return { ok: true, why: null, spots: rules.count, teams: Object.fromEntries(draft.teams.map((t) => { const r = rosterAfter(index, draft, t); return [t, { before: best(r.before), after: best(r.after) }]; })) };
}
/** What each team gets and gives beyond this season: { fid: { players: [{ id, coming, years: contract years after this season }], picks: [{ ref, coming }] } } */
export function laterYears(index, draft) {
  return Object.fromEntries(draft.teams.map((t) => {
    const mine = legs(draft).filter((l) => l.from === t || l.to === t), rows = (kind) => mine.flatMap((l) => l[kind].map((x) => ({ x, coming: l.to === t })));
    const later = (id) => { const c = index.byId.get(id)?.contract; return c ? c.remainingYears - 1 + (id in draft.ext ? draft.ext[id] : 0) : null; };
    return [t, { players: rows('players').map(({ x, coming }) => ({ id: x, coming, years: later(x) })), picks: rows('picks').map(({ x, coming }) => ({ ref: x, coming })) }];
  }));
}

/** What a trade rests on, so a later look can tell whether it still holds: who has each player and pick, and each player's salary and years. */
export function factsOf(snapshot, draft) {
  const rows = new Map((snapshot.contracts?.rows ?? []).map((r) => [r.playerId, r])), held = new Map((snapshot.draft?.inventory ?? []).map((p) => [`f${p.year}-${p.round}-${p.originalFranchiseId}`, p.holderFranchiseId]));
  const on = new Map((snapshot.rosters?.rows ?? []).map((r) => [r.playerId, r.franchiseId]));
  return Object.fromEntries(draft.teams.flatMap((t) => [
    ...Object.keys(draft.gives[t].players).map((id) => [`p${id}`, { team: on.get(id) ?? null, pay: rows.get(id)?.currentSalary ?? null, years: rows.get(id)?.remainingYears ?? null }]),
    ...Object.keys(draft.gives[t].picks).map((ref) => [ref, { team: held.get(ref) ?? null }])]));
}
/** What changed since then: [{ ref, what: 'left' | 'pay' | 'years', was, now }]. */
export function changedSince(was, now) {
  return Object.entries(was ?? {}).flatMap(([ref, a]) => {
    const b = now[ref]; if (!b || a.team !== b.team) return [{ ref, what: 'left', was: a.team, now: b?.team ?? null }];
    return [...(a.pay === b.pay ? [] : [{ ref, what: 'pay', was: a.pay, now: b.pay }]), ...(a.years === b.years ? [] : [{ ref, what: 'years', was: a.years, now: b.years }])];
  });
}
/** The draft without anything its team no longer has: { draft, gone: [{ ref, team }] }. */
export function stillHeld(snapshot, draft) {
  const now = factsOf(snapshot, draft), gone = [], next = JSON.parse(JSON.stringify(draft));
  for (const t of draft.teams) for (const [kind, ref] of [['players', (id) => `p${id}`], ['picks', (r) => r]]) for (const x of Object.keys(draft.gives[t][kind])) if (now[ref(x)].team !== t) { delete next.gives[t][kind][x]; if (kind === 'players') delete next.ext[x]; gone.push({ ref: ref(x), team: t }); }
  return { draft: next, gone };
}
const refsOf = (draft) => legs(draft).flatMap((l) => [...l.players.map((p) => `p${p}`), ...l.picks].map((ref) => ({ ref, from: l.from })));
/** What a counter changes from the offer it answers: { added: [{ ref, from }], removed: [{ ref, from }], salary: [{ from, was, now }], extensions: [{ playerId, years, from }] }. */
export function counterChanges(first, draft) {
  const a = refsOf(first), b = refsOf(draft), missing = (list, other) => list.filter((x) => !other.some((y) => y.ref === x.ref && y.from === x.from)), pay = (d, from) => legs(d).filter((l) => l.from === from).reduce((n, l) => n + l.salary, 0);
  return { added: missing(b, a), removed: missing(a, b), salary: draft.teams.map((from) => ({ from, was: pay(first, from), now: pay(draft, from) })).filter((x) => x.was !== x.now), extensions: Object.entries(draft.ext).map(([playerId, years]) => ({ playerId, years, from: giverOf(draft, playerId) })) };
}
