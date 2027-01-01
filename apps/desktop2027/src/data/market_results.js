// Completed bids and adds as data: the runs, who won what, the drop that went with a win and what the league says it costs, and why a bid of the owner's own
// didn't win when that can be said. Pure functions, no page code.
const DAY = 86400;
/** Completed blind bids and first-come adds, newest first: one row a move. */
export const marketResults = (transactions) => (transactions?.rows ?? []).filter((r) => (r.kind === 'blindBid' || r.kind === 'freeAgent') && r.added.length);
/** Blind-bid runs, newest first: [{ at, won }]. */
export function runsOf(rows) { const wins = rows.filter((r) => r.kind === 'blindBid'); return [...new Set(wins.map((r) => r.at))].map((at) => ({ at, won: wins.filter((r) => r.at === at).length })).sort((a, b) => b.at - a.at); }
/**
 * What a dropped player's salary was when this team added him this season: { amount } for a winning bid, { least: true } for a first-come add, null when no
 * record proves it. The last thing that brought him in has to be that add, so a trade in, or a contract from before the season, stays unknown.
 */
export function salaryWhenAdded(rows, id, franchiseId, at) {
  const got = (rows ?? []).filter((r) => r.at < at && (r.added.includes(`p${id}`) || (r.kind === 'trade' && r.removed.includes(`p${id}`)))).sort((a, b) => b.at - a.at)[0];
  if (!got || got.franchiseId !== franchiseId) return null;
  return got.kind === 'blindBid' && got.amount !== null ? { amount: got.amount } : got.kind === 'freeAgent' ? { least: true } : null;
}
/**
 * What the league has on record for one drop: { state: 'none' } nobody was dropped · { state: 'charged', amount, season } · { state: 'unpriced', season } · { state: 'unknown' }.
 * charges: this team's own next-season list (kit read nextSeason), or null when it can't be read. Only an entry for this player from about the same day counts,
 * so a second drop of the same player never borrows the first one's price. Nothing is worked out here, and no entry never means no penalty.
 */
export function dropCharge(row, { charges, season, nameOf }) {
  const ids = row.removed.filter((r) => r[0] === 'p').map((r) => r.slice(1)); if (!ids.length) return { state: 'none' }; if (!charges) return { state: 'unknown' };
  const each = ids.map((id) => { const mine = (charges.rows ?? []).filter((c) => c.kind === 'Cut Penalty' && String(c.playerId) === id && c.date && Math.abs(Date.parse(c.date) / 1000 - row.at) < 2 * DAY && Number.isFinite(c.amount)); return mine.length === 1 ? mine[0].amount : (charges.unpriced ?? []).includes(nameOf(id)) ? 'unpriced' : null; });
  if (each.includes(null)) return { state: 'unknown' }; if (each.includes('unpriced')) return { state: 'unpriced', season };
  return { state: 'charged', season, amount: each.reduce((n, v) => n + v, 0) };
}
/**
 * This owner's own bids that didn't win, from what their browser kept (bid_history.js): [{ run, group, add, amount, why: 'inferred'|'unknown' }].
 * One reason can be told from the owner's own bids: a bid lower in a group whose earlier bid won. Another team winning the player proves nothing.
 */
export const notWon = (past) => past.flatMap((x) => x.groups.filter((g) => g.state !== 'unknown').flatMap((g) => { const at = g.picks.findIndex((p) => p.won); return g.picks.map((p, i) => ({ run: x.run, group: g.group, add: p.add, amount: p.amount, won: p.won, why: at >= 0 && i > at ? 'inferred' : 'unknown' })).filter((p) => !p.won).map(({ won, ...p }) => p); }));
