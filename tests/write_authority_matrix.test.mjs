// Route by route: the person who may do the action does it; the same kind of person may not do it for another team; an
// owner may not do the commissioner's. The REAL worker, real SQLite, a stand-in MFL — nothing leaves the machine.
//   node tests/write_authority_matrix.test.mjs
// Owners: tok-O = 0003, tok-B = 0001, tok-C = 0002 · commissioner: tok-A = 0008 (session) or the admin key.
// Also covered elsewhere: lineup / bid / pick (write_door), trade offers and replay (trade_2way_authz), 3-team load and
// cancel (trade_3way_routes, trade_3way_http), preview and queue (trade_compliance_preview_and_queue), contracts
// (contract_update_authz), roster actions (roster_action_membership_authz), admin routes (admin_route_security).
import { t, test, run } from "./fixtures/mini_test.mjs";
import { makeWorkerEnv, makeMfl, callWorker, quiet, ADMIN_KEY, bindSelf } from "./fixtures/worker_harness.mjs";
import { seedTrade, readRow, TRADE_ID } from "./fixtures/trade_3way_fixture.mjs";
import { THREE_WAY_MIGRATIONS } from "./fixtures/d1_sqlite.mjs";
const { createStaged2WayTrade } = await import("../worker/src/trade_2way.js");
const { ADMIN_ROUTES } = await import("../worker/src/admin_routes.js");
const { classifyAdminRequest } = await import("../worker/src/admin_front_door.js");

const restore = quiet();
const Q = "L=74598&YEAR=2026";
// A stand-in MFL that also records every outbound request, with whose credential it went.
function world(over) {
  const env = makeWorkerEnv({ MFL_APIKEY: "mfl-api-key", GITHUB_PAT: "test-pat", TRADE_2WAY_STAGING_ENABLED: "1", TRADE_3WAY_EXECUTE: "0",
    __migrations: [...THREE_WAY_MIGRATIONS, "0164_ups_2way_trades.sql"], ...(over || {}) });
  const mfl = makeMfl({ tokens: { "tok-H": "0012" } }); mfl.install();
  const inner = globalThis.fetch;
  const sent = [];
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(String(input && input.url ? input.url : input));
    const cookie = new Headers(init.headers || {}).get("cookie") || "";
    sent.push({ url, method: (init.method || "GET").toUpperCase(), cookie, body: String(init.body || "") });
    if (url.hostname === "api.github.com") return new Response(null, { status: 204 });
    return inner(input, init);
  };
  const writes = () => sent.filter((s) => (s.url.hostname.endsWith("myfantasyleague.com") && (/\/import|live_draft|auction_bid/.test(s.url.pathname)) && !(s.method === "GET" && /\/import/.test(s.url.pathname) && !s.url.searchParams.get("APIKEY")))
    || (s.url.hostname === "discord.com" && s.method !== "GET") || (s.url.hostname === "api.github.com" && s.method !== "GET"));
  return { env, mfl, sent, writes };
}
const post = (w, path, query, body) => callWorker(w.env, "POST", `${path}?${Q}${query}`, { body: body || {} });
const refused = (w, r, label) => { t.ok([400, 401, 403, 404, 410].includes(r.status), `${label}: refused, got ${r.status} ${r.text.slice(0, 160)}`); t.deepEqual(w.writes().map((s) => s.url.pathname), [], `${label}: nothing sent`); };
const allowed = (r, label) => t.ok(![401, 403, 404].includes(r.status), `${label}: authorized, got ${r.status} ${r.text.slice(0, 200)}`);

test("trade bait: own list on own session; another team refused", async () => {
  const body = (f) => ({ franchiseId: f, willGiveUp: ["15000"], playerNames: { 15000: "P" } });
  const own = world(); const r = await post(own, "/api/submit-trade-bait", "&MFL_USER_ID=tok-O", body("0003"));
  allowed(r, "own"); const imp = own.sent.filter((s) => /\/import/.test(s.url.pathname));
  t.ok(imp.length >= 1, r.text.slice(0, 200)); t.ok(imp.every((s) => /tok-O/.test(s.cookie)), "owner's own session");
  const other = world(); refused(other, await post(other, "/api/submit-trade-bait", "&MFL_USER_ID=tok-O", body("0001")), "0003 for 0001");
});

test("draft-room trade proposal: own team only; processing is the commissioner's", async () => {
  const body = (from) => ({ from_fid: from, to_fid: "0002", give: ["14056"], receive: ["15000"], simulate: false });
  const own = world(); const r = await post(own, "/api/trade", "&MFL_USER_ID=tok-B", body("0001"));
  allowed(r, "own"); const imp = own.writes().filter((s) => /\/import/.test(s.url.pathname));
  t.equal(imp.length, 1, r.text.slice(0, 200)); t.match(imp[0].body + imp[0].url.search, /FRANCHISE_ID=0001/);
  const other = world(); refused(other, await post(other, "/api/trade", "&MFL_USER_ID=tok-O", body("0001")), "0003 proposing as 0001");
  for (const team of ["0003", "0001"]) { const p = world(); refused(p, await post(p, "/api/trade/process", "&MFL_USER_ID=tok-O", { from_fid: team, to_fid: "0002", give: ["14056"], receive: ["15000"], simulate: false }), `owner processing as ${team}`); }
  const com = world(); allowed(await post(com, "/api/trade/process", "&MFL_USER_ID=tok-A", { from_fid: "0001", to_fid: "0002", give: ["14056"], receive: ["15000"], simulate: false }), "commissioner processes");
});

test("waiver claims and adds: another team refused", async () => {
  for (const p of ["/api/waivers/bbid-plan", "/api/waivers/fcfs"]) {
    const w = world({ WAIVERS_INAPP_ENABLED: "1" });
    refused(w, await post(w, p, "&MFL_USER_ID=tok-O", { franchise_id: "0001", add: "15000", add_player_id: "15000", groups: [] }), `${p} 0003 for 0001`);
  }
});

test("auction nomination: own team; another team refused", async () => {
  const own = world();
  const inner = globalThis.fetch;
  globalThis.fetch = async (u, i) => (new URL(String(u)).pathname.endsWith("/options")
    ? new Response('<form action="auction_bid" method="post"><input name="PLAYER_PICK"><input name="BID_AMOUNT"><input type="submit" name="SUB" value="Nominate"></form>') : inner(u, i));
  const r = await post(own, "/acquisition-hub/free-agent-auction/action", "&MFL_USER_ID=tok-O", { action: "nominate", player_id: "14056", amount: 1000 });
  t.equal(r.status, 503, "the archived route stays off");
  const other = world(); other.env.UPS_MFL_DB.raw.exec("CREATE TABLE IF NOT EXISTS ups_settings (key TEXT PRIMARY KEY, value TEXT, updated_at TEXT)");
  for (const p of ["/api/auction/bid", "/api/auction/nominate"]) refused(other, await post(other, p, "&MFL_USER_ID=tok-O", { player_id: "14056", amount: 1000, franchise_id: "0001" }), `${p} 0003 for 0001`);
});

const THREE = ["cancel", "recheck", "ack-cap", "select-drops"];
test("3-team trade actions: a team outside the deal can do nothing; a team in it can act", async () => {
  for (const a of THREE) {
    const w = world(); seedTrade(w.env); const before = JSON.stringify(readRow(w.env));
    const r = await post(w, `/api/trades/3way/${a}`, "&MFL_USER_ID=tok-O", { id: TRADE_ID, player_ids: ["14056"] });   // 0003: not in the deal
    refused(w, r, `outsider ${a}`); t.equal(JSON.stringify(readRow(w.env)), before, `${a}: trade unchanged`);
    for (const claim of [{ acting_franchise_id: "0008" }, { franchise_id: "0008" }]) {
      refused(w, await post(w, `/api/trades/3way/${a}`, "&MFL_USER_ID=tok-O", { id: TRADE_ID, player_ids: ["14056"], ...claim }), `outsider ${a} claiming the initiator`);
      t.equal(JSON.stringify(readRow(w.env)), before);
    }
    if (a === "select-drops") continue;   // the action itself was removed (410 for everyone)
    const mine = world(); seedTrade(mine.env); bindSelf(mine.env);
    allowed(await post(mine, `/api/trades/3way/${a}`, "&MFL_USER_ID=tok-A", { id: TRADE_ID, player_ids: ["16614"] }), `initiator ${a}`);
  }
  const w = world(); refused(w, await post(w, "/api/trades/3way", "&MFL_USER_ID=tok-O", { initiator: { fid: "0008" }, franchise_id: "0008", movements: [] }), "creating as another team");
});

async function staged() {
  const w = world();
  const made = await createStaged2WayTrade(w.env, {}, { leagueId: "74598", season: "2026", from: { fid: "0008", name: "A" }, to: { fid: "0001", name: "B" }, movements: [{ from: "0008", to: "0001", asset_tokens: ["P_16614"], cap_k: 0 }] });
  t.ok(made.ok, JSON.stringify(made));
  w.sent.length = 0;
  const row = () => JSON.stringify(w.env.UPS_MFL_DB.raw.prepare("SELECT * FROM ups_2way_trades WHERE id=?").get(made.id));
  return { ...w, id: made.id, row };
}
test("staged 2-team trade: outsiders can do nothing, only the recipient accepts, a party cancels; executing is the commissioner's", async () => {
  for (const a of ["accept", "cancel", "recheck", "select-drops"]) {
    const w = await staged(); const before = w.row();
    refused(w, await post(w, `/api/trades/2way/${a}`, "&MFL_USER_ID=tok-C", { id: w.id, player_ids: ["16614"] }), `outsider ${a}`);   // 0002
    refused(w, await post(w, `/api/trades/2way/${a}`, "&MFL_USER_ID=tok-C", { id: w.id, player_ids: ["16614"], acting_franchise_id: "0001" }), `outsider ${a} claiming the recipient`);
    t.equal(w.row(), before, `${a}: unchanged`);
  }
  const sender = await staged(); const before = sender.row();
  refused(sender, await post(sender, "/api/trades/2way/accept", "&MFL_USER_ID=tok-A", { id: sender.id }), "the sender accepting their own offer");
  t.equal(sender.row(), before);
  const rec = await staged(); bindSelf(rec.env);
  allowed(await post(rec, "/api/trades/2way/accept", "&MFL_USER_ID=tok-B", { id: rec.id }), "the recipient accepts");
  const can = await staged(); allowed(await post(can, "/api/trades/2way/cancel", "&MFL_USER_ID=tok-B", { id: can.id }), "a party cancels");
  t.notEqual(can.row(), before);
  const ex = await staged(); refused(ex, await post(ex, "/api/trades/2way/execute", "&MFL_USER_ID=tok-B", { id: ex.id }), "an owner executing");
});

test("after-trade refresh: nobody's refresh re-runs contracts (R1-C: reconcile is off); an owner's starts no workflow; the commissioner's can", async () => {
  const w = world(); const selfCalls = [];
  w.env.SELF = { fetch: async (u) => { selfCalls.push(new URL(String(u))); return Response.json({ ok: true }); } };
  const body = { trade_id: "2001", acting_franchise_id: "0001", reconcile_extensions: true, dispatch_refresh_mym_json: false, season: "2026" };
  const own = await post(w, "/refresh/after-trade", "&MFL_USER_ID=tok-B", body);
  allowed(own, "owner");
  t.equal(selfCalls.filter((u) => u.pathname === "/reconcile/extensions").length, 0, "no contract re-run for an owner");
  const com = await post(w, "/refresh/after-trade", "&MFL_USER_ID=tok-A", body);
  t.equal(selfCalls.filter((u) => u.pathname === "/reconcile/extensions").length, 0, "R1-C: not the commissioner either, even when the page asks");
  t.equal(com.json && com.json.reconcile_extensions && com.json.reconcile_extensions.reason, "temporarily_disabled", "and the answer says so");
  // the pages ask for the data workflow by default
  for (const [who, expected] of [["tok-B", 0], ["tok-A", 1]]) {
    const d = world(); d.env.SELF = { fetch: async () => Response.json({ ok: true }) };
    const r = await post(d, "/refresh/after-trade", `&MFL_USER_ID=${who}`, { ...body, dispatch_refresh_mym_json: true, reconcile_extensions: false });
    allowed(r, who);
    t.equal(d.sent.filter((s) => s.url.hostname === "api.github.com").length, expected, who);
  }
});

test("commissioner actions: an owner is refused on each; the commissioner (session) and the key are let in", async () => {
  const order = Array.from({ length: 12 }, (_, i) => ({ pick: i + 1, franchise_id: String(i + 1).padStart(4, "0"), franchise_name: "x" }));
  for (const p of ["/api/draft-status", "/api/r6/announce-kickoff", "/api/r6/apply-order", "/api/r6/publish-final-order", "/api/taxi-callups/confirm",
    "/acquisition-hub/rookie-draft/reconcile-contracts", "/acquisition-hub/admin/refresh", "/refresh-mym-json"]) {
    const body = { requested_by: "0008", live: true, order, league_id: "74598", season: "2026" };
    const o = world(); refused(o, await post(o, p, "&MFL_USER_ID=tok-O", body), `owner ${p}`);
    for (const who of ["&MFL_USER_ID=tok-A", `&APIKEY=${ADMIN_KEY}`]) { const c = world(); const r = await post(c, p, who, body); allowed(r, `${p} ${who.slice(1, 16)}`); }
  }
});

test("signed out, or with a made-up sign-in: no bid, contract, lineup, trade or roster request is taken, on any address", async () => {
  const me = { L: "74598", YEAR: "2026", franchise_id: "0003", franchiseId: "0003", player_id: "15000" }, K = { ...me, contract_year: 1, contract_info: "CL 1| TCV 25K| AAV 25K| GTD: 18.75K| Y1-25K", salary: 25000 };
  const ASKS = {
    "/api/waivers/bbid-plan": { ...me, rounds: [{ round: 1, picks: [{ add_pid: "15001", amount: 4000 }] }] }, "/api/waivers/fcfs": { ...me, add_pid: "15001", drop_pids: ["15000"] },
    "/api/auction/bid": { ...me, amount: 5000, bid: 5000 }, "/api/auction/nominate": { ...me, amount: 5000, bid: 5000 }, "/acquisition-hub/free-agent-auction/action": { ...me, action: "bid", amount: 5000 }, "/acquisition-hub/expired-rookie-auction/action": { ...me, action: "bid", amount: 5000 },
    "/commish-contract-update": { ...K, submission_kind: "tag", contract_status: "TAG", tag_side: "OFFENSE", commish_override_flag: 1 }, "/offer-mym": { ...K, submission_kind: "mym", contract_status: "Vet-MYM" }, "/offer-restructure": { ...K, submission_kind: "restructure", contract_status: "Veteran" },
    "/roster-workbench/action": { ...me, action: "drop_player" }, "/api/submit-lineup": { ...me, week: 17, starters: ["15000"] }, "/api/submit-trade-bait": { ...me, willGiveUp: ["15000"], playerNames: { 15000: "P" } }, "/api/pick": { ...me, simulate: false },
    "/api/trade": { from_fid: "0003", to_fid: "0002", give: ["15000"], receive: ["15001"], simulate: false }, "/api/trades/proposals": { ...me, from_franchise_id: "0003", to_franchise_id: "0002" }, "/api/taxi-callups/confirm": me,
  };
  for (const [path, body] of Object.entries(ASKS)) for (const [who, q] of [["signed out", ""], ["made-up sign-in", "&MFL_USER_ID=made-up"], ["claims to be the commissioner", "&MFL_USER_ID=made-up&F=0000&commish=1&IS_COMMISH=1"]]) {
    const w = world({ WAIVERS_INAPP_ENABLED: "1", AUCTION_INAPP_ENABLED: "1" }), tables = () => w.env.UPS_MFL_DB.raw.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(({ name }) => `${name} ${w.env.UPS_MFL_DB.raw.prepare(`SELECT COUNT(*) n FROM "${name}"`).get().n}`).filter((x) => !x.endsWith(" 0")), before = tables();
    const r = await post(w, path, q, body); t.equal(r.status, /acquisition-hub/.test(path) ? 503 : 401, `${path}, ${who}: ${r.text.slice(0, 160)}`);   // 503: those two are switched off for everyone t.ok(!(r.json && r.json.ok === true), `${path}, ${who}`);
    t.deepEqual(w.writes().map((s) => s.url.pathname), [], `${path}, ${who}: nothing sent`); t.deepEqual(tables(), before, `${path}, ${who}: nothing kept`);
  }
});

test("every admin write route refuses an owner's session", async () => {
  const w = world(); let n = 0;
  for (const raw of Object.keys(ADMIN_ROUTES)) {
    const p = raw.replace(/:[a-z_]+/gi, "abc123");
    for (const m of ["POST", "PUT", "DELETE"]) {
      if (classifyAdminRequest(p, m) !== "admin") continue;
      n += 1;
      const r = await callWorker(w.env, m, `${p}?${Q}&MFL_USER_ID=tok-O`, { body: { league_id: "74598", season: "2026", franchise_id: "0003" } });
      const off = p === "/admin/trade/postprocess-retry" || p === "/admin/3way/retry";   // R1-C: switched off for everyone
      t.ok(off ? r.status === 503 : [401, 403].includes(r.status), `${m} ${p}: ${r.status}`);
    }
  }
  t.ok(n > 40, String(n)); t.deepEqual(w.writes().map((s) => s.url.pathname), []);
});

await run("write_authority_matrix");
restore();
