// MFL's answers → the records the boards are made of. `mfl(type, params)` is given from outside, reads only, and throws when MFL didn't answer.
// Read strictly: an answer without the list it should hold is a failed read, never an empty league. A record that can't be understood is counted and left out,
// and the count goes to the commissioner. Owners type messages into bids: that text is dropped here. The only fact taken from it is whose losing bid raised a price.
import { position } from "./rules.js";
import { inOrder } from "./auction.js";
export class NotRead extends Error {}
const fail = (what) => { throw new NotRead(what); };
const list = (v) => (Array.isArray(v) ? v : v === undefined || v === null || v === "" ? [] : [v]);
const KIND = Object.freeze({ AUCTION_INIT: "N", AUCTION_BID: "B", AUCTION_WON: "W" });
const TEAM = /^00(?:0[1-9]|1[0-2])$/, PLAYER = /^\d{1,10}$/, TIME = /^\d{10}$/, DOLLARS = /^\d{1,7}(?:\.0+)?$/;
// Team names can carry symbols MFL saves differently from day to day, so they are matched on their plain letters.
const letters = (n) => String(n).replace(/[^\x21-\x7e]/g, "").toLowerCase();

/** The auction's records from this moment (ms) on, oldest first. names: Map of plain team name → team. */
export function auctionRecords(answer, { names, from }) {
  if (!answer || typeof answer !== "object" || !("transactions" in answer)) fail("transactions");
  const records = []; let unread = 0;
  // MFL lists the newest first; reading it backward keeps the order inside one second
  for (const t of list(answer.transactions && answer.transactions.transaction).slice().reverse()) {
    const kind = KIND[t && t.type]; if (!kind) continue;
    const at = TIME.test(t.timestamp) ? Number(t.timestamp) : null;
    if (at !== null && at * 1000 < from) continue;
    const [player, amount, ...rest] = String(t.transaction || "").split("|");
    if (at === null || !TEAM.test(t.franchise) || !PLAYER.test(player) || !DOLLARS.test(amount || "") || !(Number(amount) > 0)) { unread++; continue; }
    const pushed = kind === "B" ? /(?:^|\n)([^\n]+) forced bid increase\.?$/.exec(rest.join("|").trim()) : null;
    // a name that isn't a team in the league: somebody pushed the price, and who isn't known
    const by = pushed ? names.get(letters(pushed[1])) || "" : null;
    records.push([at, kind, t.franchise, player, Number(amount), by]);
  }
  return { records: inOrder(records), unread };   // each record once, however often MFL lists it
}
export function teamNames(answer) {
  const rows = list(answer && answer.league && answer.league.franchises && answer.league.franchises.franchise).filter((f) => TEAM.test(f && f.id));
  const names = new Map(rows.map((f) => [letters(f.name), f.id]));
  if (!rows.length || names.size !== rows.length) fail("league");
  return names;
}
function tradeAsset(token, season) {
  let m;
  if (PLAYER.test(token)) return `p${token}`;
  if ((m = /^BB_(\d{1,7})$/.exec(token))) return `m${Number(m[1])}`;
  // MFL counts a current pick's round and slot from zero: DP_0_3 is pick 1.04
  if ((m = /^DP_([0-5])_(\d{1,2})$/.exec(token)) && Number(m[2]) < 12) return `d${season}-${Number(m[1]) + 1}-${String(Number(m[2]) + 1).padStart(2, "0")}`;
  if ((m = /^FP_(\d{4})_(\d{4})_(\d)$/.exec(token))) return `f${m[2]}-${m[3]}-${m[1]}`;
  return null;
}
/** The order and selections MFL shows now, and the trades since the draft opened. */
export function draftRecords(results, trades, { season, from }) {
  const slots = list(results && results.draftResults && results.draftResults.draftUnit).flatMap((u) => list(u && u.draftPick));
  if (slots.length !== 72) fail("draftResults");   // six rounds of twelve: a shorter order would put the wrong pick on the clock
  if (!trades || typeof trades !== "object" || !("transactions" in trades)) fail("transactions");
  const holders = [], picks = [], seen = new Set();
  for (const p of slots) {
    const round = Number(p.round), pick = Number(p.pick), key = `${round}.${pick}`;
    // one unreadable slot would move everyone after it, so the whole answer is refused
    if (!Number.isInteger(round) || !Number.isInteger(pick) || round < 1 || round > 6 || pick < 1 || pick > 12 || !TEAM.test(p.franchise) || seen.has(key)) fail("draft order");
    seen.add(key); holders.push([round, pick, p.franchise]);
    if (!p.player) continue;
    if (!PLAYER.test(p.player) || !TIME.test(p.timestamp)) fail("draft selection");
    picks.push([round, pick, p.franchise, p.player, Number(p.timestamp), /Pick made by Commissioner/i.test(String(p.comments || ""))]);
  }
  holders.sort((a, b) => a[0] - b[0] || a[1] - b[1]); picks.sort((a, b) => a[4] - b[4] || a[0] - b[0] || a[1] - b[1]);
  const until = picks.length === holders.length ? picks[picks.length - 1][4] : Infinity, out = []; let unread = 0;
  for (const t of list(trades.transactions && trades.transactions.transaction).slice().reverse()) {
    if (!t || t.type !== "TRADE") continue;
    const at = TIME.test(t.timestamp) ? Number(t.timestamp) : null;
    if (at !== null && (at * 1000 < from || at > until)) continue;
    const side = (text) => String(text || "").split(",").filter(Boolean).map((x) => tradeAsset(x, season)), a = side(t.franchise1_gave_up), b = side(t.franchise2_gave_up);
    if (at === null || !TEAM.test(t.franchise) || !TEAM.test(t.franchise2) || t.franchise === t.franchise2 || [...a, ...b].includes(null)) { unread++; continue; }
    const row = [at, t.franchise, t.franchise2, a, b]; if (!out.some((x) => JSON.stringify(x) === JSON.stringify(row))) out.push(row);
  }
  out.sort((x, y) => x[0] - y[0]);
  return { holders, picks, trades: out, unread };
}
/** Every team's players: Map of player → {team, status, salary}. */
export function rosterMap(answer) {
  const teams = list(answer && answer.rosters && answer.rosters.franchise), out = new Map();
  if (teams.length !== 12) fail("rosters");
  for (const f of teams) {
    if (!TEAM.test(f.id)) fail("rosters");
    for (const p of list(f.player)) {
      if (!PLAYER.test(p && p.id) || out.has(p.id)) fail("rosters");
      const blank = p.salary === undefined || p.salary === null || String(p.salary).trim() === "", salary = blank ? null : Number(p.salary);
      if (salary !== null && !Number.isFinite(salary)) fail("rosters");
      out.set(p.id, { team: f.id, status: String(p.status || ""), salary });
    }
  }
  return out;
}
/** What MFL adds to each team's salaries: {team: dollars}. A team with none has 0. A league with none at all by an auction is a failed read, not a league that owes nothing. */
export function adjustmentTotals(answer) {
  if (!answer || typeof answer !== "object" || !("salaryAdjustments" in answer)) fail("salaryAdjustments");
  const rows = list(answer.salaryAdjustments && answer.salaryAdjustments.salaryAdjustment); if (!rows.length) fail("salaryAdjustments");
  const out = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [String(i + 1).padStart(4, "0"), 0]));
  for (const a of rows) {
    const id = String(a.franchise_id || ""), amount = Number(a.amount);
    if (!(id in out) || String(a.amount === undefined || a.amount === null ? "" : a.amount).trim() === "" || !Number.isFinite(amount)) fail("salaryAdjustments");
    out[id] += amount;
  }
  return out;
}
/** MFL's directory entries asked for: Map of player → {pos, rookieYear}. One that isn't there stays missing. */
export function directory(answer) {
  if (!answer || typeof answer !== "object" || !("players" in answer)) fail("players");
  return new Map(list(answer.players && answer.players.player).filter((p) => PLAYER.test(p && p.id)).map((p) => [p.id, { pos: position(p.position), rookieYear: /^\d{4}$/.test(String(p.draft_year || "")) ? String(p.draft_year) : null }]));
}
/** The players this team released this league year, from MFL's own log of everyone's → Map of player → when, the last time. By the auction somebody always has released a player, so an empty log is a failed read. */
export function releasedBy(answer, team) {
  if (!answer || typeof answer !== "object" || !("transactions" in answer)) fail("transactions");
  const rows = list(answer.transactions && answer.transactions.transaction).filter((t) => t && t.type === "FREE_AGENT"), out = new Map(); if (!rows.length) fail("transactions");
  for (const t of rows) if (t.franchise === team) for (const p of String(t.transaction || "").split("|")[1]?.split(",") || []) if (PLAYER.test(p)) out.set(p, Math.max(out.get(p) || 0, /^\d+$/.test(String(t.timestamp)) ? Number(t.timestamp) * 1000 : Infinity));
  return out;
}
