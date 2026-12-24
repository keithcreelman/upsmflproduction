// What happens to a bid, a nomination or a pick from the moment it arrives.
//
//   checking ─► refused | sending          sending ─► confirmed | refused | not_confirmed          not_confirmed ─► confirmed | not_made | not_confirmed
//
//   • Saved first, then sent, once. Nothing here ever sends again: not after an error, a timeout, a restart or a check.
//   • "confirmed" only when MFL's own list (or, for a raise, the owner's own MFL page) shows it. What MFL answers to the send is never proof.
//   • Every rule is checked against MFL as it is now. Anything that couldn't be read is a refusal, and nothing is sent.
//   • One at a time. While a request isn't settled it holds a lock: in an auction the whole team, whatever the player, and in the draft the pick. It is held from before
//     the first check until the final answer, however long that takes, so two bids can't both be checked against the same dollars. The lock is a unique key: two at the
//     same moment can't both have it. Nobody waits in a line: the second is told the first isn't settled. A check that fails, or runs out of time, lets go at once.
//   • Claimed just before it is sent. Once an owner may have been told that a request stopped, no server can send it, however late it wakes up.
//   • How old something is counts from when MFL was asked, never from when it answered.
//   • An amount lives in memory until the answer is back. It is never saved, logged or put in a receipt.
import { AUCTION_RULES, nominationWindow, rosterMost, windowKey } from "./rules.js";
import { readAuction, nominationsIn, recordKey } from "./auction.js";
import { readDraft, whyNotEligible } from "./draft.js";
import { mostFor } from "./money.js";
import { NotRead, rosterMap, directory, releasedBy } from "./read_mfl.js";
import { reader, readNow, readTeams, teamStanding, ownPageOf } from "./board.js";

export const KINDS = Object.freeze({ faa: ["bid", "nominate"], era: ["bid", "nominate"], draft: ["pick"] });
export const STEP_WORDS = Object.freeze({ checking: "Checking", sending: "Sending", confirmed: "Confirmed", refused: "Not changed", not_confirmed: "Not confirmed", not_made: "Not changed" });
/** Past this long, a request that says it is checking or sending belongs to a server that stopped. */
export const STOPPED_MS = 60000;
/** Nothing leaves later than this after it was saved: well before anyone could be told it stopped. */
const SEND_BY = 50000;
/** When MFL's list may be taken as proof that something never arrived: this long after sending, and this many whole reads this far apart. */
export const NOT_MADE = Object.freeze({ after: 120000, reads: 2, apart: 20000 });

export const WHY = Object.freeze({
  not_checked: "The league’s rules couldn’t be checked. Nothing was sent.",
  stopped_before: "This stopped before it was sent. Nothing was changed.",
  switched_off: "Bids and picks are paused. Nothing was sent.",
  not_connected: "Bids and picks can’t be sent from here yet. Use MFL.",
  not_scheduled: "This event’s date isn’t set. Nothing was sent.",
  before: "It hasn’t opened yet.",
  no_last_day: "The last nomination day isn’t on the calendar, so nominations can’t be checked. Nothing was sent.",
  over: "Nominations are closed. Players already nominated stay open until their time runs out.",
  not_open: "His auction isn’t open.",
  time_out: "His time has run out.",
  thousands: "Use whole thousands.",
  too_low: "It has to be at least one step over the price now.",
  raise_too_low: "You already lead. A new maximum has to be higher than yours now.",
  too_high: "That’s more than you can bid on him.",
  roster_full: "Your roster is full. Release someone first.",
  spots_needed: "Every spot you have left is needed for a legal lineup.",
  roster_limit_unknown: "The contract deadline isn’t on the calendar, so your roster limit can’t be confirmed. Nothing was sent.",
  money_unknown: "Your room can’t be confirmed right now. Nothing was sent.",
  position_unknown: "His position isn’t listed. Nothing was sent.",
  own_cut: "You released him this offseason while he was under contract, so you can’t nominate him or bid on him.",
  own_cut_unknown: "You released him this offseason and his contract then isn’t on record. Ask the commissioner first.",
  blocked: "He was released after retiring during this auction, so nobody can bid on him.",
  used_faa: "You’ve made your two nominations today. You get two more at midnight ET.",
  used_era: "You’ve used this window’s nomination. The next window opens every 12 hours.",
  won: "He’s been won.",
  nominated: "He’s already nominated.",
  on_roster: "He’s already on a UPS roster.",
  not_in_pool: "He isn’t in this auction’s saved pool.",
  draft_over: "Every pick has been made.",
  not_this_pick: "That isn’t the pick on the clock.",
  not_your_pick: "That pick isn’t yours.",
  pick_unclear: "MFL’s order and the draft-day trades don’t agree on who has this pick. Nothing was sent.",
  taken: "He’s already been selected.",
  not_a_rookie: "MFL doesn’t list him as a rookie this year.",
  rookie_unknown: "MFL doesn’t say whether he’s a rookie. Nothing was sent.",
  round_six: "Round 6 is for IDP, K and P only.",
  round_six_unknown: "His position isn’t listed, so Round 6 can’t accept him.",
  mfl_refused: "MFL didn’t accept it.",
  refused_unread: "MFL said no, but its list couldn’t be read. Check again.",
  pick_used: "That pick was already made.",
  busy: "Your last one for this wasn’t settled yet. Nothing was sent.",
  unclear: "MFL hasn’t confirmed this. Check before you try again.",
  raise_unclear: "MFL’s public list doesn’t show a new maximum. Check again with the amount you sent, or look at your MFL auction page.",
  not_made: "MFL doesn’t have it. Nothing was changed.",
  raise_moot: "You don’t lead him now, or his auction has ended, so that maximum no longer matters.",
  raise_replaced: "Your maximum on MFL is higher than that now.",
});
const no = (code, more = {}) => ({ ok: false, code, ...more });

// ── the store ───────────────────────────────────────────────────────────────────────────────────────────────────────
const COLS = "by_team, id, event, kind, team, target, player_id, step, code, raised, before_key, hold, made_at, sent_at, done_at, clear_reads, clear_at";
const PK = "league_id=? AND season=? AND by_team=? AND id=?";
export const SQL = Object.freeze({
  get: `SELECT ${COLS} FROM room_requests WHERE ${PK}`,
  // two of the same id, or two for the same thing: the primary key and the hold index let in one
  add: "INSERT INTO room_requests (league_id, season, by_team, id, event, kind, team, target, player_id, step, hold, made_at) VALUES (?,?,?,?,?,?,?,?,?,'checking',?,?) ON CONFLICT DO NOTHING",
  open: `SELECT ${COLS} FROM room_requests WHERE league_id=? AND season=? AND event=? AND hold>=? AND hold<?`,
  // sending starts only from checking, and only while the commissioner's switch is on at that moment
  sending: `UPDATE room_requests SET step='sending', sent_at=?, raised=?, before_key=? WHERE ${PK} AND step='checking' AND EXISTS (SELECT 1 FROM room_switch WHERE league_id=? AND actions=1)`,
  refuse: `UPDATE room_requests SET step='refused', code=?, hold=NULL, done_at=? WHERE ${PK} AND step='checking'`,
  finish: `UPDATE room_requests SET step=?, code=?, hold=?, done_at=? WHERE ${PK} AND step IN ('sending','not_confirmed')`,
  clear: `UPDATE room_requests SET clear_reads=clear_reads+1, clear_at=? WHERE ${PK} AND step='not_confirmed'`,
  late: `UPDATE room_requests SET step='confirmed', code='late', hold=NULL, done_at=? WHERE ${PK} AND step='not_made' AND hold IS NOT NULL`,
  forget: "UPDATE room_requests SET hold=NULL WHERE league_id=? AND season=? AND event=? AND hold>=? AND hold<? AND kind=? AND target=? AND player_id=? AND EXISTS (SELECT 1 FROM room_requests AS newer WHERE newer.league_id=? AND newer.season=? AND newer.by_team=? AND newer.id=? AND newer.step='confirmed')",
});
// A hold that starts with '!' locks. One that starts with '~' locks nothing: the request was found not made, and is still watched in case MFL shows it late.
const END = "\uffff", lockFor = (r) => (r.kind === "pick" ? `!pick|${r.target}` : `!team|${r.team}`);
const lateHold = (r) => `~${r.team}|${r.by_team}|${r.id}`;
const key = (who, id) => [who.league, who.season, who.fid, id];
const rowKey = (who, r) => [who.league, who.season, r.by_team, r.id];
const db = (d) => d.env.UPS_MFL_DB;
export const openRequests = async (d, league, season, event) => (await db(d).prepare(SQL.open).bind(league, season, event, "!", `!${END}`).all()).results;

/** What a row says now. One left mid-way by a server that stopped is settled by what is known: before "sending" nothing left; after it, nobody can say. */
export function stepNow(r, now) {
  if (r.step === "checking" && now - r.made_at > STOPPED_MS) return { step: "refused", code: "stopped_before" };
  if (r.step === "sending" && now - r.sent_at > STOPPED_MS) return { step: "not_confirmed", code: r.raised ? "raise_unclear" : "unclear" };
  return { step: r.step, code: r.code };
}
export function receipt(r, now, more = {}) {
  const { step, code } = stepNow(r, now);
  return { id: r.id, event: r.event, kind: r.kind, team: r.team, target: r.target, player: r.player_id, step, word: STEP_WORDS[step], why: code === "late" ? null : WHY[code] || null, code: code || null,
    done: ["confirmed", "refused", "not_made"].includes(step), madeAt: r.made_at, sentAt: r.sent_at, doneAt: r.done_at, byCommissioner: r.by_team !== r.team, ...more };
}

// ── the rules, on a fresh read ──────────────────────────────────────────────────────────────────────────────────────
/** MFL's list as it is now. A list that lacks something the board already has is not a list to act on. */
async function freshList(d, who, id) {
  const r = await readNow(d, who.league, who.season, id);
  if (!r.event) return null;
  if (!r.list || r.state === "behind") throw new NotRead("behind");
  return { event: r.event, list: r.list };
}
/** This team's own maximums from its own MFL page: Map of player → dollars. The page and the public list must agree on whom it leads, or neither is used. */
const SETTLED_LEAD = 600000;
async function ownMaximums(d, who, board, now) {
  const page = await ownPageOf(d, who);
  const leads = new Map(board.open.filter((p) => p.leader === who.fid).map((p) => [p.playerId, p])), out = new Map();
  for (const p of leads.values()) {
    const max = page.maximums.get(p.playerId);
    if (max >= p.price) out.set(p.playerId, max);
    else if (p.state === "closing" && max === undefined) out.set(p.playerId, p.price);   // his time is up, so the price is what he costs
    // MFL can drop a nomination, and its list never says so. A lead the list has shown for ten minutes and MFL's own page doesn't have isn't a lead.
    else if (max !== undefined || now - p.leadSince < SETTLED_LEAD) throw new NotRead("own page");
  }
  for (const id of page.maximums.keys()) if (!leads.has(id)) throw new NotRead("own page");
  return out;
}
/** MFL's rosters have to hold this team, and everyone it has just won: MFL can record a win before its rosters show it, and his price would be counted nowhere. */
const WON_LATELY = 1800000;
function wholeRoster(who, board, rosters, log, now) {
  if (![...rosters.values()].some((p) => p.team === who.fid)) throw new NotRead("rosters");
  for (const p of board.settled) if (p.wonBy === who.fid && now - p.wonAt < WON_LATELY && !rosters.has(p.playerId) && !log.has(p.playerId)) throw new NotRead("rosters");
}
/** Whether this team released him while he was under contract. log: everyone it released this league year, from MFL. */
async function ownCut(d, who, player, log) {
  const rows = await db(d).prepare("SELECT franchise_id, pre_drop_contract_status AS status, pre_drop_contract_year AS years FROM ups_drop_events WHERE season=? AND league_id=? AND player_id=?").bind(who.season, who.league, player).all();
  const mine = rows.results.filter((r) => String(r.franchise_id).replace(/\D/g, "").padStart(4, "0") === who.fid);
  if (!mine.length) return log.has(player) ? "own_cut_unknown" : null;
  for (const r of mine) {
    if (/tag/i.test(String(r.status || ""))) continue;   // a tagged player a team released can be bid on by it
    const years = r.years === null || r.years === undefined || String(r.years).trim() === "" ? null : Number(r.years);
    if (years === null || !Number.isFinite(years)) return "own_cut_unknown";
    if (years > 0) return "own_cut";
  }
  return null;
}
async function auctionRules(d, who, r, amount) {
  const fresh = await freshList(d, who, r.event); if (!fresh) return no("not_scheduled");
  const { event, list } = fresh, now = d.nowMs(), rules = AUCTION_RULES[r.event], board = readAuction(list.records, { event, now }), p = board.byPlayer.get(r.player_id), faa = r.event === "faa";
  const raised = r.kind === "bid" && !!p && p.leader === who.fid && p.wonAt === null, last = list.records.filter((x) => x[3] === r.player_id).at(-1), before = last ? recordKey(last) : "";
  if (now < event.opensAt) return no("before");
  if (r.kind === "bid") {
    if (!p || p.wonAt !== null || p.state === "no_result") return no("not_open");
    if (p.state !== "open") return no("time_out");
  } else {
    if (faa && !event.lastNominationDay) return no("no_last_day");
    const w = nominationWindow(event, now); if (w.phase === "over") return no("over");
    if (p && p.wonAt !== null) return no("won");
    if (p && p.state !== "no_result") return no("nominated");
    if (nominationsIn(list.records, who.fid, (at) => windowKey(event, at) === w.key).length >= w.most) return no(faa ? "used_faa" : "used_era");
  }
  if (!Number.isInteger(amount) || amount % 1000 !== 0 || amount < rules.opening) return no("thousands");
  if (r.kind === "bid" && !raised && amount < p.price + rules.increment) return no("too_low", { least: p.price + rules.increment });
  let log = null;
  if (faa) {
    const sw = await switchRow(d, who.league); if (sw.blocked.includes(r.player_id)) return no("blocked");
    log = releasedBy(await reader(d, who.season)("transactions", { TRANS_TYPE: "FREE_AGENT" }), who.fid);
    const cut = await ownCut(d, who, r.player_id, log); if (cut) return no(cut);
  } else {   // the saved pool decides who is in the Expired Rookie Auction, for a bid as much as for a nomination
    if (!(await db(d).prepare("SELECT 1 AS ok FROM ups_era_pool WHERE season=? AND league_id=? AND player_id=?").bind(who.season, who.league, r.player_id).first())) return no("not_in_pool");
  }
  const maximums = faa || raised ? await ownMaximums(d, who, board, now) : null, current = raised ? maximums.get(r.player_id) : 0;
  if (raised && !(current > 0)) return no("not_open");
  if (raised && amount < current + rules.increment) return no("raise_too_low", { least: current + rules.increment });
  if (faa) {
    const read = await readTeams(d, who.season, { open: [{ playerId: r.player_id }, ...board.open.filter((x) => maximums.has(x.playerId))] });
    wholeRoster(who, board, read.rosters, log, now);
    if (r.kind === "nominate" && read.rosters.has(r.player_id)) return no("on_roster");
    const most = mostFor(teamStanding(read, { open: board.open.filter((x) => maximums.has(x.playerId)) }, who.fid, (x) => maximums.get(x.playerId)), { pos: read.pos[r.player_id] || null, current, leads: raised, rosterLimit: rosterMost(event, now) });
    if (!most.known || most.code) return no(most.code);
    if (amount > most.most) return no("too_high", { most: most.most });
  }
  return { ok: true, raised, before };
}
async function pickRules(d, who, r) {
  const mfl = reader(d, who.season);
  const [fresh, rosters, dir] = await Promise.all([freshList(d, who, "draft"), mfl("rosters").then(rosterMap), mfl("players", { PLAYERS: r.player_id, DETAILS: "1" }).then(directory)]);
  if (!fresh) return no("not_scheduled");
  const { event, list } = fresh, now = d.nowMs(), draft = readDraft({ ...list, opensAt: event.opensAt }, now), slot = draft.current;
  if (now < event.opensAt) return no("before");
  if (!slot) return no("draft_over");
  if (slot.label !== r.target) return no(draft.bySlot.get(r.target) && draft.bySlot.get(r.target).playerId ? "pick_used" : "not_this_pick");
  const shown = list.holders.find(([round, pick]) => round === slot.round && pick === slot.pick);
  if (shown[2] !== slot.holder) return no("pick_unclear");
  if (r.team !== slot.holder) return no("not_your_pick");
  const player = dir.get(r.player_id), code = whyNotEligible(slot, { pos: player ? player.pos : null, taken: draft.taken.has(r.player_id), held: rosters.has(r.player_id), rookie: !player || !player.rookieYear ? null : player.rookieYear === who.season });
  return code ? no(code) : { ok: true, raised: false, before: "" };
}

// ── the commissioner's switch ───────────────────────────────────────────────────────────────────────────────────────
/** No row means off. A row that can't be read throws, and whoever asked refuses. */
export async function switchRow(d, league) {
  const row = await db(d).prepare("SELECT actions, blocked, changed_at, changed_by FROM room_switch WHERE league_id=?").bind(league).first();
  const blocked = row ? JSON.parse(row.blocked) : [];
  if (!Array.isArray(blocked)) throw new Error("switch");
  return { on: !!row && Number(row.actions) === 1, blocked, changedAt: row ? row.changed_at : null, changedBy: row ? row.changed_by : null };
}

// ── what MFL's list says about a request ────────────────────────────────────────────────────────────────────────────
/** The records on this player that weren't there when it was sent. If the last one known then is gone (the commissioner took it back), everything from its time on. */
function after(records, before) {
  if (!before) return records;
  const i = records.findIndex((x) => recordKey(x) === before);
  return i >= 0 ? records.slice(i + 1) : records.filter((x) => x[0] >= Number(before.split("|")[0]));
}
/** 'made' | 'other' (it can't have happened) | 'moot' (a raise on a player this team no longer leads, or whose auction ended) | 'absent' */
export function seenIn(r, list) {
  if (r.kind === "pick") {
    const p = list.picks.find(([round, pick]) => `${round}.${String(pick).padStart(2, "0")}` === r.target);
    return !p ? "absent" : p[3] === r.player_id ? "made" : "other";
  }
  if (r.raised) {   // a public price that moved is somebody else's bid, and proves nothing about a new maximum
    const last = list.records.filter((x) => x[3] === r.player_id).at(-1);
    return last && (last[1] === "W" || last[2] !== r.team) ? "moot" : "absent";
  }
  const since = after(list.records.filter((x) => x[3] === r.player_id), r.before_key);
  if (r.kind === "nominate") return since.some((x) => x[1] === "N" && x[2] === r.team) ? "made" : "absent";
  return since.some((x) => x[1] === "B" && (x[2] === r.team || x[5] === r.team)) ? "made" : "absent";
}
/**
 * MFL's list says who and whom, not which press. When one is confirmed, older ones for the same thing that were found not made stop being watched for, or the next read
 * would confirm them too. In the same transaction, so a store that fails can't do one without the other. While the newer one isn't confirmed the older ones stay
 * watched: if MFL turns the newer one down, the older one can still turn up.
 */
async function credit(d, who, r, step, write) {
  if (step !== "confirmed") return write.run();
  return (await db(d).batch([write, db(d).prepare(SQL.forget).bind(who.league, who.season, r.event, `~${r.team}|`, `~${r.team}|${END}`, r.kind, r.target, r.player_id, ...rowKey(who, r))]))[0];
}
async function finish(d, who, r, step, code) {
  const done = step === "confirmed" || step === "refused" || step === "not_made", now = d.nowMs(), hold = step === "not_confirmed" ? r.hold : step === "not_made" ? lateHold(r) : null;
  const w = await credit(d, who, r, step, db(d).prepare(SQL.finish).bind(step, code, hold, done ? now : null, ...rowKey(who, r)));
  return w.meta.changes ? { ...r, step, code, hold, done_at: done ? now : null } : db(d).prepare(SQL.get).bind(...rowKey(who, r)).first();
}
/**
 * Every time MFL's list is read, whoever read it: anything still open that the list shows is confirmed, and a request that was found not made and has turned up
 * after all is put right. So the record and MFL's list can't drift apart. A failure here changes nothing and is tried again on the next read.
 */
export async function settleFrom(d, league, season, event, list) {
  const who = { league, season };
  try {
    const rows = (await db(d).prepare(SQL.open).bind(league, season, event.id, "!", `~${END}`).all()).results;
    for (const r of rows.sort((a, b) => Number(b.sent_at) - Number(a.sent_at))) {   // the newest first: once it has the credit, credit() has let the older ones go and "late" no longer finds them
      const seen = r.step === "checking" ? null : seenIn(r, list);
      if (seen === "moot" && r.step === "not_confirmed") await finish(d, who, r, "not_made", "raise_moot");
      if (seen !== "made") continue;
      if (r.step === "not_made") await credit(d, who, r, "confirmed", db(d).prepare(SQL.late).bind(d.nowMs(), ...rowKey(who, r))); else await finish(d, who, r, "confirmed", null);
    }
  } catch { console.warn(`[rooms] ${event.id}: open requests not settled this time`); }
}

/** After the send. amount is still in memory here, so a raise can be compared with the owner's own page. */
async function readBack(d, who, r, amount, answered) {
  let list = null, own = null;
  try { list = (await freshList(d, who, r.event)).list; } catch { list = null; }
  if (list) {
    const seen = seenIn(r, list);
    if (seen === "made") return finish(d, who, r, "confirmed", null);
    if (seen === "other") return finish(d, who, r, "refused", "pick_used");
  }
  if (r.raised && amount !== null) {
    try { own = await ownPageOf(d, who); } catch { own = null; }
    if (own && own.maximums.get(r.player_id) === amount) return finish(d, who, r, "confirmed", null);
  }
  // MFL's own "no" counts only while its list doesn't show it. If the list can't be read the "no" is kept, and the first check that reads the list settles it
  if (answered && answered.refused === true) return list ? finish(d, who, r, "refused", "mfl_refused") : finish(d, who, r, "not_confirmed", "refused_unread");
  return finish(d, who, r, "not_confirmed", r.raised ? "raise_unclear" : "unclear");
}

// ── the three things an owner can do ────────────────────────────────────────────────────────────────────────────────
const SEND_WAIT = 25000;
const within = (ms, work) => { let timer; return Promise.race([work, new Promise((_, late) => { timer = setTimeout(() => late(new Error("late")), ms); })]).finally(() => clearTimeout(timer)); };
const refusedNow = (r, code, more) => ({ ...r, step: "refused", code, more });
/** r: {id, event, kind, team, target, player_id}, already well-formed. → a row, saved or (when nothing was saved) made up for the answer. */
export async function submit(d, who, r, amount) {
  const now = d.nowMs(), row = { ...r, by_team: who.fid, step: "checking", code: null, raised: 0, before_key: null, hold: lockFor(r), made_at: now, sent_at: null, done_at: null, clear_reads: 0, clear_at: null }, k = key(who, r.id);
  const first = await db(d).prepare(SQL.get).bind(...k).first();
  if (first) return first;
  await freeStopped(d, who, row);
  const added = await db(d).prepare(SQL.add).bind(...k, r.event, r.kind, r.team, r.target, r.player_id, row.hold, now).run();
  if (!added.meta.changes) {
    const twin = await db(d).prepare(SQL.get).bind(...k).first(); if (twin) return twin;
    return refusedNow(row, "busy", await busyWith(d, who, row));
  }
  const refuse = async (code, more = {}) => {
    const w = await db(d).prepare(SQL.refuse).bind(code, d.nowMs(), ...k).run();
    return w.meta.changes ? { ...refusedNow(row, code, more), hold: null, done_at: d.nowMs() } : db(d).prepare(SQL.get).bind(...k).first();
  };
  let ok;
  try {
    ok = r.kind === "pick" ? await pickRules(d, who, r) : await auctionRules(d, who, r, amount);
  } catch (e) { if (!(e instanceof NotRead)) console.warn(`[rooms] ${r.event}: check failed`); ok = no("not_checked"); }
  if (!ok.ok) { const { ok: _no, code, ...more } = ok; return refuse(code, more); }
  if (typeof d.send !== "function") return refuse("not_connected");
  const tooLate = () => d.nowMs() - now > SEND_BY; if (tooLate()) return refuse("stopped_before");
  const sent = d.nowMs(), going = await db(d).prepare(SQL.sending).bind(sent, ok.raised ? 1 : 0, ok.before, ...k, who.league).run();
  if (!going.meta.changes) return refuse("switched_off");
  Object.assign(row, { step: "sending", sent_at: sent, raised: ok.raised ? 1 : 0, before_key: ok.before });
  if (tooLate()) return finish(d, who, row, "refused", "stopped_before");   // saving the claim took too long. It hasn't been sent, and now it won't be
  let answered = null;
  // THE ONE PLACE ANYTHING IS SENT, once for each saved request. What it answers is not proof.
  try { answered = await within(d.sendWaitMs || SEND_WAIT, d.send(Object.freeze({ id: r.id, event: r.event, kind: r.kind, team: r.team, target: r.target, player: r.player_id, amount, by: who.fid, season: who.season, league: who.league }))); } catch { answered = null; }
  try { return await readBack(d, who, row, amount, answered); }
  catch { return { ...row, step: "not_confirmed", code: row.raised ? "raise_unclear" : "unclear" }; }   // it was sent and the store can't say so: the saved row still says sending, which reads as not confirmed
}
const busyWhy = (r, now) => (stepNow(r, now).step === "not_confirmed" ? "Your last one for this isn’t confirmed yet. Check it first." : "Your last one for this is still going through.");
async function busyWith(d, who, row) {
  const held = (await openRequests(d, who.league, who.season, row.event)).find((x) => x.hold === row.hold);
  if (!held) return { why: "Something changed at the same moment. Look at the board and try again." };
  if (held.by_team !== who.fid) return { why: held.by_team === held.team ? "The team has already sent a pick for this. It isn’t settled yet." : "The commissioner has already sent this pick. It isn’t settled yet." };
  return { why: busyWhy(held, d.nowMs()), waitingFor: held.id };
}
/** Before a new request: a lock left by a server that stopped while checking is let go. Nothing had left. */
async function freeStopped(d, who, row) {
  const now = d.nowMs(), held = (await db(d).prepare(SQL.open).bind(who.league, who.season, row.event, row.hold, `${row.hold}\u0001`).all()).results[0];
  if (held && held.step === "checking" && now - held.made_at > STOPPED_MS) await db(d).prepare(SQL.refuse).bind("stopped_before", now, ...rowKey(who, held)).run();
}
export const getRequest = (d, who, id) => db(d).prepare(SQL.get).bind(...key(who, id)).first();
/** The owner's own check of something that isn't settled. Reads MFL, never sends. amount: what the owner says it sent, to compare a raise with its own MFL page. */
export async function check(d, who, r, amount = null) {
  const now = d.nowMs(), { step } = stepNow(r, now);   // before MFL is asked, so a slow answer never makes the list look newer than it is
  if (r.step === "checking" && step === "refused") { await db(d).prepare(SQL.refuse).bind("stopped_before", now, ...rowKey(who, r)).run(); return getRequest(d, who, r.id); }
  if (step !== "not_confirmed") return r;
  if (r.step === "sending") { r = await finish(d, who, r, "not_confirmed", r.raised ? "raise_unclear" : "unclear"); if (r.step !== "not_confirmed") return r; }
  let list; try { list = (await freshList(d, who, r.event)).list; } catch { return r; }
  const again = await getRequest(d, who, r.id); if (again.step !== "not_confirmed") return again;   // reading the list may have settled it
  const seen = seenIn(r, list);
  if (seen === "made") return finish(d, who, r, "confirmed", null);
  if (seen === "other") return finish(d, who, r, "not_made", "pick_used");
  if (seen === "moot") return finish(d, who, r, "not_made", "raise_moot");
  const toldNo = r.code === "refused_unread";
  if (r.raised) {
    let own; try { own = await ownPageOf(d, who); } catch { return r; }
    const max = own.maximums.get(r.player_id);
    if (toldNo && max !== undefined && max !== amount) return finish(d, who, r, "not_made", "mfl_refused");
    if (max === undefined || amount === null) return r;
    if (max === amount) return finish(d, who, r, "confirmed", null);
    if (max > amount) return finish(d, who, r, "not_made", "raise_replaced");
  } else if (r.kind !== "pick") {
    // MFL's page can be ahead of its list: a maximum of ours on him there means it did arrive
    let own; try { own = await ownPageOf(d, who); } catch { return r; }
    if (own.maximums.has(r.player_id)) return r;
  }
  if (toldNo) return finish(d, who, r, "not_made", "mfl_refused");
  if (now - r.sent_at < NOT_MADE.after || (r.clear_at !== null && now - r.clear_at < NOT_MADE.apart)) return r;
  if (Number(r.clear_reads) + 1 < NOT_MADE.reads) { await db(d).prepare(SQL.clear).bind(now, ...rowKey(who, r)).run(); return getRequest(d, who, r.id); }
  return finish(d, who, r, "not_made", "not_made");
}
