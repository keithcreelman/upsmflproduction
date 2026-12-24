// offseason_requests.js — RECEIVES owners' offseason contract requests (tag/untag, extension, restructure, rookie option)
// for the season the server is told to collect for. It accepts nothing: it reads MFL, writes only ups_settings, and has
// no path to an MFL import, Discord or a contract table. Bridge until the permanent pending-transactions system opens.
//
// Records, all in ups_settings. Written once (INSERT … DO NOTHING); nothing here updates or deletes one:
//   offseason_request:<league>:<season>:<team>:<submission id>      what was asked, the receipt number, the server's time
//   offseason_withdrawal:<same>                                     the owner took it back, and when
//   offseason_check:<same>                                          whether MFL showed the player on the team
// The submission ID comes from the page, one per opening of the form: a double tap or retry carries the same ID and is the
// same request; asking again after a withdrawal carries a new ID and is a new request with its own time.
//
// Settings (wrangler.toml; anything unset or malformed = closed):
//   OFFSEASON_REQUEST_SEASON                    the season the contracts start in, e.g. "2027"
//   OFFSEASON_REQUEST_<TYPE>_ENABLED            exactly "1" = on. TYPE: TAG | EXTENSION | RESTRUCTURE | ROOKIE_OPTION
//   OFFSEASON_REQUEST_<TYPE>_OPENS_AT           the opening instant in UTC, "2027-01-09T01:00:00Z"
//   OFFSEASON_REQUEST_<TYPE>_CLOSES_AT          the closing instant in UTC, after the opening. A type needs both.
// Both ends count as open: a request that arrives AT the closing instant is in time and one a millisecond later is late, as
// in the league's other deadline checks (contract_windows.js, mym_guard.js). What counts is when it arrived here.
//   OFFSEASON_REQUESTS_MOVED_TO                 set (a link or a page name) = closed here, and new requests are sent there
import { callerToken, commishKeyPresented, namedTargets, sessionTeam } from "./write_door.js";
import { homeLeagueId } from "./admin_authority.js";
import { termsOf, tooLarge, easternTime, MESSAGE_THE_COMMISSIONER } from "./contract_containment.js";

export const OFFSEASON_PATHS = Object.freeze({
  MINE: "/api/offseason-requests",
  ALL: "/api/offseason-requests/all",
  SUBMIT: "/api/offseason-requests/submit",
  WITHDRAW: "/api/offseason-requests/withdraw",
});
export const EXPORT_FORMAT = "ups-offseason-requests/1";
const TYPES = Object.freeze({ tag: "Tag or untag", extension: "Extension", restructure: "Restructure", rookie_option: "Rookie option" });
const TYPE_OF = Object.freeze({ tag: "tag", untag: "tag", extension: "extension", restructure: "restructure", rookie_option: "rookie_option" });

// Limits on SPEED only, never on how many requests a team has: waiting always clears them, so neither can become a league
// rule. Both are far above what a person can send by hand. Retries and withdrawals are never counted.
export const BURST_LIMIT = 30, BURST_MS = 60 * 1000;
export const DAY_LIMIT = 500, DAY_MS = 24 * 3600 * 1000;
/** Past this many open requests the commissioner's list points the team out. Nothing is refused. */
export const ALERT_OPEN = 60;

const s = (v) => (v == null ? "" : String(v).trim());
const pad4 = (v) => { const d = s(v).replace(/\D/g, ""); return d ? d.padStart(4, "0").slice(-4) : ""; };
const SUBMISSION_ID = /^[A-Za-z0-9_-]{8,64}$/;
const RECEIPT = /^UPS(\d\d)-[0-9A-Z]{5}-[0-9A-Z]{5}$/;

// ── Settings ──
const instant = (v) => {
  const t = s(v);
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(t)) return null;
  const ms = Date.parse(t);
  return Number.isFinite(ms) && new Date(ms).toISOString() === t.replace("Z", ".000Z") ? ms : null;   // Feb 30 is not a date
};
export function readSettings(env) {
  const e = env || {};
  const season = /^20\d\d$/.test(s(e.OFFSEASON_REQUEST_SEASON)) ? s(e.OFFSEASON_REQUEST_SEASON) : "";
  const types = {};
  for (const type of Object.keys(TYPES)) {
    const name = `OFFSEASON_REQUEST_${type.toUpperCase()}`;
    const enabled = s(e[`${name}_ENABLED`]) === "1", opensAt = instant(e[`${name}_OPENS_AT`]), closesAt = instant(e[`${name}_CLOSES_AT`]);
    const dated = opensAt !== null && closesAt !== null && closesAt > opensAt;
    types[type] = { on: !!season && enabled && dated, opensAt, closesAt, misdated: enabled && !dated };
  }
  return { season, types, movedTo: s(e.OFFSEASON_REQUESTS_MOVED_TO) };
}
/** Where a switched-on type stands at this instant. */
const phase = (t, atMs) => (atMs < t.opensAt ? "not_open_yet" : atMs <= t.closesAt ? "open" : "past_closing");
/** "Jan 8, 2027, 8:00 PM ET"; the seconds are shown when there are any, so 11:59:59 PM never reads as 11:59 PM. */
const clockTime = (ms) => new Date(ms).toLocaleString("en-US", { timeZone: "America/New_York", month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", ...(ms % 60000 ? { second: "2-digit" } : {}) }) + " ET";
const isoOrNull = (ms) => (ms === null ? null : new Date(ms).toISOString());
const timesOf = (t) => ({ opens_at_utc: isoOrNull(t.opensAt), opens_at_et: t.opensAt === null ? null : clockTime(t.opensAt), closes_at_utc: isoOrNull(t.closesAt), closes_at_et: t.closesAt === null ? null : clockTime(t.closesAt) });

// ── Answers. `accepted` is false in every one of them: there is no accept here. ──
const refuse = (http, code, message, extra) => ({ http, body: { ok: false, status: "refused", code, saved: false, accepted: false, message, ...(extra || {}) } });
const NOT_SAVED = "This request was NOT saved.";
/** Not saved while requests are open: say so, and how the owner keeps their time (the commissioner's 2026-12-01 ruling).
 *  Only while they're open: before the opening or after the closing a message keeps no time, so `closed` always answers first. */
const lost = (http, code, why, extra) => refuse(http, code, `${why} ${NOT_SAVED} ${MESSAGE_THE_COMMISSIONER}`, extra);
/** This tap wasn't saved, and we couldn't look for an earlier tap of the same form: that one may be, so say only what we know. */
const EARLIER = "If you had already sent it, it will be in your list of requests.";
const lostUnchecked = (http, code, why) => refuse(http, code, `${why} This tap was NOT saved. ${EARLIER} ${MESSAGE_THE_COMMISSIONER}`, { earlier_unknown: true });
/** The save was sent and we couldn't read it back: it may be there or not. `saved` is null, never false, because false would be a claim. */
const unconfirmed = () => ({ http: 503, body: { ok: false, status: "unconfirmed", code: "not_confirmed", saved: null, accepted: false,
  message: `We couldn't confirm this was saved. Tap Submit again to check: it won't count twice. If it keeps failing: ${MESSAGE_THE_COMMISSIONER}` } });
const NO_SEASON = refuse(403, "closed", "Offseason requests aren't open. Nothing was saved.");
/** The write door's own refusals, worded for these routes. */
export const doorRefusal = (body) => ({ ...(body || {}), saved: false, accepted: false, message: `${s(body && body.message)} ${NOT_SAVED}`.trim() });

/** Is this type open at this instant? null = open, else the refusal. */
function closedNow(cfg, type, atMs) {
  if (cfg.movedTo) return refuse(410, "moved", `Requests are now made here: ${cfg.movedTo}. Nothing was saved on this page.`, { moved_to: cfg.movedTo });
  if (!cfg.season) return NO_SEASON;
  const t = cfg.types[type];
  if (!t.on) return refuse(403, "type_off", `${TYPES[type]} requests aren't open. Nothing was saved.`);
  const now = phase(t, atMs);
  if (now === "not_open_yet") return refuse(403, now, `${TYPES[type]} requests open ${clockTime(t.opensAt)}. Nothing was saved.`, timesOf(t));
  if (now === "past_closing") return refuse(403, now, `${TYPES[type]} requests closed ${clockTime(t.closesAt)}. This one arrived after that, so nothing was saved.`, timesOf(t));
  return null;
}
/** Closed, and we couldn't look for an earlier tap of the same form: that one may be saved, so don't say it isn't. */
const closedUnchecked = (closed) => (closed.body.code === "not_open_yet" ? closed
  : { http: closed.http, body: { ...closed.body, earlier_unknown: true, message: `${closed.body.message} We couldn't check whether you had already sent it. ${EARLIER}` } });

// ── Who is asking: MFL's answer about this session, never a team the page names ──
const WHO_SAYS = {
  unauthenticated: "Sign in to MFL first.",
  session_expired: "Your MFL sign-in expired. Sign in again.",
  identity_unavailable: "We couldn't reach MFL to confirm who you are.",
  forbidden: "MFL didn't show a team in this league for your sign-in.",
};
async function whoIs(d) {
  const token = callerToken(d.request, d.url);
  if (!token) return { ok: false, http: 401, code: "unauthenticated" };
  const act = await d.activeSeason().catch(() => null);
  if (!act || !act.ok) return { ok: false, http: 503, code: "identity_unavailable" };
  const season = String(act.season);
  const who = await sessionTeam({ token, env: d.env, season, fetchImpl: d.fetchImpl });
  return who.ok ? { ...who, season } : who;
}
/** The configured season must be this one or the next: a setting left over from another year is closed, not used. */
const seasonFits = (cfg, activeSeason) => [0, 1].includes(Number(cfg.season) - Number(activeSeason));

// ── Storage ──
const key = (record, league, season, fid, id) => `offseason_${record}:${league}:${season}:${fid ? `${fid}:` : ""}${id || ""}`;
const range = (prefix) => [prefix, prefix + "￿"];          // on the primary key, so only these rows are read
const noTable = (e) => /no such table/i.test(s(e && e.message));

async function readOne(db, k) {
  try {
    const row = await db.prepare("SELECT value FROM ups_settings WHERE key = ?").bind(k).first();
    return row ? JSON.parse(row.value) : null;
  } catch (e) { if (noTable(e)) return null; throw e; }
}

/** Every request of a team (or, with no team, of the league) with its withdrawal and roster check, in arrival order. One statement, one moment. Throws when unreadable. */
async function readRequests(db, league, season, fid) {
  const part = "SELECT key, value FROM ups_settings WHERE key >= ? AND key < ?";
  const prefixes = ["request", "withdrawal", "check"].map((r) => key(r, league, season, fid));
  let rows;
  try { rows = (await db.prepare(`${part} UNION ALL ${part} UNION ALL ${part}`).bind(...prefixes.flatMap(range)).all()).results; }
  catch (e) { if (noTable(e)) return []; throw e; }
  if (!Array.isArray(rows)) throw new Error("requests_unreadable");
  const by = { request: new Map(), withdrawal: new Map(), check: new Map() };
  for (const r of rows) { const m = /^offseason_(request|withdrawal|check):(.+)$/.exec(r.key); by[m[1]].set(m[2], JSON.parse(r.value)); }
  return [...by.request].map(([id, request]) => ({ request, withdrawal: by.withdrawal.get(id) || null, check: by.check.get(id) || null }))
    .sort((a, b) => a.request.submitted_at_utc.localeCompare(b.request.submitted_at_utc) || a.request.receipt.localeCompare(b.request.receipt));
}

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";            // no I, L, O or U: it is read aloud and typed
async function receiptFor(k, season) {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(k)));
  const c = [...h.slice(0, 10)].map((b) => ALPHABET[b & 31]).join("");
  return `UPS${season.slice(2)}-${c.slice(0, 5)}-${c.slice(5)}`;
}

/** Save one request. Answers { saved } only with the row read back; { limit } when the team is sending too fast; { unknown } when a save was sent and
 *  couldn't be found: a save that timed out can still land after the read-back. Throws only when nothing was sent (no table could be made). */
async function saveRequest(db, k, prefix, record, atMs) {
  const [lo, hi] = range(prefix);
  const ago = (ms) => new Date(atMs - ms).toISOString();
  // the counts are part of the insert, so requests arriving together can't slip past them
  const insert = () => db.prepare(`INSERT INTO ups_settings (key, value, updated_at)
      SELECT ?, ?, ? FROM (SELECT COUNT(*) AS day, COALESCE(SUM(updated_at >= ?), 0) AS burst FROM ups_settings WHERE key >= ? AND key < ? AND updated_at >= ?)
      WHERE burst < ? AND day < ? ON CONFLICT(key) DO NOTHING`)
    .bind(k, JSON.stringify(record), record.submitted_at_utc, ago(BURST_MS), lo, hi, ago(DAY_MS), BURST_LIMIT, DAY_LIMIT).run();
  let failed = null;
  try { await insert(); }
  catch (e) {
    if (noTable(e)) {   // a database that has never stored a setting (the worker creates it the same way elsewhere)
      await db.prepare("CREATE TABLE IF NOT EXISTS ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)").run();
      try { await insert(); } catch (again) { failed = again; }
    } else failed = e;                                           // it may still have landed: the read below decides
  }
  let row;
  try { row = await readOne(db, k); }
  catch (e) { console.error("[offseason-request] read-back:", s(e && e.message)); return { unknown: true }; }
  if (row) return { saved: row };
  if (failed) { console.error("[offseason-request] save:", s(failed && failed.message)); return { unknown: true }; }
  return { limit: true };                                        // the save ran, and its own counts kept the row out
}

/** Answers the row. Throws when it can't tell: a save that failed may still land after this read. */
const insertOnce = async (db, k, value, atIso) => {
  let failed = null;
  try { await db.prepare("INSERT INTO ups_settings (key, value, updated_at) VALUES (?, ?, ?) ON CONFLICT(key) DO NOTHING").bind(k, JSON.stringify(value), atIso).run(); }
  catch (e) { console.error("[offseason-request] insert:", s(e && e.message)); failed = e; }
  const row = await readOne(db, k);
  if (!row && failed) throw failed;
  return row;
};

// ── What the pages and the export show ──
const askedKey = (r) => JSON.stringify([r.kind, r.player_id || s(r.player_name).toLowerCase(), r.terms]);
const rosterCheck = (check) => (check && ["on_roster", "not_on_roster"].includes(check.roster) ? check.roster : "couldnt_check");
/** The owner's view of one request. */
function view({ request: r, withdrawal, check }) {
  return {
    receipt: r.receipt, submission_id: r.submission_id, target_season: r.target_season, kind: r.kind, type: r.type,
    player_id: r.player_id, player_name: r.player_name, terms: r.terms,
    status: withdrawal ? "withdrawn" : "submitted", accepted: false,
    submitted_at_utc: r.submitted_at_utc, submitted_at_et: easternTime(r.submitted_at_utc),
    withdrawn_at_utc: withdrawal ? withdrawal.withdrawn_at_utc : null, withdrawn_at_et: withdrawal ? easternTime(withdrawal.withdrawn_at_utc) : null,
    roster_check: rosterCheck(check), price_check: "not_checked",
  };
}
/** The commissioner's list, which is also the export: every field a permanent system needs to take each request in once, keyed by receipt. */
export function exportOf(entries, { league, season, atMs }) {
  const firstOpen = new Map(), open = {}, times = {};
  const requests = entries.map((e) => {
    const r = e.request, same = `${r.franchise_id}|${askedKey(r)}`;
    (times[r.franchise_id] ||= []).push(Date.parse(r.submitted_at_utc));
    if (!e.withdrawal) open[r.franchise_id] = (open[r.franchise_id] || 0) + 1;
    const twin = !e.withdrawal && firstOpen.get(same);
    if (!e.withdrawal && !twin) firstOpen.set(same, r.receipt);
    return { ...view(e), league_id: r.league_id, franchise_id: r.franchise_id, commissioner_own_team: !!r.commissioner_own_team, page_named: r.page_named || null,
      roster_checked_at_utc: e.check ? e.check.checked_at_utc : null, repeats_open_receipt: twin || null };
  });
  const alerts = [];
  for (const [fid, list] of Object.entries(times)) {                // list is in arrival order
    if ((open[fid] || 0) > ALERT_OPEN) alerts.push({ franchise_id: fid, code: "many_open", open: open[fid] });
    const hit = (n, ms) => list.some((t, i) => i >= n - 1 && t - list[i - n + 1] <= ms);
    if (hit(BURST_LIMIT, BURST_MS) || hit(DAY_LIMIT, DAY_MS)) alerts.push({ franchise_id: fid, code: "speed_limit_reached" });
  }
  return { format: EXPORT_FORMAT, league_id: league, target_season: season, generated_at_utc: new Date(atMs).toISOString(),
    count: requests.length, withdrawn_count: requests.filter((r) => r.status === "withdrawn").length, requests, alerts };
}

// ── Submit ──
function submittedAnswer(entry, first) {
  const v = view(entry);
  const note = v.roster_check === "not_on_roster" ? " MFL doesn't show this player on your team, so the commissioner will need to look at that."
    : v.roster_check === "couldnt_check" ? " We couldn't check your roster on MFL. The request is still saved, and it is marked for the commissioner." : "";
  return { http: first ? 201 : 200, body: { ok: true, status: "submitted", saved: true, accepted: false, already_received: !first, ...v,
    message: `Submitted. Not accepted. Received ${v.submitted_at_et}. Receipt ${v.receipt}. No contract has changed.${note}` } };
}

/** What the request lacks, in words, or "". Eligibility, price and limits are not judged here. */
function missing(b, asked) {
  if (!SUBMISSION_ID.test(s(b.submission_id))) return "This page didn't send a submission ID. Reload it and try again.";
  // a name alone is enough: when MFL's rosters can't be read, the page has no list to choose from
  if (!asked.player_id && asked.player_name.length < 3) return "Choose a player.";
  if (asked.kind === "extension" && !["1", "2"].includes(asked.terms.years)) return "Choose a 1-year or 2-year extension.";
  if (asked.kind === "restructure" && !asked.terms.year_salaries) return "Enter the new salary for each year.";
  return "";
}

/** Does MFL show this player on this team? Never an error: anything unreadable is "couldn't check". */
async function checkRoster(d, season, league, fid, pid) {
  if (!pid) return "couldnt_check";
  try {
    const res = await d.fetchImpl(`https://www48.myfantasyleague.com/${encodeURIComponent(season)}/export?TYPE=rosters&L=${encodeURIComponent(league)}&JSON=1`, { headers: { "User-Agent": "upsmflproduction-worker" } });
    const data = res.ok ? await res.json() : null;
    const list = (x) => (Array.isArray(x) ? x : x ? [x] : []);
    const team = list(data && data.rosters && data.rosters.franchise).find((f) => f && pad4(f.id) === fid);
    const players = list(team && team.player);
    if (!players.length) return "couldnt_check";
    return players.some((p) => s(p && p.id) === pid) ? "on_roster" : "not_on_roster";
  } catch (_) { return "couldnt_check"; }
}

async function submit(d, cfg, league, atMs) {
  if (!cfg.season) return closedNow(cfg, "", atMs);
  const named = await namedTargets(d.request, d.url);
  const b = await d.request.json().catch(() => null);
  const kind = s(b && b.kind).toLowerCase();
  if (!Object.prototype.hasOwnProperty.call(TYPE_OF, kind)) return refuse(400, "bad_request", `That request didn't say what to do. ${NOT_SAVED}`);
  const type = TYPE_OF[kind], closed = closedNow(cfg, type, atMs);

  const who = await whoIs(d);
  if (!who.ok) return closed ? closedUnchecked(closed) : lostUnchecked(who.http, who.code, WHO_SAYS[who.code] || WHO_SAYS.forbidden);
  if (!seasonFits(cfg, who.season)) return NO_SEASON;
  if (who.team === "0000") return refuse(403, "no_team", `The commissioner account has no team. ${NOT_SAVED}`);
  const db = d.env.UPS_MFL_DB, prefix = key("request", league, cfg.season, who.team), id = s(b.submission_id);
  const pid = s(b.player_id);
  const asked = { kind, player_id: /^\d{1,10}$/.test(pid) ? pid : "", player_name: s(b.player_name).slice(0, 80), terms: termsOf(b.terms && typeof b.terms === "object" ? b.terms : {}) };

  // A retry of a request that is already saved gets its first receipt back, whatever has closed since.
  if (SUBMISSION_ID.test(id)) {
    let entry;
    try {
      const request = await readOne(db, prefix + id);
      entry = request && { request, withdrawal: await readOne(db, key("withdrawal", league, cfg.season, who.team, id)), check: await readOne(db, key("check", league, cfg.season, who.team, id)) };
    } catch (_) { return closed ? closedUnchecked(closed) : lostUnchecked(503, "not_saved", "Something went wrong on our side."); }
    if (entry && askedKey(entry.request) !== askedKey(asked)) return refuse(409, "submission_id_used", `This form was already used for a different request. ${NOT_SAVED} Start a new request.`);
    if (entry && entry.withdrawal) return refuse(409, "already_withdrawn", `You withdrew this request ${easternTime(entry.withdrawal.withdrawn_at_utc)}. It was NOT submitted again. Start a new request to ask again.`);
    if (entry) return submittedAnswer(entry, false);
  }
  if (closed) return closed;
  const lacks = missing(b, asked);
  if (lacks) return refuse(400, "incomplete", `${lacks} ${NOT_SAVED}`);
  if (tooLarge(asked.terms)) return lost(413, "too_large", "This request carries more than we can keep.");

  const page = { seasons: [...named.seasons].filter((y) => y !== cfg.season), teams: [...named.teams].filter((t) => t !== who.team) };
  const k = prefix + id;
  const record = {
    v: 1, league_id: league, target_season: cfg.season, franchise_id: who.team, submission_id: id, receipt: await receiptFor(k, cfg.season),
    kind, type, player_id: asked.player_id, player_name: asked.player_name, terms: asked.terms, status: "submitted",
    submitted_at_utc: new Date(atMs).toISOString(),
    ...(who.isCommish ? { commissioner_own_team: true } : {}),
    ...(page.seasons.length || page.teams.length ? { page_named: page } : {}),   // not used for anything; shown to the commissioner
  };
  const looking = checkRoster(d, who.season, league, who.team, asked.player_id);   // alongside the save, which doesn't wait for it
  let out;
  try { out = await saveRequest(db, k, prefix, record, atMs); }
  catch (e) {
    console.error("[offseason-request] not saved:", s(e && e.message));
    return lost(503, "not_saved", "Something went wrong on our side. You can tap Submit again; it won't count twice.");
  }
  if (out.unknown) return unconfirmed();
  if (out.limit) return lost(429, "too_fast", "Your team is sending requests faster than we can take them. Wait a minute and tap Submit again.", { retry_after_seconds: 60 });
  if (askedKey(out.saved) !== askedKey(asked)) return refuse(409, "submission_id_used", `This form was already used for a different request. ${NOT_SAVED} Start a new request.`);
  const check = { v: 1, receipt: out.saved.receipt, roster: await looking, checked_at_utc: new Date(d.nowMs()).toISOString() };
  // The check is its own record. If it can't be saved, the request simply has none, which reads as "couldn't check".
  const kept = await insertOnce(db, key("check", league, cfg.season, who.team, id), check, check.checked_at_utc).catch(() => null);
  return submittedAnswer({ request: out.saved, withdrawal: null, check: kept }, out.saved.submitted_at_utc === record.submitted_at_utc);
}

// ── Withdraw: any time, whatever is closed, and never counted ──
async function withdraw(d, cfg, league, atMs) {
  const b = await d.request.json().catch(() => null);
  const receipt = s(b && b.receipt).toUpperCase(), m = RECEIPT.exec(receipt);
  const not = (http, code, why) => refuse(http, code, `${why} This request was NOT withdrawn.`);
  if (!m) return not(400, "bad_request", "That isn't a receipt number.");
  const who = await whoIs(d);
  const how = "You can also message the commissioner by Discord or text that you're withdrawing it.";
  if (!who.ok) return refuse(who.http, who.code, `${WHO_SAYS[who.code] || WHO_SAYS.forbidden} This request was NOT withdrawn. ${how}`);
  const db = d.env.UPS_MFL_DB, season = `20${m[1]}`;
  let entry, w, sent = false;
  try {
    entry = (await readRequests(db, league, season, who.team)).find((e) => e.request.receipt === receipt);
    if (!entry) return not(404, "not_found", "Your team has no request with that receipt number.");
    const k = key("withdrawal", league, season, who.team, entry.request.submission_id);
    sent = !entry.withdrawal;
    w = entry.withdrawal || await insertOnce(db, k, { v: 1, receipt, withdrawn_at_utc: new Date(atMs).toISOString() }, new Date(atMs).toISOString());
  } catch (e) { 
    console.error("[offseason-request] withdrawal:", s(e && e.message));
    // sent and not read back: it may have been withdrawn, so don't say it wasn't
    return sent ? { http: 503, body: { ok: false, status: "unconfirmed", code: "not_confirmed", saved: null, accepted: false, message: `We couldn't confirm this was withdrawn. Tap Withdraw again to check: the first time is kept. ${how}` } }
      : refuse(503, "not_saved", `Something went wrong on our side. This tap did NOT withdraw it. If you already had, it shows as withdrawn in your list. Try again. ${how}`);
  }
  if (!w) return refuse(503, "not_saved", `Something went wrong on our side. This request was NOT withdrawn. Try again. ${how}`);
  const v = view({ ...entry, withdrawal: w });
  return { http: 200, body: { ok: true, saved: true, ...v, ...(cfg.movedTo ? { moved_to: cfg.movedTo } : {}),
    message: `Withdrawn ${v.withdrawn_at_et}. Your first request and its time stay in the history.${cfg.movedTo ? ` Requests have moved to ${cfg.movedTo}. Check there that it shows as withdrawn.` : ""}` } };
}

// ── The owner's own list, and whether there is anything to show at all ──
/** Has any team asked for anything this season? Reads one row at most. Unreadable counts as yes, so nobody's saved request is hidden by it. */
async function anyRequest(db, league, season) {
  try { return !!(await db.prepare("SELECT 1 AS n FROM ups_settings WHERE key >= ? AND key < ? LIMIT 1").bind(...range(key("request", league, season))).first()); }
  catch (e) { return !noTable(e); }
}
const typesNow = (cfg, on, atMs) => (cfg.movedTo ? [] : on.map((t) => ({ type: t, label: TYPES[t], state: phase(cfg.types[t], atMs), ...timesOf(cfg.types[t]) })));
async function mine(d, cfg, league, atMs) {
  const hidden = { http: 200, body: { ok: true, visible: false } };
  if (!cfg.season) return hidden;                                // no MFL call and no database read while nothing is configured
  const on = Object.keys(TYPES).filter((t) => cfg.types[t].on);
  const anything = on.length > 0 || !!cfg.movedTo;
  if (!anything && !(await anyRequest(d.env.UPS_MFL_DB, league, cfg.season))) return hidden;   // nothing on and nothing ever asked: no MFL call
  const who = await whoIs(d);
  if (!who.ok && !anything) return hidden;
  if (!who.ok) {
    const body = { ok: false, visible: true, code: who.code, target_season: cfg.season, message: WHO_SAYS[who.code] || WHO_SAYS.forbidden };
    // MFL is down: how to keep a time, for the types open right now and no others, and only until the first of them closes.
    const open = cfg.movedTo || who.http !== 503 ? [] : on.filter((t) => phase(cfg.types[t], atMs) === "open");
    if (who.http === 503) Object.assign(body, { now_utc: new Date(atMs).toISOString(), types: typesNow(cfg, on, atMs) });
    if (open.length) Object.assign(body, { while_open_until_utc: isoOrNull(Math.min(...open.map((t) => cfg.types[t].closesAt))),
      while_open: `We can't take a request until we can. For what is open now (${[...new Set(open.map((t) => cfg.types[t].closesAt))].map((end) => `${open.filter((t) => cfg.types[t].closesAt === end).map((t) => TYPES[t]).join(", ")}, until ${clockTime(end)}`).join("; ")}): ${MESSAGE_THE_COMMISSIONER}` });
    return { http: who.http, body };
  }
  if (!seasonFits(cfg, who.season) || who.team === "0000") return hidden;
  let requests = null;
  try { requests = (await readRequests(d.env.UPS_MFL_DB, league, cfg.season, who.team)).map(view).reverse(); }
  catch (e) { console.error("[offseason-request] list:", s(e && e.message)); }
  if (!anything && !(requests && requests.length)) return hidden;
  return { http: 200, body: { ok: true, visible: true, target_season: cfg.season, franchise_id: who.team, moved_to: cfg.movedTo || null, now_utc: new Date(atMs).toISOString(),
    types: typesNow(cfg, on, atMs),
    requests, ...(requests ? {} : { requests_error: "We couldn't read your requests just now. That doesn't mean there are none." }) } };
}

async function all(d, cfg, league, atMs) {
  const asked = s(d.url.searchParams.get("target_season"));       // an earlier season's requests stay readable after the setting moves on
  const season = /^20\d\d$/.test(asked) ? asked : cfg.season;
  if (!season) return { http: 200, body: { ok: true, configured: false, requests: [] } };
  if (!commishKeyPresented(d.request, d.url, d.env)) {
    const who = await whoIs(d);
    if (!who.ok) return { http: who.http, body: { ok: false, code: who.code, message: WHO_SAYS[who.code] || WHO_SAYS.forbidden } };
    if (!who.isCommish) return { http: 403, body: { ok: false, code: "commissioner_only", message: "Only the commissioner can see this." } };
  }
  try {
    const entries = await readRequests(d.env.UPS_MFL_DB, league, season, "");
    const settings = { moved_to: cfg.movedTo || null, types: Object.keys(TYPES).map((t) => ({ type: t, label: TYPES[t], on: cfg.types[t].on, state: cfg.types[t].on ? phase(cfg.types[t], atMs) : "off", misdated: cfg.types[t].misdated, ...timesOf(cfg.types[t]) })) };
    return { http: 200, body: { ok: true, configured: true, settings, ...exportOf(entries, { league, season, atMs }) } };
  } catch (e) {
    console.error("[offseason-request] export:", s(e && e.message));
    return { http: 503, body: { ok: false, code: "unreadable", message: "The requests couldn't be read just now. That doesn't mean there are none." } };
  }
}

/**
 * @param d { request, url, env, activeSeason() → {ok, season}, fetchImpl (time-limited; used only for MFL reads), nowMs() }
 * @returns null for any other path, else { http, body }
 */
export async function handleOffseasonRequests(d) {
  const path = d.url.pathname, method = d.request.method;
  if (!Object.values(OFFSEASON_PATHS).includes(path)) return null;
  const atMs = d.nowMs();                                        // when it ARRIVED: before MFL or the database is asked anything
  const cfg = readSettings(d.env), league = homeLeagueId(d.env);
  if (path === "/api/offseason-requests/submit" && method === "POST") return submit(d, cfg, league, atMs);
  if (path === "/api/offseason-requests/withdraw" && method === "POST") return withdraw(d, cfg, league, atMs);
  if (path === "/api/offseason-requests" && method === "GET") return mine(d, cfg, league, atMs);
  if (path === "/api/offseason-requests/all" && method === "GET") return all(d, cfg, league, atMs);
  return { http: 405, body: { ok: false, code: "method_not_allowed" } };
}
