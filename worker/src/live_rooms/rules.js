// The rules both auctions and the rookie draft run on. Sources: docs/league_context_v1.md sections A1 to A3, B1, B4 and D2, and the approved Auctions and Rookie
// Draft rulings. The live rooms' pages use the same numbers (the Desktop app's own copy, its live_rooms/rules.js): change both together.
// Nothing here talks to a network or reads a clock. Times are milliseconds unless a name says otherwise.
export const HOUR = 3600000;
export const EVENTS = Object.freeze(["faa", "era", "draft"]);
export const AUCTION_RULES = Object.freeze({
  // a new leader restarts the clock; a pushed-up price does not
  faa: Object.freeze({ clock: 24 * HOUR, increment: 1000, opening: 1000, nominations: 2, rosterMost: 35, rosterMostAfterDeadline: 30, rosterLeast: 27, capLimit: 300000, reserve: 1000 }),
  era: Object.freeze({ clock: 36 * HOUR, increment: 1000, opening: 1000, nominations: 1, window: 12 * HOUR, windows: 6 }),
});
/** The most players a roster can hold at this moment: 35 until the September contract deadline, then 30 (canon B1). Null when that date isn't known: never a guess. */
export function rosterMost(event, now) {
  const { rosterMost: before, rosterMostAfterDeadline: after } = AUCTION_RULES.faa;
  return !event || !Number.isFinite(event.contractDeadline) ? null : now > event.contractDeadline ? after : before;
}
/** MFL settles a player some minutes after his time runs out. Past this long with nothing recorded, no result is expected. */
export const RESULT_WAIT = 3 * HOUR;
/** A legal lineup: the 18 starters. */
export const LINEUP = Object.freeze({ QB: 1, RB: 2, WR: 2, TE: 1, PK: 1, PN: 1, DL: 2, LB: 2, DB: 2, flex: 2, superflex: 1, defense: 1 });
export const POSITIONS = Object.freeze(["QB", "RB", "WR", "TE", "DL", "LB", "DB", "PK", "PN"]);
const ALIAS = Object.freeze({ DE: "DL", DT: "DL", CB: "DB", S: "DB", SS: "DB", FS: "DB", ILB: "LB", OLB: "LB", MLB: "LB", K: "PK", P: "PN" });
/** The league position for MFL's code, or null when it isn't one that can start. Never a guess. */
export function position(raw) {
  const c = String(raw == null ? "" : raw).trim().toUpperCase();
  return POSITIONS.includes(c) ? c : ALIAS[c] || null;
}
/** Round 6 takes defensive players, kickers and punters. */
export const ROUND_SIX_POSITIONS = Object.freeze(["DL", "LB", "DB", "PK", "PN"]);

const ET = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
const wall = (ms) => ET.format(new Date(ms)).replace(", ", "T");
export const etDay = (ms) => wall(ms).slice(0, 10);
export const etHour = (ms) => Number(wall(ms).slice(11, 13));
export function easternTime(day, clock = "00:00") {
  for (const offset of [4, 5]) { const ms = Date.parse(`${day}T${clock}:00Z`) + offset * HOUR; if (wall(ms) === `${day}T${clock}`) return ms; }
  throw new Error("no such Eastern time");
}
export const nextDay = (day) => new Date(Date.parse(`${day}T00:00:00Z`) + 24 * HOUR).toISOString().slice(0, 10);

/**
 * Whether players can be nominated now. event: {id, opensAt, lastNominationDay, windows} → {phase: before | open | final | over, key, from, to, most}
 *  faa: an Eastern calendar day, two each day; no most on the last nomination day.
 *  era: six 12-hour windows from the opening, at most one in each.
 */
export function nominationWindow(event, now) {
  const rules = AUCTION_RULES[event.id], none = { key: null, from: null, to: null, most: 0 };
  if (now < event.opensAt) return { ...none, phase: "before" };
  if (event.id === "era") {
    const n = Math.floor((now - event.opensAt) / rules.window) + 1, from = event.opensAt + (n - 1) * rules.window;
    return n > rules.windows ? { ...none, phase: "over" } : { phase: n === rules.windows ? "final" : "open", key: `w${n}`, from, to: from + rules.window, most: rules.nominations };
  }
  const day = etDay(now), last = event.lastNominationDay;
  if (!last || day > last) return { ...none, phase: "over" };
  return { phase: day === last ? "final" : "open", key: day, from: Math.max(easternTime(day), event.opensAt), to: easternTime(nextDay(day)), most: day === last ? Infinity : rules.nominations };
}
/** The window a nomination made at this moment counts in. */
export const windowKey = (event, at) => (event.id === "era" ? `w${Math.floor((at - event.opensAt) / AUCTION_RULES.era.window) + 1}` : etDay(at));
