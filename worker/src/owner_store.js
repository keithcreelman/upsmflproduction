// owner_store.js — what an owner keeps on their own account, for that owner only: live plans, saved scenarios and the checks made of
// them, the watch list, column sets, settings, and which alerts they want (a choice only: nothing here sends one).
//
//   GET  /api/read/saved        what is saved (names, sizes, versions). ?kind= ?for_season= ?id= narrow it; &data=1 adds the contents.
//                               With &data=1 and nothing else it is the export. Runs inside the read-only fence (desktop_reads.js).
//   POST /api/saved/save        { kind, for_season?, id?, of?, name?, base_version, data }
//   POST /api/saved/remove      { kind, for_season?, id?, of?, base_version }   or   { everything: true, confirm: CONFIRM_EVERYTHING }
//
// Off unless wrangler.toml lists teams (absent, empty or malformed = off):
//   OWNER_STORE_TEAMS     "0008" or "0008,0003" or "all": everything but alert choices
//   ALERT_CHOICES_TEAMS   the same, for alert choices
//   OWNER_STORE_TERMS     "0003:2": franchise 0003 is on its second owner since this began. A new owner starts empty and can't see what the
//                         last one saved. Raise it when a franchise changes hands. Malformed = everything here is closed.
//
// THE RULES
//   • The team is the one MFL shows for the sign-in. A team named in a request is only checked against it. No key and no acting for
//     another team, the commissioner included, and no route lists what teams have saved.
//   • data is a JSON object sent as TEXT, kept and given back exactly as it came. The server doesn't work out or price anything in it.
//   • A saved scenario and a check never change: a second save with other contents is refused. A scenario must carry everything it was
//     based on, and is always given back marked needs_check: it says what was true the day it was saved, not today.
//   • Every save and removal names the version it was made from. If another device got there first the answer is 409 with what is there now,
//     and nothing is overwritten.
//   • The same contents again write nothing. So a page may save on every change, and a retry after a lost answer is safe.
//   • What couldn't be read is "unavailable", never "nothing saved". A save whose outcome isn't known says so (saved: null).
//
// Cost (rows measured on a local D1; statement counts and plans held by tests/owner_store.test.mjs): changing an item reads 3 rows and
// writes 1. A new item also counts the owner's rows, at most MOST_ITEMS (239 read for 236 items). Unchanged or refused: 1 read, 0 written.

import { namedTargets } from "./write_door.js";

export const SAVED_PATHS = Object.freeze({ SAVE: "/api/saved/save", REMOVE: "/api/saved/remove" });
export const PRIVATE_TABLE = "owner_private_items";
export const SAVED_FORMAT = "ups-saved/1";
export const CONFIRM_EVERYTHING = "delete everything I saved";

/** seasonal: kept per season. most: how many (per season). one: a single item. fixed: never changes once saved. */
export const KINDS = Object.freeze({
  plan: { seasonal: true, most: 8, bytes: 40000, named: true },
  scenario: { seasonal: true, most: 30, bytes: 120000, named: true, fixed: true },
  check: { seasonal: true, most: 200, bytes: 40000, fixed: true, of: "scenario" },
  watchlist: { one: true, bytes: 20000 },
  columns: { one: true, bytes: 40000 },
  settings: { one: true, bytes: 20000 },
  alerts: { one: true, bytes: 1000 },
});
export const MOST_ITEMS = 600;                 // one owner, all seasons
export const MOST_BYTES = 3 * 1024 * 1024;     // the same, counted when something new is saved
export const SAVES_A_DAY = 400;                // of one item
const MOST_REQUEST = 260000;                   // characters: the largest item, escaped, with room to spare

/** The alerts an owner may turn off. One that can't be turned off isn't here, so asking to is refused. */
export const ALERT_CHOICES = Object.freeze(["injury", "outbid"]);
/** What a saved scenario was based on. Without any one of these it can't be compared with today. */
export const SCENARIO_PARTS = Object.freeze(["moves", "pk", "buys", "cap", "team", "other", "held", "season", "lim", "booked", "room", "res"]);

const s = (v) => (v == null ? "" : String(v).trim());
const isObject = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

// ── switches ──
function teamsOf(raw) {
  const v = s(raw);
  if (/^all$/i.test(v)) return { all: true, teams: new Set() };
  const parts = v.split(",").map(s);
  return { all: false, teams: new Set(parts.every((p) => /^\d{4}$/.test(p)) ? parts : []) };
}
const switchFor = (env, kind) => teamsOf(env && (kind === "alerts" ? env.ALERT_CHOICES_TEAMS : env.OWNER_STORE_TEAMS));
export function kindOn(env, kind, fid) {
  const on = switchFor(env, kind);
  return own(KINDS, kind) && (on.all || on.teams.has(fid));
}
export const storeOnForAnyone = (env) => ["plan", "alerts"].some((k) => { const on = switchFor(env, k); return on.all || on.teams.size > 0; });
/** Which owner of the franchise this is, counted since the store began. null = the setting can't be read. */
export function ownerTerm(env, fid) {
  const v = s(env && env.OWNER_STORE_TERMS);
  if (!v) return 1;
  const terms = new Map();
  for (const part of v.split(",")) {
    const m = /^(\d{4}):([1-9]\d{0,2})$/.exec(s(part));
    if (!m || terms.has(m[1])) return null;
    terms.set(m[1], Number(m[2]));
  }
  return terms.get(fid) || 1;
}

// ── answers ──
const refuse = (http, reason, message, extra) => ({ http, body: { ok: false, status: "refused", reason, saved: false, message, ...(extra || {}) } });
const unavailable = (reason, message) => ({ http: 503, body: { ok: false, status: "unavailable", reason, message } });
const unsure = (message) => ({ http: 503, body: { ok: false, status: "unconfirmed", reason: "not_confirmed", saved: null, message } });
const OFF = "Saving to your account isn't on.";
const CLOSED = () => unavailable("store_closed", "Saved items can't be opened right now.");
const UNREADABLE = () => unavailable("saved_unreadable", "Your saved items couldn't be read right now. Try again in a moment.");

// ── storage. Every statement names the whole owner, in the primary key's order. ──
const OWNER = "league_id = ? AND franchise_id = ? AND owner_term = ?";
const KEY = `${OWNER} AND kind = ? AND season = ? AND item_id = ?`;
const SUMMARY = "kind, season, item_id, version, name, bytes, created_at";
const ownerOf = (who, term) => [who.league, who.fid, term];

const readItem = (db, key) => db.prepare(`SELECT ${SUMMARY}, body FROM ${PRIVATE_TABLE} WHERE ${KEY}`).bind(...key).first();

/** One saved item as the page gets it. */
function view(row, withData) {
  const k = KINDS[row.kind], [of, id] = k.of ? row.item_id.split(".") : [null, row.item_id];
  return {
    kind: row.kind, ...(k.seasonal ? { for_season: row.season } : {}), ...(k.one ? {} : { id }), ...(k.of ? { of } : {}), ...(k.named ? { name: row.name } : {}),
    version: row.version, saved_at_utc: new Date(row.version).toISOString(), first_saved_at_utc: row.created_at, bytes: row.bytes,
    ...(row.kind === "scenario" ? { needs_check: true } : {}), ...(withData ? { data: row.body } : {}),
  };
}

// ── what a request names ──
const ID = /^[A-Za-z0-9_-]{1,40}$/;
/** { kind, season, itemId } or { why }. */
function target(b) {
  const kind = s(b.kind).toLowerCase();
  if (!own(KINDS, kind)) return { why: "That request didn't say what to save." };
  const k = KINDS[kind], season = s(b.for_season), id = s(b.id), of = s(b.of);
  if (k.seasonal ? !/^20\d\d$/.test(season) : season) return { why: "That request named the wrong season." };
  if (k.one ? id && id !== "main" : !ID.test(id)) return { why: "That request didn't name the item." };
  if (k.of ? !ID.test(of) : of) return { why: "That request didn't name the scenario." };
  return { kind, season, itemId: k.one ? "main" : k.of ? `${of}.${id}` : id, of };
}
const versionOf = (v) => (v === undefined || v === null || v === 0 ? 0 : Number.isSafeInteger(v) && v > 0 ? v : null);

/** What is wrong with the contents, or "". */
export function dataProblem(kind, data, bytes, token) {
  if (typeof data !== "string") return "The contents weren't sent as text.";
  if (new TextDecoder().decode(bytes) !== data) return "The contents hold characters that can't be kept.";
  let v; try { v = JSON.parse(data); } catch (_) { v = null; }
  if (!isObject(v)) return "The contents couldn't be read.";
  // a sign-in never belongs in here, however it got into the page's data
  if (token && [token, encodeURIComponent(token)].some((x) => data.includes(x))) return "The contents hold a sign-in.";
  if (kind === "scenario") {
    if (!Number.isFinite(v.at)) return "That scenario doesn't say when it was saved.";
    if (!isObject(v.snap) || SCENARIO_PARTS.some((p) => !own(v.snap, p))) return "Part of what that scenario was based on is missing.";
  }
  if (kind === "alerts" && !(Object.keys(v).every((c) => ALERT_CHOICES.includes(c)) && Object.values(v).every((x) => typeof x === "boolean"))) return "Those alert choices aren't ones you can change.";
  return "";
}

// ── GET /api/read/saved (called by desktop_reads.js with a proven owner and a SELECT-only database) ──
export async function readSaved(d, who) {
  const kinds = Object.keys(KINDS).filter((k) => kindOn(d.env, k, who.fid));
  if (!kinds.length) return { http: 200, body: { ok: true, enabled: false, status: "not_enabled", message: OFF } };
  const term = ownerTerm(d.env, who.fid);
  if (term === null) return CLOSED();
  const q = (k) => s(d.url.searchParams.get(k)), kind = q("kind").toLowerCase(), withData = q("data") === "1";
  const head = { ok: true, enabled: true, status: "ok", format: SAVED_FORMAT, league_id: who.league, franchise_id: who.fid, season: who.season, kinds };
  if (kind && !own(KINDS, kind)) return refuse(400, "bad_request", "That isn't something you can save.");
  if (kind && !kinds.includes(kind)) return { http: 200, body: { ok: true, enabled: false, status: "not_enabled", message: OFF } };
  const db = d.env.UPS_MFL_DB, cols = `${SUMMARY}${withData ? ", body" : ""}`, who3 = ownerOf(who, term);
  try {
    if (q("id")) {
      const at = target({ kind, for_season: q("for_season"), id: q("id"), of: q("of") });
      if (at.why) return refuse(400, "bad_request", at.why);
      const row = await readItem(db, [...who3, at.kind, at.season, at.itemId]);
      return row ? { http: 200, body: { ...head, item: view(row, true) } } : refuse(404, "not_found", "That isn't saved on your account.");
    }
    if (q("for_season") && (!kind || !KINDS[kind].seasonal)) return refuse(400, "bad_request", "That request named the wrong season.");
    const where = [OWNER, ...(kind ? ["kind = ?"] : []), ...(q("for_season") ? ["season = ?"] : [])].join(" AND ");
    const r = await db.prepare(`SELECT ${cols} FROM ${PRIVATE_TABLE} WHERE ${where}`).bind(...who3, ...(kind ? [kind] : []), ...(q("for_season") ? [q("for_season")] : [])).all();
    if (!r || !Array.isArray(r.results)) return UNREADABLE();
    const items = r.results.filter((x) => kinds.includes(x.kind)).map((x) => view(x, withData));
    return { http: 200, body: { ...head, items } };
  } catch (e) { console.error("[owner-store] read:", s(e && e.message)); return UNREADABLE(); }
}

// ── POST ──
/** d: { env, request, url, path, nowMs(), signedIn() → { league, season, fid } | { refusal }, token } */
export async function handleSaved(d) {
  if (d.request.method !== "POST") return refuse(405, "method_not_allowed", "Method not allowed.");
  if (!storeOnForAnyone(d.env)) return refuse(403, "not_enabled", `${OFF} Nothing was saved.`);
  const named = await namedTargets(d.request, d.url);
  const raw = await d.request.text().catch(() => "");
  if (raw.length > MOST_REQUEST) return refuse(413, "too_large", "That is more than one item can hold. Nothing was changed.");
  let b; try { b = JSON.parse(raw); } catch (_) { b = null; }
  if (!isObject(b)) return refuse(400, "bad_request", "That request couldn't be read. Nothing was changed.");
  const who = await d.signedIn();
  if (who.refusal) return { http: who.refusal.http, body: { ...who.refusal.body, saved: false } };
  if ([...named.teams].some((t) => t !== who.fid)) return refuse(403, "own_team_only", "You can only save for your own team. Nothing was changed.");
  const term = ownerTerm(d.env, who.fid);
  if (term === null) return CLOSED();
  return d.path === SAVED_PATHS.SAVE ? save(d, who, term, b) : remove(d, who, term, b);
}

const conflict = (row, why) => refuse(409, why, why === "never_changes" ? "A saved scenario never changes. Save this as a new one."
  : row ? "This was changed on another device since you opened it. Nothing was overwritten." : "This was deleted on another device. Nothing was saved.", { current: row ? view(row, true) : null });

async function save(d, who, term, b) {
  const at = target(b), base = versionOf(b.base_version);
  if (at.why || base === null) return refuse(400, "bad_request", `${at.why || "That request didn't say which version it was made from."} Nothing was saved.`);
  const k = KINDS[at.kind];
  if (!kindOn(d.env, at.kind, who.fid)) return refuse(403, "not_enabled", `${OFF} Nothing was saved.`);
  if (k.seasonal && ![0, 1].includes(Number(at.season) - Number(who.season))) return refuse(400, "wrong_season", "Plans are for this season or the next. Nothing was saved.");
  const bytes = new TextEncoder().encode(typeof b.data === "string" ? b.data : "");
  if (bytes.length > k.bytes) return refuse(413, "too_large", "That is more than one item can hold. Nothing was saved.", { most_bytes: k.bytes, bytes: bytes.length });
  const wrong = dataProblem(at.kind, b.data, bytes, d.token);
  if (wrong) return refuse(400, "bad_contents", `${wrong} Nothing was saved.`);
  const name = k.named ? s(b.name).slice(0, 60) : "";
  if (k.named && !name) return refuse(400, "bad_request", "Give it a name. Nothing was saved.");

  const db = d.env.UPS_MFL_DB, who3 = ownerOf(who, term), key = [...who3, at.kind, at.season, at.itemId];
  const same = (row) => !!row && row.body === b.data && row.name === name;
  const saved = (row, changed) => ({ http: 200, body: { ok: true, status: "saved", saved: true, changed, item: view(row, false) } });
  let before;
  try { before = await readItem(db, key); }
  catch (e) { console.error("[owner-store] save, first read:", s(e && e.message)); return refuse(503, "store_unavailable", "Your account storage couldn't be reached. Nothing was saved."); }
  if (same(before)) return saved(before, false);
  if (before && k.fixed) return conflict(before, "never_changes");
  if ((before ? before.version : 0) !== base) return conflict(before, before ? "changed_elsewhere" : "deleted_elsewhere");

  const now = d.nowMs(), iso = new Date(now).toISOString(), day = iso.slice(0, 10);
  const statement = before
    ? db.prepare(`UPDATE ${PRIVATE_TABLE} SET version = MAX(version + 1, ?), name = ?, bytes = ?, body = ?, saves_today = CASE WHEN saves_day = ? THEN saves_today + 1 ELSE 1 END, saves_day = ?
        WHERE ${KEY} AND version = ? AND (saves_day <> ? OR saves_today < ?)`).bind(now, name, bytes.length, b.data, day, day, ...key, base, day, SAVES_A_DAY)
    // the counts are part of the insert, so two devices saving at once can't pass a limit together
    : db.prepare(`INSERT INTO ${PRIVATE_TABLE} (league_id, franchise_id, owner_term, kind, season, item_id, version, name, bytes, saves_day, saves_today, created_at, body)
        SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?
        FROM (SELECT COUNT(*) AS items, COALESCE(SUM(bytes), 0) AS held, COALESCE(SUM(kind = ? AND season = ?), 0) AS alike, COALESCE(SUM(kind = 'scenario' AND season = ? AND item_id = ?), 0) AS parent
              FROM ${PRIVATE_TABLE} WHERE ${OWNER})
        WHERE items < ? AND held + ? <= ? AND alike < ? AND (parent = 1 OR ? = 0) ON CONFLICT DO NOTHING`)
      .bind(...key, now, name, bytes.length, day, iso, b.data, at.kind, at.season, at.season, at.of, ...who3, MOST_ITEMS, bytes.length, MOST_BYTES, k.most || 1, k.of ? 1 : 0);
  let failed = null, wrote = 0;
  try { const r = await statement.run(); wrote = Number(r && r.meta && r.meta.changes) || 0; }
  catch (e) { failed = e; console.error("[owner-store] save:", s(e && e.message)); }
  let after;
  try { after = await readItem(db, key); }
  catch (e) { console.error("[owner-store] save, read back:", s(e && e.message)); return unsure("We couldn't confirm this was saved. Save it again to check: it won't be kept twice."); }
  if (same(after)) return saved(after, true);
  if (failed) return unsure("We couldn't confirm this was saved. Save it again to check: it won't be kept twice.");
  // our save landed and another device's landed on top of it before we looked: theirs is what is there now
  if (wrote || (after ? after.version : 0) !== base) return conflict(after, after ? (k.fixed ? "never_changes" : "changed_elsewhere") : "deleted_elsewhere");
  if (before) return refuse(429, "too_many_saves", "This has been saved too many times today. Try again tomorrow. Nothing was changed.");
  if (k.of) {
    const parent = await readItem(db, [...who3, "scenario", at.season, at.of]).catch(() => undefined);
    if (parent === null) return refuse(409, "scenario_missing", "The scenario this belongs to isn't saved on your account. Nothing was saved.");
  }
  return refuse(409, "full", "Your account has no room for another of these. Delete one first. Nothing was saved.", { most: k.most || 1 });
}

async function remove(d, who, term, b) {
  const db = d.env.UPS_MFL_DB, who3 = ownerOf(who, term);
  const gone = (removed, already) => ({ http: 200, body: { ok: true, status: "removed", removed, already } });
  const failed = (e) => { console.error("[owner-store] remove:", s(e && e.message)); return unsure("We couldn't confirm this was deleted. Open your saved items to check."); };
  if (b.everything !== undefined) {
    if (b.everything !== true || b.confirm !== CONFIRM_EVERYTHING) return refuse(400, "not_confirmed", "Deleting everything has to be confirmed. Nothing was deleted.");
    try { const r = await db.prepare(`DELETE FROM ${PRIVATE_TABLE} WHERE ${OWNER}`).bind(...who3).run(); const n = Number(r.meta.changes); return gone(n, n === 0); }
    catch (e) { return failed(e); }
  }
  const at = target(b), base = versionOf(b.base_version);
  if (at.why || !base) return refuse(400, "bad_request", `${at.why || "That request didn't say which version to delete."} Nothing was deleted.`);
  if (!kindOn(d.env, at.kind, who.fid)) return refuse(403, "not_enabled", `${OFF} Nothing was deleted.`);
  const key = [...who3, at.kind, at.season, at.itemId], one = db.prepare(`DELETE FROM ${PRIVATE_TABLE} WHERE ${KEY} AND version = ?`).bind(...key, base);
  try {
    let n;
    if (at.kind === "scenario") {
      // its checks go with it, in one transaction, and only while the scenario is the one the owner is looking at. '/' is the character after '.'.
      const checks = db.prepare(`DELETE FROM ${PRIVATE_TABLE} WHERE ${OWNER} AND kind = 'check' AND season = ? AND item_id >= ? AND item_id < ?
          AND EXISTS (SELECT 1 FROM ${PRIVATE_TABLE} WHERE ${KEY} AND version = ?)`).bind(...who3, at.season, `${at.itemId}.`, `${at.itemId}/`, ...key, base);
      n = (await db.batch([checks, one])).reduce((sum, r) => sum + Number(r.meta.changes), 0);
    } else n = Number((await one.run()).meta.changes);
    if (n) return gone(n, false);
    const row = await readItem(db, key);
    return row ? conflict(row, "changed_elsewhere") : gone(0, true);
  } catch (e) { return failed(e); }
}
