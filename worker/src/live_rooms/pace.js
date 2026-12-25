// When a page should ask again. Every answer carries it, so a page that is open all day asks only when there can be something new to see. It is advice: a page that
// asks more often, or hardly ever, gets the same answers, and MFL is read no more often.
//
// MFL is read at most once every 20 seconds in the day and every 5 minutes before 8 a.m. Asking between two reads shows nothing new, so a page is sent back just after one:
//   usually     just after the second read from now: 40 to 45 seconds after the read it is looking at
//   sooner      just after the next one: 20 to 25 seconds after it. For the teams with something close. Not for a team with a request open: its receipt and
//               own view say how that went, and a board asked for out of step would show everyone that somebody had pressed
//   both        the next read, when nothing is being missed by it: at night, when the event is at rest, and when MFL's last answer didn't come or doesn't fit
// The page whose question set off a read is sent back first, at the moment the next is due, so it sets that one off too. The others come a few seconds later, when it is done.
import { easternTime, etDay, etHour } from "./rules.js";
import { readAuction } from "./auction.js";
import { readDraft } from "./draft.js";
import { READ_EVERY } from "./board.js";
import { NOT_MADE, stepNow } from "./requests.js";

const MIN = 60000;
export const PACE = Object.freeze({ after: 3000, spread: 2000, reading: 5000, least: 2000, before: 10 * MIN, past: 30 * MIN, nextPicks: 3, request: 10000, oldRequest: MIN, requestOld: 5 * MIN });

/** Who has something close, from the stored board: [{from, to, player or null, teams}]. Only what the public board already shows. */
export function closeOnes(id, body, now) {
  if (id === "draft") {
    const next = readDraft({ ...body, opensAt: body.event.opensAt }, now).slots.filter((s) => s.playerId === null).slice(0, PACE.nextPicks);
    return next.length ? [{ from: body.event.opensAt - PACE.before, to: Number.MAX_SAFE_INTEGER, player: null, teams: [...new Set(next.map((s) => s.holder))] }] : [];
  }
  return [...readAuction(body.records, { event: body.event, now }).byPlayer.values()].filter((p) => p.wonAt === null && now < p.closesAt + PACE.past)
    .map((p) => ({ from: p.closesAt - PACE.before, to: p.closesAt + PACE.past, player: p.playerId, teams: [...new Set([p.nominatedBy, ...p.steps.map((s) => s.team)].filter(Boolean))] }));
}

/** When the reader may read MFL next. The night's long wait ends at 8 a.m. */
export function nextRead({ claimedAt, behind }, now) {
  if (behind || etHour(now) >= 8) return claimedAt + READ_EVERY.day;
  return Math.min(claimedAt + READ_EVERY.night, Math.max(claimedAt + READ_EVERY.day, easternTime(etDay(now), "08:00")));
}
/** Another page's question is being answered by MFL at this moment. */
export const readingNow = ({ claimedAt, mflReadAt }, now) => claimedAt <= now && now < claimedAt + PACE.reading && !(mflReadAt >= claimedAt);

/**
 * head: {claimedAt, mflReadAt, behind, close} · led: this question set off the read · random: 0 to 1
 * → {in, sooner: milliseconds from now, soonerFor: {teams, players}}
 */
export function readAgain(head, now, { led = false, random = 0.5 } = {}) {
  const later = led ? 0 : PACE.after + random * PACE.spread, from = (t) => Math.min(READ_EVERY.night + PACE.after + PACE.spread, Math.max(PACE.least, Math.ceil(t - now)));
  let wait, sooner;
  if (!led && readingNow(head, now)) wait = sooner = from(head.claimedAt + PACE.reading + random * 1000);
  else {
    const due = nextRead(head, now), unread = !(head.mflReadAt >= head.claimedAt), resting = head.claimedAt > now;
    // due, and nobody could take it on: the database isn't saving. Asking faster wouldn't help.
    sooner = now < due + PACE.reading ? from(due + later) : READ_EVERY.day;
    wait = head.behind || unread || resting || etHour(now) < 8 ? sooner : Math.max(sooner, from(head.claimedAt + 2 * READ_EVERY.day + later));
  }
  const close = (head.close || []).filter((c) => c.from <= now + wait && now < c.to);
  return { in: wait, sooner, soonerFor: { teams: [...new Set(close.flatMap((c) => c.teams))].sort(), players: close.map((c) => c.player).filter(Boolean) } };
}
/**
 * For the open requests an owner can see: which to look at next, when, and whether a check could settle it then. Null when none is open. rows: as they are saved.
 * → {in, id, check}. id is null for one somebody else made for this team: read the own view again. check true: POST its check, which reads MFL and never sends;
 * false: read its receipt. Only a check can say "not made", from two minutes on, so before that the receipt is enough: any read of MFL's list settles the rest.
 */
export function receiptAgain(rows, now, who) {
  const next = rows.map((r) => {
    const { step } = stepNow(r, now); if (!["checking", "sending", "not_confirmed"].includes(step)) return null;
    const own = r.by_team === who, wait = now - (r.sent_at || r.made_at) < PACE.requestOld ? PACE.request : PACE.oldRequest;
    if (!own || step !== "not_confirmed") return { in: wait, id: own ? r.id : null, check: false };
    if (r.code === "refused_unread") return { in: wait, id: r.id, check: true };
    const counts = Math.max(r.sent_at + NOT_MADE.after, r.clear_at == null ? 0 : r.clear_at + NOT_MADE.apart) - now;   // from when a check counts
    return { in: Math.max(PACE.least, counts > 0 ? Math.min(counts, wait) : wait), id: r.id, check: counts <= wait };
  }).filter(Boolean);
  return next.length ? next.reduce((a, b) => (b.in < a.in ? b : a)) : null;
}
