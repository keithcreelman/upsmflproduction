// A made-up league for the carried-charge tests: the REAL worker over the real migrations (in-memory SQLite), and a fake MFL
// that keeps one salary-adjustment list per season, keeps each note exactly, and ADDS every row it is sent, duplicates
// included, as the real one does. No network.
import { makeWorkerEnv, makeMfl, callWorker, ADMIN_KEY } from "./worker_harness.mjs";
import { applyMigrations } from "./d1_sqlite.mjs";

export const unix = (iso) => Math.floor(Date.parse(iso) / 1000);
const D26 = "2026-07-25T12:00", D27 = "2027-07-24T12:00";

// One league: `season` is the ACTIVE season (the operator pin the worker reads), `dates` the season box of the League Calendar.
// `release` is CARRIED_CHARGES_POST_SEASON: carried money is sent only when it names the active season. `unset` leaves it out, as production is today.
export function league({ season = "2026", dates = "2026", fines = "1", rows = true, release = "2027", unset = false } = {}) {
  const env = makeWorkerEnv({ YEAR: season, AUCTION_FAA_PENALTIES_ENABLED: fines, DROP_TRACKER_POST_MFL: "1", ...(unset ? {} : { CARRIED_CHARGES_POST_SEASON: release }) });
  const db = env.UPS_MFL_DB;
  applyMigrations(db, ["0056_ups_drop_events.sql", "0125_drop_events_cap_season.sql", "0127_drop_events_capfree_review.sql",
    "0097_faa_nom_compliance.sql", "0128_faa_extra_nomination_ladder.sql", "0171_lineup_rulings.sql"]);
  db.raw.exec("CREATE TABLE IF NOT EXISTS ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)");
  const L = { env, db: db.raw, log: db.log, adj: { 2025: [], 2026: [], 2027: [], 2028: [] }, down: false, imports: [], other: [] };
  L.calendar = (y) => db.raw.prepare("INSERT INTO ups_settings VALUES ('auction_calendar', ?, 'x') ON CONFLICT(key) DO UPDATE SET value = excluded.value")
    .run(JSON.stringify({ season: y, faa: { faa_open_at: y === "2027" ? D27 : D26 } }));
  if (dates) L.calendar(dates);
  L.switchTo = (y) => { env.YEAR = y; };
  const mfl = L.mfl = makeMfl();
  mfl.install();
  const inner = globalThis.fetch;
  globalThis.fetch = async (u, i) => {
    const url = new URL(String(u)), year = (/^\/(\d{4})\//.exec(url.pathname) || [])[1];
    if (/myfantasyleague/.test(url.hostname) && year) {
      mfl.st.salaryAdjustments = L.adj[year];
      mfl.st.exportFail = L.down ? { salaryAdjustments: 503 } : null;
      const isImport = /\/import$/.test(url.pathname), isList = !isImport && url.searchParams.get("TYPE") === "salaryAdjustments";
      if (isImport) L.imports.push(year);
      // L.hook("list" | "import", year): awaited BEFORE MFL acts, so a test can hold one run while another goes.
      if ((isImport || isList) && L.hook) await L.hook(isImport ? "import" : "list", year);
      mfl.st.salaryAdjustments = L.adj[year];                      // (another run may have changed which season is being served)
      mfl.st.exportFail = L.down ? { salaryAdjustments: 503 } : null;
      if (isImport) {
        // L.answer: what MFL does with the next import. It stores the rows unless it refused or never got them.
        const how = L.answer; L.answer = "";
        // L.reply: { status, text }, and which rows MFL kept anyway (`keep`, none unless given). late: its list shows them after L.catchUp().
        if (L.reply) {
          const { status, text, keep, late } = L.reply; L.reply = null;
          const before = L.adj[year].slice(); await inner(u, i);
          const got = L.adj[year].slice(before.length), kept = keep ? keep(got) : [];
          L.adj[year].splice(before.length, got.length, ...(late ? [] : kept));
          L.catchUp = () => { L.adj[year].push(...(late ? kept : [])); };
          return new Response(text, { status });
        }
        if (how === "refused") return new Response('<?xml version="1.0"?><error>Not allowed</error>', { status: 200 });
        if (how === "never arrived") throw new Error("connection failed");
        await inner(u, i);
        if (how === "lost") throw new Error("connection reset");
        if (how === "http 504") return new Response("gateway timeout", { status: 504 });
        return new Response('<?xml version="1.0" encoding="UTF-8"?>\n<status>OK</status>', { status: 200 });
      }
    } else L.other.push(String(u));
    return inner(u, i);
  };
  L.cut = (pid, fid, iso, amount, capYear, o = {}) => db.raw.prepare(
    `INSERT INTO ups_drop_events (season, league_id, player_id, player_name, franchise_id, franchise_name, dropped_at_unix, dropped_at_iso, penalty_amount, penalty_basis,
       pre_drop_tcv, ledger_key, applies_to_season, capfree_review_status, posted_to_mfl, detected_at_utc) VALUES (?, '74598', ?, ?, ?, ?, ?, ?, ?, ?, 20000, ?, ?, ?, ?, 'x')`
  ).run(o.season || "2026", pid, "P" + pid, fid, "Team " + fid, unix(iso), iso, amount, o.basis || "guarantee_minus_earned", `${pid}_${unix(iso)}`, capYear, o.review || null, o.posted || 0);
  L.fine = (fid, day, k, capYear, o = {}) => db.raw.prepare(
    "INSERT INTO ups_faa_nom_penalties (penalty_id, season, league_id, fid, et_day, offense_no, amount_k, applies_to_season, kind, voided) VALUES (?, ?, '74598', ?, ?, 1, ?, ?, ?, ?)"
  ).run(`${o.season || 2026}|74598|${fid}|${day}|${capYear}${o.kind === "over" ? "|over" : ""}`, o.season || 2026, fid, day, k, capYear, o.kind || "miss", o.voided || 0);
  L.ruling = (fid, week, offense, pen, o = {}) => db.raw.prepare(
    "INSERT INTO ups_lineup_rulings (season, league_id, fid, week, ruling, offense_no, penalty_json, ruled_by, ruled_at_utc, status, sanction_status) VALUES (2026, '74598', ?, ?, ?, ?, ?, 'x', 'x', ?, ?)"
  ).run(fid, week, o.ruling || "confirmed", offense, pen === undefined ? null : typeof pen === "string" ? pen : JSON.stringify(pen), o.status || "posted", o.sanction || "assessed");
  const q = (y) => `?L=74598&YEAR=${y}&APIKEY=${ADMIN_KEY}`;
  const post = async (p, y, body) => (await callWorker(env, "POST", p + q(y), { body: { season: y, ...body } }));
  L.postCuts = async (y, body) => (await post("/admin/drops/post-mfl", y, body)).json;
  L.postFines = async (y, body) => (await post("/admin/auction/post-rule2-fines", y, body)).json;
  L.byHand = (y, body) => post("/admin/import-drop-penalties", y, body);
  L.next = async (y) => (await callWorker(env, "GET", `/api/cap-adjustments/next-season?L=74598&YEAR=${y}`)).json;
  L.ledger = async (y) => { const r = (await callWorker(env, "GET", `/api/salary-adjustments/ledger?L=74598&YEAR=${y}`)).json; return Object.fromEntries(r.years.map((x) => [x.season, x])); };
  // Makes every send look `min` minutes old, so it is past the few minutes a list may lag behind.
  L.age = (min = 60) => { const at = new Date(Date.now() - min * 60e3).toISOString(); for (const x of ["ups_drop_events", "ups_faa_nom_penalties"]) db.raw.prepare(`UPDATE ${x} SET posted_at_utc = ? WHERE posted_at_utc IS NOT NULL`).run(at); };
  L.capRoom = async (y) => (await callWorker(env, "GET", `/api/cap-room?L=74598&YEAR=${y}`)).json;
  L.cuts = () => db.raw.prepare("SELECT player_id, applies_to_season, posted_to_mfl, posted_amount FROM ups_drop_events ORDER BY id").all().map((r) => ({ ...r }));
  L.finesDb = () => db.raw.prepare("SELECT penalty_id, posted_to_mfl FROM ups_faa_nom_penalties ORDER BY penalty_id").all().map((r) => ({ ...r }));
  L.dump = () => JSON.stringify(["ups_drop_events", "ups_faa_nom_penalties", "ups_lineup_rulings"].map((x) => db.raw.prepare(`SELECT * FROM ${x}`).all()));
  if (rows) {
    L.cut("101", "0001", "2026-06-10T16:00:00Z", 4000, 2026);          // before the auction: this season's cap
    L.cut("102", "0001", "2026-10-27T16:00:00Z", 5000, 2027);          // after it: next season's
    L.cut("103", "0002", "2027-01-05T17:00:00Z", 3000, 2027);
    L.fine("0012", "2026-07-28", 3, 2026); L.fine("0012", "2026-07-28", 3, 2027);
  }
  return L;
}
