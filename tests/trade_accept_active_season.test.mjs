// A trade offer and its accept are judged in MFL's ACTIVE season, never the calendar year.
//   node tests/trade_accept_active_season.test.mjs
// The accept URLs name no ?YEAR= (the season is in the body), so from Jan 1 UTC the worker judged a 2026 trade as 2027:
//   • a pre-trade extension in it was refused (wrong_season);
//   • a 2026-tagged player in it was refused, by the 2027 tag deadline.
// The REAL worker on real SQLite with a stateful MFL (fixtures/worker_harness.mjs) and an injected clock. The season comes from
// the real resolver (league_year.js) reading a fake MFL: the env.YEAR pin the harness normally sets is removed.
import fs from "node:fs";
import { t, test, run } from "./fixtures/mini_test.mjs";

const RealDate = Date;
let NOW = RealDate.parse("2026-12-31T23:59:00Z");
globalThis.Date = class extends RealDate {
  constructor(...a) { super(...(a.length ? a : [NOW])); }
  static now() { return NOW; }
};
const { makeWorkerEnv, makeMfl, callWorker, quiet, ADMIN_KEY } = await import("./fixtures/worker_harness.mjs");
const WK17 = JSON.parse(fs.readFileSync(new URL("./fixtures/nfl_schedule_2026_wk17.json", import.meta.url), "utf8")).games;
const restore = quiet();

// WORLD: is the 2027 league there, and can MFL's league export be read at all?
let WORLD = { renewed: false, down: false };
function world(o) {
  NOW = RealDate.parse(o.now); WORLD = { renewed: !!o.renewed, down: !!o.down };
  const env = makeWorkerEnv({ TWR_TEST_NOW_MS: String(NOW) }); delete env.YEAR;
  const mfl = makeMfl(); mfl.install();
  const last = WORLD.renewed ? 2027 : 2026;
  mfl.st.league = { id: "74598", endWeek: "17", history: { league: Array.from({ length: last - 2009 }, (_, i) => ({ year: String(2010 + i) })) } };
  const inner = globalThis.fetch;
  const json = (x, status) => new Response(JSON.stringify(x), { status: status || 200 });
  globalThis.fetch = async (input, init) => {
    const u = new URL(typeof input === "string" ? input : input.url || String(input)), y = Number((/^\/(\d{4})\/export/.exec(u.pathname) || [])[1]), type = u.searchParams.get("TYPE");
    if (y && WORLD.down && (type === "league" || type === "nflSchedule")) return json({ error: "down" }, 500);
    if (y > last) return new Response("<H1>Not Found</H1>", { status: 404 });
    if (y && type === "nflSchedule") {
      const shift = y === 2026 ? 0 : (y - 2026) * 364 * 86400;
      return json({ nflSchedule: { week: "17", matchup: WK17.map((g) => ({ kickoff: String(g.kickoff + shift), team: g.teams.map((id) => ({ id, hasPossession: "0" })),
        gameSecondsRemaining: (g.kickoff + shift + 4 * 3600) * 1000 <= NOW ? "0" : "3600" })) } });
    }
    return inner(input, init);
  };
  // 14056 (team 0001) and 13100 (team 0002): final-year rookies, whose extension window runs to the May deadline
  const deal = { contractYear: "1", contractStatus: "Rookie", contractInfo: "CL 3|TCV 15K|AAV 5K|Y1-5K, Y2-5K, Y3-5K" };
  mfl.st.salaries = [{ id: "14056", salary: "5000", ...deal }, { id: "13100", salary: "5000", ...deal }];
  mfl.st.rosters["0001"] = [{ id: "14056", salary: 5000, ...deal }]; mfl.st.rosters["0002"] = [{ id: "13100", salary: 5000, ...deal }];
  return { env, mfl };
}

const EXT = (season) => [{ player_id: "14056", player_name: "P14056", from_franchise_id: "0001", to_franchise_id: "0002", season, extension_term: "2YR", option_key: "2YR|NONE", loaded_indicator: "NONE",
  new_contract_status: "EXT2", new_TCV: 55000, new_aav_future: 25000, new_contract_length: 3, preview_contract_info_string: "CL 3| TCV 55K| AAV 5K, 25K| Y1-5K, Y2-25K, Y3-25K" }];
const player = (pid, o) => ({ asset_id: `P_${pid}`, type: "PLAYER", player_id: String(pid), player_name: `P${pid}`, salary: 5000, taxi: false, contract_info: "", ...(o || {}) });
const payload = ({ season = "2026", ext, tagged } = {}) => ({
  schema_version: 1, source: "test", league_id: "74598", season,
  teams: [{ role: "left", franchise_id: "0001", selected_assets: [player(14056, tagged ? { contract_type: "Tag" } : null)], traded_salary_adjustment_k: 0 },
    { role: "right", franchise_id: "0002", selected_assets: [player(13100)], traded_salary_adjustment_k: 0 }],
  extension_requests: ext ? EXT(season) : [], ui: { left_team_id: "0001", right_team_id: "0002" }, validation: { status: "ready" },
});
const post = (env, path, tok, body) => callWorker(env, "POST", `${path}?MFL_USER_ID=${tok}`, { body });
const offer = (env, p, q) => post(env, "/trade-offers" + (q || ""), "tok-B", { league_id: "74598", season: p.season, from_franchise_id: "0001", to_franchise_id: "0002", message: "", payload: p });
// Accept bodies, none with ?YEAR= in the URL: desktop, phone, and the draft hub (which names no season at all).
// The desktop's exact body also repeats the extension list in offer_extension_requests: tests/trade_accept_repeated_extension.test.mjs
// drives the real page, and the test below checks it on both sides of New Year.
const accepts = {
  desktop: (env, id, p) => post(env, "/trade-offers/action", "tok-C", { league_id: "74598", season: p.season, offer_id: id, proposal_id: id, trade_id: id, action: "ACCEPT", acting_franchise_id: "0002", payload: p,
    offer_from_franchise_id: "0001", offer_to_franchise_id: "0002", direct_mfl: true }),
  phone: (env, id, p) => post(env, "/api/trades/proposals/action", "tok-C", { action: "ACCEPT", trade_id: id, league_id: "74598", franchise_id: "0002", year: p.season, message: "" }),
  "draft hub": (env, id) => callWorker(env, "POST", "/api/trades/proposals/action?L=74598&MFL_USER_ID=tok-C", { body: { proposal_id: id, action: "accept", acting_franchise_id: "0002" } }),
};
const lastId = (mfl) => mfl.st.pending[mfl.st.pending.length - 1].trade_id;

// NEWEST FIRST: the worker keeps its season answer for 10 minutes, and a clock that moves back makes it read MFL again.
const JAN4 = "2027-01-04T14:00:00Z";
const DAYS = [
  ["Feb 14, not renewed yet", { now: "2027-02-14T17:00:00Z" }],
  ["Jan 8, 8 PM ET", { now: "2027-01-09T01:00:00Z" }],
  ["Jan 4, the 2027 league created early", { now: "2027-01-04T15:00:00Z", renewed: true }],
  ["Jan 4, 9 AM ET", { now: JAN4 }],
  ["Jan 1, noon ET", { now: "2027-01-01T17:00:00Z" }],
  ["Dec 31, 7:01 PM ET", { now: "2027-01-01T00:01:00Z" }],
  ["Dec 31, 6:59 PM ET", { now: "2026-12-31T23:59:00Z" }],
];

test("September 2027, renewed: a 2027-tagged player can be traded (the May deadline has passed)", async () => {
  const { env, mfl } = world({ now: "2027-09-15T16:00:00Z", renewed: true }), p = payload({ season: "2027", tagged: true });
  const sent = await offer(env, p); t.ok(sent.status < 300, sent.text.slice(0, 300));
  t.equal((await accepts.phone(env, lastId(mfl), p)).status, 200); t.equal(mfl.st.done.length, 1);
});
test("Feb 15, renewed: a tagged player is locked again until May, and a 2026 trade can't be sent", async () => {
  const { env, mfl } = world({ now: "2027-02-15T17:00:00Z", renewed: true });
  const locked = await offer(env, payload({ season: "2027", tagged: true }));
  t.ok(locked.status >= 400, locked.text.slice(0, 200)); t.match(locked.text, /tagged players cannot be traded/);
  const old = await offer(env, payload({ season: "2026", ext: true }));
  t.equal(old.status, 403, old.text.slice(0, 200)); t.match(old.text, /season_not_active/);
  t.deepEqual([mfl.st.pending.length, mfl.st.imports.length], [0, 0], "nothing reached MFL");
});

for (const [label, w] of DAYS) {
  for (const [shape, accept] of Object.entries(accepts)) {
    test(`${label}, ${shape}: a trade with a pre-trade extension is accepted and the extension applied`, async () => {
      const { env, mfl } = world(w), p = payload({ ext: true });
      const sent = await offer(env, p); t.ok(sent.status < 300, `offer: ${sent.text.slice(0, 300)}`);
      const r = await accept(env, lastId(mfl), p);
      t.equal(r.status, 200, r.text.slice(0, 400)); t.equal(r.json.ok, true); t.equal(mfl.st.done.length, 1);
      t.equal(mfl.st.salaries[0].contractYear, "3", "the extension reached MFL");
    });
    test(`${label}, ${shape}: a trade holding a 2026-tagged player is sent and accepted`, async () => {
      const { env, mfl } = world(w), p = payload({ tagged: true });
      const sent = await offer(env, p); t.ok(sent.status < 300, `offer: ${sent.text.slice(0, 300)}`);
      const r = await accept(env, lastId(mfl), p);
      t.equal(r.status, 200, r.text.slice(0, 400)); t.equal(mfl.st.done.length, 1);
    });
  }
  if (w.now !== JAN4) continue;

  test("Jan 4: a counter-offer that holds a 2026-tagged player goes through", async () => {
    const { env, mfl } = world(w), sent = await offer(env, payload()); t.ok(sent.status < 300, sent.text.slice(0, 200));
    const back = payload({ tagged: true }); back.teams = [{ ...back.teams[1], role: "left" }, { ...back.teams[0], role: "right" }]; back.ui = { left_team_id: "0002", right_team_id: "0001" };
    const r = await post(env, "/trade-offers/action", "tok-C", { league_id: "74598", season: "2026", trade_id: lastId(mfl), action: "COUNTER", acting_franchise_id: "0002",
      offer_from_franchise_id: "0001", offer_to_franchise_id: "0002", counter_payload: back, payload: back });
    t.doesNotMatch(r.text, /tagged players cannot be traded/); t.equal(r.status, 200, r.text.slice(0, 400));
  });
  // The three-team accept (web and the Discord button) and the staged two-team accept ask this route, naming the trade's own season.
  const compliance = (env, q, body) => callWorker(env, "POST", q, { body: { league_id: "74598", season: "2026", from_franchise_id: "0001", offer_created_at_utc: "2027-01-04T13:00:00Z",
    movements: [{ from: "0001", to: "0002", tokens: ["14056"], asset_tokens: ["P_14056"] }, { from: "0002", to: "0001", tokens: ["13100"], asset_tokens: ["P_13100"] }], extension_requests: EXT("2026"), ...(body || {}) } });
  const named = `/admin/3way/compliance?L=74598&YEAR=2026&APIKEY=${ADMIN_KEY}`;
  test("Jan 4: the check behind three-team and staged accepts still passes the extension", async () => {
    const { env } = world(w), r = await compliance(env, named);
    t.equal(r.status, 200, r.text.slice(0, 300)); t.deepEqual(r.json.compliance.extension_skipped, []);
  });
  test("Jan 4: an extension built for another season is still refused", async () => {
    const { env } = world(w), r = await compliance(env, named, { extension_requests: EXT("2027") });
    t.deepEqual(r.json.compliance.extension_skipped, [{ player_id: "14056", reason: "wrong_season" }]);
  });
  test("the desktop's own accept, which states the extension list twice, goes through and the extension is applied once, in August too", async () => {
    for (const now of [w.now, "2026-08-20T16:00:00Z"]) {
      const { env, mfl } = world({ now }), p = payload({ ext: true });
      const sent = await offer(env, p); t.ok(sent.status < 300, sent.text.slice(0, 300));
      const body = { league_id: "74598", season: "2026", trade_id: lastId(mfl), action: "ACCEPT", acting_franchise_id: "0002", payload: p, offer_extension_requests: p.extension_requests };
      const changed = await post(env, "/trade-offers/action", "tok-C", { ...body, offer_extension_requests: [{ ...p.extension_requests[0], new_TCV: 40000 }] });
      t.deepEqual([changed.status, changed.json.code, mfl.st.done.length], [409, "payload_mismatch", 0], "a second list that differs is still refused");
      const r = await post(env, "/trade-offers/action", "tok-C", body);
      t.equal(r.status, 200, r.text.slice(0, 400)); t.deepEqual([mfl.st.done.length, mfl.writes("salaries").length], [1, 1], now);
      t.equal(mfl.st.salaries[0].contractYear, "3", "the extension reached MFL");
    }
  });
  test("MFL can't say which season is active: the extension is refused, and an offer or accept answers 503 and sends nothing", async () => {
    const early = { now: "2027-01-04T13:00:00Z", down: true }, { env, mfl } = world(early);
    const r = await compliance(env, named);
    t.deepEqual(r.json.compliance.extension_skipped, [{ player_id: "14056", reason: "authority_unavailable:season" }]);
    const id = mfl.addPending({ offeringteam: "0001", offeredto: "0002", will_receive: "13100," }), p = payload({ tagged: true });
    for (const [who, x] of [["offer", await offer(env, p)], ...(await Promise.all(Object.entries(accepts).map(async ([k, f]) => [k, await f(env, id, p)])))]) {
      t.equal(x.status, 503, `${who}: ${x.text.slice(0, 200)}`); t.match(x.text, who === "draft hub" ? /identity_unavailable/ : /season_unresolved/, who);   // the hub names no season: the sign-in check, which needs it too, refuses first
    }
    t.equal(mfl.st.imports.length, 0, "nothing was sent to MFL"); t.equal(mfl.st.done.length, 0);
  });
}

await run("trade_accept_active_season");
restore();
