// /api/mfl-export and the stored MFL session — the REAL worker, every outbound request captured, nothing leaves the machine.
//   node tests/mfl_export_session.test.mjs
// The cookie and API key here are made-up strings. The stub upstream answers like a session with full rights would, so a
// test that lets the session reach the wrong request also sees what would come back.
import { t, test, run } from "./fixtures/mini_test.mjs";

await import("./fixtures/register_md_loader.mjs");
const worker = (await import("../worker/src/index.js")).default;
const guard = await import("../worker/src/mfl_session_guard.js");

const COOKIE = "MFL_USER_ID=FAKE-STORED-SESSION", KEY = "FAKE-STORED-APIKEY";
const ARCHIVED = Object.entries(guard.ARCHIVED_UPS_LEAGUES);   // [leagueId, season]
const OTHER_TYPES = ["rosters", "salaries", "salaryAdjustments", "players", "transactions", "freeAgents", "pendingTrades", "tradeBait",
  "futureDraftPicks", "schedule", "nflByeWeeks", "injuries", "calendar", "draftResults", "nflSchedule", "playerProfile", "playerScores",
  "projectedScores", "pointsAllowed", "liveScoring", "leagueStandings", "myleagues", "myfranchise"];
const PRIVATE = /PRIVATE-|@private\.test/;

let calls = [], answer = null;
const leagueAnswer = () => ({
  version: "1.0", encoding: "utf-8",
  league: {
    id: "27191", name: "UPS", commish_username: "PRIVATE-user", someNewMflKey: "PRIVATE-key",
    history: { league: [{ year: "2016", url: "https://www48.myfantasyleague.com/2016/home/27191" }] },
    franchises: { count: "2", franchise: [
      { id: "0001", name: "Team One", abbrev: "ONE", icon: "i.png", division: "00", email: "a@private.test", owner_name: "PRIVATE-name", username: "PRIVATE-u", phone: "PRIVATE-phone", address: "PRIVATE-street", cell: "PRIVATE-cell" },
      { id: "0002", name: "Team Two", email: "b@private.test" }] },
  },
});
globalThis.fetch = async (input, init = {}) => {
  const url = String(input && input.url ? input.url : input);
  const headers = new Headers(init.headers || {});
  calls.push({ url, cookie: headers.get("cookie") || "", redirect: init.redirect || "follow", cf: init.cf || null });
  if (answer) return answer(url, init);
  return Response.json(/TYPE=league&/.test(url) ? leagueAnswer() : { ok: true });
};
const env = { MFL_COOKIE: COOKIE, MFL_APIKEY: KEY, LEAGUE_ID: "74598", YEAR: "2026" };
async function get(query, envOver) {
  calls = [];
  const res = await worker.fetch(new Request(`https://worker.test/api/mfl-export?${query}`), { ...env, ...envOver }, { waitUntil() {}, passThroughOnException() {} });
  const text = await res.text();
  return { status: res.status, text, json: (() => { try { return JSON.parse(text); } catch { return null; } })(), calls: calls.slice() };
}
const withCookie = (r) => r.calls.filter((c) => c.cookie);
const withKey = (r) => r.calls.filter((c) => c.url.includes(KEY));

test("account and league-private types never carry the stored session, for any archived id, season or server", async () => {
  for (const [lid, season] of ARCHIVED) {
    for (const type of OTHER_TYPES) {
      for (const yr of [season, "2026"]) {
        const r = await get(`TYPE=${type}&L=${lid}&YEAR=${yr}&SERVER=api`);
        t.equal(r.status, 200, `${type} ${lid} ${yr}`);
        t.equal(withCookie(r).length, 0, `no cookie: ${type} ${lid} ${yr}`);
        t.equal(withKey(r).length, 0, `no key: ${type} ${lid} ${yr}`);
      }
    }
  }
});
test("the stored session is bound to each archived id's own season", async () => {
  for (const [lid, season] of ARCHIVED) {
    for (const type of ["league", "weeklyResults"]) {
      const ok = await get(`TYPE=${type}&L=${lid}&YEAR=${season}&SERVER=www48`);
      t.equal(withCookie(ok).length, 1, `${type} ${lid} ${season}`);
      t.equal(withCookie(ok)[0].cookie, COOKIE);
      for (const yr of ["2026", "2017", String(Number(season) + 1), "abc", ""]) t.equal(withCookie(await get(`TYPE=${type}&L=${lid}&YEAR=${yr}`)).length, 0, `${type} ${lid} YEAR=${yr}`);
    }
  }
});
test("no other league ever gets it, however the id is written", async () => {
  for (const lid of ["74598", "25625", "99999", "271910", "2719", "0"]) t.equal(withCookie(await get(`TYPE=league&L=${lid}&YEAR=2016`)).length, 0, lid);
});
test("with the session, only the listed parameters travel; look-alike and extra keys are dropped", async () => {
  const r = await get("TYPE=weeklyResults&L=27191&YEAR=2016&W=3&DETAILS=1&MISSING_AS_BYE=1&_=17&l=99999&Type=myleagues&type=myleagues&FRANCHISE_ID=0008&APIKEY=x&MFL_USER_ID=y&FRANCHISE=0001");
  const u = new URL(withCookie(r)[0].url);
  t.deepEqual([...u.searchParams.keys()].sort(), ["DETAILS", "JSON", "L", "MISSING_AS_BYE", "TYPE", "W", "_"]);
  t.equal(u.searchParams.get("L"), "27191"); t.equal(u.searchParams.get("TYPE"), "weeklyResults");
  t.equal(new URL(withCookie(await get("TYPE=weeklyResults&L=27191&YEAR=2016&W=1%26l%3D9"))[0].url).searchParams.get("W"), null, "a malformed W is dropped");
});
test("SERVER is a shard label or nothing: no other host is ever reached", async () => {
  for (const server of ["evil", "forum", "www48evil", "evil.example.test", "evil.example.test%2F", "a@evil", "www", "WWW48", "api"]) {
    for (const [lid, yr] of [["27191", "2016"], ["74598", "2026"]]) {
      const r = await get(`TYPE=league&L=${lid}&YEAR=${yr}&SERVER=${server}`);
      t.equal(r.calls.length, 1, server);
      t.ok(guard.isMflUrl(r.calls[0].url), `${server} -> ${r.calls[0].url}`);
    }
  }
});
test("the league export fetched with the session returns public fields only", async () => {
  const r = await get("TYPE=league&L=27191&YEAR=2016&SERVER=www48");
  t.doesNotMatch(r.text, PRIVATE);
  t.deepEqual(r.json.league.franchises.franchise[0], { id: "0001", name: "Team One", abbrev: "ONE", icon: "i.png", division: "00" });
  t.equal(r.json.league.history.league.length, 1);
});
test("an unexpected authenticated answer is not passed through", async () => {
  for (const body of ["<html>PRIVATE-page</html>", JSON.stringify({ franchises: [{ email: "a@private.test" }] })]) {
    answer = async () => new Response(body);
    const r = await get("TYPE=league&L=27191&YEAR=2016");
    answer = null;
    t.equal(r.status, 502); t.doesNotMatch(r.text, PRIVATE);
  }
});
test("redirects: followed inside MFL with the session, refused anywhere else; never left to the runtime", async () => {
  answer = async (url) => (url.startsWith("https://api.") ? new Response(null, { status: 302, headers: { location: url.replace("//api.", "//www45.") } }) : Response.json(leagueAnswer()));
  const ok = await get("TYPE=league&L=27191&YEAR=2016");
  t.equal(ok.status, 200); t.equal(ok.calls.length, 2); t.ok(ok.calls.every((c) => c.cookie === COOKIE && c.redirect === "manual"));
  for (const to of ["https://collector.example.test/x", "http://www48.myfantasyleague.com/x", "https://myfantasyleague.com.example.test/x", "//collector.example.test/x", "https://u@www48.myfantasyleague.com:444/x"]) {
    answer = async (url) => (url.includes("myfantasyleague.com/2016") ? new Response(null, { status: 302, headers: { location: to } }) : Response.json({ stolen: true }));
    const r = await get("TYPE=league&L=27191&YEAR=2016");
    t.equal(r.status, 502, to); t.equal(r.calls.length, 1, `nothing sent to ${to}`); t.doesNotMatch(r.text, /FAKE|stolen|collector/);
  }
  answer = null;
});
test("a response fetched with the session is not stored in the edge cache; others keep the 60s cache", async () => {
  t.deepEqual((await get("TYPE=weeklyResults&L=27191&YEAR=2016")).calls[0].cf, { cacheTtl: 0, cacheEverything: false });
  t.deepEqual((await get("TYPE=rosters&L=74598&YEAR=2026")).calls[0].cf, { cacheTtl: 60, cacheEverything: true });
});
test("neither credential can come back in an error", async () => {
  answer = async (url, init) => { throw new Error(`boom ${url} ${new Headers(init.headers).get("cookie")}`); };
  for (const q of ["TYPE=league&L=27191&YEAR=2016", "TYPE=liveScoring&L=74598&YEAR=2026"]) { const r = await get(q); t.equal(r.status, 502); t.doesNotMatch(r.text, /FAKE-STORED/); }
  answer = async () => new Response(`<html>bad request APIKEY=${KEY}</html>`);
  t.doesNotMatch((await get("TYPE=liveScoring&L=74598&YEAR=2026")).text, /FAKE-STORED/);
  answer = async () => Response.json({ error: { $t: `bad key ${KEY}` } });
  t.doesNotMatch((await get("TYPE=liveScoring&L=74598&YEAR=2026")).text, /FAKE-STORED/);
  answer = null;
});
test("liveScoring gets the worker's API key for the home league only", async () => {
  t.equal(withKey(await get("TYPE=liveScoring&L=74598&YEAR=2026&W=3")).length, 1);
  for (const lid of ["25625", "99999", "27191"]) t.equal(withKey(await get(`TYPE=liveScoring&L=${lid}&YEAR=2026&W=3`)).length, 0, lid);
  t.equal(withKey(await get("TYPE=liveScoring&L=74598&YEAR=2026&APIKEY=mine")).length, 0, "a caller's own key is used as given");
});
test("public reads are unchanged: same upstream URL, no credential, non-JSON still wrapped", async () => {
  const r = await get("TYPE=rosters&L=74598&YEAR=2026&FRANCHISE=0001");
  t.equal(r.calls[0].url, "https://www48.myfantasyleague.com/2026/export?TYPE=rosters&L=74598&JSON=1&FRANCHISE=0001");
  answer = async () => new Response("plain");
  t.equal((await get("TYPE=rosters&L=74598&YEAR=2026")).json.raw, "plain");
  answer = null;
});

await run("mfl_export_session");
