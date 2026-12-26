// A bid plan as data: this owner's groups on MFL with the changes that aren't sent, how the groups can end, and the rules each one meets. No page code; nothing here sends.
import { resultOf, bidRange } from './bid_outcomes.js';

const TOO_MANY = 20000;
export const plain = (picks) => picks.map((p) => ({ add: p.add, amount: p.amount, drop: p.drop || '' }));
export const same = (a, b) => JSON.stringify(plain(a)) === JSON.stringify(plain(b));
/**
 * The groups on MFL and the ones changed here, as one list: [{ group, saved, picks, state, moved }].
 *   state  submitted (as MFL has it) · changed (MFL has another version) · draft (MFL has none)     moved: MFL's version changed after the change here was begun
 * drafts: { group: { picks, base } }. One that is now exactly what MFL has is done, and is left out.
 */
export function planOf(saved, drafts) {
  const on = new Map(saved.filter((g) => g.picks.length).map((g) => [g.group, plain(g.picks)])), all = [...new Set([...on.keys(), ...Object.keys(drafts).map(Number)])].sort((a, b) => a - b);
  return all.flatMap((group) => {
    const mfl = on.get(group) ?? null, d = drafts[group] ?? null; if (!d || (mfl && same(mfl, d.picks))) return mfl ? [{ group, saved: mfl, picks: mfl, state: 'submitted', moved: false }] : [];
    return [{ group, saved: mfl, picks: plain(d.picks), state: mfl ? 'changed' : 'draft', moved: !same(mfl ?? [], d.base ?? []) }];
  });
}
/** Drafts still worth keeping once MFL has answered. */
export const openDrafts = (saved, drafts) => Object.fromEntries(planOf(saved, drafts).filter((g) => g.state !== 'submitted').map((g) => [g.group, drafts[g.group]]));
/** The next group there can be: MFL numbers them in order. null when every group is used. */
export const nextGroup = (plan, most) => { const n = Math.max(0, ...plan.map((g) => g.group)) + 1; return n > most ? null : n; };

/** The ends of one kind of result over every way it can come about: { players, room: [least, most] or null, results }. */
function ends(results) {
  const rooms = results.map((r) => r.room), players = results.map((r) => r.players);
  return results.length ? { players: [Math.min(...players), Math.max(...players)], room: rooms.includes(null) ? null : [Math.min(...rooms), Math.max(...rooms)], results } : null;
}
const fits = (wins) => ['add', 'drop'].every((k) => { const seen = wins.map((w) => w[k]).filter(Boolean); return new Set(seen).size === seen.length; });
/**
 * How the groups can end, as rows: nothing won, each group alone, all of them, and every first choice. `players` and `room` are [least, most].
 * room is null when a drop's salary isn't known; a row is left out when it can't happen, and `many` says the "all" row was too long to go through.
 */
export function waysToEnd(groups, at) {
  const live = groups.filter((g) => g.picks.length), win = (g) => g.picks.map((p) => ({ ...p, group: g.group })), rows = [{ kind: 'none', ...ends([resultOf([], at)]) }];
  if (!live.length) return { rows, many: false };
  for (const g of live) rows.push({ kind: 'one', group: g.group, ...ends(win(g).map((w) => resultOf([w], at))) });
  const many = live.reduce((n, g) => n * g.picks.length, 1) > TOO_MANY;
  if (live.length > 1 && !many) { const every = live.reduce((sets, g) => sets.flatMap((s) => win(g).map((w) => [...s, w])), [[]]).filter(fits), e = ends(every.map((w) => resultOf(w, at))); if (e) rows.push({ kind: 'all', count: live.length, ...e }); }
  const first = live.map((g) => win(g)[0]); if (fits(first)) rows.push({ kind: 'first', ...ends([resultOf(first, at)]) });
  return { rows, many };
}
/**
 * The rules a plan meets, worded for the page: [{ id, state, text, by }]. A cap total over every group is a warning and never a stop: MFL decides when the run comes (§A4).
 *   limits { least, step }     roster: ids of this team's active players     most: the active roster limit as rosterLimit() has it     money(n), name(id): words
 */
export function planChecks(groups, { at, limits, roster, most, name, money, window }) {
  const live = groups.filter((g) => g.picks.length), all = live.flatMap((g) => g.picks), out = [], add = (id, state, text, by = 'League rule') => out.push({ id, state, text, by }); if (!all.length) return out;
  add('window', window === 'bbid' ? 'ok' : window === null ? 'unknown' : 'stop', window === 'bbid' ? 'Blind bids are open.' : window === null ? 'Whether blind bids are open right now can’t be read here.' : 'Blind bids aren’t open right now.', 'MFL');
  const gone = [...new Set(all.map((p) => p.drop).filter((d) => d && !roster.has(d)))]; add('drop', gone.length ? 'stop' : 'ok', gone.length ? `${gone.map(name).join(' and ')} isn’t on your active roster anymore. Choose another drop.` : 'Every drop is on your roster.', 'MFL');
  const low = all.filter((p) => !Number.isInteger(p.amount) || p.amount < limits.least || p.amount % limits.step); add('amount', low.length ? 'stop' : 'ok', low.length ? `The bid on ${low.map((p) => name(p.add)).join(' and ')} isn’t an amount MFL takes.` : `Every bid is at least ${money(limits.least)}.`, 'MFL');
  const twice = live.filter((g) => new Set(g.picks.map((p) => p.add)).size !== g.picks.length); add('twice', twice.length ? 'stop' : 'ok', twice.length ? `Group ${twice.map((g) => g.group).join(' and ')} has a player twice.` : 'No player is in a group twice.', 'MFL');
  const alone = all.map((p) => ({ p, room: at.room === null ? null : p.drop ? (at.relief(p.drop) === null ? null : at.room + at.relief(p.drop)) : at.room })), blind = alone.filter((x) => x.room === null), big = alone.filter((x) => x.room !== null && x.p.amount > x.room);
  if (big.length) add('room', 'stop', `The bid on ${big.map((x) => name(x.p.add)).join(' and ')} is more than your cap room.`);
  if (blind.length) add('room', 'unknown', 'Your cap room, or what a drop frees, isn’t known, so the bids can’t be checked against it.');
  if (!big.length && !blind.length) add('room', 'ok', 'Each bid alone fits your cap room.');
  const range = bidRange(live, at);
  if (!range.ok) { if (range.reason === 'many') add('together', 'unknown', 'There are too many ways these groups can end to check them together.'); }
  else if (range.lowest.room < 0) add('together', 'warn', `Together these bids can come to ${money(-range.lowest.room)} more than your cap room. MFL decides at the run: a bid that doesn’t fit isn’t awarded.`, 'MFL');
  else add('together', 'ok', `Together these bids leave at least ${money(range.lowest.room)} of cap room.`);
  if (range.ok) add('roster', range.most.players > most.hold ? 'warn' : 'ok', range.most.players > most.hold ? `Together these bids can take you to ${range.most.players} active players, past ${most.hold}. Add a drop to a bid.` : `Together these bids stay within ${most.hold} active players.`, 'MFL');
  add('locks', 'unknown', 'Game and dropped-player locks are checked when a group is reviewed.', 'MFL');
  return out;
}
