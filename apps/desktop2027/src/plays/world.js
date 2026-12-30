// One week as Prime Time sees it: every team's score, every matchup, the weekly high, All-Play, the NFL games, and what each play did to all of them.
// The same world is filled two ways and drawn by the same views:
//   with plays     a play feed gives plays, MFL gives scores, and ledger.js compares them
//   without plays  MFL's scores alone. A change is shown as exactly that: how much, for whom, in which NFL game. No play is made up to explain it.
import { createLedger } from './ledger.js';
import { tenth } from './scoring.js';
import { say, lineWords } from './words.js';
import { weigh, SIGNIFICANT } from './moments.js';
/** How long a gain stays marked beside a team's score. */
export const RECENT = 600;
const HOUR = 3600, secondsLeft = (q, clock) => { const m = /^(\d+):(\d+)$/.exec(clock ?? ''); return m ? (q > 4 ? 0 : (4 - q) * 900) + Number(m[1]) * 60 + Number(m[2]) : null; };
/**
 * teams: [id]   pairs: [{a, b, label, playoff}]   people: {id: {name, pos, team, franchise, starter}}   games: [{id, away, home, kickoff}]   rules: loadRules(...) or null when there is no play feed
 */
export function createWorld({ week, teams, pairs = [], people, games = [], rules = null, base = {} }) {
  const ledger = createLedger({ rules, positionOf: (id) => people[id]?.pos ?? null }), board = new Map(games.map((g) => [g.id, { ...g, state: 'pre', q: null, clock: null, awayScore: null, homeScore: null, left: HOUR }])), gameOf = new Map(games.flatMap((g) => [[g.away, g.id], [g.home, g.id]]));
  const items = [], byPlay = new Map(), starters = new Map(teams.map((t) => [t, []])), counted = new Map(), score = new Map(teams.map((t) => [t, t in base ? base[t] : 0])); let now = 0, seen = null;
  for (const [id, p] of Object.entries(people)) if (p.starter) starters.get(p.franchise)?.push(id);
  const totals = () => new Map(score), refresh = (ids) => { for (const id of ids) { const p = people[id]; if (!p?.starter || !score.has(p.franchise)) continue; const v = ledger.points(id), was = counted.has(id) ? counted.get(id) : 0; if (v !== null && v !== was) { counted.set(id, v); score.set(p.franchise, tenth(score.get(p.franchise) + v - was)); } } };
  const leftOf = (id) => { const g = board.get(gameOf.get(people[id].team)); return g ? g.left : 0; }, progress = (list) => { const ids = list.flatMap((t) => starters.get(t) ?? []); return ids.length ? 1 - ids.reduce((n, id) => n + leftOf(id), 0) / (ids.length * HOUR) : 0; };
  const allPlay = (T, id) => { const r = { w: 0, l: 0, t: 0 }, me = T.get(id); for (const [o, v] of T) if (o !== id) r[me > v ? 'w' : me < v ? 'l' : 't']++; return r; }, best = (T) => [...T].reduce((a, b) => (b[1] > a[1] ? b : a));
  /** What changed between two sets of team scores: scores, who leads each matchup, the weekly high and All-Play. */
  function impact(was, is) {
    const moved = teams.filter((t) => was.get(t) !== is.get(t)), out = { teams: moved.map((t) => ({ id: t, was: was.get(t), now: is.get(t), allPlay: [allPlay(was, t), allPlay(is, t)] })), pairs: [], high: null };
    for (const p of pairs) if (moved.includes(p.a) || moved.includes(p.b)) { const d0 = tenth(was.get(p.a) - was.get(p.b)), d1 = tenth(is.get(p.a) - is.get(p.b)); out.pairs.push({ ...p, was: d0, now: d1, taken: d1 !== 0 && Math.sign(d1) !== Math.sign(d0) && was.get(p.a) + was.get(p.b) > 0 ? (d1 > 0 ? p.a : p.b) : null, tied: d1 === 0 && d0 !== 0, progress: progress([p.a, p.b]) }); }
    const h0 = best(was), h1 = best(is); if (h1[0] !== h0[0] && h0[1] > 0) out.high = { id: h1[0], over: h0[0], points: h1[1], progress: progress(teams) }; return out;
  }
  const credits = (list) => list.map((c) => ({ ...c, franchise: people[c.id].franchise, starter: people[c.id].starter })).sort((a, b) => Number(b.starter) - Number(a.starter) || Math.abs(b.points) - Math.abs(a.points));
  const push = (item) => { item.weight = weigh(item); item.significant = item.weight >= SIGNIFICANT; items.push(item); return item; };
  function play(p, t) {
    now = Math.max(now, t); const g = board.get(p.game), was = totals(), old = byPlay.get(p.id), by = {}; if (g && !old && p.q) { g.q = p.q; g.clock = p.clock; g.left = secondsLeft(p.q, p.clock) ?? g.left; if (g.state === 'pre') g.state = 'on'; if (p.awayScore != null) { g.awayScore = p.awayScore; g.homeScore = p.homeScore; } }
    for (const [id, e, v] of p.credits) if (people[id]) (by[id] ??= []).push([e, v]); const ids = new Set([...Object.keys(by), ...(old?.credits ?? []).map((c) => c.id)]), order = p.seq;
    const list = [...ids].map((id) => { const r = ledger.play(id, p.id, order, by[id] ?? null, t); return r ? { id, points: r.points, say: say(by[id]), lines: r.lines.map((l) => [lineWords(l, by[id]), l.p]) } : null; }).filter(Boolean); refresh(ids); if (!ids.size) return null;
    const made = credits(list), effect = impact(was, totals()), about = { game: p.game, q: p.q, clock: p.clock, down: p.down ?? null, dist: p.dist ?? null, yl: p.yl ?? null, off: p.off ?? null, happened: p.at };
    if (!old) { const item = push({ key: p.id, kind: 'play', at: t, ...about, play: p, credits: made, impact: effect, changed: null }); byPlay.set(p.id, item); return item; }
    const before = old.current ?? old.credits, what = [...ids].map((id) => { const a = before.find((c) => c.id === id), b = made.find((c) => c.id === id), x = { id, franchise: people[id].franchise, starter: people[id].starter, was: a ? a.points : 0, now: b ? b.points : 0, wasSay: a?.say ?? 'Nothing', say: b?.say ?? 'Nothing' }; return { ...x, change: tenth(x.now - x.was) }; }).filter((x) => x.change || x.wasSay !== x.say);
    old.current = made; if (!what.some((x) => x.change)) { old.play = p; old.credits = made; return null; }   // reworded, and nobody's points moved
    // A name added a minute later is the same play filled in. A number that moved for somebody already credited, or a review, is a correction and is said as one.
    if (!p.review && what.every((x) => !before.some((c) => c.id === x.id))) { old.play = p; old.credits = made; old.impact = effect.teams.length ? effect : old.impact; return null; }
    // The play stays in the list as it was first scored, marked, and the correction stands on its own with the difference.
    old.changed = t; what.sort((a, b) => Number(b.starter) - Number(a.starter) || Math.abs(b.change) - Math.abs(a.change)); return push({ key: p.id + ':' + t, kind: 'correction', at: t, ...about, of: p.id, play: p, why: g?.state === 'final' ? 'after' : p.review ? 'review' : 'updated', what, credits: made, impact: effect });
  }
  /** MFL's numbers: {playerId: points}. teamScores: MFL's own team totals, when it gives them. Without a play feed each change becomes an item, one for each NFL game in the read. */
  function scores(map, t, teamScores = null) {
    now = Math.max(now, t); const first = seen === null, was = totals(), moved = []; seen = t;
    for (const [id, v] of Object.entries(map)) { if (!people[id] || v === null) continue; const p0 = ledger.officialOf(id); if (p0 === v) continue; ledger.official(id, v, t); if (!rules && !first && (p0 !== null || v)) moved.push({ id, now: v, change: p0 === null ? v : tenth(v - p0) }); }
    refresh(Object.keys(map)); if (teamScores) for (const [id, v] of Object.entries(teamScores)) if (score.has(id) && v !== null) score.set(id, v); if (!moved.length) return [];
    const by = new Map(); for (const m of moved) { const g = gameOf.get(people[m.id].team) ?? null; if (!by.has(g)) by.set(g, []); by.get(g).push(m); } const end = totals(), run = new Map(was);
    return [...by].map(([game, list]) => { const from = new Map(run); for (const m of list) { const p = people[m.id]; if (p.starter && run.has(p.franchise)) run.set(p.franchise, tenth(run.get(p.franchise) + m.change)); } const g = board.get(game);
      return push({ key: 'm' + t + ':' + game, kind: 'change', at: t, game, q: g?.q ?? null, clock: g?.clock ?? null, happened: null, credits: credits(list.map((m) => ({ id: m.id, points: m.change, total: m.now, say: `${m.change > 0 ? 'Up' : 'Down'} to ${m.now.toFixed(1)}`, lines: [] }))), impact: impact(from, by.size === 1 ? end : run) }); });
  }
  return {
    week, get people() { return people; }, pairs, teams, play, scores, SIGNIFICANT,
    game(id, facts, t = now) { now = Math.max(now, t); let g = board.get(id); if (!g) { g = { id, state: 'pre', q: null, clock: null, awayScore: null, homeScore: null, left: HOUR }; board.set(id, g); gameOf.set(facts.away, id); gameOf.set(facts.home, id); } Object.assign(g, facts); },
    /** An NFL game has ended and MFL's scores for it are its last. official: {playerId: points}. */
    finish(id, official, t) { now = Math.max(now, t); const g = board.get(id); if (g) Object.assign(g, { state: 'final', left: 0 }); const ids = Object.keys(official).filter((x) => people[x] && gameOf.get(people[x].team) === id); for (const x of ids) { ledger.official(x, official[x], t); ledger.finish(x, t); } refresh(ids); },
    /** A lineup changed before kickoff: who starts now. What already happened stays as it was. */
    lineup(next) { people = next; for (const list of starters.values()) list.length = 0; for (const [id, p] of Object.entries(people)) if (p.starter) starters.get(p.franchise)?.push(id); counted.clear(); for (const t of teams) { let n = t in base ? base[t] : 0; for (const id of starters.get(t)) { const v = ledger.points(id); if (v !== null) { counted.set(id, v); n += v; } } score.set(t, tenth(n)); } },
    tick(t) { now = Math.max(now, t); ledger.tick(t); refresh(ledger.exceptions().map((e) => e.id)); },
    at: () => now, since: () => seen, items: () => items, games: () => [...board.values()], gameOf: (id) => gameOf.get(people[id]?.team) ?? null, item: (key) => items.find((i) => i.key === key) ?? null,
    points: ledger.points, official: ledger.officialOf, runOf: ledger.runOf, exceptions: ledger.exceptions, startersOf: (t) => starters.get(t) ?? [], leftOf, progress,
    /** One player's plays, oldest first: what he did, the lines behind it and his total after each. */
    playsOf: (id) => ledger.runOf(id).map((r) => { const i = byPlay.get(r.playId); return { key: r.playId, game: i.game, q: i.q, clock: i.clock, say: say(r.events), points: r.points, after: r.after, lines: r.lines }; }),
    /** What our plays add up to for him, before anything MFL says. */
    counted: (id) => { const r = ledger.runOf(id); return r.length ? r.at(-1).after : null; },
    /** Every team, best score first, with its place, what it gained and how many places it climbed in the last RECENT seconds, All-Play this week and how many starters are playing and to come. */
    table() { const T = totals(), was = new Map(T); for (let k = items.length - 1; k >= 0 && items[k].at > now - RECENT; k--) for (const x of items[k].impact.teams) if (was.has(x.id)) was.set(x.id, tenth(was.get(x.id) - (x.now - x.was))); const place = (M, v) => 1 + [...M.values()].filter((x) => x > v).length; return [...T].map(([id, points]) => { const list = starters.get(id) ?? [], on = (x) => board.get(gameOf.get(people[x].team))?.state; return { id, points, rank: place(T, points), gain: tenth(points - was.get(id)), climb: place(was, was.get(id)) - place(T, points), allPlay: allPlay(T, id), playing: list.filter((x) => on(x) === 'on').length, toPlay: list.filter((x) => on(x) === 'pre').length }; }).sort((a, b) => b.points - a.points || (a.id < b.id ? -1 : 1)); },
  };
}
