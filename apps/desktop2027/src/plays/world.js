// One week as Prime Time sees it: every team's score, every matchup, the weekly high, All-Play, the NFL games, and what each play did to all of them.
// The same world is filled two ways and drawn by the same views:
//   with plays     a play feed gives plays, MFL gives scores, and ledger.js compares them
//   without plays  MFL's scores alone. A change is shown as exactly that: how much, for whom, in which NFL game. No play is made up to explain it.
import { createLedger } from './ledger.js';
import { tenth, total } from './scoring.js';
import { createRecord } from './accuracy.js';
import { say, lineWords } from './words.js';
import { weigh, markOf, SIGNIFICANT, MILESTONES, TEAM_MILESTONES } from './moments.js';
/** How long a gain stays marked beside a team's score. */
export const RECENT = 600;
const HOUR = 3600, secondsLeft = (q, clock) => { const m = /^(\d+):(\d+)$/.exec(clock ?? ''); return m ? (q > 4 ? 0 : (4 - q) * 900) + Number(m[1]) * 60 + Number(m[2]) : null; };
/**
 * teams: [id]   pairs: [{a, b, label, playoff}]   people: {id: {name, pos, team, franchise, starter}}   games: [{id, away, home, kickoff}]   rules: loadRules(...) or null when there is no play feed
 */
export function createWorld({ week, teams, pairs = [], people, games = [], rules = null, base = {} }) {
  const ledger = createLedger({ rules, positionOf: (id) => people[id]?.pos ?? null }), board = new Map(games.map((g) => [g.id, { ...g, state: 'pre', q: null, clock: null, awayScore: null, homeScore: null, left: HOUR }])), gameOf = new Map(games.flatMap((g) => [[g.away, g.id], [g.home, g.id]]));
  const items = [], byPlay = new Map(), starters = new Map(teams.map((t) => [t, []])), counted = new Map(), score = new Map(teams.map((t) => [t, t in base ? base[t] : 0])), led = new Map(), said = new Map(), open = new Map(), owed = new Map(), kept = createRecord(), fed = new Set(), told = new Map(), pairKey = (p) => p.a + '-' + p.b; let now = 0, seen = null, began = null, given = false, mflOn = null;
  for (const [id, p] of Object.entries(people)) if (p.starter) starters.get(p.franchise)?.push(id);
  const totals = () => new Map(score), refresh = (ids) => { for (const id of ids) { const p = people[id]; if (!p?.starter || !score.has(p.franchise)) continue; const v = ledger.points(id), was = counted.has(id) ? counted.get(id) : 0; if (v !== null && v !== was) { counted.set(id, v); if (score.get(p.franchise) !== null) score.set(p.franchise, tenth(score.get(p.franchise) + v - was)); } } };
  const leftOf = (id) => { const g = board.get(gameOf.get(people[id].team)); return g ? g.left : 0; }, progress = (list) => { const ids = list.flatMap((t) => starters.get(t) ?? []); return ids.length ? 1 - ids.reduce((n, id) => n + leftOf(id), 0) / (ids.length * HOUR) : 0; };
  // A team whose score isn't known (null) is left out of every comparison: it is never 0. A team that hasn't started isn't ranked and beats nobody, the same as on the Scoreboard.
  const begun = (T, id) => T.get(id) !== null && (T.get(id) !== 0 || mflOn?.has(id) || !mflOn && (starters.get(id) ?? []).some((x) => (board.get(gameOf.get(people[x].team))?.state ?? 'pre') !== 'pre'));
  const allPlay = (T, id) => { const me = T.get(id); if (!begun(T, id)) return null; const r = { w: 0, l: 0, t: 0 }; for (const [o, v] of T) if (o !== id && begun(T, o)) r[me > v ? 'w' : me < v ? 'l' : 't']++; return r; };
  const top = (T) => { const l = [...T].filter(([, v]) => v !== null), points = l.length ? Math.max(...l.map(([, v]) => v)) : 0; return { points, ids: l.filter(([, v]) => v === points).map(([id]) => id) }; };
  /** Who led each matchup last, kept while it is level, so a lead that is only won back isn't called a change. */
  const noteLeads = (T) => { for (const p of pairs) { const a = T.get(p.a), b = T.get(p.b); if (a !== null && b !== null && a !== b) led.set(pairKey(p), a > b ? p.a : p.b); } };
  /** What changed between two sets of team scores: scores, who leads each matchup, the weekly high and All-Play. */
  function impact(was, is) {
    noteLeads(was);
    const known = (t) => was.get(t) !== null && is.get(t) !== null, moved = teams.filter((t) => known(t) && was.get(t) !== is.get(t)), out = { teams: moved.map((t) => ({ id: t, was: was.get(t), now: is.get(t), allPlay: [allPlay(was, t), allPlay(is, t)] })), pairs: [], high: null, progress: progress(teams) };
    for (const p of pairs) if (known(p.a) && known(p.b) && (moved.includes(p.a) || moved.includes(p.b))) { const d0 = tenth(was.get(p.a) - was.get(p.b)), d1 = tenth(is.get(p.a) - is.get(p.b)), last = d0 ? (d0 > 0 ? p.a : p.b) : led.get(pairKey(p)) ?? null, ahead = d1 ? (d1 > 0 ? p.a : p.b) : null; out.pairs.push({ ...p, was: d0, now: d1, taken: ahead && last && last !== ahead ? ahead : null, tied: d1 === 0 && d0 !== 0, progress: progress([p.a, p.b]) }); }
    // the week's high score: somebody new has it, or has only drawn level with it, or stands alone after sharing it
    const h0 = top(was), h1 = top(is), fresh = h1.ids.filter((x) => !h0.ids.includes(x)), alone = h1.ids.length === 1 && h0.ids.length > 1, id = fresh[0] ?? (alone ? h1.ids[0] : null);
    if (id && h0.points > 0) out.high = { id, over: h1.ids.find((x) => x !== id) ?? h0.ids.find((x) => x !== id), level: h1.ids.length > 1, kept: !fresh.length && was.get(h1.ids[0]) === is.get(h1.ids[0]), points: h1.points, progress: out.progress }; noteLeads(is); return out;
  }
  const credits = (list) => list.map((c) => ({ ...c, franchise: people[c.id].franchise, starter: people[c.id].starter })).sort((a, b) => Number(b.starter) - Number(a.starter) || Math.abs(b.points) - Math.abs(a.points));
  /** Milestones on this moment, each said once a week however the score got there. A correction reaches one without announcing it. */
  const mark = (key, marks, v) => { const m = markOf(marks, v); if (m === null || told.has(key) && told.get(key) >= m) return null; told.set(key, m); return m; };
  function reach(item) { const found = [...(item.what ?? item.credits).filter((c) => c.starter).map((c) => ({ player: c.id, points: mark(c.id, MILESTONES, ledger.points(c.id)) })), ...item.impact.teams.map((t) => ({ team: t.id, points: mark('team ' + t.id, TEAM_MILESTONES, score.get(t.id)) }))].filter((m) => m.points !== null); item.marks = [...(item.marks ?? []), ...(item.kind === 'correction' ? [] : found)]; }
  const push = (item) => { reach(item); item.weight = weigh(item); item.significant = item.weight >= SIGNIFICANT; items.push(item); return item; };
  const countOf = (id) => { const r = ledger.runOf(id); return r.length ? r.at(-1).after : null; };
  /** What the plays read so far have given him; a player with no plays has had nothing from plays, which is a real 0. */
  const fromPlays = (id) => (ledger.runOf(id).length ? countOf(id) : 0);
  /** A change to one play can move a yardage bonus on a later one. at: when a correction did it, and the later play is marked; null when an earlier play only arrived late, and it is brought up to date. */
  function reworked(id, except, at) { for (const r of ledger.runOf(id)) { if (r.playId === except) continue; const i = byPlay.get(r.playId), list = i && (i.current ?? i.credits), c = list?.find((c) => c.id === id); if (!c || c.points === r.points) continue; const next = list.map((x) => (x.id === id ? { ...x, points: r.points, lines: r.lines.map((l) => [lineWords(l, r.events), l.p]) } : x)); if (at === null && !i.current) i.credits = next; else { i.current = next; if (at !== null) i.changed = at; } } }
  function play(p, t) {
    began ??= t; now = Math.max(now, t); fed.add(p.game); const g = board.get(p.game), was = totals(), old = byPlay.get(p.id), by = {}; if (g && !old && p.q && g.state !== 'final' && !(p.seq < g.seq)) { g.seq = p.seq; g.q = p.q; g.clock = p.clock; g.left = secondsLeft(p.q, p.clock) ?? g.left; if (g.state === 'pre') g.state = 'on'; if (p.awayScore != null) { g.awayScore = p.awayScore; g.homeScore = p.homeScore; } }
    for (const [id, e, v] of p.credits) if (people[id]) (by[id] ??= []).push([e, v]); const ids = new Set([...Object.keys(by), ...(old?.credits ?? []).map((c) => c.id)]), order = p.seq, had = new Map([...ids].map((id) => [id, fromPlays(id)])), shown = new Map([...ids].map((id) => [id, ledger.points(id)]));
    const list = [...ids].map((id) => { const r = ledger.play(id, p.id, order, by[id] ?? null, t, p.at); return r ? { id, points: r.points, total: r.after, say: say(by[id]), lines: r.lines.map((l) => [lineWords(l, by[id]), l.p]) } : null; }).filter(Boolean); refresh(ids); for (const id of ids) tell(id, tenth(fromPlays(id) - had.get(id)), shown.get(id), p.id, t, Boolean(old)); if (!ids.size) return null;
    const made = credits(list), effect = impact(was, totals()), about = { game: p.game, q: p.q, clock: p.clock, down: p.down ?? null, dist: p.dist ?? null, yl: p.yl ?? null, off: p.off ?? null, happened: p.at };
    if (!old) { for (const id of ids) reworked(id, p.id, null); const item = push({ key: p.id, kind: 'play', at: t, ...about, play: p, credits: made, impact: effect, changed: null }); byPlay.set(p.id, item); return item; }
    const before = old.current ?? old.credits, what = [...ids].map((id) => { const a = before.find((c) => c.id === id), b = made.find((c) => c.id === id), x = { id, franchise: people[id].franchise, starter: people[id].starter, was: a ? a.points : 0, now: b ? b.points : 0, wasSay: a?.say ?? 'Nothing', say: b?.say ?? 'Nothing' }; const o = old.credits.find((c) => c.id === id), first = o ? o.points : 0; x.change = tenth(x.now - x.was); x.total = tenth(fromPlays(id) - had.get(id)); if (first !== x.was) x.first = first; return x; }).filter((x) => x.change || x.total || x.wasSay !== x.say);
    const fixed = Boolean(old.changed), as = (list) => { old.play = p; if (fixed) old.current = made; else delete old.current; old.credits = list; return null; };   // fixed: corrected before, so its first scoring stays as it was listed
    old.current = made; if (!what.some((x) => x.change || x.total)) return as(fixed ? old.credits : made);   // the same again, or reworded: nobody's points moved
    // A name added a minute later is the same play filled in. A number that moved for somebody already credited, or a review, is a correction and is said as one.
    if (!p.review && what.every((x) => ![...before, ...old.credits].some((c) => c.id === x.id))) { old.impact = effect.teams.length ? effect : old.impact; as(fixed ? [...old.credits, ...made.filter((c) => what.some((x) => x.id === c.id))] : made); reach(old); return null; }
    // The play stays in the list as it was first scored, marked, and the correction stands on its own with the difference.
    old.changed = t; for (const id of ids) reworked(id, p.id, t); what.sort((a, b) => Number(b.starter) - Number(a.starter) || Math.abs(b.total) - Math.abs(a.total)); return push({ key: p.id + ':' + t, kind: 'correction', at: t, ...about, of: p.id, play: p, why: g?.state === 'final' ? 'after' : p.review ? 'review' : 'updated', what, credits: made, impact: effect });
  }
  /** Score changes nobody has told us the play for, one item for each NFL game. moved: [{id, now, change}]   was: every team before them */
  function listed(moved, was, t) {
    const by = new Map(); for (const m of moved) { const g = gameOf.get(people[m.id].team) ?? null; if (!by.has(g)) by.set(g, []); by.get(g).push(m); } const end = totals(), run = new Map(was);
    return [...by].map(([game, list]) => { const from = new Map(run); for (const m of list) { const p = people[m.id]; if (p.starter && (run.get(p.franchise) ?? null) !== null) run.set(p.franchise, tenth(run.get(p.franchise) + m.change)); } const g = board.get(game);
      return push({ key: 'm' + t + ':' + game + (items.some((i) => i.key === 'm' + t + ':' + game) ? ':' + items.length : ''), kind: 'change', at: t, game, q: g?.q ?? null, clock: g?.clock ?? null, happened: null, credits: credits(list.map((m) => ({ id: m.id, points: m.change, total: m.now, say: rules ? `Now ${m.now.toFixed(1)}, to match MFL` : `${m.change > 0 ? 'Up' : 'Down'} to ${m.now.toFixed(1)}`, lines: [] }))), why: rules ? 'matched' : 'moved', impact: impact(from, by.size === 1 ? end : run) }); });
  }
  /**
   * What the list adds up to for a player after a play. When MFL's number already held the play, the change listed for it earlier is what the play explains: that entry is marked and its points
   * are counted once, with the play. open: his changes nothing has explained yet, oldest first [{left, credit, item}], and his score when we first read MFL, which was never listed.
   */
  function tell(id, points, before, key, t, again = false) {
    const v = ledger.points(id), had = said.has(id) ? said.get(id) : 0, all = tenth(had + points); let over = tenth(all - v);
    for (const o of open.get(id) ?? []) { if (!over || Math.sign(over) !== Math.sign(o.left)) continue; const n = Math.sign(over) * Math.min(Math.abs(over), Math.abs(o.left)); o.left = tenth(o.left - n); over = tenth(over - n); if (o.credit) { o.credit.left = o.left; (o.item.explained ??= []).push({ id, by: key, points: tenth(n), at: t }); } }
    if (open.has(id)) open.set(id, open.get(id).filter((o) => o.left)); const whole = tenth(v + over), part = tenth(had + v - (before === null ? 0 : before)), fits = Math.abs(v - whole) <= Math.abs(v - part); said.set(id, fits ? whole : part); if (!fits && (again || ledger.isFinal(id))) owed.set(id, tenth((owed.has(id) ? owed.get(id) : 0) + points));   // his score hasn't followed this correction yet; when it does, that isn't a second change
  }
  /** With a play feed: a score that moved because of MFL's number and not a play is listed as exactly that, once the wait for its play is over. */
  function unexplained(ids, t) {
    if (!rules) return; const moved = []; for (const id of new Set(ids)) { const v = ledger.points(id), had = said.has(id) ? said.get(id) : 0; if (v === null || !people[id] || ledger.waiting(id) || Math.abs(v - had) < 0.051) continue; let d = tenth(v - had); said.set(id, v); const o = owed.has(id) ? owed.get(id) : null; if (o && Math.sign(o) === Math.sign(d)) { const n = Math.sign(d) * Math.min(Math.abs(o), Math.abs(d)); owed.set(id, tenth(o - n)); d = tenth(d - n); if (!d) continue; } moved.push({ id, now: v, change: d }); }
    if (!moved.length) return; const was = totals(); for (const m of moved) { const p = people[m.id]; if (p.starter && (was.get(p.franchise) ?? null) !== null) was.set(p.franchise, tenth(was.get(p.franchise) - m.change)); }
    for (const item of listed(moved, was, t)) for (const c of item.credits) { c.left = c.points; if (!open.has(c.id)) open.set(c.id, []); open.get(c.id).push({ left: c.points, credit: c, item }); }
  }
  /** MFL's numbers: {playerId: points}. teamScores: MFL's own team totals, when it gives them. playing: the teams MFL has started, when it says. Without a play feed each change becomes an item, one for each NFL game in the read. */
  function scores(map, t, teamScores = null, playing = null) {
    now = Math.max(now, t); const first = seen === null, was = totals(), moved = []; seen = t; began ??= t;
    for (const [id, v] of Object.entries(map)) { if (!people[id] || v === null) continue; const p0 = ledger.officialOf(id); if (p0 === v) continue; ledger.official(id, v, t); if (rules && ledger.isFinal(id)) kept.official(week, id, people[id].pos, v, t); if (rules && first && v && !ledger.runOf(id).length) { said.set(id, v); open.set(id, [{ left: v }]); } if (!rules && !first && (p0 !== null || v)) moved.push({ id, now: v, change: p0 === null ? v : tenth(v - p0) }); }
    if (teamScores && !rules) given = true; if (!given) refresh(Object.keys(map)); else for (const [id, v] of Object.entries(teamScores ?? {})) if (score.has(id) && v !== null) score.set(id, v);   // with a play feed a team is the sum of its starters as shown, so MFL being behind never takes a play back
    if (playing) mflOn = new Set(playing); if (first) { for (const [id, p] of Object.entries(people)) if (p.starter) mark(id, MILESTONES, ledger.points(id)); for (const id of teams) mark('team ' + id, TEAM_MILESTONES, score.get(id)); }   // where everyone already stood isn't news
    if (!moved.length) { unexplained(Object.keys(map), t); noteLeads(totals()); return []; }
    return listed(moved, was, t);
  }
  return {
    week, get people() { return people; }, pairs, teams, play, scores, SIGNIFICANT,
    game(id, facts, t = now) { now = Math.max(now, t); let g = board.get(id); if (!g) { g = { id, state: 'pre', q: null, clock: null, awayScore: null, homeScore: null, left: HOUR }; board.set(id, g); gameOf.set(facts.away, id); gameOf.set(facts.home, id); } Object.assign(g, facts); },
    /** An NFL game has ended and MFL's scores for it are its last. official: {playerId: points}. Our own count is put away first, before that last number is used; a game no play came from has none, which isn't a count of 0. */
    finish(id, official, t) { now = Math.max(now, t); const g = board.get(id); if (g) Object.assign(g, { state: 'final', left: 0 }); const ids = Object.keys(people).filter((x) => gameOf.get(people[x].team) === id && (x in official || ledger.runOf(x).length)); for (const x of ids) { if (rules) kept.keep(week, x, people[x].pos, 'live', rules, ledger.runOf(x).at(-1)?.T ?? (fed.has(id) ? total() : null), t); if (official[x] != null) { ledger.official(x, official[x], t); kept.official(week, x, people[x].pos, official[x], t); } ledger.finish(x, t); } refresh(ids); unexplained(ids, t); noteLeads(totals()); },
    /** A lineup changed before kickoff: who starts now. What already happened stays as it was, and so does the name of a player who has left every roster. */
    lineup(next) { people = { ...Object.fromEntries(Object.entries(people).filter(([id]) => !next[id]).map(([id, p]) => [id, { ...p, starter: false }])), ...next }; for (const list of starters.values()) list.length = 0; for (const [id, p] of Object.entries(people)) if (p.starter) starters.get(p.franchise)?.push(id); if (given) return; counted.clear(); for (const t of teams) { let n = t in base ? base[t] : 0; if (n === null || score.get(t) === null) continue; for (const id of starters.get(t)) { const v = ledger.points(id); if (v !== null) { counted.set(id, v); n += v; } } score.set(t, tenth(n)); } },
    tick(t) { now = Math.max(now, t); ledger.tick(t); const ids = ledger.exceptions().map((e) => e.id); refresh(ids); unexplained(ids, t); noteLeads(totals()); },
    at: () => now, since: () => seen, began: () => began, items: () => items, games: () => [...board.values()], gameOf: (id) => gameOf.get(people[id]?.team) ?? null, item: (key) => items.find((i) => i.key === key) ?? null,
    points: ledger.points, official: ledger.officialOf, runOf: ledger.runOf, exceptions: ledger.exceptions, record: kept, startersOf: (t) => starters.get(t) ?? [], leftOf, progress,
    /** One player's plays, oldest first: what he did, the lines behind it and his total after each. */
    playsOf: (id) => ledger.runOf(id).map((r) => { const i = byPlay.get(r.playId); return { key: r.playId, game: i.game, q: i.q, clock: i.clock, say: say(r.events), points: r.points, after: r.after, lines: r.lines }; }),
    /** What our plays add up to for him, before anything MFL says. */
    counted: countOf,
    /** Every team, best score first, with its place, what it gained and how many places it climbed in the last RECENT seconds, All-Play this week and how many starters are playing and to come. */
    table() { const T = totals(), was = new Map(T); for (let k = items.length - 1; k >= 0 && items[k].at > now - RECENT; k--) for (const x of items[k].impact.teams) if ((was.get(x.id) ?? null) !== null) was.set(x.id, tenth(was.get(x.id) - (x.now - x.was))); const place = (M, v) => (v === null ? null : 1 + [...M.values()].filter((x) => x !== null && x > v).length); return [...T].map(([id, points]) => { const list = starters.get(id) ?? [], on = (x) => board.get(gameOf.get(people[x].team))?.state; return { id, points, begun: begun(T, id), rank: begun(T, id) ? place(T, points) : null, gain: points === null ? 0 : tenth(points - was.get(id)), climb: points === null || !begun(T, id) ? 0 : place(was, was.get(id)) - place(T, points), allPlay: allPlay(T, id), playing: list.filter((x) => on(x) === 'on').length, toPlay: list.filter((x) => on(x) === 'pre').length }; }).sort((a, b) => (a.points === null) - (b.points === null) || (a.points === null ? 0 : b.points - a.points) || (a.id < b.id ? -1 : 1)); },
  };
}
