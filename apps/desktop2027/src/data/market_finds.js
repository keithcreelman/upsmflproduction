// The facts behind Market's questions: whose part in his NFL team's offense or defense is growing, who has a teammate out ahead of him, who is scoring less while his
// chances held, and how a projection sits against one UPS roster. Each is a plain rule about what is on record. None is a forecast or a grade, and nothing here adds
// one figure to another to make a score. Pure data: no page code and no reads. Unknown stays null, never 0.
import { boxTotals, opportunities } from './statistics_model.js';
import { recentForm } from './player_stats.js';
import { startersAWeek } from './starter_level.js';
import { EARLIER_GAMES, recentWeeks } from './market_facts.js';

export const DEFENSE = Object.freeze(['DL', 'LB', 'DB']);
/** A rise smaller than this many a game is ordinary week-to-week movement, and two games are the fewest that say anything about "lately". */
export const RISE = Object.freeze({ least: 1, games: 2 });
/** What counts as his part in a game: carries and targets, throws and carries, kicks, punts. A defender's snaps aren't kept, so his is tackles, which are results and not chances. */
const partOf = (pos, totals) => (DEFENSE.includes(pos) ? (typeof totals?.def_tackles_total === 'number' ? totals.def_tackles_total : null) : opportunities(pos, totals));
export const partWord = (pos) => ({ QB: 'throws and carries', RB: 'carries and targets', WR: 'targets and carries', TE: 'targets and carries', PK: 'kicks tried', PN: 'punts' }[pos] ?? 'tackles');
/** roles(player) -> { now, before, change, season, games, nowGames, hits, passes }: a game he played, over the last four finished weeks, the weeks before them, and all of them. null with no box scores.
 *  hits and passes, for a defender only: { now, change } of his hits on the quarterback and passes defended a game. They stand beside his tackles and are never added to them. */
export function rolesOf(book, index) {
  if (!book || book.season !== index.season) return null;
  const pos = (id) => index.byId.get(id)?.pos ?? null, through = Math.min(index.through, book.seasons[book.season].through), [from, to] = recentWeeks(through);
  const late = boxTotals(book, index.season, from, to, pos), early = from > 1 ? boxTotals(book, index.season, 1, from - 1, pos) : null, all = boxTotals(book, index.season, 1, to, pos);
  const each = (box, p) => { const b = box?.byId.get(p.id), n = b ? partOf(p.pos, b.totals) : null; return n === null || !b.games ? null : { games: b.games, value: n / b.games, team: b.team }; };
  const side = (p, key) => { const a = late?.byId.get(p.id), b = early?.byId.get(p.id), v = (x) => (x?.games && typeof x.totals[key] === 'number' ? x.totals[key] / x.games : null), now = v(a); return !DEFENSE.includes(p.pos) || now === null ? null : { now, change: b && b.games >= EARLIER_GAMES && v(b) !== null ? now - v(b) : null }; };
  return Object.assign((p) => { const now = each(late, p), before = each(early, p), season = each(all, p), known = before && before.games >= EARLIER_GAMES;
    return { now: now?.value ?? null, before: known ? before.value : null, change: now && known ? now.value - before.value : null, season: season?.value ?? null, games: season?.games ?? null, nowGames: now?.games ?? null, team: season?.team ?? null, hits: side(p, 'def_qb_hits'), passes: side(p, 'def_pass_def') }; }, { from, to });
}
export const isOut = (p) => /^(Out|Doubtful|IR|Suspended)/.test(p?.injury?.status ?? '');
/**
 * Teammates at his position, on the same NFL team now, whom MFL lists as out, doubtful, on injured reserve or suspended and who had a bigger part than he did: the biggest
 * first, [{ player, status, part }]. It says who is missing. It doesn't say who gets the work.
 */
export function aheadOut(index, roles) {
  const by = new Map(); if (roles) for (const p of index.players) if (p.team && isOut(p)) { const r = roles(p); if (r.season === null || r.team !== p.team) continue; const k = `${p.team}|${p.pos}`; by.set(k, [...(by.get(k) ?? []), { player: p, status: p.injury.status, part: r.season }]); }
  for (const list of by.values()) list.sort((a, b) => b.part - a.part);
  return (p) => { const mine = roles?.(p).season ?? null; return !p.team || isOut(p) || mine === null ? [] : (by.get(`${p.team}|${p.pos}`) ?? []).filter((x) => x.player.id !== p.id && x.part > mine); };
}
/** Not available for more than one week: on injured reserve or suspended. An out or doubtful listing is about the week being played and says nothing of the next one. */
export const isAway = (p) => /^(IR|Suspended)/.test(p?.injury?.status ?? '');
const bigger = (his, mine) => his !== null && mine !== null && his > mine;   // a part that isn't known is never called bigger
/**
 * Who could have more to do because a teammate is out: up(player) -> { listed, slot, place, missing: [{ player, status, part }] }, or null when nobody ahead of him is.
 * listed: ESPN's depth chart now has him first at a spot. That is on record. Anything else is only a chance: a teammate is out and nobody says who takes the work.
 * First at fullback isn't that: it is his own spot, and it says nothing of the job that opened.
 * The chart is today's. It doesn't say when it last changed. rows: depthRows(), or null.
 * Teammates: for the offense, at his position with a bigger part than his. For a defender, listed at the same spot as he is, because a corner's absence opens nothing for a safety.
 */
export function nextUp(index, roles, rows) {
  const ahead = aheadOut(index, roles), spots = new Map(); for (const r of rows ?? []) r.ids.forEach((id, i) => { if (id) spots.set(id, [...(spots.get(id) ?? []), { slot: r.slot, place: i + 1, ids: r.ids }]); });
  return (p) => {
    if (!p.team || isOut(p)) return null; const at = (spots.get(p.id) ?? []).slice().sort((a, b) => (a.slot === 'FB') - (b.slot === 'FB') || a.place - b.place), best = at[0] ?? null;
    const missing = DEFENSE.includes(p.pos) ? [...new Set(at.flatMap((x) => x.ids))].filter((id) => id && id !== p.id).map((id) => index.byId.get(id)).filter((q) => q && q.team === p.team && isOut(q) && bigger(roles?.(q).season ?? null, roles?.(p).season ?? null)).map((q) => ({ player: q, status: q.injury.status, part: roles(q).season })).sort((a, b) => b.part - a.part) : ahead(p);
    return missing.length ? { listed: at.some((x) => x.place === 1 && x.slot !== 'FB'), slot: best?.slot ?? null, place: best?.place ?? null, missing } : null;
  };
}
/** Scoring this much less than before, on this much of his old chances, is what "chances held" means below. */
export const DIP = Object.freeze({ points: 0.8, chances: 0.9 });
/**
 * An established player whose last four games were well under his earlier ones while his chances held: { lately, before, now, was }, or null when he isn't one or it can't be told.
 * Established: inside the places UPS teams start at his position, by season points a game. Only positions whose chances are counted.
 */
export function dipOf(player, index, roles) {
  const line = startersAWeek(index)?.[player.pos], form = line && player.ppgRank && player.ppgRank.rank <= line && !DEFENSE.includes(player.pos) ? recentForm(player) : null, r = form && roles ? roles(player) : null;
  return form && r && form.before > 0 && form.lately <= DIP.points * form.before && r.before > 0 && r.now !== null && r.now >= DIP.chances * r.before ? { lately: form.lately, before: form.before, now: r.now, was: r.before } : null;
}
