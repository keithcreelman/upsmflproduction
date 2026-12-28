// The facts behind Market's questions: whose part in his NFL team's offense or defense is growing, who has a teammate out ahead of him, who is scoring less while his
// chances held, and how a projection sits against one UPS roster. Each is a plain rule about what is on record. None is a forecast or a grade, and nothing here adds
// one figure to another to make a score. Pure data: no page code and no reads. Unknown stays null, never 0.
import { boxTotals, opportunities } from './statistics_model.js';
import { recentForm } from './player_stats.js';
import { startersAWeek } from './starter_level.js';
import { EARLIER_GAMES, recentWeeks } from './market_facts.js';

const DEFENSE = Object.freeze(['DL', 'LB', 'DB']);
/** What counts as his part in a game: carries and targets, throws and carries, kicks, punts. A defender's snaps aren't kept, so his is tackles, which are results and not chances. */
const partOf = (pos, totals) => (DEFENSE.includes(pos) ? (typeof totals?.def_tackles_total === 'number' ? totals.def_tackles_total : null) : opportunities(pos, totals));
export const partWord = (pos) => ({ QB: 'throws and carries', RB: 'carries and targets', WR: 'targets and carries', TE: 'targets and carries', PK: 'kicks tried', PN: 'punts' }[pos] ?? 'tackles');
/** roles(player) -> { now, before, change, season, games }: a game he played, over the last four finished weeks, the weeks before them, and all of them. null with no box scores. */
export function rolesOf(book, index) {
  if (!book || book.season !== index.season) return null;
  const pos = (id) => index.byId.get(id)?.pos ?? null, through = Math.min(index.through, book.seasons[book.season].through), [from, to] = recentWeeks(through);
  const late = boxTotals(book, index.season, from, to, pos), early = from > 1 ? boxTotals(book, index.season, 1, from - 1, pos) : null, all = boxTotals(book, index.season, 1, to, pos);
  const each = (box, p) => { const b = box?.byId.get(p.id), n = b ? partOf(p.pos, b.totals) : null; return n === null || !b.games ? null : { games: b.games, value: n / b.games, team: b.team }; };
  return Object.assign((p) => { const now = each(late, p), before = each(early, p), season = each(all, p); return { now: now?.value ?? null, before: before && before.games >= EARLIER_GAMES ? before.value : null, change: now && before && before.games >= EARLIER_GAMES ? now.value - before.value : null, season: season?.value ?? null, games: season?.games ?? null, team: season?.team ?? null }; }, { from, to });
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
/** How many of one UPS team's active players at his position have a lower projection this week than he does: { above, of }. of: only those with a projection. null when he has none. */
export function againstRoster(player, index, franchiseId) {
  if (player.projected === null) return null; const mine = index.players.filter((p) => p.franchiseId === franchiseId && p.rosterStatus === 'ROSTER' && p.pos === player.pos && p.id !== player.id && p.projected !== null);
  return { above: mine.filter((p) => p.projected < player.projected).length, of: mine.length };
}
