// Checking one lineup, and the best legal one. Pure. The shared input (ctx) is described in lineup_rules.js.
import { lockTime } from './league_clock.js';
import { CURRENT_RULES, groupOf, tally, bestSet, placeInSlots, mostFirst } from './lineup_core.js';

const teamOf = (p) => String(p?.nflTeam ?? '').trim().toUpperCase();
const tenths = (list) => { const known = list.filter(Number.isFinite); return { total: known.length ? Math.round(known.reduce((n, v) => n + Math.round(v * 10), 0)) / 10 : null, without: list.length - known.length }; };
export const startersOf = (slots) => Object.values(slots ?? {}).filter((id) => id !== null && id !== undefined && id !== '');
const nameOf = (p, id) => p?.name ?? `Player ${id}`;

/** MFL says out, or doubtful to play. Questionable is not: most of those players do play. Nor is a holdout: he never removes anyone, here or in a later week (lineup_weeks.js). */
export const unlikelyToPlay = (status) => /^(out|doubtful|ir\b|pup|nfi|suspended|retired|covid)/i.test(status ?? '');
const isDoubtful = (status) => /^doubtful/i.test(status ?? '');
/** Listed as not playing. Starting him is a lineup violation whatever happens (league rules, G3), so Optimal Lineup never does. A doubtful starter is one only if he then doesn't play,
 *  so a doubtful or questionable player competes on MFL's whole projection, with his listing shown beside his name. */
export const listedOut = (status) => unlikelyToPlay(status) && !isDoubtful(status);
/** The listings that make starting him a lineup violation by themselves (G3): Out, and injured reserve of any kind. The rule doesn't name any other. Doubtful is one only if he then doesn't play. */
export const outViolation = (status) => /^(out|ir)\b/i.test(status ?? '');
/** The listing in words, to follow "listed". */
export const listingText = (status) => (/^ir\b/i.test(status ?? '') ? 'on injured reserve' : /^holdout/i.test(status ?? '') ? 'as a holdout' : String(status ?? '').toLowerCase());
/** What the league's rules say about starting him, after "He is listed …". Empty when they say nothing. */
export const listingRule = (status) => (outViolation(status) ? ' Starting him is a lineup violation.' : isDoubtful(status) ? ' If he doesn’t play, it’s a lineup violation.' : '');

/**
 * Whether a player can still be moved this week. open: not started. bye: no game, so he can be benched but not started. locked: started.
 * unknown: it can't be confirmed, so he is treated as one who can't be moved, and it is said.
 * currentWeek: when the week asked about is later than it, nobody has started.
 */
export function playerLock(p, { games = null, week, currentWeek = null, now = lockTime() } = {}) {
  const said = (state, code, text) => ({ state, code, text });
  const team = teamOf(p), g = team && Object.hasOwn(games ?? {}, team) ? games[team] : null, bye = p?.bye != null && p.bye === week;
  if (bye && !g) return said('bye', 'bye', 'Bye this week');
  if (team === 'FA') return said('unknown', 'no_nfl_team', 'No NFL team');
  if (Number.isInteger(week) && Number.isInteger(currentWeek) && week > currentWeek) return bye ? said('bye', 'bye', 'Bye this week') : said('open', 'later_week', 'Not started');
  if (!games) return said('unknown', 'game_unknown', 'Game times didn’t load');
  if (!g) return said('unknown', 'game_unknown', 'Game not known');
  const status = String(g.status ?? '').toLowerCase(), at = Number.isFinite(g.kickoff) && g.kickoff > 0 ? g.kickoff * 1000 : null;
  if (status === 'final') return said('locked', 'final', 'Game over');
  if (at !== null && now !== null && at <= now) return said('locked', 'started', 'Game started');
  if (/^(live|in_?progress|halftime)/.test(status)) return said('locked', 'started', 'Game started');
  if (status !== 'scheduled') return said('unknown', 'game_unknown', 'Game not known');
  if (bye) return said('unknown', 'game_unknown', 'Listed on a bye and with a game');
  if (at !== null && now === null) return said('unknown', 'time_unknown', 'The time couldn’t be confirmed');
  return at === null ? said('unknown', 'kickoff_unknown', 'Kickoff time not known') : said('open', 'scheduled', 'Not started');
}
export const movable = (lock) => lock.state === 'open' || lock.state === 'bye';
/** Can a starter come out? A player with no NFL team has no game to lock him, so he can always be benched, though starting him is never confirmed. */
export const benchable = (lock) => movable(lock) || lock.code === 'no_nfl_team';

/** ctx with its lookups made once. */
export function read(ctx) {
  if (ctx?.read === true) return ctx;
  const players = (ctx.players ?? []).map((p) => ({ ...p, pos: groupOf(p.pos ?? p.position) })), byId = new Map(players.map((p) => [p.id, p])), locks = new Map();
  const now = ctx.now === undefined ? lockTime() : ctx.now, projected = ctx.projected ?? (() => null), injury = ctx.injury ?? (() => null);
  return { ...ctx, read: true, players, byId, now, rules: ctx.rules ?? CURRENT_RULES, injuriesKnown: ctx.injuriesKnown !== false, submitted: ctx.submitted ? ctx.submitted.map(String) : null,
    points: (id) => { const v = projected(id); return typeof v === 'number' && Number.isFinite(v) ? v : null; }, listed: (id) => injury(id) ?? null, out: (id) => listedOut(injury(id)),
    lock(id) { if (!locks.has(id)) locks.set(id, playerLock(byId.get(id), { games: ctx.games ?? null, week: ctx.week, currentWeek: ctx.currentWeek ?? null, now })); return locks.get(id); } };
}
/** Whether he is on this roster in a place he can start from. null: yes. */
function barred(c, id) {
  const p = c.byId.get(id);
  return !p ? 'not_on_roster' : p.status === 'taxi' ? 'taxi' : p.status === 'ir' ? 'ir' : p.status !== 'active' ? 'status_unknown' : !Object.hasOwn(c.rules.ranges, p.pos ?? '') ? 'position_unknown' : null;
}
const WHY = { not_on_roster: 'isn’t on this roster', taxi: 'is on the taxi squad, so a promotion comes first', ir: 'is on injured reserve, so an activation comes first',
  status_unknown: 'has a roster status that can’t be read', position_unknown: 'has a position that can’t be read' };
const small = (text) => text.replace(/^./, (x) => x.toLowerCase());

/**
 * Everything wrong with a lineup, and everything that can't be confirmed, by slot and player.
 * MFL turns down a lineup with a bye-week starter, so that is a problem and not a warning. It takes one with empty spots, and one with a starter listed Out or on injured reserve:
 * state 'violation', which MFL allows and the league's rules (G3) don't.
 */
export function checkLineup(slots, ctx) {
  const c = read(ctx), { rules } = c, problems = [], unknowns = [], warnings = [], seen = new Set(), t = tally(rules), lines = Object.fromEntries(rules.slots.map((s) => [s.key, s]));
  const add = (list, code, slot, playerId, text, more = {}) => list.push({ code, slot, playerId, text, ...more });
  const was = c.submitted ? new Set(c.submitted) : null; let known = true, violation = false;
  const placed = Object.entries(slots ?? {}).filter(([, id]) => id !== null && id !== undefined && id !== '');
  for (const [key, id] of placed) {
    const s = lines[key], p = c.byId.get(id), who = nameOf(p, id), changed = !was?.has(id);
    if (!s) { add(problems, 'wrong_slot', key, id, `${who} is in a spot this lineup doesn’t have.`); continue; }
    if (seen.has(id)) { add(problems, 'twice', key, id, `${who} is in the lineup twice.`); continue; }
    seen.add(id);
    const bar = barred(c, id);
    if (bar) { const unsure = /unknown$/.test(bar); add(unsure ? unknowns : problems, bar, key, id, `${who} ${WHY[bar]}.`, unsure ? { changed: true } : {}); if (bar === 'position_unknown' || !p) known = false; if (bar !== 'position_unknown' && p && t.has(p.pos)) t.add(p.pos); if (!p) continue; }
    else t.add(p.pos);
    if (bar !== 'position_unknown' && !s.allowed.includes(p.pos)) add(problems, 'wrong_slot', key, id, `${who} (${p.pos}) can’t fill ${s.slot}, which takes ${s.allowed.join(', ')}.`);
    const lock = c.lock(id);
    if (lock.state === 'bye') add(problems, 'bye', key, id, `${who} is on a bye. MFL won’t take a lineup with a bye-week starter.`);
    else if (lock.state === 'unknown') add(unknowns, lock.code, key, id, `${who} can’t be confirmed: ${small(lock.text)}.`, { changed: was ? changed : true });
    else if (lock.state === 'locked' && was && changed) add(problems, 'locked_in', key, id, `${who} can’t be added. The game has started.`);
    if (lock.state !== 'bye' && unlikelyToPlay(c.listed(id))) { const d = isDoubtful(c.listed(id)); add(warnings, d ? 'doubtful' : 'out', key, id, `${who} is listed ${listingText(c.listed(id))}.${listingRule(c.listed(id))}`); if (outViolation(c.listed(id))) violation = true; }
  }
  if (!was) add(unknowns, 'submitted_unknown', null, null, 'The lineup MFL has now isn’t known, so locked players can’t be confirmed.', { changed: true });
  else for (const id of was) {
    if (seen.has(id) || !c.byId.has(id) || c.byId.get(id).status !== 'active') continue;
    const lock = c.lock(id), who = nameOf(c.byId.get(id), id);
    if (lock.state === 'locked') add(problems, 'locked_out', null, id, `${who} can’t be benched. The game has started.`);
    else if (!benchable(lock)) add(unknowns, lock.code, null, id, `${who} may not be free to bench: ${small(lock.text)}.`, { changed: true });
  }
  if (!c.injuriesKnown) add(unknowns, 'injuries_unknown', null, null, 'The injury list didn’t load, so nobody’s status is confirmed.', { changed: false });
  const empty = rules.slots.filter((s) => (slots?.[s.key] ?? null) === null || slots[s.key] === '').map((s) => s.key);
  if (known) for (const g of rules.groups) {
    const size = g.positions.reduce((n, p) => n + t.n[p], 0), short = g.positions.filter((p) => t.n[p] < rules.ranges[p][0]);
    for (const p of g.positions) if (t.n[p] > rules.ranges[p][1]) add(problems, 'too_many', null, null, `At most ${rules.ranges[p][1]} ${p} can start. This lineup has ${t.n[p]}.`, { pos: p });
    if (g.total - size < short.reduce((n, p) => n + rules.ranges[p][0] - t.n[p], 0)) for (const p of short) add(problems, 'too_few', null, null, `At least ${rules.ranges[p][0]} ${p} must start. This lineup has ${t.n[p]} and no room for more.`, { pos: p });
  }
  for (const key of empty) add(warnings, 'empty', key, null, `${lines[key].slot} is empty.`);
  const sum = tenths(startersOf(slots).map(c.points));
  return { state: problems.length ? 'illegal' : unknowns.length ? 'unconfirmed' : empty.length ? 'incomplete' : violation ? 'violation' : 'legal', problems, unknowns, warnings, filled: rules.slots.length - empty.length, of: rules.slots.length, empty, ...sum };
}
/** The projected total of a list of players: {total, without}. total is null when nobody has a projection. */
export const projectedOf = (ids, ctx) => tenths(ids.map(read(ctx).points));

/** What changing one set of players for another adds, from those who change alone. null when any of them has no projection: he is not known, never 0. */
export function gainOf(before, after, ctx) {
  const c = read(ctx), was = new Set(before), will = new Set(after), sum = (list) => list.reduce((n, id) => (n === null || c.points(id) === null ? null : n + Math.round(c.points(id) * 10)), 0);
  const come = sum([...will].filter((id) => !was.has(id))), go = sum([...was].filter((id) => !will.has(id))); return come === null || go === null ? null : (come - go) / 10;
}
/** A starter MFL has no projection for, with nothing else wrong: he can't be compared with anyone, so nobody is put in his place. */
const stays = (c, now) => (id) => now.has(id) && c.points(id) === null && !c.out(id) && c.lock(id).code !== 'no_nfl_team';
/** Sorted best first: a starter without a projection, then not listed out, then a known projection before none, then MFL's projection as published, then whoever is in the lineup already, then not doubtful. */
const order = (c, now, keep = stays(c, now)) => (a, b) => (keep(b.id) - keep(a.id)) || (c.out(a.id) - c.out(b.id)) || mostFirst(c.points(a.id), c.points(b.id)) || (now.has(b.id) - now.has(a.id)) || (isDoubtful(c.listed(a.id)) - isDoubtful(c.listed(b.id))) || String(a.id).localeCompare(String(b.id));
/** Who may start, and who must: a submitted starter whose game started, or can't be confirmed, stays. */
function choice(c, now) {
  const was = c.submitted ? new Set(c.submitted) : now, ok = c.players.filter((p) => barred(c, p.id) === null);
  return { was, forced: ok.filter((p) => was.has(p.id) && !benchable(c.lock(p.id))),
    free: ok.filter((p) => (c.lock(p.id).state === 'open' || (was.has(p.id) && c.lock(p.id).code === 'no_nfl_team')) && (now.has(p.id) || !c.out(p.id))) };   // someone listed out is never proposed; one already in this lineup stays only when nobody else can take the spot
}
/**
 * The highest-projected legal lineup from the whole roster. Nothing is staged and nothing is sent.
 * Order of preference: the most spots filled by players who have a game, then the fewest listed out, then the most projected points. No listing lowers a projection.
 * A starter without a projection keeps his spot unless there is a reason to replace him: listed out, a bye, not able to start, or no NFL team. gain is then null, because it isn't known.
 * null when it can't be worked out: no games, no injury list, nobody projected, or the locked players alone don't fit the rules.
 */
export function optimalLineup(slots, ctx) {
  const c = read(ctx); if ((!c.games && !(c.week > c.currentWeek && c.currentWeek != null)) || !c.injuriesKnown || !c.players.some((p) => barred(c, p.id) === null && c.points(p.id) !== null)) return null;
  const now = new Set(startersOf(slots)), { was, forced, free } = choice(c, now);
  const picked = bestSet(free, order(c, now), { rules: c.rules, forced }); if (!picked) return null;
  const ids = picked.map((p) => p.id), chosen = new Set(ids), best = projectedOf(ids, c);
  const { slots: out } = placeInSlots(picked, slots, { rules: c.rules, pinned: (id) => !benchable(c.lock(id)) });
  const current = [...now], usable = current.filter((id) => barred(c, id) === null && c.lock(id).state !== 'bye' && (was.has(id) || movable(c.lock(id))));
  const before = projectedOf(current, c), bye = current.filter((id) => c.lock(id).state === 'bye').length, outs = (list) => list.filter((id) => c.out(id)).length;
  const start = ids.filter((id) => !now.has(id)), sit = current.filter((id) => !chosen.has(id)), more = ids.length - usable.length, safer = outs(current.filter((id) => c.lock(id).state !== 'bye')) + bye - outs(ids);
  const gain = gainOf(current, ids, c);
  const better = start.length > 0 && (more > 0 || (more === 0 && (outs(ids) < outs(usable) || (outs(ids) === outs(usable) && (gain === null || gain > 0)))));
  const needsMove = c.players.filter((p) => ['taxi', 'ir'].includes(p.status) && Object.hasOwn(c.rules.ranges, p.pos ?? '') && c.lock(p.id).state === 'open' && !c.out(p.id) && c.points(p.id) !== null).map((p) => {
    const list = bestSet([...free, p], order(c, now), { rules: c.rules, forced }).map((x) => x.id); if (!list.includes(p.id)) return null;
    return { playerId: p.id, status: p.status, gain: gainOf(ids, list, c), fills: list.length - ids.length };
  }).filter((r) => r && (r.fills > 0 || r.gain > 0)).sort((a, b) => b.fills - a.fills || b.gain - a.gain);
  const check = checkLineup(out, c);
  return { slots: out, starters: ids, total: best.total, without: best.without, currentTotal: before.total, gain, start, sit, fills: Math.max(0, ids.length - current.length), safer: Math.max(0, safer), better, check, needsMove,
    unfixed: check.warnings.filter((w) => ['empty', 'out'].includes(w.code)).map(({ code, slot, playerId }) => ({ code, slot, playerId })) };
}
export { barred };
