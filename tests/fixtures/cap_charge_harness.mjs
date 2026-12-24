// The real worker, its real D1 tables, and an MFL that behaves like MFL's salaryAdj import: it only ADDS rows, never replaces one
// and never notices a repeat. Used by salary_adj_single_send.test.mjs. Nothing leaves the process.
//
// What a test can do to MFL (M) and D1 (db):
//   M.onSend   (n, rows) → { status, text, apply, lag, lost, hang }   n = 1 for the first import
//                apply: false = MFL did nothing with it          lag: true = applied, but the list doesn't show it until M.catchUp()
//                lost: true = applied, and the answer never came  hang: "before" | "after" = the worker dies there
//   M.kickoff  the first kickoff MFL's NFL schedule gives (it has none unless a test sets it)
//   M.list     "ok" | "down" (503) | "no_list" (200 without a list) | "error" (200 with MFL's error text)
//   db.before / db.after   (sql, args) → may throw (D1 failed) or return dead() (the worker died there)
// Every network call waits a random moment (seeded), so simultaneous runs interleave differently per seed.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { makeD1, applyMigrations } from "./d1_sqlite.mjs";
await import("./register_md_loader.mjs");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
export const loadWorker = async (file) => (await import(pathToFileURL(path.resolve(file)).href)).default;
// CAP_CHARGE_WORKER: run the same scenarios against another copy of the worker (main's, to see what it did before).
export const worker = await loadWorker(process.env.CAP_CHARGE_WORKER || path.join(ROOT, "worker/src/index.js"));

const RealDate = Date;
export const clock = { now: RealDate.parse("2026-06-15T16:00:00Z") };
globalThis.Date = class extends RealDate {
  constructor(...a) { super(...(a.length ? a : [clock.now])); }
  static now() { return clock.now; }
};
export const at = (iso) => { clock.now = RealDate.parse(iso); };
export const minutes = (n) => { clock.now += n * 60000; };

let seed = 1;
export const reseed = (n) => { seed = n * 7919 + 1; };
export const rnd = () => { seed = (seed * 48271) % 2147483647; return seed / 2147483647; };
const pause = () => new Promise((r) => setTimeout(r, Math.floor(rnd() * 3)));
export const dead = () => new Promise(() => {});

const L = "74598";
const TEAMS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(4, "0"));
export let M;
export function newMfl(over) {
  M = { adj: [], late: [], sends: [], discord: 0, onSend: () => ({}), list: "ok", report: [], reads: 0, ...(over || {}) };
  M.catchUp = () => { M.adj.push(...M.late.splice(0)); };
  M.byHand = (franchise_id, amount, description) => M.adj.push({ franchise_id, amount: String(amount), description });
  return M;
}
// All rows MFL holds, shown yet or not. What the league's cap would really be charged.
export const charged = () => M.adj.concat(M.late).map((r) => `${r.franchise_id} ${r.amount} ${r.description}`).sort();
export const total = () => M.adj.concat(M.late).length;

const res = (body, status = 200) => new Response(typeof body === "string" ? body : JSON.stringify(body), { status, headers: { "content-type": typeof body === "string" ? "text/xml" : "application/json" } });
const unxml = (t) => t.replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
globalThis.fetch = async (input, init) => {
  const u = new URL(typeof input === "string" ? input : input.url), my = M;
  await pause();
  if (u.hostname === "keithcreelman.github.io") return res({ rows: my.report });
  if (u.hostname === "discord.com") { my.discord += 1; return res({ id: "1" }); }
  if (!/myfantasyleague\.com$/.test(u.hostname)) throw new Error("unexpected call to " + u.hostname);
  if (/\/import$/.test(u.pathname)) {
    const form = new URLSearchParams(String(init?.body || u.search));
    if (form.get("TYPE") !== "salaryAdj") throw new Error("unexpected import " + form.get("TYPE"));
    const rows = [...(form.get("DATA") || "").matchAll(/<salary_adjustment\s+franchise_id="(\d+)"\s+amount="(-?[\d.]+)"\s+explanation="([^"]*)"/g)].map((m) => ({ franchise_id: m[1], amount: m[2], description: unxml(m[3]) }));
    my.sends.push(rows);
    const how = my.onSend(my.sends.length, rows) || {};
    if (how.hang === "before") return dead();
    if (how.apply !== false) (how.lag ? my.late : my.adj).push(...rows);
    if (how.hang === "after") return dead();
    if (how.lost) throw new Error("The operation was aborted due to timeout");
    await pause();
    return res(how.text == null ? "<status>OK</status>" : how.text, how.status || 200);
  }
  const type = u.searchParams.get("TYPE");
  if (type === "salaryAdjustments") {
    my.reads += 1;
    if (my.list === "down") return res({ error: "down" }, 503);
    if (my.list === "error") return res({ error: { $t: "API Key Validation Failed" } });
    if (my.list === "no_list") return res({ version: "1.0" });
    return res({ salaryAdjustments: my.adj.length ? { salaryAdjustment: my.adj.length === 1 ? my.adj[0] : my.adj.map((r) => ({ ...r })) } : {} });
  }
  if (type === "league") return res({ league: { id: L, franchises: { franchise: TEAMS.map((id) => ({ id, name: `Team ${id}`, email: `${id}@ups.test` })) } } });
  if (type === "nflSchedule" && my.kickoff) return res({ nflSchedule: { week: u.searchParams.get("W"), matchup: [{ kickoff: String(my.kickoff) }] } });
  if (type === "myfranchise") return res({ franchise: { id: "0000" } });
  return res({ error: "no such export in this test: " + type }, 503);
};

const MIGRATIONS = ["0053_deadline_lock_log.sql", "0056_ups_drop_events.sql", "0097_faa_nom_compliance.sql", "0125_drop_events_cap_season.sql", "0127_drop_events_capfree_review.sql",
  "0128_faa_extra_nomination_ladder.sql", "0166_drop_events_pricing_audit.sql", "0167_trade_settlement_sweep.sql"];
export function newDb() {
  const d1 = makeD1({});
  for (const f of MIGRATIONS) {
    // one statement at a time (a trigger has its own semicolons): a migration may also touch a table this test doesn't have
    let sql = "";
    for (const part of fs.readFileSync(path.join(ROOT, "worker/migrations", f), "utf8").replace(/--[^\n]*/g, "").split(";")) {
      sql += part + ";";
      if (!sql.replace(/;/g, "").trim()) { sql = ""; continue; }
      try { d1.raw.exec(sql); sql = ""; } catch (e) { if (/incomplete input/.test(e.message)) continue; if (!/no such table/.test(e.message)) throw e; sql = ""; }
    }
  }
  const prepare = d1.prepare.bind(d1);
  d1.before = null; d1.after = null; d1.writes = [];
  const wrap = (sql, args, st) => Object.fromEntries(["first", "all", "run"].map((k) => [k, async () => {
    await pause();
    if (d1.before) await d1.before(sql, args);
    const r = await st[k]();
    if (k === "run" && r.meta.changes > 0 && !/^\s*CREATE/i.test(sql)) d1.writes.push(sql);
    if (d1.after) await d1.after(sql, args);
    return r;
  }]));
  d1.prepare = (sql) => { const st = prepare(sql); return { bind: (...a) => wrap(sql, a, st.bind(...a)), ...wrap(sql, [], st) }; };
  return d1;
}
export const newEnv = (db, over) => ({ UPS_MFL_DB: db, COMMISH_API_KEY: "admin", MFL_COOKIE: "COMMISH", MFL_APIKEY: "k", LEAGUE_ID: L, YEAR: "2026",
  FA_AUCTION_START_AT: String(RealDate.parse("2026-07-25T16:00:00Z") / 1000), AUCTION_FAA_PENALTIES_ENABLED: "1", DISCORD_BOT_TOKEN: "bot", ...(over || {}) });

export async function post(env, route, body, w = worker) {
  const r = await w.fetch(new Request(`https://w.test${route}?L=${L}&YEAR=2026&APIKEY=admin`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ season: "2026", league_id: L, ...(body || {}) }) }),
    env, { waitUntil() {}, passThroughOnException() {} });
  const text = await r.text();
  let json = null; try { json = JSON.parse(text); } catch (_) { /* not JSON */ }
  return { status: r.status, json, text };
}
// A run whose worker dies never answers. Give it time to get as far as it will, then move on.
export const abandoned = async (p) => { p.catch(() => {}); await new Promise((r) => setTimeout(r, 150)); };

let n = 0;
export function addDrop(db, o = {}) {
  n += 1;
  const r = { player_id: String(20000 + n), player_name: `Player${n}, Test`, franchise_id: "0001", penalty_amount: 5000, dropped: RealDate.parse("2026-06-01T12:00:00Z") / 1000 + n, penalty_basis: "guarantee_minus_earned", season: "2026", ...o };
  const key = o.ledger_key || `${r.player_id}_${r.dropped}`;
  db.raw.prepare(`INSERT INTO ups_drop_events (season, league_id, player_id, player_name, franchise_id, dropped_at_unix, dropped_at_iso, penalty_amount, penalty_basis, ledger_key, detected_at_utc, capfree_review_status)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).run(r.season, L, r.player_id, r.player_name, r.franchise_id, r.dropped, new RealDate(r.dropped * 1000).toISOString(), r.penalty_amount, r.penalty_basis, key, "2026-06-01T12:05:00Z", r.capfree || null);
  return key;
}
export function addFine(db, o = {}) {
  const r = { fid: "0002", et_day: "2026-07-28", offense_no: 1, amount_k: 3, applies: 2026, kind: "miss", ...o };
  const id = `2026|${L}|${r.fid}|${r.et_day}|${r.applies}${r.kind === "miss" ? "" : "|" + r.kind}`;
  db.raw.prepare("INSERT INTO ups_faa_nom_penalties (penalty_id, season, league_id, fid, et_day, offense_no, amount_k, applies_to_season, kind, created_at_utc) VALUES (?,2026,?,?,?,?,?,?,?,'2026-07-28 12:00:00')").run(id, L, r.fid, r.et_day, r.offense_no, r.amount_k, r.applies, r.kind);
  return id;
}
export const drops = (db) => db.raw.prepare("SELECT * FROM ups_drop_events ORDER BY id").all().map((r) => ({ ...r }));
export const drop = (db, key) => ({ ...db.raw.prepare("SELECT * FROM ups_drop_events WHERE ledger_key = ?").get(key) });
export const fines = (db) => db.raw.prepare("SELECT * FROM ups_faa_nom_penalties ORDER BY penalty_id").all().map((r) => ({ ...r }));
export const locks = (db) => db.raw.prepare("SELECT season, league_id, event_key, completed_at_utc, details_json FROM ups_deadline_lock_log ORDER BY id").all().map((r) => ({ ...r }));

export const CUTS = "/admin/drops/post-mfl", ROUND = "/admin/drops/reconcile-post", FINES = "/admin/auction/post-rule2-fines", BY_HAND = "/admin/add-salary-adjustment", IMPORT = "/admin/import-drop-penalties";
