// The auction board, from MFL's own records. The same reading as the page's engine (apps/desktop2027/src/live_rooms/auction_engine.js): change both together.
//   record: [at (seconds), 'N' nominated | 'B' price or leader changed | 'W' won, team, player, amount, pushedBy]
//   pushedBy: the team whose losing bid raised the leader's price; null when nobody did; '' when somebody did and the answer doesn't say who
// A record names the LEADER after it. Only a new leader restarts the clock. A record that doesn't fit goes in `problems`; it is never repaired by a guess.
import { AUCTION_RULES, RESULT_WAIT } from "./rules.js";
export const recordKey = (r) => r.slice(0, 5).join("|");
/** Oldest first, each record once. Records in the same second keep the order they came in. */
export function inOrder(records) {
  const seen = new Set(), out = [];
  records.forEach((r, i) => { const k = recordKey(r); if (!seen.has(k)) { seen.add(k); out.push([r, i]); } });
  return out.sort((a, b) => a[0][0] - b[0][0] || a[1] - b[1]).map(([r]) => r);
}
/** Whether anyone can still be bid on, or won, at this moment, going by these records. */
export function stillOpen(records, event, now) {
  const { clock } = AUCTION_RULES[event.id], ends = new Map();
  for (const r of records) if (r[1] === "W") ends.delete(r[3]); else ends.set(r[3], r[0] * 1000 + clock + RESULT_WAIT);
  return [...ends.values()].some((t) => t >= now);
}
/**
 * The records that belong to this event. It ends on its calendar date, or when its last player is won if that is later: a bid that restarts the clock can carry an
 * auction past the date, and a record left out would make a bid MFL has look like one it never got. What comes after that (a test bid, say) isn't this event's.
 */
export function ofThisEvent(records, event) {
  const { clock } = AUCTION_RULES[event.id], ends = new Map(), out = [];
  for (const r of records) {
    const at = r[0] * 1000;
    if (at > event.until && !(r[1] === "W" && ends.has(r[3])) && ![...ends.values()].some((t) => t >= at)) break;
    out.push(r); if (r[1] === "W") ends.delete(r[3]); else ends.set(r[3], at + clock + RESULT_WAIT);
  }
  return out;
}
export function readAuction(records, { event, now = Infinity }) {
  const { clock } = AUCTION_RULES[event.id], byPlayer = new Map(), problems = [], until = now / 1000;
  const odd = (record, why) => problems.push({ record, why });
  const start = (id, r, at) => ({ playerId: id, nominatedBy: r[1] === "N" ? r[2] : null, nominatedAt: r[1] === "N" ? at : null, price: null, leader: null, leadSince: null, steps: [], wonBy: null, amount: null, wonAt: null, earlier: [] });
  for (const r of inOrder(records)) {
    if (r[0] > until) break;
    const [seconds, kind, team, id, amount, pushedBy = null] = r, at = seconds * 1000;
    let p = byPlayer.get(id);
    if (kind === "W") {
      if (!p || p.wonAt !== null) { odd(r, p ? "won twice" : "won without a nomination"); if (p) continue; p = start(id, r, at); byPlayer.set(id, p); }
      else if (p.leader !== team || p.price !== amount) odd(r, "the winner or amount differs from the last price");
      Object.assign(p, { wonBy: team, amount, wonAt: at });
      continue;
    }
    if (kind === "N") {
      // nominated again without ever being won: MFL dropped the first nomination. It is kept as history.
      const earlier = p && p.wonAt === null ? [...p.earlier, { nominatedBy: p.nominatedBy, nominatedAt: p.nominatedAt, price: p.price, leader: p.leader, endedBy: at }] : [];
      if (p && p.wonAt !== null) odd(r, "nominated after he was won");
      p = { ...start(id, r, at), earlier }; byPlayer.set(id, p);
    } else if (!p || p.wonAt !== null) {
      odd(r, p ? "a bid after he was won" : "a bid without a nomination"); if (p) continue;
      p = start(id, r, at); byPlayer.set(id, p);
    } else if (amount <= p.price) { odd(r, "a price that didn’t go up"); continue; }
    const changed = p.leader !== team;
    if (!changed && pushedBy === null && kind === "B") odd(r, "the leader’s price moved with no challenger named");
    if (changed) p.leadSince = at;
    p.leader = team; p.price = amount;
    p.steps.push({ at, kind: kind === "N" ? "nominated" : changed ? "lead" : "raised", team, price: amount, pushedBy });
  }
  for (const p of byPlayer.values()) {
    p.closesAt = p.leadSince === null ? null : p.leadSince + clock;
    p.state = p.wonAt !== null ? "won" : now < p.closesAt ? "open" : now < p.closesAt + RESULT_WAIT ? "closing" : "no_result";
  }
  const all = [...byPlayer.values()], soonest = (a, b) => a.closesAt - b.closesAt || a.playerId.localeCompare(b.playerId);
  return { open: all.filter((p) => p.state === "open" || p.state === "closing").sort(soonest), settled: all.filter((p) => p.state === "won").sort((a, b) => b.wonAt - a.wonAt),
    noResult: all.filter((p) => p.state === "no_result").sort(soonest), byPlayer, problems };
}
/** Nominations by one team in one window, from the records themselves, so one made on MFL counts too, and so does one MFL dropped later. */
export const nominationsIn = (records, team, within) => inOrder(records).filter((r) => r[1] === "N" && r[2] === team && within(r[0] * 1000));
/** The records as anyone may see them: that a losing bid raised a price, never whose it was. */
export const publicRecords = (records) => records.map((r) => (r[5] ? [...r.slice(0, 5), ""] : r));
/** The records where this team's own losing bid raised the price. Only that team is told. */
export const pushedBy = (records, team) => records.filter((r) => r[5] === team).map(recordKey);
