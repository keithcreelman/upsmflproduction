// What the live rooms' tests share: a local database with the rooms' tables, a clock that only moves when told, and the routes with everything outside them made up.
// No test here can reach a network: MFL is tests/fixtures/made_up_mfl.mjs or a saved public answer, and the database is SQLite in memory.
import { makeD1, applyMigrations } from "./d1_sqlite.mjs";
import { handleRooms } from "../../worker/src/live_rooms/routes.js";
export const LEAGUE = "74598";
export const TEAMS = Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(4, "0"));
export const ET = (text) => Date.parse(`${text}:00-04:00`);
export const CALENDAR_2027 = { rookie_draft_at: "2027-05-30T12:00", era_open_at: "2027-05-31T06:00", era_close_at: "2027-06-05T06:00", faa_open_at: "2027-07-31T12:00", faa_nom_deadline_at: "2027-08-09T23:59", faa_close_at: "2027-08-11T12:00", contract_deadline_at: "2027-09-05T23:59" };
/** The league's own tables the rooms read: the expired rookies, the cuts, and every record of a contract being changed. */
export const CONTRACT_TABLES = ["0029_tag_submissions.sql", "0034_extension_submissions.sql", "0047_restructure_submissions.sql", "0054_era_pool.sql", "0056_ups_drop_events.sql", "0074_mym_submissions.sql", "0103_auction_contract_finalizations.sql"];
/** The log of the commissioner's own contract changes. The worker makes it with the first one (ensureSalaryChangeLogTable), so it is in no migration. */
export const changeLog = (db) => db.raw.exec(`CREATE TABLE IF NOT EXISTS salary_change_log (id INTEGER PRIMARY KEY AUTOINCREMENT, created_ts TEXT NOT NULL, endpoint TEXT NOT NULL, league_id TEXT, season TEXT, dry_run INTEGER NOT NULL DEFAULT 0, player_id TEXT,
  ${["before", "after"].flatMap((x) => ["salary", "contract_status", "contract_year", "contract_info"].map((c) => `${x}_${c} TEXT`)).join(", ")}, landed INTEGER, import_status INTEGER, notes TEXT); CREATE INDEX IF NOT EXISTS idx_salary_change_log_lookup ON salary_change_log (league_id, season, player_id, created_ts)`);
/** D1 runs a batch as one transaction with nothing else in between. The shared stand-in waits between its statements, so two batches at once would run into each other. */
function wholeBatches(db) {
  const prepare = db.prepare;
  db.prepare = (sql) => { const made = prepare(sql), plain = { ...made, sql, args: [] }; plain.bind = (...args) => ({ ...made.bind(...args), sql, args }); return plain; };
  db.batch = async (list) => {
    db.raw.exec("BEGIN");
    try {
      const out = list.map(({ sql, args }) => { db.log.push({ sql, args }); if (db.opts.beforeRun) db.opts.beforeRun(sql, args, db.raw); return { success: true, meta: { changes: Number(db.raw.prepare(sql).run(...args).changes) } }; });
      db.raw.exec("COMMIT"); return out;
    } catch (e) { db.raw.exec("ROLLBACK"); throw e; }
  };
  return db;
}
export function database(calendar, { season = "2027", migrations = ["0185_live_rooms.sql"] } = {}) {
  const db = wholeBatches(makeD1({}));
  applyMigrations(db, [...CONTRACT_TABLES, ...migrations]); changeLog(db);
  db.raw.exec("CREATE TABLE IF NOT EXISTS ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)");
  if (calendar) db.raw.prepare("INSERT INTO ups_settings VALUES ('auction_calendar', ?, 'x')").run(JSON.stringify({ season, faa: calendar }));
  return db;
}
export const switchOn = (db, on = 1, blocked = []) => db.raw.prepare("INSERT OR REPLACE INTO room_switch VALUES (?,?,?,1,'0008')").run(LEAGUE, on, JSON.stringify(blocked));
export const poolAdd = (db, season, players) => { for (const p of players) db.raw.prepare("INSERT INTO ups_era_pool (season, league_id, player_id, snapshot_at_utc) VALUES (?,?,?,'x')").run(season, LEAGUE, p); };
export const dropAdd = (db, season, team, player, status, years) => {
  const cols = db.raw.prepare("PRAGMA table_info(ups_drop_events)").all().filter((c) => c.notnull && c.dflt_value === null && !c.pk).map((c) => c.name);
  const row = { season, league_id: LEAGUE, franchise_id: team, player_id: player, dropped_at_unix: 1800000000, pre_drop_contract_status: status, pre_drop_contract_year: years };
  for (const c of cols) if (!(c in row)) row[c] = "x";
  db.raw.prepare(`INSERT INTO ups_drop_events (${Object.keys(row).join(",")}) VALUES (${Object.keys(row).map(() => "?").join(",")})`).run(...Object.values(row));
};
/** One record of a contract being changed, in one of the league's own tables. at: as that table writes a time. more: its other columns. */
export const changeAdd = (db, table, season, player, at, more = {}) => {
  const info = db.raw.prepare(`PRAGMA table_info(${table})`).all(), when = table === "salary_change_log" ? "created_ts" : table === "ups_auction_contract_finalizations" ? "finalized_at_unix" : info.some((c) => c.name === "requested_at_utc") ? "requested_at_utc" : "submitted_at_utc";
  const row = { season, league_id: LEAGUE, player_id: player, [when]: at, ...more }; for (const c of info) if (c.notnull && c.dflt_value === null && !(c.name in row) && c.name !== "id") row[c.name] = "x";
  db.raw.prepare(`INSERT INTO ${table} (${Object.keys(row).join(",")}) VALUES (${Object.keys(row).map(() => "?").join(",")})`).run(...Object.values(row));
};
/**
 * The worker's own daily copies of MFL's rosters, one a day, as its nightly job stores them. contracts: player → [team, contract status, years left, that season included].
 * days: which mornings there is a copy for. The first after the 2026 season is January 5, 2027. at: when each was made, or null when the bucket doesn't say.
 */
export function copiesOf(contracts = {}, { days = ["2027-01-05"], season = "2026", teams = TEAMS, league = LEAGUE, empty = null, at = "2027-01-05T09:05:20Z" } = {}) {
  const franchise = teams.map((id, i) => ({ id, player: [{ id: String(99001 + i), status: "ROSTER", salary: "1000", contractStatus: "Vet-FAA", contractYear: "1" }] }));
  for (const [id, [team, status, years]] of Object.entries(contracts)) franchise.find((f) => f.id === team).player.push({ id, status: "ROSTER", salary: "1000", contractStatus: status, contractYear: years === null ? "" : String(years) });
  for (const f of franchise) if (f.id === empty) f.player = [];
  const asked = [], text = JSON.stringify({ version: "1.0", rosters: { franchise } });
  return { asked, get: async (key) => { asked.push(key); return days.some((day) => key === `snapshots/${day}/rosters.json`) ? { text: async () => text, customMetadata: { season, mfl_league_id: league }, ...(at === null ? {} : { uploaded: new Date(at) }) } : null; } };
}
/**
 * w: {db, now: () => ms, mfl (a made-up MFL) or read(season, type, params), season, level, send, ownPage}
 * → rooms(method, path, {as: team or null, body}) → {status, body}
 */
export function roomsWith(w) {
  const memo = new Map();
  return async (method, path, { as = null, body, cache = null } = {}) => {
    const url = new URL(`https://worker.test/api/rooms/${path}`);
    const r = await handleRooms({
      env: { UPS_MFL_DB: w.db, LIVE_ROOMS: w.level === undefined ? "actions" : w.level, LEAGUE_ID: LEAGUE, UPS_MFL_BACKUPS: w.copies === undefined ? (w.db && w.db.copies) || copiesOf() : w.copies }, url, path: url.pathname, nowMs: w.now, memo, cache, random: w.random || (() => 0.5), mflWaitMs: w.mflWaitMs, sendWaitMs: w.sendWaitMs,
      request: { method, json: async () => { if (body === undefined) throw new Error("no body"); return typeof body === "string" ? JSON.parse(body) : structuredClone(body); } },
      activeSeason: async () => ({ ok: true, season: w.season || "2027" }),
      signedIn: async () => (as ? { league: LEAGUE, season: w.season || "2027", fid: as } : { refusal: { http: 401, body: { ok: false, status: "refused", reason: "unauthenticated", message: "Sign in to MFL to see this." } } }),
      mfl: w.read || ((season, type, params) => w.mfl.read(type, params, season)),
      ownPage: w.ownPage || ((who) => (w.mfl ? w.mfl.ownPage(who.fid) : null)),
      send: w.send === undefined ? (r) => w.mfl.send(r) : w.send,
    });
    return { status: r.http, body: r.body };
  };
}
