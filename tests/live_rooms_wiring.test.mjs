// The live rooms as the real worker serves them (worker/src/index.js): off as shipped, who is let in, and nothing that can reach MFL to change it.
import fs from "node:fs";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, quiet, ADMIN_KEY, NAMES } from "./fixtures/worker_harness.mjs";
import { applyMigrations } from "./fixtures/d1_sqlite.mjs";
import { CONTRACT_TABLES, changeLog } from "./fixtures/live_rooms_kit.mjs";
import { madeUpMfl, madeUpLeague } from "./fixtures/made_up_mfl.mjs";
import { WRITE_PREFIXES } from "../worker/src/write_door.js";
import { isRosterWrite, lastPurge, _resetRosterCacheMemory } from "../worker/src/roster_cache.js";
const { guardSql } = await import("../worker/src/rule_draft_agent.js");   // after the harness, which teaches Node to read the documents it imports
quiet();
const NOW = Date.parse("2026-07-26T16:00:00Z"), RealDate = Date; let later = 0;   // a fixed day inside the 2026 auction, so this doesn't depend on when it runs
globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [NOW + later])); } static now() { return NOW + later; } };
const source = (f) => fs.readFileSync(new URL(`../worker/${f}`, import.meta.url), "utf8"), sec = NOW / 1000;
const ROUTES = [["GET", "faa/board"], ["GET", "era/board"], ["GET", "draft/board"], ["GET", "faa/mine"], ["POST", "faa/requests"], ["GET", "requests/abcdefgh"], ["POST", "requests/abcdefgh/check"], ["GET", "switch"], ["POST", "switch"]];
const PAGE = `<table><tr><th>Player</th><th>High Bidder ($ Left)</th><th>Current Bid</th><th>Time Left</th></tr>
<tr><td>One, Player</td><td><img id="franchiseicon_0003"> ($50,000)</td><td>$7,000 ($21,000)</td><td>17 hours, 27 minutes</td><td><input name="CMT_15555"></td></tr></table>`;
const TOTALS = (tied, count) => `<div>YOUR FINANCIAL STATUS Funds Spent: $100,000 Funds Allocated On High Bids: $${tied} Funds Available: $50,000 High Bidder On: ${count}</div>`;
function world(level, { migrated = true, page = PAGE + TOTALS("21,000", 1) } = {}) {
  const env = makeWorkerEnv({ LEAGUE_ID: "74598", ...(level === undefined ? {} : { LIVE_ROOMS: level }) }), db = env.UPS_MFL_DB, mfl = makeMfl(), pages = [];
  if (migrated) { applyMigrations(db, [...CONTRACT_TABLES, "0185_live_rooms.sql"]); changeLog(db); }
  db.raw.exec("CREATE TABLE IF NOT EXISTS ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)");
  db.raw.prepare("INSERT INTO ups_settings VALUES ('auction_calendar', ?, 'x')").run(JSON.stringify({ season: "2026", faa: { faa_open_at: "2026-07-25T12:00", faa_nom_deadline_at: "2026-08-03T23:59", faa_close_at: "2026-08-05T12:00", contract_deadline_at: "2026-09-06T23:59" } }));
  mfl.st.transactions = [{ type: "AUCTION_BID", timestamp: String(sec - 60), franchise: "0003", transaction: `15555|7000.00|a private note\n${NAMES["0001"]} forced bid increase` }, { type: "AUCTION_INIT", timestamp: String(sec - 600), franchise: "0003", transaction: "15555|1000.00|" }, { type: "FREE_AGENT", timestamp: String(sec - 9e6), franchise: "0002", transaction: "|13100," }];
  mfl.st.salaryAdjustments = [{ franchise_id: "0002", amount: "1000.00", description: "x" }];
  mfl.install(); const stub = globalThis.fetch;
  globalThis.fetch = async (u, i) => { const url = new URL(String(u)); if (/myfantasyleague\.com$/.test(url.hostname) && !/\/(export|import)$/.test(url.pathname)) { pages.push({ url: url.toString(), method: (i && i.method) || "GET", cookie: new Headers((i && i.headers) || {}).get("Cookie") || "" }); return new Response(page, { status: 200, headers: { "content-type": "text/html" } }); } return stub(u, i); };
  return { env, db, mfl, pages, call: (method, path, { as, body, headers } = {}) => callWorker(env, method, `/api/rooms/${path}?L=74598&YEAR=2026${as ? `&MFL_USER_ID=${as}` : ""}`, { headers, ...(method === "POST" ? { body: body || {} } : {}) }) };
}
test("as shipped it is off, and every route says so without reading or writing anything", async () => {
  t.match(source("wrangler.toml"), /^LIVE_ROOMS = ""$/m); t.equal((source("wrangler.toml").match(/LIVE_ROOMS\s*=/g) || []).length, 1);
  for (const level of [undefined, "", "1", "true"]) {
    const w = world(level, { migrated: false }), log = w.db.log.length;
    for (const [m, p] of ROUTES) for (const as of [undefined, "tok-O", "tok-A"]) { const r = await w.call(m, p, { as }); t.equal(r.status === 200 && r.json && r.json.ok === true, false, `${m} ${p}`); if (m === "POST") t.deepEqual([r.status, r.json], [404, { ok: false, error: "not_found" }]); }
    t.equal(w.mfl.st.imports.length + w.pages.length, 0); t.equal(w.db.log.slice(log).filter((x) => /room_/.test(x.sql)).length, 0);
  }
});
const everything = (w) => ({ imports: w.mfl.st.imports.length, exports: w.mfl.st.exports.length, pages: w.pages.length, discord: w.mfl.st.discord.length, db: w.db.log.length });
test("off is as if none of this were here: every method, with and without a sign-in, answers and reads exactly what any address the worker doesn't know does", async () => {
  for (const as of [undefined, "tok-O", "tok-A", "nobody"]) for (const [m, p] of ROUTES) for (const year of ["", "&YEAR=2026", "&YEAR=2019"]) for (const body of m === "POST" ? [{}, { season: "2019", L: "11111" }, "{broken"] : [undefined]) {
    const go = async (path) => { const w = world("", { migrated: false }), r = await callWorker(w.env, m, `${path}?L=74598${year}${as ? `&MFL_USER_ID=${as}` : ""}`, body === undefined ? {} : { body }); return { status: r.status, text: r.text, headers: [...r.headers], ...everything(w) }; };
    const rooms = await go(`/api/rooms/${p}`), unknown = await go(`/api/nothing-here/${p}`); t.deepEqual(rooms, unknown, `${m} ${p} ${as} ${year}`); if (m === "POST") { t.equal(rooms.status, 404); t.equal(rooms.exports + rooms.db, 0); }
  }
});
test("nothing under /api/rooms/ throws away the stored roster copies, off or on, signed in or not; a real roster write still does", async () => {
  const touched = [], store = { match: async () => undefined, put: async (k) => { touched.push(k.url || String(k)); }, delete: async (k) => { touched.push(k.url || String(k)); return false; } }, had = Object.getOwnPropertyDescriptor(globalThis, "caches"); Object.defineProperty(globalThis, "caches", { value: { default: store }, configurable: true });
  const roster = () => touched.filter((u) => !/live-rooms\.invalid/.test(u));
  try {
    for (const level of ["", "board", "actions"]) for (const as of [undefined, "tok-O", "tok-A"]) for (const [m, p] of ROUTES) {
      const w = world(level); await w.call(m, p, { as, body: { id: "abcdefgh-1", kind: "bid", player: "15555", amount: 9000, season: "2026" } }); t.deepEqual(roster(), [], `${level || "off"} ${m} ${p}`); t.equal(isRosterWrite(m, `/api/rooms/${p}`), false); t.equal(await lastPurge(null, "74598", "2026"), 0, "nor in memory");
    }
    const w = world(""); await callWorker(w.env, "POST", "/offer-mym?L=74598&YEAR=2026", { body: {} }); t.ok(roster().length > 0, "this test would see one");
  } finally { if (had) Object.defineProperty(globalThis, "caches", had); else delete globalThis.caches; _resetRosterCacheMemory(); }
});
test("the board: the same for a signed-out visitor and an owner, from MFL's public list, read without anybody's sign-in", async () => {
  const w = world("board"), out = await w.call("GET", "faa/board"); t.equal(out.status, 200); t.deepEqual(out.json.board.records.map((r) => r.slice(1)), [["N", "0003", "15555", 1000, null], ["B", "0003", "15555", 7000, ""]]);
  const same = ({ readAgain, ...rest }) => (t.ok(readAgain.in > 0), rest); t.deepEqual(same((await w.call("GET", "faa/board", { as: "tok-O" })).json), same(out.json)); t.doesNotMatch(out.text, /private note|L\.A\. Looks|21,?000/);
  const auction = w.mfl.st.exports.filter((x) => /AUCTION/.test(x.params.TRANS_TYPE || "")); t.equal(auction.length, 1); t.equal(auction[0].cookie, ""); t.ok(!("APIKEY" in auction[0].params)); t.equal(w.mfl.st.imports.length, 0);
});
test("the own view needs an owner's own sign-in, and reads that owner's MFL page with it and nothing else", async () => {
  const w = world("board"); for (const o of [{}, { headers: { "X-Internal-Auth": ADMIN_KEY } }, { headers: { "X-Commish-Api-Key": ADMIN_KEY } }, { as: "tok-x" }, { as: "nobody" }]) t.ok([401, 403].includes((await w.call("GET", "faa/mine", o)).status), JSON.stringify(o)); t.equal(w.pages.length, 0);
  await w.call("GET", "faa/board"); const r = await w.call("GET", "faa/mine", { as: "tok-O" }); t.equal(r.status, 200); t.equal(r.json.team, "0003"); t.deepEqual(r.json.maximums, { 15555: 21000 }); t.equal(r.json.actions.on, false);
  t.ok(w.pages.length > 0 && w.pages.every((p) => p.method === "GET" && /tok-O/.test(p.cookie) && !/COMMISH/.test(p.cookie))); t.deepEqual((await w.call("GET", "faa/mine", { as: "tok-B" })).json.yourPushes.length, 1);
  t.match(r.headers.get("cache-control") || "", /no-store/);
});
test("with everything switched on, a request still goes nowhere: the connection to MFL isn't written", async () => {
  const w = world("actions", { page: PAGE.replace(" ($21,000)", "") + TOTALS("0", 0) }); w.db.raw.prepare("INSERT INTO room_switch VALUES ('74598',1,'[]',1,'0008')").run(); w.mfl.st.positions = { 15555: "WR", 14056: "QB" };
  w.mfl.st.exportBody = { rosters: { rosters: { franchise: Array.from({ length: 12 }, (_, i) => ({ id: String(i + 1).padStart(4, "0"), player: i ? [] : [{ id: "14056", salary: "5000", status: "ROSTER" }] })) } } };
  t.equal((await w.call("POST", "faa/requests", { body: { id: "abcdefgh-1", kind: "bid", player: "15555", amount: 9000 } })).status, 401); t.equal((await w.call("POST", "faa/requests", { headers: { "X-Internal-Auth": ADMIN_KEY }, body: { id: "abcdefgh-1", kind: "bid", player: "15555", amount: 9000 } })).status, 401);
  const r = await w.call("POST", "faa/requests", { as: "tok-B", body: { id: "abcdefgh-1", kind: "bid", player: "15555", amount: 9000 } }); t.equal(r.status, 200); t.equal(r.json.request.step, "refused"); t.equal(r.json.request.code, "not_connected", "every rule passed on what the real worker read, and it stopped at the last step"); t.equal(w.db.raw.prepare("SELECT sent_at FROM room_requests").get().sent_at, null);
  t.equal(w.mfl.st.imports.length, 0); t.ok(w.pages.every((p) => p.method === "GET")); t.equal((await w.call("GET", "switch", { as: "tok-A" })).json.sending, "not connected"); t.equal(w.mfl.st.discord.length, 0);
});
test("a player the team released: the real worker goes by the daily copy its own nightly job stores, and reads both league years' cuts", async () => {
  // the nightly job's own words for where a copy goes and what is written on it: if either changes, this rule stops finding the copy
  const job = source("src/index.js"); t.match(job, /const prefix = `snapshots\/\$\{dateKey\}`;/); t.match(job, /customMetadata: \{ mfl_league_id: leagueId, season, snapshot_date: dateKey \}/);
  for (const [years, status, want] of [[null, "Vet-FAA", "own_cut_unknown"], ["2", "Vet-Ext1", "own_cut"]]) {   // in this order: a copy, once read, is kept for as long as the server runs
    const w = world("actions", { page: PAGE.replace(" ($21,000)", "") + TOTALS("0", 0) }), franchise = Array.from({ length: 12 }, (_, i) => ({ id: String(i + 1).padStart(4, "0"), player: i ? [{ id: String(20001 + i), contractStatus: "Vet-FAA", contractYear: "1" }] : [{ id: "15555", contractStatus: "Vet-FAA", contractYear: years }] })), asked = [];
    w.db.raw.prepare("INSERT INTO room_switch VALUES ('74598',1,'[]',1,'0008')").run(); w.mfl.st.positions = { 15555: "WR", 14056: "QB" }; w.mfl.st.exportBody = { rosters: { rosters: { franchise: franchise.map((x, i) => ({ id: x.id, player: i ? [] : [{ id: "14056", salary: "5000", status: "ROSTER" }] })) } } };
    w.env.UPS_MFL_BACKUPS = { get: async (key) => { asked.push(key); return years !== null && key === "snapshots/2025-12-30/rosters.json" ? { text: async () => JSON.stringify({ rosters: { franchise } }), customMetadata: { season: "2025", mfl_league_id: "74598" }, uploaded: new Date("2025-12-30T09:05:20Z") } : null; } };
    w.mfl.st.league = { endWeek: "17" }; w.mfl.st.exportBody.nflSchedule = { nflSchedule: { week: "17", matchup: madeUpMfl({ now: () => NOW, league: { ...madeUpLeague(), season: "2026" } }).truth.lastSeason.games } }; w.mfl.st.transactions.push({ type: "FREE_AGENT", timestamp: "1760000000", franchise: "0012", transaction: "|90000," });
    w.db.raw.prepare("INSERT INTO ups_drop_events (season, league_id, player_id, franchise_id, dropped_at_unix, dropped_at_iso, detected_at_utc, pre_drop_contract_status, pre_drop_contract_year) VALUES ('2026','74598','15555','0001',?,'x','x',?,1)").run(sec - 5e6, status);
    const r = await w.call("POST", "faa/requests", { as: "tok-B", body: { id: "abcdefgh-1", kind: "bid", player: "15555", amount: 9000 } }); t.equal(r.json.request.code, want); t.deepEqual(asked, ["snapshots/2025-12-30/rosters.json"]);
    t.equal(w.mfl.st.exports.filter((x) => x.params.TRANS_TYPE === "FREE_AGENT").length, 2); t.equal(w.mfl.st.imports.length, 0);
    const plan = w.mfl.st.exports.filter((x) => x.type === "nflSchedule"); t.equal(plan.length, years === null ? 1 : 0, "read once"); for (const x of plan) { t.deepEqual([x.params.W, "L" in x.params, x.cookie], ["17", false, ""], "MFL answers this one only without a league"); }
    w.mfl.st.exportFailByYear = { 2025: { transactions: 503 } }; t.equal((await w.call("POST", "faa/requests", { as: "tok-B", body: { id: "abcdefgh-2", kind: "bid", player: "15555", amount: 9000 } })).json.request.code, "not_checked", "last year's log can't be read");
  }
});
test("a contract the commissioner sends to MFL through the worker's own route is seen by the cut check, and the commissioner's status says the season's copy can be used", async () => {
  const ADMIN = `&APIKEY=${ADMIN_KEY}`, player = { id: "15555", contractStatus: "Vet-FAA", contractYear: "2" }, was = { id: "15555", salary: "30000", contractYear: "2", contractStatus: "Vet-FAA", contractInfo: "CL 2" }, now = { ...was, contractYear: "1", contractInfo: "CL 1" };
  for (const [name, sent, want] of [["changed", now, "own_cut_unknown"], ["sent as it was", was, "own_cut"]]) {
    const w = world("actions", { page: PAGE.replace(" ($21,000)", "") + TOTALS("0", 0) }), franchise = Array.from({ length: 12 }, (_, i) => ({ id: String(i + 1).padStart(4, "0"), player: i ? [{ id: String(20001 + i), contractStatus: "Vet-FAA", contractYear: "1" }] : [player] }));
    w.db.raw.exec("DROP TABLE salary_change_log"); w.mfl.st.salaries = [{ ...was }];   // the worker makes the log itself
    const put = await callWorker(w.env, "POST", `/admin/import-salaries?L=74598&YEAR=2026${ADMIN}`, { body: { season: "2026", league_id: "74598", rows: [sent] } }); t.equal(put.json.landed_count, 1, put.text.slice(0, 200));
    t.equal(w.db.raw.prepare("UPDATE salary_change_log SET created_ts='2025-12-30T05:00:00.000Z'").run().changes, 1); const sends = w.mfl.st.imports.length;
    w.db.raw.prepare("INSERT INTO room_switch VALUES ('74598',1,'[]',1,'0008')").run(); w.mfl.st.positions = { 15555: "WR", 14056: "QB" }; w.mfl.st.exportBody = { rosters: { rosters: { franchise: franchise.map((x, i) => ({ id: x.id, player: i ? [] : [{ id: "14056", salary: "5000", status: "ROSTER" }] })) } } };
    w.env.UPS_MFL_BACKUPS = { get: async () => ({ text: async () => JSON.stringify({ rosters: { franchise } }), customMetadata: { season: "2025", mfl_league_id: "74598" }, uploaded: new Date("2025-12-30T09:05:20Z") }) };
    w.mfl.st.league = { endWeek: "17" }; w.mfl.st.exportBody.nflSchedule = { nflSchedule: { week: "17", matchup: madeUpMfl({ now: () => NOW, league: { ...madeUpLeague(), season: "2026" } }).truth.lastSeason.games } }; w.mfl.st.transactions.push({ type: "FREE_AGENT", timestamp: "1760000000", franchise: "0012", transaction: "|90000," });
    w.db.raw.prepare("INSERT INTO ups_drop_events (season, league_id, player_id, franchise_id, dropped_at_unix, dropped_at_iso, detected_at_utc, pre_drop_contract_status, pre_drop_contract_year) VALUES ('2026','74598','15555','0001',?,'x','x','Tag',1)").run(sec - 5e6);
    t.equal((await w.call("POST", "faa/requests", { as: "tok-B", body: { id: "abcdefgh-1", kind: "bid", player: "15555", amount: 9000 } })).json.request.code, want, name);
    later += 6 * 60000;   // past the five minutes an earlier look is kept
    const { seasonCopy } = (await w.call("GET", "switch", { as: "tok-A" })).json; t.deepEqual([seasonCopy.season, seasonCopy.state, seasonCopy.day], ["2025", "ready", "2025-12-30"]); t.equal(w.mfl.st.imports.length, sends);
  }
  later = 0;
});
test("one read gone wrong on the real worker, and the bid stops there: MFL's exports, its auction page and the league's own tables", async () => {
  const ready = () => { const w = world("actions", { page: PAGE.replace(" ($21,000)", "") + TOTALS("0", 0) }); w.db.raw.prepare("INSERT INTO room_switch VALUES ('74598',1,'[]',1,'0008')").run(); w.mfl.st.positions = { 15555: "WR", 14056: "QB" }; w.mfl.st.exportFail = {}; w.mfl.st.exportBody = { rosters: { rosters: { franchise: Array.from({ length: 12 }, (_, i) => ({ id: String(i + 1).padStart(4, "0"), player: i ? [] : [{ id: "14056", salary: "5000", status: "ROSTER" }] })) } } }; return w; };
  let n = 0; const bid = async (w) => { const r = await w.call("POST", "faa/requests", { as: "tok-B", body: { id: `abcdefgh-${++n}`, kind: "bid", player: "15555", amount: 9000 } }); t.equal(w.mfl.st.imports.length + w.mfl.st.discord.length, 0); t.ok(w.pages.every((p) => p.method === "GET")); return r.json.request ? r.json.request.code : r.status; };
  t.equal(await bid(ready()), "not_connected", "nothing wrong: every rule passes and it stops at the last step");
  for (const type of ["transactions", "rosters", "salaryAdjustments", "players"]) {
    for (const status of [503, 429]) { const w = ready(); w.mfl.st.exportFail[type] = status; t.equal(await bid(w), "not_checked", `${type} ${status}`); }
    for (const body of [{ error: { $t: "Invalid" } }, {}, { [type]: {} }]) { const w = ready(); w.mfl.st.exportBody[type] = body; t.ok(["not_checked", ...(type === "players" ? ["position_unknown"] : []), ...(type === "transactions" ? ["not_open"] : [])].includes(await bid(w)), `${type} ${JSON.stringify(body)}`); }
  }
  { const w = ready(); w.mfl.st.transactions = w.mfl.st.transactions.filter((x) => x.type !== "FREE_AGENT"); t.equal(await bid(w), "not_checked", "no cuts in the log at all"); }
  const lead = PAGE + TOTALS("21,000", 1), quiet = PAGE.replace(" ($21,000)", "");
  for (const [what, page] of Object.entries({ "a sign-in page": "<title>UPS Salary Cap Dynasty Login</title>", "MFL's home page": "<title>MyFantasyLeague Home Page</title>", "an empty page": "", "no totals": quiet, "the totals say it leads somebody the rows don't show": quiet + TOTALS("21,000", 1), "a lead MFL's list doesn't have": lead })) { const w = ready(), stub = globalThis.fetch; globalThis.fetch = async (u, i) => (/\/options/.test(String(u)) ? new Response(page, { status: 200 }) : stub(u, i)); t.equal(await bid(w), "not_checked", what); }
  { const w = ready(), stub = globalThis.fetch; globalThis.fetch = async (u, i) => (/\/options/.test(String(u)) ? new Response("down", { status: 503 }) : stub(u, i)); t.equal(await bid(w), "not_checked"); }
  for (const table of ["ups_drop_events", "room_switch"]) { const w = ready(); w.db.raw.exec(`DROP TABLE ${table}`); t.equal(await bid(w), "not_checked", table); } { const w = ready(); w.db.raw.exec("UPDATE ups_settings SET value='{broken'"); t.equal(await bid(w), "not_checked"); }
});
test("the switch is the commissioner's sign-in only", async () => {
  const w = world("board"); for (const o of [{}, { as: "tok-O" }, { headers: { "X-Internal-Auth": ADMIN_KEY } }]) t.ok([401, 403].includes((await w.call("POST", "switch", { ...o, body: { actions: "on" } })).status)); t.equal(w.db.raw.prepare("SELECT COUNT(*) n FROM room_switch").get().n, 0);
  t.equal((await w.call("POST", "switch", { as: "tok-A", body: { actions: "on" } })).json.actions, "on"); t.equal((await w.call("POST", "switch", { as: "tok-A", body: { actions: "off" } })).json.actions, "off");
});
test("nothing in the rooms' own files can send, and the one place for it is empty", async () => {
  t.equal((source("src/index.js").match(/^\s*send: null,$/gm) || []).length, 1); t.match(source("src/index.js"), /THE CONNECTION TO MFL GOES HERE AND IS NOT WRITTEN/);
  for (const f of fs.readdirSync(new URL("../worker/src/live_rooms/", import.meta.url))) { const code = source(`src/live_rooms/${f}`); t.doesNotMatch(code, /\bfetch\s*\(|TYPE=|\/import|discord|MFL_COOKIE|APIKEY/i, f); }
  t.equal((source("src/live_rooms/requests.js").match(/d\.send\(/g) || []).length, 1); t.ok(!WRITE_PREFIXES.some((p) => ROUTES.some(([, r]) => p.re.test(`/api/rooms/${r}`)))); for (const p of ["nfl/requests", "faa/board", "requests/short/check", "switch/x"]) t.equal((await world("actions").call("POST", p)).status, 404, p);
});
test("the league's question assistant can't read the stored board or anyone's requests", async () => {
  for (const q of ["SELECT * FROM room_requests", "SELECT MAX(seen_at) FROM room_seen", "select body from ROOM_BOARD", "WITH x AS (SELECT * FROM \"room_requests\") SELECT * FROM x"]) t.ok(guardSql(q).error); t.ok(guardSql("SELECT 1").ok);
});
await run("live rooms: in the real worker");
