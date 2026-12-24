// The rookie draft board. The same reading as the page's engine (apps/desktop2027/src/live_rooms/draft_engine.js): change both together.
//   order: [[round, pick, team]] as it stood when the draft opened     picks: [[round, pick, team, player, at (seconds), byCommissioner]]
//   trades: [[at (seconds), team A, team B, A gave [...], B gave [...]]], a draft pick in one is written d<year>-<round>-<pick>
// The draft moves on only when MFL shows a selection. There is no countdown, and nothing picks for anyone.
import { ROUND_SIX_POSITIONS } from "./rules.js";
export const slotName = (round, pick) => `${round}.${String(pick).padStart(2, "0")}`;
const slotOf = (ref) => { const m = /^d\d{4}-(\d)-(\d\d)$/.exec(ref); return m ? `${m[1]}.${m[2]}` : null; };
export function readDraft({ order, picks = [], trades = [], opensAt = null }, now = Infinity) {
  const problems = [], until = now / 1000, odd = (what, why) => problems.push({ what, why });
  const slots = order.map(([round, pick, team]) => ({ round, pick, label: slotName(round, pick), original: team, holder: team, playerId: null, at: null, byCommissioner: false }));
  const bySlot = new Map(slots.map((s) => [s.label, s])), taken = new Map();
  const events = [...trades.map((t, i) => ({ at: t[0], n: i, trade: t })), ...picks.map((p, i) => ({ at: p[4], n: trades.length + i, pick: p }))].filter((e) => e.at <= until).sort((a, b) => a.at - b.at || a.n - b.n);
  for (const e of events) {
    if (e.trade) {
      const [, a, b, gaveA, gaveB] = e.trade;
      for (const [from, to, assets] of [[a, b, gaveA], [b, a, gaveB]]) for (const ref of assets) {
        const label = slotOf(ref); if (!label) continue;
        const s = bySlot.get(label);
        if (!s) { odd(ref, "a traded pick that isn’t in the order"); continue; }
        if (s.playerId !== null) odd(ref, "a pick traded after it was used"); else if (s.holder !== from) odd(ref, "a pick traded by a team that didn’t hold it");
        s.holder = to;
      }
      continue;
    }
    const [round, pick, team, playerId, at, byCommissioner] = e.pick, s = bySlot.get(slotName(round, pick)), up = slots.find((x) => x.playerId === null);
    if (!s) { odd(e.pick, "a selection outside the order"); continue; }
    if (s.playerId !== null) { if (s.playerId !== playerId) odd(e.pick, "a second selection for the same pick"); continue; }
    if (s !== up) odd(e.pick, "a selection out of turn");
    if (s.holder !== team) odd(e.pick, "a selection by a team that doesn’t hold the pick");
    if (taken.has(playerId)) odd(e.pick, "a player selected twice");
    Object.assign(s, { playerId, at: at * 1000, byCommissioner: !!byCommissioner, holder: team }); taken.set(playerId, s);
  }
  const open = opensAt === null || now >= opensAt, left = slots.filter((s) => s.playerId === null);
  return { slots, bySlot, taken, problems, current: open && left.length ? left[0] : null, done: left.length === 0 };
}
/**
 * The order the draft opened with, from the order MFL shows now: every trade since the opening is taken back, newest first.
 * If MFL hasn't moved a traded pick yet there is nothing to take back, and the two are compared again before a pick is accepted.
 */
export function openingOrder(now, trades) {
  const holder = new Map(now.map(([round, pick, team]) => [slotName(round, pick), team]));
  for (const [, a, b, gaveA, gaveB] of trades.slice().sort((x, y) => y[0] - x[0])) for (const [from, to, assets] of [[a, b, gaveA], [b, a, gaveB]]) for (const ref of assets) {
    const label = slotOf(ref); if (label && holder.get(label) === to) holder.set(label, from);
  }
  return now.map(([round, pick]) => [round, pick, holder.get(slotName(round, pick))]);
}
/** Why this player can't be taken with this pick: a code, or null. pos: his league position or null. */
export function whyNotEligible(slot, { pos, taken, held, rookie }) {
  if (taken) return "taken";
  if (held) return "on_roster";
  if (rookie !== true) return rookie === false ? "not_a_rookie" : "rookie_unknown";
  if (slot.round === 6 && !pos) return "round_six_unknown";
  if (slot.round === 6 && !ROUND_SIX_POSITIONS.includes(pos)) return "round_six";
  return null;
}
