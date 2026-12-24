// The live rooms as the real worker serves them (worker/src/index.js): off as shipped, who is let in, and nothing that can reach MFL to change it.
import fs from "node:fs";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, quiet, ADMIN_KEY, NAMES } from "./fixtures/worker_harness.mjs";
import { applyMigrations } from "./fixtures/d1_sqlite.mjs";
const { guardSql } = await import("../worker/src/rule_draft_agent.js");   // after the harness, which teaches Node to read the documents it imports
quiet();
const NOW = Date.parse("2026-07-26T16:00:00Z"), RealDate = Date;   // a fixed day inside the 2026 auction, so this doesn't depend on when it runs
globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [NOW])); } static now() { return NOW; } };
const source = (f) => fs.readFileSync(new URL(`../worker/${f}`, import.meta.url), "utf8"), sec = NOW / 1000;
const ROUTES = [["GET", "faa/board"], ["GET", "era/board"], ["GET", "draft/board"], ["GET", "faa/mine"]];
const PAGE = `<table><tr><th>Player</th><th>High Bidder ($ Left)</th><th>Current Bid</th><th>Time Left</th></tr>
<tr><td>One, Player</td><td><img id="franchiseicon_0003"> ($50,000)</td><td>$7,000 ($21,000)</td><td>17 hours, 27 minutes</td><td><input name="CMT_15555"></td></tr></table>`;
const TOTALS = (tied, count) => `<div>YOUR FINANCIAL STATUS Funds Spent: $100,000 Funds Allocated On High Bids: $${tied} Funds Available: $50,000 High Bidder On: ${count}</div>`;
function world(level, { migrated = true, page = PAGE + TOTALS("21,000", 1) } = {}) {
  const env = makeWorkerEnv({ LEAGUE_ID: "74598", ...(level === undefined ? {} : { LIVE_ROOMS: level }) }), db = env.UPS_MFL_DB, mfl = makeMfl(), pages = [];
  if (migrated) applyMigrations(db, ["0054_era_pool.sql", "0056_ups_drop_events.sql", "0185_live_rooms.sql"]);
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
    for (const [m, p] of ROUTES) for (const as of [undefined, "tok-O", "tok-A"]) { const r = await w.call(m, p, { as }); t.equal(r.status, 404, `${m} ${p}`); t.equal(r.json.reason, "not_enabled"); }
    t.equal(w.mfl.st.imports.length + w.pages.length, 0); t.equal(w.db.log.slice(log).filter((x) => /room_/.test(x.sql)).length, 0);
  }
});
test("the board: the same for a signed-out visitor and an owner, from MFL's public list, read without anybody's sign-in", async () => {
  const w = world("board"), out = await w.call("GET", "faa/board"); t.equal(out.status, 200); t.deepEqual(out.json.board.records.map((r) => r.slice(1)), [["N", "0003", "15555", 1000, null], ["B", "0003", "15555", 7000, ""]]);
  t.deepEqual((await w.call("GET", "faa/board", { as: "tok-O" })).json, out.json); t.doesNotMatch(out.text, /private note|L\.A\. Looks|21,?000/);
  const auction = w.mfl.st.exports.filter((x) => /AUCTION/.test(x.params.TRANS_TYPE || "")); t.equal(auction.length, 1); t.equal(auction[0].cookie, ""); t.ok(!("APIKEY" in auction[0].params)); t.equal(w.mfl.st.imports.length, 0);
});
test("the own view needs an owner's own sign-in, and reads that owner's MFL page with it and nothing else", async () => {
  const w = world("board"); for (const o of [{}, { headers: { "X-Internal-Auth": ADMIN_KEY } }, { headers: { "X-Commish-Api-Key": ADMIN_KEY } }, { as: "tok-x" }, { as: "nobody" }]) t.ok([401, 403].includes((await w.call("GET", "faa/mine", o)).status), JSON.stringify(o)); t.equal(w.pages.length, 0);
  await w.call("GET", "faa/board"); const r = await w.call("GET", "faa/mine", { as: "tok-O" }); t.equal(r.status, 200); t.equal(r.json.team, "0003"); t.deepEqual(r.json.maximums, { 15555: 21000 });
  t.ok(w.pages.length > 0 && w.pages.every((p) => p.method === "GET" && /tok-O/.test(p.cookie) && !/COMMISH/.test(p.cookie))); t.deepEqual((await w.call("GET", "faa/mine", { as: "tok-B" })).json.yourPushes.length, 1);
  t.match(r.headers.get("cache-control") || "", /no-store/);
});
test("the league's question assistant can't read the stored board or anyone's requests", async () => {
  for (const q of ["SELECT * FROM room_requests", "select body from ROOM_BOARD", "WITH x AS (SELECT * FROM \"room_requests\") SELECT * FROM x"]) t.ok(guardSql(q).error); t.ok(guardSql("SELECT 1").ok);
});
await run("live rooms: in the real worker");
