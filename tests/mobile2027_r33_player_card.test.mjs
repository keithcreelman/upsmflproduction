// UPS 2.0 R33 (Keith 2026-12-02): the player card's Schedule tab, injury detail with MFL's expected return, and bio (lib/plcard.js); the Beta
// switches that ride with it (contract writes off, the build stamp, xFP's Not Available help); and the Test-site fixes found on the way.
//   node tests/mobile2027_r33_player_card.test.mjs
// Offline: pure functions, the data guard, the loader over a fake fetch, and the build over the reviewed shared fixtures. No network.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import vm from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP = path.join(HERE, "..", "apps", "mobile2027");
const SRC = path.join(APP, "src");
const FIXSH = path.join(HERE, "fixtures/mobile2027/shared");
const require = createRequire(import.meta.url);
const PC = require(path.join(SRC, "lib/plcard.js"));
const D = require(path.join(SRC, "lib/data.js"));
const B = await import(pathToFileURL(path.join(APP, "scripts/build.mjs")).href);
const strip = (h) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

// Week 13 kickoff, Sun Dec 6 2026 1:00 PM ET = 18:00Z
const K13 = Date.UTC(2026, 11, 6, 18, 0) / 1000, K14 = Date.UTC(2026, 11, 13, 18, 0) / 1000, K1 = Date.UTC(2026, 8, 13, 17, 0) / 1000;
const NOW = Date.UTC(2026, 11, 2, 20, 0);   // Wed Dec 2 2026, 3:00 PM ET
function cal(extra) {
  return { byeOf: { WAS: 12, TEN: 9 }, days: Object.assign({
    "1": [{ kickoff: String(K1), secs: "0", teams: [{ id: "WAS", isHome: "1", score: "20" }, { id: "PHI", isHome: "0", score: "24" }] }],
    "11": [{ kickoff: String(K1), secs: "1200", teams: [{ id: "WAS", isHome: "0", score: "7" }, { id: "DAL", isHome: "1", score: "3" }] }],
    "13": [{ kickoff: String(K13), secs: "3600", teams: [{ id: "WAS", isHome: "0", score: "" }, { id: "TEN", isHome: "1", score: "" }] }],
    "14": [{ kickoff: String(K14), secs: "3600", teams: [{ id: "NYG", isHome: "0", score: "" }, { id: "WAS", isHome: "1", score: "" }] }],
    "15": [{ kickoff: String(K14), secs: "3600", teams: [{ id: "NYG", isHome: "0", score: "" }, { id: "CHI", isHome: "1", score: "" }] }],
    "19": [{ kickoff: String(K14), secs: "3600", teams: [{ id: "WAS", isHome: "1", score: "" }, { id: "GBP", isHome: "0", score: "" }] }],
  }, extra || {}) };
}
function S(over) {
  return Object.assign({ model: { week: 13 }, intel: { cal: { state: "ok", data: cal(), at: NOW }, mu: { 13: { state: "ok", data: { games: { TEN: { passDefRank: 30, rushDefRank: 10 }, NYG: { passDefRank: 12, rushDefRank: 4 } } } } } } }, over || {});
}

test("Schedule: this week's matchup with the opponent's MFL defense rank for his position, kickoff in Eastern Time", () => {
  const h = strip(PC.scheduleTab(S(), { nflTeam: "WAS", pos: "WR" }, { now: NOW }));
  t.match(h, /This week · Week 13 Opponent @ TEN Kickoff Sun 12\/6 · 1:00 PM ET TEN pass defense 30th of 32 MFL rank; 1st is the toughest/);
  t.match(strip(PC.scheduleTab(S(), { nflTeam: "WAS", pos: "RB" }, { now: NOW })), /TEN run defense 10th of 32/, "a running back gets the run defense");
  t.doesNotMatch(strip(PC.scheduleTab(S(), { nflTeam: "WAS", pos: "PK" }, { now: NOW })), /defense \d/, "a kicker gets no defense rank");
});

test("Schedule: the season says final, in progress, bye and upcoming explicitly; only regular-season weeks; nothing is guessed", () => {
  const h = strip(PC.scheduleTab(S(), { nflTeam: "WAS", pos: "WR" }, { now: NOW }));
  t.match(h, /1 vs PHI Final · L 20–24/, "a final game: result and score");
  t.match(h, /11 @ DAL In progress/);
  t.match(h, /12 Bye No game/, "MFL's bye week");
  t.match(h, /14 vs NYG Sun 12\/13 · 1:00 PM ET NYG pass D 12th/, "an upcoming game: kickoff and the opponent's rank");
  t.doesNotMatch(h, /GBP|\b19\b/, "the postseason is not listed");
  t.match(h, /15 — No game listed/, "a listed week with no game for him and not his bye says so, never 'Bye'");
  const wks = [...PC.scheduleTab(S(), { nflTeam: "WAS", pos: "WR" }, { now: NOW }).matchAll(/<td class="rk">(\d+)</g)].map((m) => Number(m[1]));
  t.deepEqual(wks, [1, 11, 12, 13, 14, 15], "only the weeks MFL lists (and his bye week); no postseason");
  t.match(PC.scheduleTab(S(), { nflTeam: "WAS", pos: "WR" }, { now: NOW }), /<tr class="lgme" aria-current="true"><td class="rk">13</, "this week is marked");
  // a week with no game listed that is NOT his bye week says so
  const s2 = S(); s2.intel.cal.data.days["16"] = [{ kickoff: String(K14), secs: "3600", teams: [{ id: "NYG", isHome: "0", score: "" }, { id: "CHI", isHome: "1", score: "" }] }];
  t.match(strip(PC.scheduleTab(s2, { nflTeam: "WAS", pos: "WR" }, { now: NOW })), /16 — No game listed/);
  // a game past its kickoff with no final score: "result not in yet", never a made-up result
  const s3 = S(); s3.intel.cal.data.days["10"] = [{ kickoff: String(K1), secs: "", teams: [{ id: "WAS", isHome: "1", score: "" }, { id: "SEA", isHome: "0", score: "" }] }];
  t.match(strip(PC.scheduleTab(s3, { nflTeam: "WAS", pos: "WR" }, { now: NOW })), /10 vs SEA Sun 9\/13 · 1:00 PM ET · result not in yet/);
});

test("Schedule: no team, loading, failed read, and his bye this week", () => {
  t.match(strip(PC.scheduleTab(S(), { nflTeam: "FA", pos: "WR" }, {})), /No NFL team, so no NFL schedule/);
  t.match(PC.scheduleTab(S({ intel: { cal: { state: "loading" } } }), { nflTeam: "WAS", pos: "WR" }, {}), /aria-busy="true">Loading the NFL schedule/);
  t.match(PC.scheduleTab(S({ intel: { cal: { state: "error" } } }), { nflTeam: "WAS", pos: "WR" }, {}), /data-act="plschedretry"/);
  const s = S(); s.model.week = 12;
  t.match(strip(PC.scheduleTab(s, { nflTeam: "WAS", pos: "WR" }, { now: NOW })), /This week · Week 12 Bye week\. No game\./);
});

function stat(players, returns, feeds) {
  return { state: "ok", at: NOW, data: Object.assign({ mfl_feed: { updated_utc: "2026-12-02T19:01:05Z" }, report_feed: { week: 13, updated_utc: "2026-12-02T07:01:02Z", current: true }, roster_feed: { updated_utc: "2026-12-02T19:01:05Z" }, players, returns }, feeds || {}) };
}
test("Injury: status, body part, the official NFL report and MFL's expected return, each with its source and time", () => {
  const st = stat({ 1: { mfl: { status: "Questionable", details: "Neck", week: 13 }, report: { status: "Questionable", injury: "Neck", practice: "Limited Participation in Practice" } } },
    { 1: { mfl: { exp_return: "Dec 6, 2026", return_date: "2026-12-06" } } });
  const inf = PC.injuryInfo({ intel: { status: st } }, { id: "1" }, { now: NOW, fresh: true });
  const h = strip(inf.html);
  t.match(h, /Game status Questionable · Neck · Week 13 MFL injuries, updated Wed 2:01 PM ET/);
  t.match(h, /Official NFL report Questionable · Neck · Limited practice Week 13, updated Wed 2:01 AM ET/);
  t.match(h, /Expected return Dec 6, 2026 MFL’s estimate/);
  t.ok(inf.has); t.equal(inf.line, "Questionable · Neck · MFL est. return Dec 6");
});
test("Injury: a passed date says so, a missing date says none was given, MFL's own text is kept as written, no injury says so", () => {
  const st = stat({ 2: { roster: { status: "IR", label: "Injured reserve", detail: "Knee" } }, 3: { mfl: { status: "Out", details: "Ankle" } }, 4: { mfl: { status: "Doubtful" } } },
    { 2: { roster: { exp_return: "Nov 20, 2026" } }, 4: { mfl: { exp_return: "Week 15" } } });
  const one = (id) => PC.injuryInfo({ intel: { status: st } }, { id }, { now: NOW, fresh: true });
  t.match(strip(one("2").html), /Roster designation Injured reserve · Knee .* Expected return Nov 20, 2026 This date has passed; MFL hasn’t updated it\. MFL’s estimate/);
  t.doesNotMatch(one("2").line, /return/, "a passed date is not repeated under his name");
  t.match(strip(one("3").html), /Expected return No date given/);
  t.match(strip(one("4").html), /Expected return Week 15 MFL’s estimate, as MFL wrote it/, "text that is not a date is shown as written, never turned into one");
  const none = one("9"); t.equal(none.has, false); t.match(strip(none.html), /No injury listed \(MFL, Wed 2:01 PM ET\)/);
});
test("Injury: an old, failed or loading read is never shown as current", () => {
  const st = stat({ 1: { mfl: { status: "Out" } } }, {});
  t.match(PC.injuryInfo({ intel: { status: st } }, { id: "1" }, { now: NOW, fresh: false }).html, /can’t be checked right now/);
  t.match(PC.injuryInfo({ intel: { status: { state: "error" } } }, { id: "1" }, { now: NOW, fresh: true }).html, /can’t be checked right now/);
  t.match(PC.injuryInfo({ intel: { status: { state: "loading" } } }, { id: "1" }, { now: NOW, fresh: true }).html, /Checking injuries/);
  const stNo = stat({ 1: { mfl: { status: "Out" } } }, {}, { report_feed: { current: false } });
  t.match(strip(PC.injuryInfo({ intel: { status: stNo } }, { id: "1" }, { now: NOW, fresh: true }).html), /The official NFL report isn’t available right now\./);
});

// #1572 Codex finding 1 (2026-12-02): each source counts only while valid on its own. A fresh read can still carry last week's official-report rows.
test("Injury (#1572 finding 1): stale official-report rows (report_feed.current false) never reach the headline or the details; a current report does", () => {
  const players = { 5: { mfl: { status: "Out", details: "Knee", week: 13 }, report: { status: "Doubtful", injury: "Hamstring", practice: "Did Not Participate In Practice" } },
    6: { report: { status: "Out", injury: "Knee", practice: "Did Not Participate In Practice" } } };
  const stale = stat(players, {}, { report_feed: { week: 12, updated_utc: "2026-11-26T07:00:00Z", current: false, reason: "Week 13 report not out yet" } });
  const a = PC.injuryInfo({ intel: { status: stale } }, { id: "5" }, { now: NOW, fresh: true }), ah = strip(a.html);
  t.equal(a.line, "Out · Knee", "the headline is MFL's status only");
  t.doesNotMatch(ah, /Doubtful|Hamstring|Did not practice|Week 12/, "no detail from the old report");
  t.equal((ah.match(/official NFL report/gi) || []).length, 1, "the report is named once"); t.match(ah, /The official NFL report isn’t available right now\./);
  const b = PC.injuryInfo({ intel: { status: stale } }, { id: "6" }, { now: NOW, fresh: true });
  t.equal(b.has, false, "a player only in the stale report has no headline"); t.doesNotMatch(strip(b.html), /Out|Knee/);
  t.match(strip(b.html), /No injury listed \(MFL, Wed 2:01 PM ET\)\. The official NFL report isn’t available right now\./);
  // control: the same rows with a CURRENT report are shown, with its week and time
  const cur = stat(players, {}, { report_feed: { week: 13, updated_utc: "2026-12-02T07:01:02Z", current: true } });
  const c = strip(PC.injuryInfo({ intel: { status: cur } }, { id: "5" }, { now: NOW, fresh: true }).html);
  t.match(c, /Official NFL report Doubtful · Hamstring · Did not practice Week 13, updated Wed 2:01 AM ET/); t.doesNotMatch(c, /isn’t available/);
  const d = PC.injuryInfo({ intel: { status: cur } }, { id: "6" }, { now: NOW, fresh: true });
  t.equal(d.line, "Out · Knee", "with a current report and nothing from MFL, the report is the headline");
});
test("Injury (#1572 finding 1): MFL's game status, MFL's designations and MFL's return each count only while their own feed is valid", () => {
  const players = { 8: { mfl: { status: "Out", details: "Ankle" }, roster: { status: "IR", label: "Injured reserve" } } };
  const returns = { 8: { mfl: { return_date: "2026-12-20" }, roster: { exp_return: "Jan 3, 2027" } } };
  const mflDown = stat(players, returns, { mfl_feed: { ok: false } });
  const m = PC.injuryInfo({ intel: { status: mflDown } }, { id: "8" }, { now: NOW, fresh: true }), mh = strip(m.html);
  t.doesNotMatch(mh, /Ankle|Game status|Dec 20/, "nothing from a failed MFL injuries feed, its return date included");
  t.match(mh, /Roster designation Injured reserve .* Expected return Jan 3, 2027 MFL’s estimate/); t.match(mh, /MFL’s injury list couldn’t be read right now\./);
  const rosDown = stat(players, returns, { roster_feed: { ok: false } });
  const r = strip(PC.injuryInfo({ intel: { status: rosDown } }, { id: "8" }, { now: NOW, fresh: true }).html);
  t.doesNotMatch(r, /Injured reserve|Jan 3/); t.match(r, /Game status Out · Ankle .* Expected return Dec 20, 2026/);
});

test("the loader keeps MFL's return text OUT of every player row (the resolver and lineup checks can't read it) and apart in returns", async () => {
  const body = { ok: true, players: { 7: { mfl: { status: "Questionable", exp_return: "Dec 6, 2026", return_date: "2026-12-06" }, roster: { status: "IR", exp_return: "Jan 3, 2027" } } }, mfl_feed: {} };
  const fetchFake = async () => ({ ok: true, status: 200, text: async () => JSON.stringify(body), headers: { get: () => "" } });
  const L = D.createLoader({ workerBase: "https://upsmflproduction.keith-creelman.workers.dev", leagueId: "74598", season: "2026", data: "live" }, fetchFake);
  const r = await L.loadStatus();
  t.equal(r.state, "ok"); t.doesNotMatch(JSON.stringify(r.data.players), /exp_return|return_date/);
  t.deepEqual(r.data.returns, { 7: { mfl: { exp_return: "Dec 6, 2026", return_date: "2026-12-06" }, roster: { exp_return: "Jan 3, 2027" } } });
  t.equal(r.data.players[7].mfl.status, "Questionable");
});

test("Bio: the fields MFL gives, age from the birthdate in Eastern Time, nothing guessed; absent in the recording", () => {
  const row = { birthdate: "1045198800", height: "69", weight: "209", college: "Virginia Tech", draft_year: "2025", draft_round: "4", draft_pick: "2", draft_team: "JAC", jersey: "33" };
  t.equal(strip(PC.bioBlock({ state: "ok", data: row }, { now: NOW })), "Bio Age 23 Born Feb 14, 2003 Height 5′9″ Weight 209 lb College Virginia Tech NFL draft 2025 · round 4, pick 2 · JAC Jersey #33 Source: MFL player details.");
  t.equal(strip(PC.bioBlock({ state: "ok", data: { draft_year: "2024" } }, { now: NOW })), "Bio NFL draft 2024 class Source: MFL player details.", "no round: the class only, never 'undrafted'");
  t.match(strip(PC.bioBlock({ state: "ok", data: {} }, { now: NOW })), /MFL lists no bio details for him/);
  t.equal(PC.bioBlock({ state: "absent" }, { now: NOW }), "");
  t.match(PC.bioBlock({ state: "error" }, { now: NOW }), /data-act="plbioretry"/);
});

test("the data guard allows the bio read (DETAILS, PLAYERS) and still refuses anything else", () => {
  const base = "https://upsmflproduction.keith-creelman.workers.dev";
  t.ok(D.check(base + "/api/mfl-export?TYPE=players&L=74598&YEAR=2026&JSON=1&DETAILS=1&PLAYERS=17052", base).ok);
  t.equal(D.check(base + "/api/mfl-export?TYPE=players&L=74598&YEAR=2026&JSON=1&APIKEY=x", base).ok, false);
  t.equal(D.check(base + "/api/mfl-export?TYPE=players&L=74598&YEAR=2026&JSON=1&FRANCHISE=0001", base).ok, false);
  t.equal(D.check(base + "/api/mfl-export?TYPE=playerProfile&L=74598&YEAR=2026&JSON=1&P=1", base).ok, false);
});

test("the Beta build: contract writes off, the build stamp names the target and commit, the page label is not Preview 0, and it carries no xFP copy", () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "m27-r33-")), lock = path.join(out, "..", "m27-r33-lock-" + process.pid + ".json");
  fs.writeFileSync(lock, JSON.stringify(B.computeLock(FIXSH), null, 2));
  try {
    const r = B.build(out, SRC, () => ({ commit: "abcdef0123456789".padEnd(40, "0"), dirty: false }), FIXSH, lock, { target: "beta" });
    t.ok(r.ok, (r.problems || []).join("; "));
    const cfg = fs.readFileSync(path.join(out, "config.js"), "utf8"), html = fs.readFileSync(path.join(out, "index.html"), "utf8");
    t.match(cfg, /contractWrites: false,/); t.match(cfg, /build: "beta abcdef01"/); t.doesNotMatch(cfg, /preview0\.2/);
    t.doesNotMatch(cfg, /writes: false/, "the LIVE Beta config never carries the review copy's view-only switch");
    t.match(html, /aria-label="UPS 2\.0 Beta"/); t.doesNotMatch(html, /Preview 0|xfp_season/);
    t.ok(fs.existsSync(path.join(out, "lib/plcard.js")));
    // #1572 finding 2: the REVIEW copy (--beta --review) is the same build plus exactly the view-only switch and its label
    const rv = B.build(out, SRC, () => ({ commit: "abcdef0123456789".padEnd(40, "0"), dirty: false }), FIXSH, lock, { target: "beta", review: true });
    t.ok(rv.ok, (rv.problems || []).join("; ")); t.equal(rv.manifest.build, "beta-review"); t.equal(rv.manifest.mode, "beta");
    const rcfg = fs.readFileSync(path.join(out, "config.js"), "utf8");
    t.match(rcfg, /contractWrites: false,\n  writes: false,/); t.match(rcfg, /build: "beta-review abcdef01"/);
    t.match(fs.readFileSync(path.join(out, "index.html"), "utf8"), /<title>UPS 2\.0 BETA · REVIEW COPY<\/title>/);
    t.equal(B.build(out, SRC, () => ({ commit: "1".repeat(40), dirty: false }), FIXSH, lock, { target: "test", review: true }).ok, false, "--review is refused on the Test target");
    const rt = B.build(out, SRC, () => ({ commit: "1234567890".padEnd(40, "0"), dirty: false }), FIXSH, lock, { target: "test" });
    t.ok(rt.ok, (rt.problems || []).join("; "));
    t.match(fs.readFileSync(path.join(out, "config.js"), "utf8"), /build: "test 12345678"/); t.doesNotMatch(fs.readFileSync(path.join(out, "config.js"), "utf8"), /contractWrites/);
  } finally { fs.rmSync(out, { recursive: true, force: true }); fs.rmSync(lock, { force: true }); }
});

test("contract writes off: lib/submit.js refuses an Extend or MYM write before anything is sent", async () => {
  const src = fs.readFileSync(path.join(SRC, "lib/submit.js"), "utf8");
  t.match(src, /if \(cfg && cfg\.contractWrites === false\) return Promise\.resolve\(\{ state: "refused", reason: "Use Front Office for now" \}\);/);
  const i = src.indexOf("function contractWrite("), j = src.indexOf("contractWrites === false", i), k = src.indexOf("post(cfg", i);
  t.ok(i > 0 && j > i && j < k, "the refusal comes before the post");
});

test("xFP Help where the page carries no copy (the Beta): Not Available, with the reason", () => {
  const TV = require(path.join(SRC, "lib/tabviews.js"));
  const h = TV.screenHelp({ tab: "team", sub: "performance", model: { week: 13 }, intel: {} });
  t.match(h, /xFP PPG and Over Expectations/); t.match(h, /still being checked against UPS scoring for this league/);
});

// #1572 Codex finding 2 (2026-12-02): the review copy is view only at the common POST boundary, whatever sign-in is stored
function browser(cfgWrites) {
  const calls = [], store = { ups_mfl_user_id: "synthetic-owner-token" };
  const win = { location: { href: "https://candidate.example/" }, crypto: globalThis.crypto, URL, URLSearchParams, Uint8Array, JSON, Promise, String, Object, Array, Date, Number, Math, isFinite,
    history: { replaceState() {} },
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } },
    fetch: (url, opts) => { calls.push({ url, method: String((opts && opts.method) || "GET") }); return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve("{}"), headers: { get: () => "" } }); } };
  win.window = win; win.UPS2027_CONFIG = { workerBase: "https://upsmflproduction.keith-creelman.workers.dev", leagueId: "74598", season: "2026", writes: cfgWrites, contractWrites: false };
  vm.runInNewContext(fs.readFileSync(path.join(SRC, "lib/submit.js"), "utf8"), win);
  return { calls, api: win.UPS2027.submit, cfg: win.UPS2027_CONFIG };
}
test("writes false: every contract, lineup, roster, trade and waiver write sends NO POST, with a synthetic sign-in stored", async () => {
  const B = browser(false), A = B.api, c = B.cfg, fid = "0010";
  t.equal(A.token(), "synthetic-owner-token", "the synthetic sign-in is there");
  const tries = [
    () => A.lineup(c, fid, 13, ["13589"]), () => A.lineup(c, fid, 14, ["13589"], { future: true }), () => A.rosterMove(c, fid, "13589", "drop_player"),
    () => A.rosterMove(c, fid, "13589", "deactivate_ir"), () => A.extend(c, fid, { dry_run: 0, franchise_id: fid }), () => A.mym(c, fid, { dry_run: 0, franchise_id: fid }),
    () => A.trades.check(c, fid, []), () => A.trades.action(c, fid, "accept", "1", ""), () => A.trades.create(c, { franchise_id: fid }, false), () => A.trades.counter(c, fid, "1", {}),
    () => A.trades.threeCreate(c, fid, {}), () => A.trades.threeCancel(c, fid, "1"), () => A.trades.threeRespond(c, fid, "1", "accept"), () => A.trades.threeRecheck(c, fid, "1"),
    () => A.waivers.bid(c, fid, 1, []), () => A.waivers.add(c, fid, "16000", []),
  ];
  for (const f of tries) { try { await f(); } catch (e) { /* refused */ } }
  t.equal(B.calls.filter((x) => x.method !== "GET").length, 0, "no POST left the page");
  t.equal(B.calls.filter((x) => /submit-lineup|roster-workbench\/action|trades|waivers\/(bbid-plan|fcfs)|commish-contract-update|offer-mym/.test(x.url) && x.method !== "GET").length, 0);
  // the boundary itself: even a direct send of a POST is refused (control: the same page with writes on does send it)
  const on = browser(undefined);
  try { await on.api.rosterMove(on.cfg, fid, "13589", "drop_player"); } catch (e) { /* the fake answers {} */ }
  t.ok(on.calls.some((x) => x.method === "POST" && /roster-workbench\/action/.test(x.url)), "control: with writes on, the same call does POST");
});

test("the review copy's browser tab says REVIEW COPY too (the app sets the tab title itself)", () => {
  t.match(fs.readFileSync(path.join(SRC, "app.js"), "utf8"), /var tname = S\.beta \? \(S\.writes === false \? "UPS 2\.0 BETA · REVIEW COPY" : "UPS 2\.0 BETA"\)/);
});

test("Test-site fix: the lineup attention line says nothing about the opponent while the games read is out", () => {
  const src = fs.readFileSync(path.join(SRC, "lib/views.js"), "utf8");
  t.doesNotMatch(src, /R\.oppText\(S, p, cur\) \|\| "Opponent unavailable"/, "the old fallback is gone");
  t.match(src, /rest = !o \? \[\] : \[nw\(o\)\]\.concat\(k\.state === "known" \? \[nw\(k\.text\)\] : k\.state === "unknown" \? \["Kickoff unavailable"\] : \[\]\)/);
});

test("Test-site fix: a player the worker can't match to NFL records gets a plain line, not a Try again that can't work", () => {
  const src = fs.readFileSync(path.join(SRC, "lib/breakdown.js"), "utf8");
  t.match(src, /boxRec\.error === "player not matched to NFL records"\) return out \+ '<div class="ex">No NFL game stats for him: he isn’t matched to NFL records yet\.<\/div>'/);
});

await run("mobile2027_r33_player_card");
