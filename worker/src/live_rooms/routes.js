// The live auction and rookie draft rooms' routes. OFF unless switched on (LIVE_ROOMS in wrangler.toml): while it is empty every route here answers "not on" before
// anything is read or written.
//
//   GET  /api/rooms/{faa,era,draft}/board?since=version   the shared board: MFL's public record. The same answer for everyone, sign-in or not
//   GET  /api/rooms/{event}/mine                          the signed-in owner's own maximums and waiting requests. Never cached
//
// LIVE_ROOMS = ""         every route is off
//              "board"    the board, the owner's own view and the commissioner's switch
//              "actions"  the same, until requests exist
// The team is always the sign-in's. A team named in the request is refused if it is another one and otherwise ignored.
import { slotName, readDraft } from "./draft.js";
import { pushedBy } from "./auction.js";
import { SQL as BOARD_SQL, keepUp, publicBody, problemsOf, ownPageOf } from "./board.js";
import { commishFranchiseIds, homeLeagueId } from "../admin_authority.js";

export const ROOMS_PREFIX = "/api/rooms/";
export const isRoomsPath = (path) => String(path || "").startsWith(ROOMS_PREFIX);
export const roomsLevel = (env) => { const v = String((env && env.LIVE_ROOMS) || "").trim().toLowerCase(); return v === "actions" ? 2 : v === "board" ? 1 : 0; };
const ROUTE = Object.freeze([
  [/^\/api\/rooms\/(faa|era|draft)\/board$/, "GET", "board"], [/^\/api\/rooms\/(faa|era|draft)\/mine$/, "GET", "mine"]]);
const BOARD_KEPT = 5, BODY_KEPT = 3600;   // seconds in the shared cache
const refuse = (http, reason, message) => ({ http, body: { ok: false, status: "refused", reason, message } });
const unavailable = (reason, message) => ({ http: 503, body: { ok: false, status: "unavailable", reason, message } });

/**
 * d: {env, request, url, path, nowMs(), cache (or null), memo: Map, waitMs?,
 *     activeSeason(league) → {ok, season}, signedIn() → {league, season, fid} | {refusal},
 *     mfl(season, type, params) → MFL's JSON (reads only, throws when it failed), ownPage(who) → {maximums: Map} from the owner's own MFL page}
 */
export async function handleRooms(d) {
  const level = roomsLevel(d.env);
  if (!level) return refuse(404, "not_enabled", "The live rooms aren’t on.");
  const found = ROUTE.find(([re, method]) => method === d.request.method && re.test(d.path));
  if (!found) return ROUTE.some(([re]) => re.test(d.path)) ? refuse(405, "method_not_allowed", "Method not allowed.") : refuse(404, "not_found", "Not found.");
  if (!d.env.UPS_MFL_DB) return unavailable("store_unavailable", "The league’s records couldn’t be read. Try again in a moment.");
  const what = found[2], arg = found[0].exec(d.path)[1];
  try { return await ({ board, mine })[what](d, arg, level); }
  catch (e) {
    console.warn(`[rooms] ${what}: ${e && e.constructor ? e.constructor.name : "error"}`);   // the kind of failure only: a message could repeat what was asked
    return unavailable("not_read", "This couldn’t be read right now. Try again in a moment.");
  }
}

// ── the shared board ────────────────────────────────────────────────────────────────────────────────────────────────
// The workers.dev cache is shared by every deployment and ignores the host, so the host is part of the name.
const cacheKey = (d, ...parts) => `https://live-rooms.invalid/${[d.url.hostname, ...parts].map(encodeURIComponent).join("/")}`;
async function cached(d, key, seconds, make) {
  if (d.cache) { const hit = await d.cache.match(key).catch(() => null); if (hit) return hit.text(); }
  const text = await make();
  if (d.cache && text !== null) await d.cache.put(key, new Response(text, { headers: { "Cache-Control": `public, max-age=${seconds}` } })).catch(() => {});
  return text;
}
async function board(d, id) {
  const since = d.url.searchParams.get("since");
  if (since !== null && !/^\d{1,9}$/.test(since)) return refuse(400, "bad_request", "That version isn’t a number.");
  const league = String(homeLeagueId(d.env)), act = await d.activeSeason(league);
  if (!act.ok) return unavailable("season_unresolved", "Couldn’t tell which season is active from MFL.");
  const season = String(act.season), at = [league, season, id];
  const head = JSON.parse(await cached(d, cacheKey(d, ...at, "head"), BOARD_KEPT, async () => {
    const row = await keepUp(d, ...at);
    return JSON.stringify({ version: row ? Number(row.version) : 0, mflReadAt: row ? row.read_at : null, behind: !!(row && row.doubt) });
  }));
  const facts = { ok: true, event: id, season, league_id: league, version: head.version, mflReadAt: head.mflReadAt, behind: head.behind, asOf: d.nowMs() };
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
async function mine(d, id) {
  const who = await owner(d); if (who.refusal) return who.refusal;
  const now = d.nowMs(), board = await stored(d, who, id);
  const body = { ok: true, status: "ok", event: id, season: who.season, league_id: who.league, team: who.fid, version: board ? board.version : 0, asOf: now };
  if (id !== "draft") {
    let page = null; try { page = await ownPageOf(d, who); } catch { page = null; }
    // what couldn't be read is said to be unread, never "you have none"
    Object.assign(body, page ? { maximumsRead: true, maximums: Object.fromEntries(page.maximums) } : { maximumsRead: false, maximums: null });
    body.yourPushes = board ? pushedBy(board.body.records, who.fid) : [];
  }
  if (who.commissioner) body.commissioner = { problems: board ? problemsOf(id, board.body, now) : [] };
  return { http: 200, body };
}
