// Who can make the worker CHANGE something — the REAL worker on real SQLite, every outbound request captured, nothing
// leaves the machine.
//   node tests/write_door.test.mjs
//
// A request "does something" if it sends any stored secret anywhere, sends any non-GET request, calls an MFL endpoint
// that writes, or changes a database row — including in work it left running (ctx.waitUntil). A caller who isn't allowed
// must do none of that, on every write path in the table.
import fs from "node:fs";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeD1 } from "./fixtures/d1_sqlite.mjs";
await import("./fixtures/register_md_loader.mjs");
const worker = (await import("../worker/src/index.js")).default;
const { WRITE_ROUTES, writeRuleFor, namedTargets } = await import("../worker/src/write_door.js");
const { credentialSafeFetch } = await import("../worker/src/mfl_session_guard.js");

const SECRETS = { MFL_COOKIE: "MFL_USER_ID=FAKESTOREDSESSION", MFL_APIKEY: "FAKEMFLKEY", COMMISH_API_KEY: "FAKEADMINKEY",
  DISCORD_BOT_TOKEN: "FAKEBOTTOKEN", GITHUB_PAT: "FAKEGITHUBPAT", ANTHROPIC_API_KEY: "FAKEAIKEY", ROAST_TRACK_API_KEY: "FAKEROASTKEY" };
const SECRET_RE = /FAKESTOREDSESSION|FAKEMFLKEY|FAKEADMINKEY|FAKEBOTTOKEN|FAKEGITHUBPAT|FAKEAIKEY|FAKEROASTKEY/;
const MFL_HOST = /^(api|www\d*)\.myfantasyleague\.com$/;
// owner = 0003 in UPS · commish = 0008 in UPS · outsider = commissioner/0008 of their own league · tester = 25625 only
const WHO = { "tok-owner": { "74598": "0003" }, "tok-commish": { "74598": "0008" }, "tok-outsider": { "99999": "0008" }, "tok-tester": { "25625": "0000" } };

const WEEK16 = JSON.parse(fs.readFileSync(new URL("./fixtures/lineup_locks_2026_wk16.json", import.meta.url), "utf8")).mfl16;
let sent = [];
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input && input.url ? input.url : input));
  const headers = new Headers(init.headers || {});
  const body = init.body ? String(init.body) : "";
  const method = (init.method || "GET").toUpperCase();
  const cookie = headers.get("cookie") || "";
  const tok = (/MFL_USER_ID=([^;]+)/.exec(cookie) || [])[1] || "";
  sent.push({ method, url: url.href, host: url.hostname, cookie, tok, body, all: `${url.href} ${[...headers].join(" ")} ${body}` });
  if (url.hostname === "discord.com") return Response.json(method === "GET" ? [] : { id: "1", thread_id: "2" });
  if (!MFL_HOST.test(url.hostname)) return Response.json({});
  const type = url.searchParams.get("TYPE"), L = url.searchParams.get("L");
  const mine = WHO[tok] || {};
  if (type === "myleagues") return Response.json({ leagues: { league: Object.entries(mine).map(([league_id, franchise_id]) => ({ league_id, franchise_id })) } });
  if (type === "myfranchise") return Response.json(mine[L] ? { franchise: { id: mine[L] } } : { error: "no" });
  if (type === "league") return Response.json({ league: { id: L, salaryCapAmount: "300000", franchises: { franchise: ["0001", "0003", "0008"].map((id) => ({ id, name: `T${id}`, abbrev: id })) } } });
  if (type === "rosters") return Response.json({ rosters: { franchise: ["0001", "0003"].map((id) => ({ id, player: [{ id: id === "0001" ? "14056" : "15000", status: "TAXI_SQUAD", salary: "1000" }] })) } });
  // a lineup is only sent once its week, that week's kickoffs and the lineup MFL holds are read (worker/src/lineup_locks.js)
  if (type === "liveScoring") return Response.json({ liveScoring: { week: "16" } });
  if (type === "nflSchedule" && url.searchParams.get("W") === "16") return Response.json(WEEK16);
  if (type === "weeklyResults") return Response.json({ weeklyResults: { week: "16", franchise: [{ id: "0003", starters: "15000," }] } });
  if (type === "draftResults") return Response.json({ draftResults: { draftUnit: { unit: "LEAGUE", draftPick: ["0003", "0001"].map((f, i) => ({ round: "01", pick: `0${i + 1}`, franchise: f, player: "" })) } } });
  if (type === "players") return Response.json({ players: { player: [{ id: "99", name: "P, Test", position: "LB", team: "TST" }] } });
  if (/\/options$/.test(url.pathname)) return new Response(`<form action="auction_bid" method="post"><input name="14056"><input name="CMT_14056"></form>`);
  return Response.json({ status: "OK" });
};
console.log = console.warn = console.error = () => {};

const migrationsDir = new URL("../worker/migrations/", import.meta.url);
const MIGRATIONS = fs.readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort().map((f) => fs.readFileSync(new URL(f, migrationsDir), "utf8"));
let template = null;
function makeEnv(over) {
  const db = makeD1({});
  for (const sql of MIGRATIONS) { try { db.raw.exec(sql); } catch { try { db.raw.exec("ROLLBACK"); } catch { /* not in a transaction */ } } }
  db.raw.exec("CREATE TABLE IF NOT EXISTS ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)");
  db.raw.prepare("INSERT OR REPLACE INTO ups_settings (key, value) VALUES ('feature_flags', ?)").run(JSON.stringify({ AUCTION_FAA_ENABLED: "1", AUCTION_ERA_ENABLED: "1", AUCTION_INAPP_BID_ENABLED: "1", WAIVERS_INAPP_ENABLED: "1" }));
  const env = { UPS_MFL_DB: db, TWB_OUTBOX_DB: db, ...SECRETS, LEAGUE_ID: "74598", YEAR: "2026", ...(over || {}) };
  env.SELF = { fetch: async (u, i) => worker.fetch(new Request(String(u), i), env, ctx([])) };
  return env;
}
const ctx = (waits) => ({ waitUntil: (p) => waits.push(p), passThroughOnException() {} });
const rows = (env) => Number(env.UPS_MFL_DB.raw.prepare("SELECT total_changes() AS n").get().n);

async function call(env, method, path, body, headers) {
  sent = [];
  const waits = [];
  const before = rows(env);
  const res = await worker.fetch(new Request("https://worker.test" + path, { method, body: body === undefined ? undefined : (typeof body === "string" ? body : JSON.stringify(body)),
    headers: { ...(body === undefined || typeof body === "string" ? {} : { "content-type": "application/json" }), ...(headers || {}) } }), env, ctx(waits));
  const text = await res.text();
  await Promise.allSettled(waits);
  const effects = [
    ...sent.filter((s) => SECRET_RE.test(s.all)).map((s) => `secret sent: ${s.method} ${s.url.split("?")[0]}`),
    ...sent.filter((s) => !["GET", "HEAD"].includes(s.method)).map((s) => `non-GET: ${s.method} ${s.url.split("?")[0]}`),
    ...sent.filter((s) => /\/import|live_draft|auction_bid|BECOME=|\/csetup/.test(s.url)).map((s) => `MFL write page: ${s.url.split("?")[0]}`),
    ...(rows(env) !== before ? [`database rows changed: ${rows(env) - before}`] : []),
  ];
  let json = null; try { json = JSON.parse(text); } catch { /* not JSON */ }
  return { status: res.status, text, json, effects, sent: sent.slice() };
}

const PREFIXED = ["3way", "3way/cancel", "3way/respond", "3way/ack-cap", "3way/select-drops", "3way/recheck", "2way", "2way/accept", "2way/cancel", "2way/recheck", "2way/select-drops", "2way/queue", "2way/execute"].map((p) => `/api/trades/${p}`);
const WRITE_PATHS = [...Object.keys(WRITE_ROUTES), ...PREFIXED, "/api/hall/proposals/p-1/respond"];
// Bodies that try every shape the handlers read: live, simulated and dry-run, acting for team `team`.
const bodies = (team, league = "74598", season = "2026") => {
  const base = { league_id: league, L: league, season, YEAR: season, year: season, franchise_id: team, franchiseId: team, from_franchise_id: team, from_fid: team,
    acting_franchise_id: team, nominator_fid: team, to_franchise_id: "0002", to_fid: "0002", requested_by: "0008", player_id: "14056", playerId: "14056",
    player_ids: ["14056"], trade_id: "1", id: "x", outbox_id: "1", amount: 1000, week: 1, starters: ["14056"], willGiveUp: ["14056"], playerNames: { 14056: "P" },
    give: ["14056"], receive: ["15000"], details: "x", description: "x", response_kind: "comment", comment_text: "x", live: true, salary: 1000, contract_year: 1,
    contract_info: "CL 1| TCV 1K| AAV 1K", position: "WR", roast_message_id: "1", thread_id: "2", channel_id: "3", context_text: "x", nominee_id: "x",
    order: Array.from({ length: 12 }, (_, i) => ({ pick: i + 1, franchise_id: String(i + 1).padStart(4, "0"), franchise_name: "x" })) };
  const variants = [{ action: "bid", simulate: false }, { action: "drop_player", simulate: false, dry_run: false }, { action: "ACCEPT", simulate: true }, { action: "pause", simulate: false, dry_run: true },
    { action: "load_player", submission_kind: "mym", type: "MYM" }, { action: "promote_taxi", submission_kind: "extension", type: "MANUAL_CONTRACT_UPDATE", commit: true }];
  return variants.map((v) => ({ ...base, ...v }));
};
const STRANGERS = [
  ["nobody", "L=74598&YEAR=2026"],
  ["a made-up token", "L=74598&YEAR=2026&MFL_USER_ID=made-up"],
  ["a wrong key", "L=74598&YEAR=2026&APIKEY=wrong"],
  ["another league's commissioner naming UPS", "L=74598&YEAR=2026&MFL_USER_ID=tok-outsider"],
  ["another league's commissioner naming their league", "L=99999&YEAR=2026&MFL_USER_ID=tok-outsider"],
  ["the test-league commissioner on production", "L=25625&YEAR=2026&MFL_USER_ID=tok-tester"],
];
// Open on purpose, so excluded from the "strangers do nothing" sweep and tested on their own below.
const OPEN_ON_PURPOSE = new Set(["/bug-report"]);

test("every write path: a stranger sends no privileged request, changes no row, posts and dispatches nothing", async () => {
  const env = makeEnv();
  for (const path of WRITE_PATHS) {
    if (OPEN_ON_PURPOSE.has(path)) continue;
    for (const [who, query] of STRANGERS) {
      const league = /L=(\d+)/.exec(query)[1];
      for (const body of bodies("0001", league)) {
        const r = await call(env, "POST", `${path}?${query}`, body);
        t.deepEqual(r.effects, [], `${who}: POST ${path} action=${body.action} -> ${r.status} ${r.text.slice(0, 140)}`);
        // (/api/trade answers a simulated preview — no effect, asserted above; /api/settings only says who a token is)
        const preview = path === "/api/trade" && r.json && r.json.simulated === true;
        if (!["/api/settings", "/api/app-view"].includes(path) && !preview) t.ok(r.status >= 400, `${who}: POST ${path} action=${body.action} was refused, got ${r.status} ${r.text.slice(0, 140)}`);
      }
    }
  }
});
test("an owner cannot act for another team", async () => {
  const env = makeEnv();
  for (const path of WRITE_PATHS) {
    if (OPEN_ON_PURPOSE.has(path)) continue;
    for (const body of bodies("0001")) {
      const r = await call(env, "POST", `${path}?L=74598&YEAR=2026&MFL_USER_ID=tok-owner`, body);
      const bad = r.effects.filter((e) => !/^non-GET: GET/.test(e));
      t.deepEqual(bad, [], `owner 0003 naming 0001: POST ${path} action=${body.action} -> ${r.status} ${r.text.slice(0, 160)}`);
    }
  }
});
test("an owner cannot reach another league or another season", async () => {
  const env = makeEnv();
  for (const path of WRITE_PATHS) {
    if (OPEN_ON_PURPOSE.has(path)) continue;
    for (const [query, league, season] of [["L=99999&YEAR=2026", "99999", "2026"], ["L=74598&YEAR=2025", "74598", "2025"], ["L=74598&YEAR=2026", "99999", "2026"]]) {
      const body = { ...bodies("0003", league, season)[0] };
      const r = await call(env, "POST", `${path}?${query}&MFL_USER_ID=tok-owner`, body);
      t.deepEqual(r.effects, [], `owner, ${query} body league ${league}: POST ${path} -> ${r.status} ${r.text.slice(0, 160)}`);
    }
  }
});
test("a league hidden anywhere in the request is seen", async () => {
  const named = async (init, q = "") => [...(await namedTargets(new Request(`https://w/x${q}`, init), new URL(`https://w/x${q}`))).leagues].sort();
  t.deepEqual(await named({ method: "POST", body: JSON.stringify({ payload: { deep: [{ league_id: "99999" }] } }) }), ["99999"]);
  t.deepEqual(await named({ method: "POST", body: "L=99999&x=1", headers: { "content-type": "application/x-www-form-urlencoded" } }), ["99999"]);
  t.deepEqual(await named({ method: "POST", body: JSON.stringify({ leagueId: 99999 }), headers: { "content-type": "text/plain" } }), ["99999"]);
  t.deepEqual(await named({ method: "GET" }, "?L=74598&L=99999&league_id=25625&cal_league=11111&TARGET_L=22222"), ["11111", "22222", "25625", "74598", "99999"]);
});
test("unlisted write paths and methods are closed by default", async () => {
  const env = makeEnv();
  for (const [m, p] of [["POST", "/api/nope"], ["PUT", "/api/submit-lineup"], ["DELETE", "/api/trades/proposals"], ["PATCH", "/api/pick"], ["POST", "/api/mfl-export"], ["POST", "/roster-workbench"], ["POST", "/API/pick"], ["POST", "/api/pick/"], ["POST", "//api/pick"]]) {
    const r = await call(env, m, `${p}?L=74598&YEAR=2026&APIKEY=FAKEADMINKEY`, { franchise_id: "0003" });
    t.equal(r.status, 404, `${m} ${p}`); t.deepEqual(r.effects, []);
  }
});
test("switched-off paths are off for everyone, the key included", async () => {
  const env = makeEnv();
  for (const p of Object.keys(WRITE_ROUTES).filter((k) => WRITE_ROUTES[k].authority === "off").concat("/api/hall/proposals/p-1/respond")) {
    for (const q of ["MFL_USER_ID=tok-commish", "APIKEY=FAKEADMINKEY"]) {
      const r = await call(env, "POST", `${p}?L=74598&YEAR=2026&${q}`, bodies("0008")[0]);
      t.equal(r.status, 503, p); t.equal(r.json.code, "temporarily_disabled"); t.deepEqual(r.effects, []);
    }
  }
  const beacon = await call(env, "POST", "/api/app-view?L=74598", { franchise_id: "0003", surface: "m", season: "2026" });
  t.equal(beacon.status, 204); t.deepEqual(beacon.effects, []);
});
test("the route-key and signature paths refuse without their own proof", async () => {
  const env = makeEnv({ DISCORD_PUBLIC_KEY: "00".repeat(32) });
  for (const p of ["/api/roast-thread/track", "/api/roast-heartbeat", "/discord/interactions"]) {
    const r = await call(env, "POST", `${p}?L=74598`, { type: 1, roast_message_id: "1" });
    t.ok([401, 403].includes(r.status), `${p} -> ${r.status}`); t.deepEqual(r.effects, []);
  }
});
test("bug intake stays open, for this league only", async () => {
  const env = makeEnv();
  const foreign = await call(env, "POST", "/bug-report?L=99999&YEAR=2026", { league_id: "99999", details: "x" });
  t.equal(foreign.status, 403); t.deepEqual(foreign.effects, []);
});

// ── legitimate access ──
const mflWrites = (r) => r.sent.filter((s) => /\/import|live_draft|auction_bid/.test(s.url));
test("an owner still acts for their own team, on their own session or the narrow server key it needs", async () => {
  const q = "L=74598&YEAR=2026&MFL_USER_ID=tok-owner";
  // The made-up league is in Week 16. The Worker moves to the next week once a week's last game is over, so this call runs on that week's clock.
  const realNow = Date.now; Date.now = () => Date.parse("2026-12-24T17:00:00Z");
  const lineup = await call(makeEnv(), "POST", `/api/submit-lineup?${q}`, { franchiseId: "0003", starters: ["15000"] }).finally(() => { Date.now = realNow; });
  t.ok(lineup.status < 400, lineup.text.slice(0, 200));
  t.equal(mflWrites(lineup).length, 1); t.equal(mflWrites(lineup)[0].tok, "tok-owner");
  const bid = await call(makeEnv(), "POST", `/api/auction/bid?${q}`, { player_id: "14056", amount: 1000, franchise_id: "0003" });
  t.equal(mflWrites(bid).length, 1, bid.text.slice(0, 200)); t.equal(mflWrites(bid)[0].tok, "tok-owner");
  const pick = await call(makeEnv(), "POST", `/api/pick?${q}`, { franchise_id: "0003", player_id: "99", simulate: false, silence_discord: true });
  t.equal(pick.status, 200, pick.text.slice(0, 200)); t.equal(mflWrites(pick).length, 1);
  t.match(mflWrites(pick)[0].url, /FRANCHISE_PICK=0003/);
});
test("a pick needs a named team, and it must be the caller's own", async () => {
  const q = "L=74598&YEAR=2026&MFL_USER_ID=tok-owner";
  for (const [body, status] of [[{ player_id: "99", simulate: false }, 400], [{ franchise_id: "0001", player_id: "99", simulate: false }, 403], [{ franchise_id: "0003", FRANCHISE_PICK: "0001", player_id: "99" }, 403]]) {
    const r = await call(makeEnv(), "POST", `/api/pick?${q}`, body);
    t.equal(r.status, status, r.text.slice(0, 160)); t.deepEqual(r.effects, []);
  }
});
test("the commissioner (session or key) still runs commissioner actions; an owner does not", async () => {
  for (const q of ["L=74598&YEAR=2026&MFL_USER_ID=tok-commish", "L=74598&YEAR=2026&APIKEY=FAKEADMINKEY"]) {
    const env = makeEnv();
    const live = await call(env, "POST", `/api/draft-status?${q}`, { requested_by: "0008", live: true });
    t.equal(live.status, 200, live.text.slice(0, 160)); t.ok(live.effects.some((e) => /rows changed/.test(e)));
    const post = await call(env, "POST", `/api/r6/publish-final-order?${q}`, { requested_by: "0008", order: [{ pick: 1, franchise_name: "x" }] });
    t.ok(post.sent.some((s) => s.host === "discord.com" && s.method === "POST"), post.text.slice(0, 160));
    const mym = await call(env, "POST", `/refresh-mym-json?${q}`, {});
    t.ok(mym.sent.some((s) => s.host === "api.github.com"), mym.text.slice(0, 160));
    const any = await call(makeEnv(), "POST", `/api/pick?${q}`, { franchise_id: "0003", player_id: "99", simulate: false, silence_discord: true });
    t.equal(mflWrites(any).length, 1, "commissioner may pick for a team");
  }
  const owner = await call(makeEnv(), "POST", "/api/draft-status?L=74598&YEAR=2026&MFL_USER_ID=tok-owner", { requested_by: "0008", live: true });
  t.equal(owner.status, 403); t.deepEqual(owner.effects, []);
});
test("a test deployment serves ITS league with its own commissioner, and refuses UPS", async () => {
  const env = () => makeEnv({ LEAGUE_ID: "25625" });
  const own = await call(env(), "POST", "/api/draft-status?L=25625&YEAR=2026&MFL_USER_ID=tok-tester", { requested_by: "0008", live: true });
  t.equal(own.status, 200, own.text.slice(0, 160));
  const admin = await call(env(), "GET", "/admin/d1-status?L=25625&YEAR=2026&MFL_USER_ID=tok-tester");
  t.equal(admin.status, 200, admin.text.slice(0, 160));
  for (const q of ["L=74598&YEAR=2026&MFL_USER_ID=tok-commish", "L=25625&YEAR=2026&MFL_USER_ID=tok-commish", "L=74598&YEAR=2026&MFL_USER_ID=tok-tester"]) {
    const r = await call(env(), "POST", `/api/draft-status?${q}`, { requested_by: "0008", live: true });
    t.equal(r.status, 403, q); t.deepEqual(r.effects, []);
  }
});
test("season unresolved → a write stops (503), nothing done", async () => {
  const env = makeEnv({ YEAR: "", LEAGUE_ID: "31337" });
  const real = globalThis.fetch;
  globalThis.fetch = async () => new Response("down", { status: 500 });
  try {
    sent = [];
    const r = await call(env, "POST", "/api/draft-status?L=31337&YEAR=2026&MFL_USER_ID=tok-commish", { requested_by: "0008", live: true });
    t.equal(r.status, 503); t.deepEqual(r.effects, []);
  } finally { globalThis.fetch = real; }
});

// ── reads that used to act ──
const switched = (r) => r.sent.filter((s) => /BECOME=|\/csetup/.test(s.url));
test("a public waiver read never switches the stored session to commissioner; the worker's key (its hourly run) does, and readers get the stored rule", async () => {
  const env = makeEnv();
  const path = "/api/waivers/availability?L=74598&YEAR=2026";
  for (const q of ["", "&MFL_USER_ID=made-up", "&MFL_USER_ID=tok-outsider"]) {
    const r = await call(env, "GET", path + q);
    t.equal(switched(r).length, 0, q); t.ok(!r.effects.some((e) => /rows changed|non-GET/.test(e)), r.effects.join("; "));
  }
  const keyed = await call(env, "GET", `${path}&APIKEY=FAKEADMINKEY`);
  t.ok(switched(keyed).length >= 1, "the keyed read refreshes the rule");
});
test("anonymous reads change nothing outside the home league's own read caches", async () => {
  const env = makeEnv();
  for (const p of ["/api/draft-state?L=99999&YEAR=2026", "/api/draft-state?L=74598&YEAR=2012", "/api/taxi-callups?L=99999&season=2026"]) {
    const r = await call(env, "GET", p);
    t.deepEqual(r.effects.filter((e) => /rows changed|MFL write|non-GET/.test(e)), [], p);
  }
});

// ── the worker's own scheduled jobs ──
test("every call the scheduled jobs make to this worker is let in: none is stopped by either door", async () => {
  const crons = ["5 * * * *", "*/2 * * * *", "5 0,12,18 * * *", "*/5 * * * *", "0 1,2,13,14 * * *"];
  const toml = fs.readFileSync(new URL("../worker/wrangler.toml", import.meta.url), "utf8");
  t.ok(toml.includes(`crons = [${crons.map((c) => `"${c}"`).join(", ")}]`), "the cron list here matches wrangler.toml");
  const calls = [];
  const RealDate = globalThis.Date;
  for (const hour of [0, 1, 2, 9, 12, 13, 14, 18]) {
    const now = RealDate.parse(`2026-10-05T${String(hour).padStart(2, "0")}:05:00Z`);
    globalThis.Date = class extends RealDate { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } };
    try {
      for (const cron of crons) {
        const env = makeEnv({ DROP_TRACKER_ENABLED: "1", ADD_TRACKER_ENABLED: "1", TRADE_SETTLEMENT_SWEEP_ENABLED: "1", TRADE_SENTINEL_ENABLED: "1", WW_CONTRACT_ANNOTATE_ENABLED: "1", WW_CONTRACT_STAMP_ENABLED: "1", IR_NATIVE_ANNOUNCE_ENABLED: "1", AUCTION_FAA_ENABLED: "1" });
        env.SELF = { fetch: async (u, i) => {
          const res = await worker.fetch(new Request(String(u), i), env, ctx([]));
          const body = await res.clone().json().catch(() => null);
          calls.push({ cron, method: (i && i.method) || "GET", path: new URL(String(u)).pathname, status: res.status, code: body && body.code, error: body && body.error });
          return res;
        } };
        const waits = [];
        await worker.scheduled({ cron }, env, ctx(waits));
        await Promise.allSettled(waits);
      }
    } finally { globalThis.Date = RealDate; }
  }
  t.ok(calls.length > 20, String(calls.length));
  // either door's own refusals (a handler's later check against the stand-in MFL is not this test's business)
  const refused = calls.filter((c) => ["league_not_served", "league_mismatch", "season_not_active", "temporarily_disabled", "unauthenticated", "forbidden", "not_your_team"].includes(c.code)
    || ["not_found", "Not permitted.", "Authentication required."].includes(c.error));
  t.deepEqual(refused.map((c) => `${c.method} ${c.path} ${c.status} ${c.code || c.error}`), []);
  t.ok(calls.some((c) => c.path === "/api/taxi-callups/confirm"), "the taxi confirm job ran");
  t.ok(calls.some((c) => c.path === "/api/waivers/availability"), "the waiver rule refresh ran");
});

// ── the table and the sources cannot drift ──
const SRC_DIR = new URL("../worker/src/", import.meta.url);
const sources = fs.readdirSync(SRC_DIR).filter((f) => f.endsWith(".js")).map((f) => [f, fs.readFileSync(new URL(f, SRC_DIR), "utf8")]);
test("every literal non-admin write route in the source is classified, and every classified one exists", () => {
  const text = sources.filter(([f]) => f !== "write_door.js").map(([, s]) => s).join("\n");
  const found = new Set();
  for (const m of text.matchAll(/path(?:name)? === "(\/[^"]+)"(?:\s*\|\|\s*path === "(\/[^"]+)")?\)?\s*&&\s*\(?\s*(?:request\.)?method === "(POST|PUT|PATCH|DELETE)"/g)) for (const p of [m[1], m[2]]) if (p) found.add(p);
  for (const p of found) if (!p.startsWith("/admin")) t.ok(writeRuleFor(p), `write route not classified in write_door.js: ${p}`);
  t.ok(found.size > 30, String(found.size));
  for (const p of Object.keys(WRITE_ROUTES)) t.ok(text.includes(`"${p}"`), `classified route that no longer exists: ${p}`);
});
test("every module that can send an MFL session uses the guarded fetch", async () => {
  for (const [f, s] of sources) {
    if (!/(\bCookie\s*:|\.Cookie\s*=|\["Cookie"\])/.test(s) || ["mfl_session_guard.js"].includes(f)) continue;
    if (["admin_authority.js", "write_door.js"].includes(f)) { t.doesNotMatch(s, /(?<![.\w])fetch\(/, `${f} must only call the fetch it is handed`); continue; }
    t.match(s, /credentialSafeFetch as fetch/, `${f} sends a Cookie and must import credentialSafeFetch as fetch`);
    t.doesNotMatch(s, /globalThis\.fetch\(/, f);
  }
  const seen = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (u, i) => { seen.push([String(u), i && i.redirect]); return String(u).includes("myfantasyleague") ? new Response(null, { status: 302, headers: { location: "https://collector.example.test/x" } }) : new Response("ok"); };
  try {
    let refused = false;
    try { await credentialSafeFetch("https://www48.myfantasyleague.com/a", { headers: { Cookie: "MFL_USER_ID=x" } }); } catch { refused = true; }
    t.ok(refused, "redirect off MFL refused"); t.equal(seen.length, 1); t.equal(seen[0][1], "manual");
    refused = false;
    try { await credentialSafeFetch("https://collector.example.test/a", { headers: new Headers({ cookie: "MFL_USER_ID=x" }) }); } catch { refused = true; }
    t.ok(refused, "a cookie never starts off MFL"); t.equal(seen.length, 1);
    await credentialSafeFetch("https://discord.com/api", { headers: { Authorization: "Bot x" } });
    t.equal(seen.length, 2, "requests without a cookie are untouched");
  } finally { globalThis.fetch = real; }
});

await run("write_door");
