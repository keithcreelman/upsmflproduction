// A trade's cap room as a column an owner can add up: the limit, what is taken off it, the room now, what this trade changes, the room after.
// The two rooms are effects()' and capRoom()'s own answers. This file only names the parts between them and checks that they add up.
// A part nobody knows is null and stays null. It is never $0, and a column that doesn't add up says so instead of being shown.
import { capRoom, contractYears } from './cap_room.js';
import { commitments, CATEGORIES } from './cap_adjustments.js';
import { effects, legs } from './trade_core.js';

const known = (v) => Number.isFinite(v), less = (v) => (known(v) ? (v === 0 ? 0 : -v) : null);
/** What a team's taxi squad is paid in one season. None of it counts against the cap. null when a contract can't be read. */
function taxiPay(snapshot, franchiseId, ahead) {
  const c = snapshot.contracts, rows = (c?.rows ?? []).filter((r) => r.franchiseId === franchiseId && r.rosterStatus === 'TAXI_SQUAD');
  if (!c || c.unread?.some((u) => u.franchiseId === franchiseId && u.rosterStatus === 'TAXI_SQUAD')) return null;
  const y = commitments(contractYears(rows).map((p) => ({ ...p, status: 'active' })), snapshot.season, [], ahead + 1)[ahead]; return y.missing ? null : y.salary;
}
/** The charges and credits on MFL, by kind when the separate entries add up to MFL's total, otherwise as that one total. */
function chargeLines(snapshot, franchiseId, total) {
  const listed = snapshot.adjustments?.teams?.find((t) => t.franchiseId === franchiseId), kinds = listed?.items && known(total) && listed.total === total ? CATEGORIES.map((k) => [k, listed.items.filter((i) => i.category === k)]).filter(([, l]) => l.length) : [];
  const split = kinds.map(([kind, l]) => ({ key: `charge:${kind}`, kind, amount: less(l.reduce((n, i) => n + i.amount, 0)) }));
  return split.length && split.reduce((n, l) => n - l.amount, 0) === total ? split : [{ key: 'charges', amount: less(total) }];
}
/**
 * { fid: { seasons: [{ year, lines: [{ key, kind, amount }], taxi, adds }] } } for this season and the next two. Every amount is signed: a minus takes room away.
 *   keys, in order: limit, active, ir, taxi, charges (or charge:<kind>), roomBefore, sent, received, cash, roomAfter
 *   adds: true when the parts come to both rooms, false when they don't, null when a room or a part isn't known
 *   left: charges a later season's room can't hold because nobody here knows them are not a line with $0; their line is marked `out`
 */
export function tradeLedger(snapshot, draft, window = {}) {
  const all = effects(snapshot, draft, window), { money = 0 } = window;
  return Object.fromEntries(draft.teams.map((id) => {
    const e = all[id], moved = legs(draft).reduce((n, l) => n + (l.from === id ? l.salary : 0) - (l.to === id ? l.salary : 0), 0);
    return [id, { seasons: e.years.map((y, k) => {
      const cap = capRoom({ snapshot, franchiseId: id, season: y.year }), limit = k < 2 ? cap.limit : null, charges = k ? [k === 1 && cap.penalties !== null ? { key: 'charges', amount: less(cap.penalties) } : { key: 'charges', amount: null, out: true }] : chargeLines(snapshot, id, cap.adjustments);
      const cash = k !== money ? 0 : known(moved) ? less(moved) : null, start = [{ key: 'limit', amount: limit }, { key: 'active', amount: less(cap.active) }, { key: 'ir', amount: less(cap.ir) }, { key: 'taxi', amount: 0 }, ...charges], move = [{ key: 'sent', amount: y.sent }, { key: 'received', amount: less(y.received) }, { key: 'cash', amount: cash }];
      const sum = (list) => { const part = list.filter((l) => !l.out).map((l) => l.amount); return part.every(known) ? part.reduce((a, b) => a + b, 0) : null; }, before = sum(start), after = sum([{ amount: y.roomBefore }, ...move]), same = (mine, theirs) => (mine === null || theirs === null ? null : Math.abs(mine - theirs) < 0.5), both = [same(before, y.roomBefore), same(after, y.roomAfter)];
      return { year: y.year, taxi: taxiPay(snapshot, id, k), adds: both.includes(false) ? false : both.includes(null) ? null : true, lines: [...start, { key: 'roomBefore', amount: y.roomBefore }, ...move, { key: 'roomAfter', amount: y.roomAfter }] };
    }) }];
  }));
}
/** Everyone a team dropped since this season's auction, newest first: [{ id, at }]. The contract each had when dropped isn't in this data, so nobody here can say
 *  what next season is charged for any of them. null when the moves or the auction's day aren't here. */
export function openDrops(snapshot, franchiseId) {
  const opened = snapshot.calendar?.rows?.find((r) => r.season === snapshot.season && r.key === 'freeAgentAuction')?.start, moves = snapshot.transactions?.rows; if (!opened || !moves) return null;
  const gone = moves.filter((m) => m.franchiseId === franchiseId && m.at >= Date.parse(opened) / 1000 && (m.kind === 'freeAgent' || m.kind === 'blindBid')).flatMap((m) => m.removed.map((ref) => ({ id: ref.slice(1), at: m.at }))).sort((a, b) => b.at - a.at);
  return gone.filter((x, i) => gone.findIndex((y) => y.id === x.id) === i);
}
