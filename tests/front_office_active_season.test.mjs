// Front Office (desktop): the season comes from the league's active season, never from the calendar.
//
// The menu link carries no year, so the page used the calendar year. That reads 2027 from Dec 31, 2026, 7:00 PM ET (January 1
// UTC), during UPS Week 17, when the live season is still 2026 and no 2027 league exists: the roster didn't load and every
// action was refused as the wrong season.
//
// Runs the page's REAL startup (tests/fixtures/front_office_v2_harness.mjs) at a chosen instant, against the worker's REAL
// season rule (league_year.js) and REAL write check (write_door.js) on a stub MFL. No network.
//   node tests/front_office_active_season.test.mjs
import fs from "node:fs";
import { loadFrontOfficeV2 } from "./fixtures/front_office_v2_harness.mjs";
import { t, test, run } from "./fixtures/mini_test.mjs";
import { resolveActiveSeason } from "../worker/src/league_year.js";
import { checkWrite } from "../worker/src/write_door.js";

const LG = "74598", SESSION = "owner-session-for-this-test";
const at = (iso) => Date.parse(iso);
const NOT_FOUND = { status: 404, text: "<H1>Not Found</H1>" };
const history = (to) => ({ league: Array.from({ length: to - 2009 }, (_, i) => ({ year: String(2010 + i) })) });

// The worker's answer to GET /api/active-season. latest: the newest league MFL lists. week17: "playing" | "final".
function activeSeasonAt(now, { latest = 2026, week17 = "playing", mfl = "up" } = {}) {
  const memo = new Map([[`${LG}:2025`, 1]]);          // last season is long finished
  if (week17 === "final") memo.set(`${LG}:2026`, 1);
  const lastGame = at("2027-01-04T20:15:00-05:00") / 1000;
  return resolveActiveSeason({
    leagueId: LG, nowMs: now, completeMemo: memo,
    readLeague: async (y) => {
      if (mfl === "down") throw new Error("timed out");
      return y > latest ? NOT_FOUND : { status: 200, text: JSON.stringify({ league: { id: LG, endWeek: "17", history: history(latest) } }) };
    },
    readSchedule: async (y, w) => ({ nflSchedule: { week: String(w), matchup: [{ kickoff: String(lastGame), gameSecondsRemaining: "3600", team: [{ id: "AAA" }, { id: "BBB" }] }] } }),
  });
}

// One Front Office page. href: the address it was opened at. worker: options for activeSeasonAt, or a function returning the raw answer.
async function open({ now, href = "https://www48.myfantasyleague.com/2026/home/74598?MODULE=MESSAGE7", worker = {}, win = {} }) {
  const w = { worker, now };
  const calls = [];
  const els = {};
  const element = (sel) => els[sel] || (els[sel] = {
    sel, style: {}, dataset: {}, hidden: false, innerHTML: "", textContent: "", value: "", handlers: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    addEventListener(type, fn) { (this.handlers[type] = this.handlers[type] || []).push(fn); },
    appendChild() {}, setAttribute() {}, removeAttribute() {}, querySelector: () => null, querySelectorAll: () => [], closest: () => null, focus() {},
  });
  class Clock extends Date { constructor(...a) { super(...(a.length ? a : [w.now])); } static now() { return w.now; } }
  const json = (status, body) => ({ ok: status < 400, status, json: async () => body, text: async () => JSON.stringify(body) });
  const season = () => (typeof w.worker === "function" ? w.worker() : activeSeasonAt(w.now, w.worker));
  const fetchStub = async (u, init) => {
    const url = new URL(String(u), href), method = (init && init.method) || "GET";
    if (!url.pathname.endsWith("/VERSION.json")) calls.push({ path: url.pathname, year: url.searchParams.get("YEAR") || url.searchParams.get("season"), method });
    if (url.pathname === "/api/active-season") { const r = await season(); return json(r.ok ? 200 : 503, r); }
    if (url.pathname === "/roster-workbench/action") {
      const request = new Request(url, { method, headers: { "Content-Type": "application/json" }, body: init.body });
      const verdict = await checkWrite({ request, url, env: { LEAGUE_ID: LG }, activeSeason: season,
        fetchImpl: async () => json(200, { leagues: { league: [{ league_id: LG, franchise_id: "0008" }] } }) });
      return verdict.allow ? json(200, { ok: true }) : json(verdict.http, verdict.body);
    }
    if (url.pathname === "/roster-workbench") {
      const y = Number(url.searchParams.get("YEAR")), latest = (typeof w.worker === "object" && w.worker.latest) || 2026;
      return y > latest ? json(502, { ok: false }) : json(200, { ok: true, salary_cap_dollars: 300000, teams: [{ franchise_id: "0008", franchise_name: "Team Eight", players: [] }] });
    }
    return json(404, {});
  };
  const quiet = { ...console, log() {}, warn() {}, error() {} };
  const { hooks } = loadFrontOfficeV2(
    { location: { href, pathname: new URL(href).pathname, hostname: new URL(href).hostname, origin: new URL(href).origin }, addEventListener() {}, localStorage: { getItem: () => null, setItem() {} }, ...win },
    { hooks: ["init", "postRosterAction"], raw: "season: () => SEASON",
      document: { cookie: `MFL_USER_ID=${SESSION}`, querySelector: (s) => (s === "#fo-tabs" ? null : element(s)), dispatchEvent() {} },
      globals: { fetch: fetchStub, Date: Clock, console: quiet, CustomEvent: class {}, setInterval: () => 0, setTimeout: () => 0, clearInterval() {} } });
  await hooks.init();
  return { hooks, calls, el: element, w, roster: () => element("#fo-roster-tbody").innerHTML, teams: () => hooks.STATE.teams.length };
}
const years = (p) => [...new Set(p.calls.map((c) => c.year).filter(Boolean))];
const act = async (p) => { try { await p.hooks.postRosterAction("drop_player", "0008", "100"); return "accepted"; } catch (e) { return e.code || e.message; } };

const INSTANTS = [
  ["Dec 31, 6:59 PM ET", "2026-12-31T18:59:00-05:00"], ["Dec 31, 7:01 PM ET", "2026-12-31T19:01:00-05:00"],
  ["Dec 31, 11:59 PM ET", "2026-12-31T23:59:00-05:00"], ["Jan 1, 12:01 AM ET", "2027-01-01T00:01:00-05:00"],
  ["Jan 4, noon ET", "2027-01-04T12:00:00-05:00"], ["Jan 8, 7:59 PM ET", "2027-01-08T19:59:00-05:00"],
  ["Jan 8, 8:01 PM ET", "2027-01-08T20:01:00-05:00"], ["Jan 17", "2027-01-17T12:00:00-05:00"], ["Feb 2", "2027-02-02T12:00:00-05:00"],
];
for (const [name, iso] of INSTANTS) {
  test(`${name}, MFL not renewed: the 2026 roster loads and a move is accepted as 2026`, async () => {
    const p = await open({ now: at(iso) });
    t.equal(p.hooks.season(), "2026");
    t.equal(p.teams(), 1, "the roster loaded");
    t.deepEqual(years(p), ["2026"], "every read named 2026");
    t.equal(await act(p), "accepted");
  });
}

test("MFL renewed while Week 17 is still being played: 2026, even on a page MFL serves under /2027/", async () => {
  const p = await open({ now: at("2027-01-02T12:00:00-05:00"), worker: { latest: 2027 }, href: "https://www48.myfantasyleague.com/2027/home/74598?MODULE=MESSAGE7", win: { UPS_FO_YEAR: "2027" } });
  t.equal(p.hooks.season(), "2026"); t.equal(await act(p), "accepted");
});

test("MFL renewed and Week 17 final: 2027 is active, even from an old /2026/ page", async () => {
  const p = await open({ now: at("2027-02-02T12:00:00-05:00"), worker: { latest: 2027, week17: "final" }, win: { UPS_FO_YEAR: "2026" } });
  t.equal(p.hooks.season(), "2027"); t.deepEqual(years(p), ["2027"]); t.equal(await act(p), "accepted");
});

test("a page already open across Dec 31, 7 PM ET and midnight stays on 2026, and its moves are still accepted", async () => {
  const p = await open({ now: at("2026-12-31T18:58:00-05:00") });
  for (const iso of ["2026-12-31T18:59:59-05:00", "2026-12-31T19:00:00-05:00", "2027-01-01T00:00:01-05:00", "2027-01-04T12:00:00-05:00"]) {
    p.w.now = at(iso);
    t.equal(p.hooks.season(), "2026", iso); t.equal(await act(p), "accepted", iso);
  }
  t.deepEqual(years(p), ["2026"], "nothing was read or sent under another year");
  t.equal(p.teams(), 1, "the roster is still there");
});

// The real change of season happens under an open page: its 2026 moves are refused by the server, never moved to 2027, and a
// reload is on 2027.
test("a page open when 2027 becomes active: a move is refused as the wrong season, and a reload works in 2027", async () => {
  const p = await open({ now: at("2027-02-02T11:00:00-05:00") });
  t.equal(await act(p), "accepted", "2026 before the change");
  p.w.worker = { latest: 2027, week17: "final" }; p.w.now = at("2027-02-02T12:00:00-05:00");
  t.equal(p.hooks.season(), "2026");
  const refusal = await act(p); t.match(refusal, /season/, "refused as the wrong season, got: " + refusal);
  t.deepEqual(years(p), ["2026"]);
  const again = await open({ now: at("2027-02-02T12:01:00-05:00"), worker: { latest: 2027, week17: "final" } });
  t.equal(again.hooks.season(), "2027"); t.equal(again.teams(), 1); t.equal(await act(again), "accepted");
});

test("season unknown: says so, loads nothing, sends nothing, and never uses the calendar or the page's year", async () => {
  for (const [name, worker] of [["MFL down", { mfl: "down" }], ["not a year", () => ({ ok: true, season: "" })], ["no worker", () => { throw new Error("offline"); }]]) {
    const p = await open({ now: at("2026-12-31T19:01:00-05:00"), worker, win: { UPS_FO_YEAR: "2027" } });
    t.equal(p.hooks.season(), "", name);
    t.deepEqual(p.calls.map((c) => c.path), ["/api/active-season"], name + ": nothing else is read");
    t.match(p.roster(), /couldn’t tell which season is active/, name);
    t.equal(p.el("#fo-season-banner").hidden, false, name + ": the banner at the top shows");
  }
});

test("Try again loads the page once the season can be read", async () => {
  const p = await open({ now: at("2026-12-31T19:01:00-05:00"), worker: { mfl: "down" } });
  t.equal(p.teams(), 0);
  p.w.worker = {};
  await p.el("#fo-season-retry").onclick();
  t.equal(p.el("#fo-season-banner").hidden, true);
  t.equal(p.hooks.season(), "2026"); t.equal(p.teams(), 1);
});

test("a year in the address is used as given, with no season read; anything that isn't a year is ignored", async () => {
  const link = (q) => "https://www48.myfantasyleague.com/2026/home/74598?MODULE=MESSAGE7" + q;
  const named = await open({ now: at("2026-12-31T19:01:00-05:00"), href: link("&YEAR=2026"), worker: { mfl: "down" } });
  t.equal(named.hooks.season(), "2026"); t.equal(named.teams(), 1);
  t.ok(!named.calls.some((c) => c.path === "/api/active-season"));
  const junk = await open({ now: at("2026-12-31T19:01:00-05:00"), href: link("&YEAR=next") });
  t.equal(junk.hooks.season(), "2026");
});

test("the banner says what happened and offers Try again, and starts hidden", () => {
  const html = fs.readFileSync(new URL("../site/rosters/v2/front_office.html", import.meta.url), "utf8");
  t.match(html, /id="fo-season-banner"[^>]* hidden>[\s\S]*?couldn’t tell which season is active[\s\S]*?Nothing was changed\.[\s\S]*?id="fo-season-retry">Try again</);
});

test("no season in this file comes from the clock", () => {
  const src = fs.readFileSync(new URL("../site/rosters/v2/front_office.js", import.meta.url), "utf8");
  t.doesNotMatch(src, /SEASON\b[^\n]*\|\|\s*(String\()?new Date\(\)/);
});

await run("front_office_active_season");
