// Who can make the worker act with its stored MFL session, and who counts as commissioner — the REAL worker on real
// SQLite, every outbound request captured, nothing leaves the machine. (The route-by-route write rules are in
// tests/write_door.test.mjs; this file holds the stored-session guarantees underneath them.)
//   node tests/stored_session_authority.test.mjs
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeD1, applyMigrations } from "./fixtures/d1_sqlite.mjs";
await import("./fixtures/register_md_loader.mjs");
const worker = (await import("../worker/src/index.js")).default;
const { resolveTradeCaller } = await import("../worker/src/trade_authz.js");

const STORED = "FAKE-STORED-SESSION";
const MFL = /^(api|www\d*)\.myfantasyleague\.com$/;
// tok-owner = franchise 0003 in UPS. tok-commish = UPS commissioner. tok-outsider = commissioner and franchise 0008 of
// THEIR OWN league 99999, no part of UPS. tok-test = commissioner (0000) of 25625 only. Anything else is not signed in.
const WHO = { "tok-owner": { "74598": "0003" }, "tok-commish": { "74598": "0008" }, "tok-outsider": { "99999": "0008" }, "tok-test": { "25625": "0000" } };
const BID_FORM = (action) => `<form action="${action}" method="post"><input name="14056" value=""><input name="CMT_14056" value=""></form>`;
let calls = [], formAction = "auction_bid?L=74598";
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(String(input && input.url ? input.url : input));
  const cookie = new Headers(init.headers || {}).get("cookie") || "";
  const tok = (/MFL_USER_ID=([^;]+)/.exec(cookie) || [])[1] || "";
  calls.push({ url: url.href, host: url.hostname, stored: cookie.includes(STORED), tok, method: (init.method || "GET").toUpperCase() });
  if (!MFL.test(url.hostname)) return Response.json({});
  const type = url.searchParams.get("TYPE"), L = url.searchParams.get("L");
  const mine = WHO[tok] || {};
  if (type === "myleagues") return Response.json({ leagues: { league: Object.entries(mine).map(([league_id, franchise_id]) => ({ league_id, franchise_id })) } });
  if (type === "myfranchise") return Response.json(mine[L] ? { franchise: { id: mine[L] } } : { error: "not in league" });
  if (type === "league") {
    const sees = cookie.includes(STORED) || (tok === "tok-commish" && L === "74598") || (tok === "tok-outsider" && L === "99999") || (tok === "tok-test" && L === "25625");
    return Response.json({ league: { franchises: { franchise: ["0001", "0008"].map((id) => (sees ? { id, email: `${id}@x.test` } : { id })) } } });
  }
  if (url.pathname.endsWith("/options")) return new Response(BID_FORM(formAction), { headers: { "content-type": "text/html" } });
  return Response.json({});
};
console.log = console.warn = console.error = () => {};

function makeEnv(over) {
  const db = makeD1({});
  applyMigrations(db, ["0030_tag_master.sql"]);
  db.raw.exec("CREATE TABLE ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)");
  db.raw.prepare("INSERT INTO ups_settings (key, value) VALUES ('feature_flags', ?)").run(JSON.stringify({ AUCTION_FAA_ENABLED: "1", AUCTION_ERA_ENABLED: "1", AUCTION_INAPP_BID_ENABLED: "1" }));
  return { UPS_MFL_DB: db, TWB_OUTBOX_DB: db, MFL_COOKIE: `MFL_USER_ID=${STORED}`, COMMISH_API_KEY: "FAKE-ADMIN-KEY", LEAGUE_ID: "74598", YEAR: "2026", ...(over || {}) };
}
async function call(method, path, body, env = makeEnv()) {
  calls = [];
  const res = await worker.fetch(new Request("https://worker.test" + path, { method, body: body ? JSON.stringify(body) : undefined, headers: body ? { "content-type": "application/json" } : {} }), env, { waitUntil() {}, passThroughOnException() {} });
  const text = await res.text();
  return { status: res.status, text, calls: calls.slice(), env };
}
// A request that does something on MFL, as opposed to reading an export.
const acted = (r) => r.calls.filter((c) => /live_draft|auction_bid|\/import|\/logout|\/csetup/.test(c.url));
const Q = "L=74598&YEAR=2026";
const BID = { action: "bid", player_id: "14056", amount: 1000 };

test("a bid or nomination without a proven sign-in sends nothing and never uses the stored session", async () => {
  for (const q of [Q, `${Q}&MFL_USER_ID=`, `${Q}&MFL_USER_ID=made-up`, `${Q}&APIKEY=wrong`, `${Q}&MFL_USER_ID=tok-outsider`]) {
    for (const p of ["/api/auction/bid", "/api/auction/nominate"]) {
      const r = await call("POST", `${p}?${q}`, BID);
      t.ok([401, 403].includes(r.status), `${p} ${q} -> ${r.status}`);
      t.equal(acted(r).length, 0, `${p} ${q}: nothing sent`);
      t.equal(r.calls.filter((c) => c.stored).length, 0, `${p} ${q}: stored session unused`);
    }
  }
});
test("an owner's bid goes out on the owner's own session only", async () => {
  formAction = "auction_bid?L=74598";
  const r = await call("POST", `/api/auction/bid?${Q}&MFL_USER_ID=tok-owner`, BID);
  const posts = acted(r).filter((c) => c.method === "POST");
  t.equal(posts.length, 1, `${r.status} ${r.text.slice(0, 120)}`);
  t.equal(posts[0].tok, "tok-owner");
  // (public league exports may still be read with the stored session; the auction page and the bid never are)
  t.equal(r.calls.filter((c) => c.stored && !/\/export\?/.test(c.url)).length, 0);
});
test("a form scraped from a page cannot send a session off MFL", async () => {
  for (const action of ["https://collector.example.test/take", "http://www48.myfantasyleague.com/2026/auction_bid", "//collector.example.test/take"]) {
    for (const q of ["MFL_USER_ID=tok-owner", "APIKEY=FAKE-ADMIN-KEY"]) {
      formAction = action;
      const r = await call("POST", `/api/auction/bid?${Q}&${q}`, BID);
      t.ok(r.status >= 400, `${action} ${r.status}`);
      t.equal(r.calls.filter((c) => c.method === "POST").length, 0, action);
      t.ok(r.calls.every((c) => MFL.test(c.host) || (!c.stored && !c.tok)), `no session leaves MFL: ${action}`);
    }
  }
  formAction = "auction_bid?L=74598";
});
const ADMIN_PROBES = [["GET", "/admin/commish-settings"], ["POST", "/admin/commish-settings", { feature_flags: { WAIVERS_INAPP_ENABLED: true } }],
  ["GET", "/admin/config-health"], ["GET", "/admin/health-summary"], ["GET", "/admin/d1-status"], ["GET", "/admin/lineup/cases"],
  ["POST", "/admin/auction/delete-test-lots", {}], ["POST", "/admin/auction/delete-test-nom-fines?before=2099-01-01", {}], ["GET", "/admin/salary-change-log"], ["GET", "/admin/salary-adjustments/unresolved"]];
const q = (p, L, tok, year = "2026") => `${p}${p.includes("?") ? "&" : "?"}L=${L}&YEAR=${year}&MFL_USER_ID=${tok}`;
test("production: commissioner of another league — the test league included — is nobody here, whatever ?L= says", async () => {
  for (const [m, p, body] of ADMIN_PROBES) {
    for (const [tok, L] of [["tok-outsider", "99999"], ["tok-outsider", "74598"], ["tok-test", "25625"], ["tok-test", "74598"], ["tok-owner", "74598"]]) {
      const r = await call(m, q(p, L, tok), body);
      t.equal(r.status, 403, `${m} ${p} ${tok} L=${L}: ${r.text.slice(0, 100)}`);
    }
  }
});
test("the UPS commissioner still gets in", async () => {
  for (const [m, p] of ADMIN_PROBES.filter(([m]) => m === "GET")) {
    const r = await call(m, q(p, "74598", "tok-commish"));
    t.ok(![401, 403].includes(r.status), `${p}: ${r.status} ${r.text.slice(0, 100)}`);
  }
});
test("a test deployment proves authority against ITS league: the test-only commissioner works there, UPS's does not", async () => {
  const env = () => makeEnv({ LEAGUE_ID: "25625" });
  for (const [m, p] of ADMIN_PROBES.filter(([m]) => m === "GET")) {
    const mine = await call(m, q(p, "25625", "tok-test"), undefined, env());
    t.ok(![401, 403].includes(mine.status), `${p}: ${mine.status} ${mine.text.slice(0, 120)}`);
    t.equal((await call(m, q(p, "25625", "tok-commish"), undefined, env())).status, 403, `${p} UPS commissioner on the test deployment`);
    t.equal((await call(m, q(p, "74598", "tok-commish"), undefined, env())).status, 403, `${p} naming UPS on the test deployment`);
  }
});
test("the commissioner proof reads the ACTIVE season, never a season the request names", async () => {
  const r = await call("GET", q("/admin/d1-status", "74598", "tok-commish", "2012"));
  t.equal(r.status, 200);
  const asked = r.calls.filter((c) => /TYPE=myleagues/.test(c.url));
  t.ok(asked.length && asked.every((c) => c.url.includes("/2026/export")), asked.map((c) => c.url).join(" "));
});
test("a request naming another league carries no stored credential anywhere", async () => {
  for (const p of ["/roster-workbench", "/trade-workbench", "/salary-alignment-check", "/api/salary-adjustments/ledger", "/api/cap-adjustments/season", "/api/cap-penalty/preview",
    "/api/hot-cold", "/api/league-events", "/api/waivers/state", "/api/waivers/availability", "/trade-offers", "/api/auction/fa-schedule", "/acquisition-hub/bootstrap",
    "/acquisition-hub/free-agent-auction/live", "/acquisition-hub/rookie-draft/live"]) {
    const r = await call("GET", `${p}?L=99999&YEAR=2026&season=2026`);
    t.equal(r.calls.filter((c) => c.stored).length, 0, `${p}: ${r.status}`);
  }
});
test("trade callers: a franchise number from another league is not commissioner authority", async () => {
  const caller = (leagueId, home) => resolveTradeCaller({ url: new URL(`https://w/x?L=${leagueId}&YEAR=2026`), body: {}, env: { LEAGUE_ID: home },
    deps: { detectFranchise: async () => ({ franchise_id: "0008" }), commishFids: () => ["0008", "0000"] }, queryToken: "x", declaredFid: "" });
  t.equal((await caller("99999", "74598")).caller.isCommish, false);
  t.equal((await caller("25625", "74598")).caller.isCommish, false, "the test league is not this deployment's");
  t.equal((await caller("74598", "74598")).caller.isCommish, true);
  t.equal((await caller("25625", "25625")).caller.isCommish, true);
  t.equal((await caller("74598", "25625")).caller.isCommish, false);
});

await run("stored_session_authority");
