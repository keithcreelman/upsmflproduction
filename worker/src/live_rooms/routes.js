// The live auction and rookie draft rooms' routes. OFF unless switched on (LIVE_ROOMS in wrangler.toml): while it is empty every route here answers "not on" before
// anything is read or written.
//
//   GET  /api/rooms/{faa,era,draft}/board?since=version   the shared board: MFL's public record. The same answer for everyone, sign-in or not
//                                                        readAgain {in, sooner, soonerFor: {teams, players}}: when to ask again (pace.js). It differs by a few seconds
//                                                        from page to page, so they don't all come at once; nothing else does
//   GET  /api/rooms/{event}/mine                          the signed-in owner's own maximums and waiting requests. Never cached
//   POST /api/rooms/{event}/requests                      {id, kind: bid | nominate | pick, player, amount (dollars) or pick ("1.04")}
//   GET  /api/rooms/requests/{id}                         the receipt
//   POST /api/rooms/requests/{id}/check                   reads MFL again; never sends, and takes nothing the owner says as proof
//   The own view, a request, a receipt and a check also carry readAgain {in, id, check} while one of the owner's requests is open, and null when none is
//   GET, POST /api/rooms/switch                           the commissioner: {actions: "on" | "off", blocked: [players]}
//
// LIVE_ROOMS = ""         every route is off
//              "board"    the board, the owner's own view and the commissioner's switch
//              "actions"  requests too, and then only while the commissioner's switch is on and a way to send has been connected (it hasn't: see index.js)
// The team is always the sign-in's, and a request that names another one is refused. The one exception: the commissioner enters a pick for the team the request names. Every
// pick has to name its team, and is refused if that team doesn't have the pick any more.
import { pushedBy } from "./auction.js";
import { SQL as BOARD_SQL, keepUp, publicBody, problemsOf, ownPageOf, roomClosed } from "./board.js";
import { KINDS, WHY, submit, check, getRequest, receipt, openRequests, switchRow, settleFrom, stepNow, NOT_MADE } from "./requests.js";
import { closeOnes, nextRead, readingNow, readAgain, receiptAgain } from "./pace.js";
import { commishFranchiseIds, homeLeagueId } from "../admin_authority.js";

export const ROOMS_PREFIX = "/api/rooms/";
export const isRoomsPath = (path) => String(path || "").startsWith(ROOMS_PREFIX);
export const roomsLevel = (env) => { const v = String((env && env.LIVE_ROOMS) || "").trim().toLowerCase(); return v === "actions" ? 2 : v === "board" ? 1 : 0; };
const ID = "[A-Za-z0-9_-]{8,64}", ROUTE = Object.freeze([
  [/^\/api\/rooms\/(faa|era|draft)\/board$/, "GET", "board"], [/^\/api\/rooms\/(faa|era|draft)\/mine$/, "GET", "mine"], [/^\/api\/rooms\/(faa|era|draft)\/requests$/, "POST", "request"],
  [new RegExp(`^/api/rooms/requests/(${ID})$`), "GET", "receipt"], [new RegExp(`^/api/rooms/requests/(${ID})/check$`), "POST", "check"], [/^\/api\/rooms\/(switch)$/, "GET", "switch"], [/^\/api\/rooms\/(switch)$/, "POST", "setSwitch"]]);
/** What write_door.js lets through to here. Everything else under this prefix that isn't a GET is a 404. */
export const ROOMS_WRITES = new RegExp(`^/api/rooms/(?:(?:faa|era|draft)/requests|requests/${ID}/check|switch)$`);

const BOARD_KEPT = 5, BODY_KEPT = 3600;   // the most seconds in the shared cache
const refuse = (http, reason, message) => ({ http, body: { ok: false, status: "refused", reason, message } });
const unavailable = (reason, message) => ({ http: 503, body: { ok: false, status: "unavailable", reason, message } });
const NOTHING_SENT = "Nothing was sent. Try again in a moment.";
const PLAYER = /^\d{1,10}$/, PICK = /^[1-6]\.(?:0[1-9]|1[0-2])$/;

/**
 * d: {env, request, url, path, nowMs(), cache (or null), memo: Map, waitMs?,
 *     activeSeason(league) → {ok, season}, signedIn() → {league, season, fid} | {refusal},
 *     mfl(season, type, params) → MFL's JSON (reads only, throws when it failed), ownPage(who) → {maximums: Map} from the owner's own MFL page,
 *     send(request) or null}
 */
export async function handleRooms(d) {
  const level = roomsLevel(d.env);
  if (!level) return refuse(404, "not_enabled", "The live rooms aren’t on.");
  const found = ROUTE.find(([re, method]) => method === d.request.method && re.test(d.path));
  if (!found) return ROUTE.some(([re]) => re.test(d.path)) ? refuse(405, "method_not_allowed", "Method not allowed.") : refuse(404, "not_found", "Not found.");
  if (!d.env.UPS_MFL_DB) return unavailable("store_unavailable", `The league’s records couldn’t be read. ${NOTHING_SENT}`);
  const what = found[2], arg = found[0].exec(d.path)[1];
  const full = { ...d, onList: (league, season, event, list, asked) => settleFrom(full, league, season, event, list, asked) };
  try { return await ({ board, mine, request, receipt: oneReceipt, check: oneCheck, switch: readSwitch, setSwitch })[what](full, arg, level); }
  catch (e) {
    console.warn(`[rooms] ${what}: ${e && e.constructor ? e.constructor.name : "error"}`);   // the kind of failure only: a message could repeat what was asked
    return unavailable("not_read", what === "request" ? WHY.not_checked : "This couldn’t be read right now. Try again in a moment.");
  }
}

// ── the shared board ────────────────────────────────────────────────────────────────────────────────────────────────
// The workers.dev cache is shared by every deployment and ignores the host, so the host is part of the name.
const cacheKey = (d, ...parts) => `https://live-rooms.invalid/${[d.url.hostname, ...parts].map(encodeURIComponent).join("/")}`;
async function cached(d, key, seconds, make) {
  if (d.cache) { const hit = await d.cache.match(key).catch(() => null); if (hit) return hit.text(); }
  const text = await make(), keep = typeof seconds === "function" ? seconds(text) : seconds;
  if (d.cache && text !== null && keep > 0) await d.cache.put(key, new Response(text, { headers: { "Cache-Control": `public, max-age=${keep}` } })).catch(() => {});
  return text;
}
/** Kept no longer than the next read of MFL, and not at all while one is under way: a page sent back for it must not be shown the one before. */
const headKept = (d) => (text) => { const head = JSON.parse(text), now = d.nowMs(); return readingNow(head, now) ? 0 : Math.min(BOARD_KEPT, Math.floor((nextRead(head, now) - now) / 1000)); };
/** The owner has just acted: the next look at the board, from here, is a fresh one. */
const lookAgain = async (d, who, event) => { if (d.cache && d.cache.delete) await d.cache.delete(cacheKey(d, who.league, who.season, event, "head")).catch(() => {}); };
/** Who has something close on this version of the board. Worked out once for each version, then remembered. */
async function closeOn(d, at, version) {
  if (!version) return [];
  const name = `close|${at.join("|")}`, kept = d.memo.get(name); if (kept && kept.version === version) return kept.close;
  const row = await d.env.UPS_MFL_DB.prepare(BOARD_SQL.board).bind(...at).first(); if (!row) return [];
  const close = closeOnes(at[2], JSON.parse(row.body), d.nowMs());
  d.memo.set(name, { version: Number(row.version), close });
  return close;
}
async function board(d, id) {
  const since = d.url.searchParams.get("since");
  if (since !== null && !/^\d{1,9}$/.test(since)) return refuse(400, "bad_request", "That version isn’t a number.");
  const league = String(homeLeagueId(d.env)), act = await d.activeSeason(league);
  if (!act.ok) return unavailable("season_unresolved", "Couldn’t tell which season is active from MFL.");
  const season = String(act.season), at = [league, season, id];
  let led = false;
  const head = JSON.parse(await cached(d, cacheKey(d, ...at, "head"), headKept(d), async () => {
    const row = await keepUp(d, ...at), version = row ? Number(row.version) : 0; led = !!(row && row.led);
    return JSON.stringify({ version, mflReadAt: row ? row.read_at : null, behind: !!(row && row.doubt), claimedAt: row ? Number(row.claimed_at) : d.nowMs(), close: await closeOn(d, at, version) });
  }));
  const facts = { ok: true, event: id, season, league_id: league, version: head.version, mflReadAt: head.mflReadAt, behind: head.behind, asOf: d.nowMs(), readAgain: readAgain(head, d.nowMs(), { led, random: (d.random || Math.random)() }) };
  if (!head.version) return { http: 200, body: { ...facts, status: "no_board", message: "Nothing has been read for this event yet." } };
  if (since !== null && Number(since) === head.version) return { http: 200, body: { ...facts, status: "no_change" } };
  // the board of one version never changes, so it can be kept; the version is checked in case it moved on between the two reads
  let version = head.version;
  const text = await cached(d, cacheKey(d, ...at, `v${version}`), BODY_KEPT, async () => {
    const row = await d.env.UPS_MFL_DB.prepare(BOARD_SQL.board).bind(...at).first(); if (!row) throw new Error("board");
    return JSON.stringify({ version: Number(row.version), changedAt: row.changed_at, board: publicBody(id, JSON.parse(row.body)) });
  });
  const kept = JSON.parse(text); version = kept.version;
  return { http: 200, body: { ...facts, version, changedAt: kept.changedAt, status: "ok", board: kept.board } };
}

// ── the signed-in owner ─────────────────────────────────────────────────────────────────────────────────────────────
async function owner(d) {
  const who = await d.signedIn();
  if (who.refusal) return who;
  return { ...who, commissioner: commishFranchiseIds(d.env).includes(who.fid) };
}
async function stored(d, who, id) {
  const row = await d.env.UPS_MFL_DB.prepare(BOARD_SQL.board).bind(who.league, who.season, id).first();
  return row ? { version: Number(row.version), body: JSON.parse(row.body) } : null;
}
async function actionsState(d, who, level) {
  if (level < 2) return { on: false, why: WHY.not_connected };
  const sw = await switchRow(d, who.league);
  return !sw.on ? { on: false, why: "Bids and picks are paused." } : typeof d.send !== "function" ? { on: false, why: WHY.not_connected } : { on: true, why: null };
}
/**
 * What the commissioner may know of other teams' requests that aren't settled. The commissioner bids too, so while the room is open it is only how many need attention:
 * no team, player or kind, not in the moment it happens, and a raise isn't counted at all, because that a team raised its hidden maximum is as private as the maximum.
 * The detail comes once the room is known to be over.
 */
function unsettled(rows, closed, now) {
  const stuck = rows.filter((r) => stepNow(r, now).step === "not_confirmed" && now - r.sent_at >= NOT_MADE.after), counted = closed ? stuck : stuck.filter((r) => !r.raised);
  return { notConfirmedCount: counted.length, notConfirmed: closed ? stuck.map((r) => ({ team: r.team, player: r.player_id, target: r.target, kind: r.kind, sentAt: r.sent_at })) : null };
}
async function mine(d, id, level) {
  const who = await owner(d); if (who.refusal) return who.refusal;
  const now = d.nowMs(), [board, open, actions] = await Promise.all([stored(d, who, id), openRequests(d, who.league, who.season, id), actionsState(d, who, level)]);
  const body = { ok: true, status: "ok", event: id, season: who.season, league_id: who.league, team: who.fid, version: board ? board.version : 0, asOf: now, actions,
    waiting: open.filter((r) => r.by_team === who.fid || r.team === who.fid).map((r) => receipt(r, now)) };
  body.readAgain = receiptAgain(open.filter((r) => r.by_team === who.fid || r.team === who.fid), now, who.fid);
  if (id !== "draft") {
    let page = null; try { page = await ownPageOf(d, who); } catch { page = null; }
    // what couldn't be read is said to be unread, never "you have none"
    Object.assign(body, page ? { maximumsRead: true, maximums: Object.fromEntries(page.maximums) } : { maximumsRead: false, maximums: null });
    body.yourPushes = board ? pushedBy(board.body.records, who.fid) : [];
  }
  if (who.commissioner) body.commissioner = { problems: board ? problemsOf(id, board.body, now) : [], ...unsettled(open.filter((r) => r.by_team !== who.fid && r.team !== who.fid), board && roomClosed(id, board.body, now), now) };
  return { http: 200, body };
}

const jsonBody = async (d) => { try { const b = await d.request.json(); return b && typeof b === "object" && !Array.isArray(b) ? b : null; } catch { return null; } };
/** Whether the request names, under any of these names, a team that isn't this one. */
const otherTeam = (body, fid) => ["team", "franchise", "franchise_id", "franchiseId", "F"].some((k) => body[k] !== undefined && String(body[k]).replace(/\D/g, "").padStart(4, "0") !== fid);
const teamNamed = (v) => ((typeof v === "string" || typeof v === "number") && /^\d{1,4}$/.test(String(v)) ? String(v).padStart(4, "0") : null);
const answerFor = (d, r) => { const { more, ...row } = r, base = receipt(row, d.nowMs(), {}); return { http: 200, body: { ok: true, status: "ok", readAgain: receiptAgain([row], d.nowMs(), row.by_team), request: { ...base, why: (more && more.why) || base.why }, ...(more && more.least ? { least: more.least } : {}), ...(more && more.most !== undefined ? { most: more.most } : {}), ...(more && more.waitingFor ? { waitingFor: more.waitingFor } : {}) } }; };

async function request(d, event, level) {
  const who = await owner(d); if (who.refusal) return who.refusal;
  if (level < 2) return refuse(403, "actions_off", "Bids and picks can’t be made here. Use MFL.");
  const b = await jsonBody(d); if (!b) return refuse(400, "bad_request", "That request couldn’t be read. Nothing was sent.");
  // Everybody acts for the team of the sign-in. The one exception is a pick, which the commissioner may enter for the team it names. Whose pick it was meant to be is never
  // worked out here: a pick can be traded between opening it and pressing, so every pick says the team, and it is refused if that team doesn't have it on the fresh read
  const named = b.kind === "pick" ? teamNamed(b.team) : null, team = b.kind === "pick" && who.commissioner && named ? named : who.fid;
  if (b.kind === "pick" && who.commissioner && !named) return refuse(400, "team_missing", "Say which team this pick is for. Nothing was sent.");
  if (otherTeam(b, team)) return refuse(403, "own_team_only", "You can only act for your own team.");
  if (b.kind === "pick" && !named) return refuse(400, "team_missing", "Say which team this pick is for. Nothing was sent.");
  const id = typeof b.id === "string" ? b.id : "", kind = typeof b.kind === "string" ? b.kind : "", player = typeof b.player === "string" || typeof b.player === "number" ? String(b.player) : "", pick = typeof b.pick === "string" ? b.pick : "";
  if (kind === "years") return refuse(409, "not_built", "Contract years can’t be set here.");
  if (!new RegExp(`^${ID}$`).test(id) || !KINDS[event].includes(kind) || !PLAYER.test(player) || (kind === "pick" ? !PICK.test(pick) : typeof b.amount !== "number")) return refuse(400, "bad_request", "That request isn’t complete. Nothing was sent.");
  const asked = { id, event, kind, team, target: kind === "pick" ? pick : player, player_id: player };
  const r = await submit(d, who, asked, kind === "pick" ? null : b.amount); await lookAgain(d, who, event);
  if (r.event !== event || r.kind !== kind || r.team !== team || r.target !== asked.target || r.player_id !== player) return refuse(409, "id_used", "That request number was already used for something else. Nothing was sent.");
  return answerFor(d, r);
}
const NO_REQUEST = () => refuse(404, "no_request", "There’s no request with that number.");
async function oneReceipt(d, id) {
  const who = await owner(d); if (who.refusal) return who.refusal;
  const r = await getRequest(d, who, id);
  return r ? answerFor(d, r) : NO_REQUEST();
}
async function oneCheck(d, id) {
  const who = await owner(d); if (who.refusal) return who.refusal;
  const r = await getRequest(d, who, id); if (!r) return NO_REQUEST();
  const checked = await check(d, who, r);   // nothing in the body is used: what an owner says it sent proves nothing
  await lookAgain(d, who, r.event);
  return answerFor(d, checked);
}

// ── the commissioner's switch: actions on or off. The board stays up either way ─────────────────────────────────────
async function commissioner(d) {
  const who = await owner(d); if (who.refusal) return who;
  return who.commissioner ? who : { refusal: refuse(403, "commissioner_only", "Only the commissioner can do that.") };
}
const switchAnswer = (sw, level, d) => ({ http: 200, body: { ok: true, status: "ok", actions: sw.on ? "on" : "off", blocked: sw.blocked, changedAt: sw.changedAt, changedBy: sw.changedBy,
  sending: level < 2 ? "off in this deployment" : typeof d.send === "function" ? "connected" : "not connected" } });
async function readSwitch(d, _arg, level) {
  const who = await commissioner(d); if (who.refusal) return who.refusal;
  return switchAnswer(await switchRow(d, who.league), level, d);
}
async function setSwitch(d, _arg, level) {
  const who = await commissioner(d); if (who.refusal) return who.refusal;
  const b = await jsonBody(d);
  const blocked = b && b.blocked !== undefined ? (Array.isArray(b.blocked) && b.blocked.length <= 200 && b.blocked.every((p) => PLAYER.test(String(p))) ? [...new Set(b.blocked.map(String))] : null) : undefined;
  if (!b || blocked === null || (b.actions !== undefined && !["on", "off"].includes(b.actions)) || (b.actions === undefined && blocked === undefined)) return refuse(400, "bad_request", "Say whether actions are on or off. Nothing was changed.");
  // one statement, and only the parts that were named: turning actions off never waits for anything else to be read
  const on = b.actions === undefined ? null : b.actions === "on" ? 1 : 0, list = blocked === undefined ? null : JSON.stringify(blocked);
  await d.env.UPS_MFL_DB.prepare("INSERT INTO room_switch (league_id, actions, blocked, changed_at, changed_by) VALUES (?1,COALESCE(?2,0),COALESCE(?3,'[]'),?4,?5) ON CONFLICT (league_id) DO UPDATE SET actions=COALESCE(?2,room_switch.actions), blocked=COALESCE(?3,room_switch.blocked), changed_at=?4, changed_by=?5")
    .bind(who.league, on, list, d.nowMs(), who.fid).run();
  return switchAnswer(await switchRow(d, who.league), level, d);
}
