// UPS 2.0 Beta: the blind-bid safeguard (Keith 2026-12-09, decisions file §2), in the real app against a fake worker.
//   Each bid group is judged in round order against the groups before it, roster AND cap together: "does group N fit if groups 1..N-1 also win?".
//   MFL numbers its groups by POSITION (real test, league 25625, 2026-12-09: groups 1 and 3 were held as 1 and 2), so only the groups that fit FROM THE START
//   are sent: the first draft that doesn't go holds every later draft ("held to keep its order"); group 1 blocked sends nothing; a draft after an empty round
//   is held too. The stand-in MFL below renumbers like the real one, and a send that would not read back as sent is a 502, so a test fails if the app ever
//   sends a group that MFL would move or replace.
//   A group that doesn't fit opens a pop-up when Submit is tapped (Submit the groups that fit / Go back to editing / Remove Group N); the groups that fit are
//   sent and the rest stay as editable drafts marked "Not sent". A group already saved on MFL is shown as saved; withdrawing it is its own tap.
//   Accounted for: groups already on MFL, a drop used in two groups (a note: MFL skips the second; Keith 2026-12-10), IR and taxi drops (no active spot), the limit by date (35 before the contract deadline,
//   30 after), earlier-group edits re-judging later groups, and the cap kept in three states (loading, verified over, couldn't verify).
//   node tests/mobile2027_bid_groups.test.mjs
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import vm from "node:vm";
import { fileURLToPath, pathToFileURL } from "node:url";
import { t, test, run } from "./fixtures/mini_test.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, "..", "apps", "mobile2027", "src");
const FX = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures/mobile2027/public_reads.json"), "utf8"));
const BUILD = await import(pathToFileURL(path.join(HERE, "..", "apps", "mobile2027", "scripts", "build.mjs")).href);
const INJURY_PURE = BUILD.derivedBytes(BUILD.DERIVED[0], path.join(HERE, "fixtures/mobile2027/shared")).toString("utf8");
const MK = (await import(pathToFileURL(path.join(SRC, "lib", "market.js")).href)).default;
const read = (rel) => fs.readFileSync(path.join(SRC, rel), "utf8");
const tick = async (n = 30) => { for (let i = 0; i < n; i++) await new Promise((r) => setTimeout(r, 0)); };
const text = (h) => h.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");

const ME = "0010";
const team = (fid) => FX.roster_workbench.teams.find((x) => x.franchise_id === fid);
// Free agents: three trending (a QB, a WR, an LB), one team defense (never shown), and a quiet RB.
const FA = [
  { id: "90001", name: "Rudolph, Mason", position: "QB", team: "PIT" }, { id: "90002", name: "Aiyuk, Brandon", position: "WR", team: "WAS" },
  { id: "90003", name: "Linebacker, Larry", position: "LB", team: "BAL" }, { id: "0517", name: "Giants, New York", position: "Def", team: "NYG" },
  { id: "90004", name: "Quiet, Ronnie", position: "RB", team: "CIN" },
];
const HOT = [{ id: "90001", percent: 27.4 }, { id: "0517", percent: 26.3 }, { id: "90002", percent: 14.6 }, { id: "90003", percent: 3.1 }];

function boot(opts = {}) {
  const W = { size: opts.rosterSize || 30, mode: opts.mode || "bbid", label: opts.label != null ? opts.label : "Sat Nov 28, 9:00 AM ET", rounds: (opts.rounds || []).map((r) => ({ round: r.round, picks: r.picks.map((p) => ({ ...p })) })), posts: [], roster: team(ME).players.map((p) => p.id),
    loseReply: 0, dropWrite: 0, sneak: null, refuse: null, penFail: !!opts.penFail, runUnix: opts.runUnix != null ? opts.runUnix : Math.floor(Date.now() / 1000) + 5 * 3600 };
  const calls = [];
  const answer = (status, body) => ({ ok: status < 400, status, text: async () => JSON.stringify(body), headers: { get: () => "" } });
  const players = FX.roster_workbench.teams.flatMap((tm) => tm.players.map((p) => ({ id: p.id, name: p.name, position: p.position, team: p.nfl_team }))).concat(FA);
  const fetchFake = async (url, o) => {
    const u = new URL(url), p = u.pathname, m = (o && o.method) || "GET", b = o && o.body ? JSON.parse(o.body) : null, T = u.searchParams.get("TYPE");
    calls.push({ url, path: p, method: m, body: b });
    if (m === "POST") W.posts.push({ path: p, key: o.headers["Idempotency-Key"], body: b });
    if (p === "/api/me") return answer(200, { configured: true, franchise_id: ME, franchise_name: "Blake Bombers" });
    if (p === "/api/waivers/state") return answer(200, { ok: true, write_enabled: true, window: { mode: W.mode, next_bbid_run_label: W.label, fcfs_closes_label: W.mode === "fcfs" ? W.label : "" },
      limits: { known: true, bbid_minimum: 1000, bbid_increment: 1000, max_rounds: 8, roster_size: W.size } });
    if (p === "/api/waivers/availability") return answer(200, { ok: true, next_run_unix: W.runUnix, players: {}, by_team: {}, no_game: { code: W.mode === "fcfs" ? "available_now" : "waivers", badge: "", headline: "Waivers — next run: Saturday" } });
    if (p === "/api/waivers/pending") { if (W.pendDown) return answer(502, { ok: false }); if (W.sneak) { W.rounds = W.sneak; W.sneak = null; } return answer(200, { ok: true, franchise_id: ME, known: true, rounds: W.rounds }); }
    if (p === "/api/hot-cold") return answer(200, { ok: true, hot: { known: true, players: HOT }, cold: { known: true, players: [] } });
    if (p === "/api/waivers/bbid-plan") {
      if (W.refuse) return answer(502, { ok: false, error: "mfl_reject", mfl_response: W.refuse });
      // MFL keeps its groups as an ordered list (observed on the real test league, 2026-12-09): a write for a round past the end is APPENDED (the gap closes: groups 1
      // and 3 are held as 1 and 2), a clear removes that position and the groups after it move down. The worker reads MFL back after the write and refuses
      // to call it a success when what MFL holds doesn't match (502 verify_mismatch).
      let list = W.rounds.slice().sort((a, c) => a.round - c.round).map((x) => x.picks);
      for (const r of b.rounds.slice().sort((a, c) => a.round - c.round)) {
        if (r.picks.length) { const cp = r.picks.map((x) => ({ ...x })); if (r.round <= list.length) list[r.round - 1] = cp; else list.push(cp); } else if (r.round <= list.length) list.splice(r.round - 1, 1);
      }
      W.rounds = list.map((picks, i) => ({ round: i + 1, picks }));
      const held = (n) => (W.rounds.find((x) => x.round === n) || { picks: [] }).picks;
      const bad = b.rounds.some((r) => JSON.stringify(held(r.round)) !== JSON.stringify(r.picks));
      if (bad) return answer(502, { ok: false, error: "verify_mismatch", retry_safe: true, verified: { known: true, rounds: W.rounds } });
      return answer(200, { ok: true, rounds_written: b.rounds.map((r) => r.round), verify_known: true, verified: { known: true, rounds: W.rounds.filter((x) => b.rounds.some((r) => r.round === x.round)) } });
    }
    if (p === "/api/waivers/fcfs") { W.roster.push(b.add_pid); (b.drop_pids || []).forEach((d) => { W.roster = W.roster.filter((x) => x !== d); }); return answer(200, { ok: true, verified: true, verify_known: true, cap_after: opts.capAfter }); }
    if (p === "/roster-workbench/action") return answer(200, { ok: true, verification: { ok: true }, cap_after: opts.capAfter });
    if (p === "/api/mfl-export" && T === "freeAgents") return answer(200, { freeAgents: { leagueUnit: { player: FA.map((x) => ({ id: x.id, status: "locked" })) } } });
    if (p === "/api/mfl-export" && T === "players") return answer(200, { players: { player: players } });
    if (p === "/api/mfl-export" && T === "playerScores") { const w = u.searchParams.get("W"); if (/^\d+$/.test(w || "")) return answer(200, { playerScores: { week: w, playerScore: [{ id: "90001", score: "11.25" }, { id: "90004", score: "3" }] } });
      return answer(200, { playerScores: { playerScore: [{ id: "90004", score: w === "AVG" ? "9.5" : "95" }, { id: "90001", score: w === "AVG" ? "4" : "40" }] } }); }
    if (p === "/api/lineup-matchups") return answer(200, { week: u.searchParams.get("W"), matchups: {
      PIT: { opp: "DEN", isHome: true, kickoff: 1795650000, rushDefRank: 9, passDefRank: 12, status: "final" }, DEN: { opp: "PIT", isHome: false, kickoff: 1795650000, rushDefRank: 4, passDefRank: 21, status: "final" },
      WAS: { opp: "NYG", isHome: false, kickoff: 1795716000, rushDefRank: 15, passDefRank: 30, status: "scheduled" }, NYG: { opp: "WAS", isHome: true, kickoff: 1795716000, rushDefRank: 25, passDefRank: 3, status: "scheduled" },
      CIN: { opp: "BAL", isHome: true, kickoff: 1795716000, rushDefRank: 2, passDefRank: 17, status: "scheduled" }, BAL: { opp: "CIN", isHome: false, kickoff: 1795716000, rushDefRank: 28, passDefRank: 26, status: "scheduled" } } });
    if (p === "/api/mfl-export" && T === "projectedScores") return answer(200, { projectedScores: { week: u.searchParams.get("W"), playerScore: [{ id: "90001", score: "13.6" }, { id: "90002", score: "9" }, { id: "90003", score: "" }] } });
    if (p === "/api/mfl-export" && T === "rosters") return answer(200, { rosters: { franchise: { id: ME, player: W.roster.map((id) => ({ id })) } } });
    if (p === "/roster-workbench") return answer(200, opts.rw === "unreadable" ? FX.roster_workbench : opts.rw || rwFor({}))   // no `rw`: a roomy cap; "unreadable": the recorded read, which has no cap summary;
    if (p === "/api/current-lineup-week") return answer(200, FX.current_lineup_week);
    if (p === "/api/cap-penalty/preview") { if (opts.penGate && !W.penOpen) await opts.penGate; if (W.penFail) return answer(503, { ok: false }); return answer(200, opts.pen || FX.cap_penalty); }
    // the sample team is 30 of 30: these run before the contract deadline (35 allowed) unless a test says otherwise (decision N5)
    if (p === "/api/league-events") return answer(200, { ok: true, events: [{ event: "ups_contract_deadline", date: opts.deadline || "2099-09-06" }] });
    if (T === "league") return answer(200, FX.league);
    if (T === "weeklyResults") return answer(200, FX.weekly_results);
    return answer(404, {});
  };
  const listeners = {}, storage = opts.storage || (opts.signedOut ? {} : { ups_mfl_user_id: "owner-token" });
  const appEl = { innerHTML: "", addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); }, contains: () => true, querySelector: () => null, querySelectorAll: () => [] };
  const location = { hash: "", pathname: "/m2/", search: "", href: "https://ups-test-25625.pages.dev/m2/" };
  const ctx = vm.createContext({
    console, setTimeout, clearTimeout, URL, URLSearchParams, Intl, JSON, Date, Math, Promise, Array, Object, String, Number, isFinite, parseInt, parseFloat, encodeURIComponent, Uint8Array, crypto: globalThis.crypto,
    document: { getElementById: (id) => (id === "app" ? appEl : null), documentElement: { setAttribute() {} }, activeElement: null, title: "" },
    localStorage: { getItem: (k) => (k in storage ? storage[k] : null), setItem: (k, v) => { storage[k] = String(v); }, removeItem: (k) => { delete storage[k]; } },
    history: { state: null, pushState() {}, replaceState() {}, back() {} }, location,
  });
  ctx.window = ctx; ctx.self = ctx;
  ctx.fetch = async (url, o) => {
    const post = o && o.method === "POST";
    if (post && W.dropWrite) { W.dropWrite--; throw new TypeError("Load failed"); }
    const r = await fetchFake(url, o);
    if (post && W.loseReply) { W.loseReply--; throw new TypeError("Load failed"); }
    return r;
  };
  ctx.matchMedia = () => ({ matches: false, addEventListener() {} });
  ctx.addEventListener = () => {};
  vm.runInContext(INJURY_PURE, ctx);
  for (const f of ["config.js", "lib/format.js", "lib/contract.js", "lib/reviewed_names.js", "lib/adjust.js", "lib/model.js", "lib/roster.js", "lib/planner.js", "lib/coverage.js", "lib/data.js", "lib/recorded.js", "lib/photo.js", "lib/sample.js", "lib/clubhist.js", "lib/ranks.js", "lib/complete.js", "lib/boxlog.js", "lib/statranks.js", "lib/tabviews.js", "lib/breakdown.js", "lib/plcard.js", "lib/views.js", "lib/submit.js", "lib/tradeimpact.js", "lib/trades.js", "lib/market.js", "app.js"]) {
    vm.runInContext(read(f), ctx, { filename: f });
    if (f === "config.js") Object.assign(ctx.UPS2027_CONFIG, { data: "live", projections: "mfl", leagueId: "25625", workerBase: "https://ups-test.keith-creelman.workers.dev" });
  }
  const el = (attrs, value) => ({ value, classList: { contains: (c) => attrs.class === c }, getAttribute: (k) => (k in attrs ? attrs[k] : null) });
  const click = async (attrs) => { const e = el(attrs); (listeners.click || []).forEach((fn) => fn({ target: { closest: () => e } })); await tick(); };
  const change = async (attrs, value) => { (listeners.change || []).forEach((fn) => fn({ target: el(attrs, value) })); await tick(); };
  const type = async (id, value) => { (listeners.input || []).forEach((fn) => fn({ target: { id, value } })); await new Promise((r) => setTimeout(r, 260)); await tick(4); };
  return { W, calls, click, change, type, storage, html: () => appEl.innerHTML };
}
async function market(a) { await tick(60); await a.click({ "data-act": "nav", "data-v": "market" }); await tick(60); }

// ---- helpers ----
const POST = "2000-09-06";   // a contract deadline long past: 30 active at most (35 before it; the harness default is 2099, so 35)
const KEY = "ups2027-p0-bidcart-25625-2026-" + ME;
const bbids = (a) => a.W.posts.filter((p) => p.path === "/api/waivers/bbid-plan");
const active = () => team(ME).players.filter((p) => !p.is_ir && !p.is_taxi);   // 30 on the sample team, 3 on IR, 5 on taxi
const irPlayer = () => team(ME).players.find((p) => p.is_ir && p.salary >= 5000), taxiPlayer = () => team(ME).players.find((p) => p.is_taxi);
// the roster read for the sample team with `n` active players (the last ones removed) and, when `room` is given, that much cap room ($)
// (2026-12-09: a cap that can't be read is a cap that can't be verified, so the default is a roomy cap; `room: false` leaves the cap unreadable)
function rwFor({ active: n = 30, room = 500000 } = {}) {
  const rw = JSON.parse(JSON.stringify(FX.roster_workbench)), tm = rw.teams.find((x) => x.franchise_id === ME);
  let extra = tm.players.filter((p) => !p.is_ir && !p.is_taxi).length - n;
  tm.players = tm.players.filter((p) => { if (extra > 0 && !p.is_ir && !p.is_taxi && p !== tm.players[0]) { extra--; return false; } return true; });
  if (room !== false) {
    const hits = tm.players.reduce((s, p) => s + (p.is_taxi ? 0 : p.is_ir ? (p.salary || 0) / 2 : p.salary || 0), 0);
    rw.salary_cap_dollars = hits + room;
    rw.teams.forEach((x) => { const h = x.players.reduce((s, p) => s + (p.is_taxi ? 0 : p.is_ir ? (p.salary || 0) / 2 : p.salary || 0), 0); x.summary = { cap_total_dollars: h, salary_adjustment_total_dollars: 0, cap_unresolved: [] }; });
  }
  return rw;
}
const penRead = () => { const p = JSON.parse(JSON.stringify(FX.cap_penalty)); p.charge = { ok: true, applies_to_season: 2027, bucket: "post_auction_next_season", reason: "" }; return p; };
const pick = (pid, bid = 1000, drop = "") => ({ add_pid: String(pid), bid_dollars: bid, drop_pid: drop });
// drafts kept on the phone, as a page the phone closed leaves them (they open on the sheet, "never sent")
const seed = (groups, bases = {}) => ({ ups_mfl_user_id: "owner-token", [KEY]: JSON.stringify({ v: 1, L: "25625", Y: "2026", fid: ME, runAt: Date.now() + 5 * 3600 * 1000,
  rounds: Object.fromEntries(Object.entries(groups).map(([r, picks]) => [r, { base: bases[r] || [], work: picks, stale: false }])) }) });
// the owner builds one draft group per player, each its own group (a separate pickup)
async function build(a, pids) {
  for (let i = 0; i < pids.length; i++) {
    await a.click({ "data-act": "mkgo", "data-pid": pids[i] }); if (i) await a.change({ "data-act": "mkwhere" }, "new"); await tick(10);
    if (i < pids.length - 1) await a.click({ "data-act": "mkaddmore" });
  }
}
const pop = (a) => { const h = a.html(), i = h.indexOf("mkfitl"); return i < 0 ? "" : text(h.slice(i)); };

test("the words: dollars to the dollar, and the groups in a list", () => {
  t.equal(MK.usd(2000), "$2,000"); t.equal(MK.usd(1234567), "$1,234,567"); t.equal(MK.usd(-950), "$950");
  t.equal(MK.groupsText([3]), "group 3"); t.equal(MK.groupsText([1, 2]), "groups 1 and 2"); t.equal(MK.groupsText([1, 2, 3, 4]), "groups 1–4"); t.equal(MK.groupsText([1, 3, 4]), "groups 1, 3 and 4"); t.equal(MK.groupsText([1, 2, 4, 5, 6]), "groups 1, 2 and 4–6");
});

test("29 of 30, two groups with no drop: Submit opens the pop-up; group 1 goes, group 2 stays an editable draft marked Not sent", async () => {
  const a = boot({ deadline: POST, rw: rwFor({ active: 29 }) }); await market(a);
  await build(a, ["90004", "90002"]);
  let x = text(a.html());
  t.match(x, /Group 2 Not sent .{0,60}?If group 1 wins, you’d have 30 of 30 players\. Group 2 would make 31\./, "the note is on group 2 as soon as it is built");
  t.doesNotMatch(x, /Group 1 Not sent If group 1/, "group 1 is fine");
  t.match(x, /Not sent: group 2\. Tap Submit to see why\./); t.match(x, /Submit to MFL \(1 of 2 groups\)/, "the button counts what would go");
  t.doesNotMatch(a.html(), /data-act="mksubmit" disabled/, "Submit is still there: it opens the pop-up");
  await a.click({ "data-act": "mksubmit" }); await tick(20);
  const p = pop(a);
  t.match(p, /Group 2 could put you over the roster limit/); t.match(p, /Group 2 \. If group 1 wins, you’d have 30 of 30 players\. Group 2 would make 31\./);
  t.match(p, /MFL may reject a group that doesn’t fit when waivers run\./); t.match(p, /Submit group 1 Go back to editing .* Remove Group 2/);
  t.match(p, /Sends: Group 1 Group 1 · Ronnie Quiet \$1K · no drop.{0,90}? Stays here as drafts, Not sent: Group 2 Group 2 · Brandon Aiyuk \$1K · no drop If group 1 wins, you’d have 30 of 30 players\. Group 2 would make 31\./, "the pop-up lists exactly what goes (with its drop) and what stays");
  t.equal(bbids(a).length, 0, "nothing sent by tapping Submit");
  await a.click({ "data-act": "mkfitsend" }); await tick(60);
  t.equal(bbids(a).length, 1); t.deepEqual(bbids(a)[0].body.rounds, [{ round: 1, picks: [pick("90004")] }], "only group 1 went");
  x = text(a.html());
  t.match(x, /Bids saved on MFL Group 1 · confirmed on MFL\. Group 2 · NOT sent\. It stays here as a draft\./);
  t.deepEqual(Object.keys(JSON.parse(a.storage[KEY]).rounds), ["2"], "group 2 is still a draft on the phone");
  await a.click({ "data-act": "resultok" }); x = text(a.html());
  t.match(x, /Group 1 Ronnie Quiet \$1K Edit Group 2 Not sent Brandon Aiyuk \$1K/, "back on the sheet: group 1 is on MFL, group 2 is a draft marked Not sent");
  t.match(a.html(), /data-act="mkedit" data-v="2"/, "and still editable");
  // fix it: an active drop makes group 2 a swap (30 stays 30), and Submit sends it with no question
  await a.click({ "data-act": "mkedit", "data-v": "2" }); await a.change({ "data-act": "mkdrop", "data-i": "0" }, active()[3].id);
  t.doesNotMatch(text(a.html()), /would make 31/); t.match(text(a.html()), /Submit to MFL \(1 group\)/);
  await a.click({ "data-act": "mksubmit" }); await tick(60);
  t.equal(bbids(a).length, 2); t.deepEqual(bbids(a)[1].body.rounds, [{ round: 2, picks: [pick("90002", 1000, active()[3].id)] }]);
});

test("29 of 30: Remove Group 2 in the pop-up takes the draft away; nothing is sent", async () => {
  const a = boot({ deadline: POST, rw: rwFor({ active: 29 }) }); await market(a);
  await build(a, ["90004", "90002"]); await a.click({ "data-act": "mksubmit" }); await tick(20);
  await a.click({ "data-act": "mkfitrm", "data-v": "2" }); await tick(20);
  t.doesNotMatch(a.html(), /mkfitl/); t.deepEqual(Object.keys(JSON.parse(a.storage[KEY]).rounds), ["1"], "only group 1 is kept on the phone");
  t.doesNotMatch(text(a.html()), /Group 2/); t.match(text(a.html()), /Submit to MFL \(1 group\)/);
  t.equal(a.W.posts.length, 0);
});

test("29 of 30: Go back to editing opens the group that doesn't fit; its drop fixes it", async () => {
  const a = boot({ deadline: POST, rw: rwFor({ active: 29 }) }); await market(a);
  await build(a, ["90004", "90002"]); await a.click({ "data-act": "mkaddmore" }); await a.click({ "data-act": "mkreview" });   // the sheet with nothing open
  await a.click({ "data-act": "mksubmit" }); await tick(20); t.match(a.html(), /mkfitl/);
  await a.click({ "data-act": "mkfitback" }); await tick(20);
  t.doesNotMatch(a.html(), /mkfitl/, "the pop-up is gone"); t.match(a.html(), /aria-label="Edit group 2"/, "group 2 is open on the sheet, ready to change");
  t.match(a.html(), /aria-label="Who to drop"/);
});

test("Exactly 30 of 30 (after the deadline): N5 holds ONLY the group whose bid has no drop (Keith 2026-12-09); the other groups that fit go", async () => {
  const a = boot({ deadline: POST }); await market(a);
  await build(a, ["90004"]);
  t.match(text(a.html()), /Pick an active player to drop\./);
  t.doesNotMatch(a.html(), /data-act="mksubmit" disabled/, "Submit is not shut off: it opens the pop-up that says why");
  await a.click({ "data-act": "mksubmit" }); await tick(20);
  t.match(pop(a), /Group 1 needs an active player to drop/); t.match(pop(a), /Your roster is full \(30 of 30\)/); t.match(pop(a), /Nothing would be sent\./);
  t.doesNotMatch(pop(a), /Submit group/, "nothing fits, so there is no send button"); t.equal(a.W.posts.length, 0);
  await a.click({ "data-act": "mkfitback" }); await tick(20);
  await a.change({ "data-act": "mkdrop", "data-i": "0" }, active()[3].id);
  t.doesNotMatch(text(a.html()), /would make 31/, "a swap: 30 stays 30");
  await a.click({ "data-act": "mksubmit" }); await tick(60);
  t.deepEqual(bbids(a)[0].body.rounds, [{ round: 1, picks: [pick("90004", 1000, active()[3].id)] }]);
  // group 1 has a drop (goes); group 2 has none (held: N5); group 3 has one but would be sent behind a group that stays, so it is held to keep its order
  const b = boot({ deadline: POST, storage: seed({ 1: [pick("90001", 1000, active()[4].id)], 2: [pick("90002")], 3: [pick("90003", 1000, active()[5].id)] }) }); await tick(80);
  await b.click({ "data-act": "mksubmit" }); await tick(20);
  const x = pop(b);
  t.match(x, /Group 2 needs an active player to drop/); t.match(x, /Sends: Group 1/); t.match(x, /Not sent: Groups 2 and 3/); t.match(x, /its drop frees a spot, so it adds none/);
  t.match(x, /Group 3 \. Held to keep its order\. Group 2 isn’t being sent, so group 3 waits behind it\./);
  t.match(x, /Submit group 1 Go back to editing/);
  await b.click({ "data-act": "mkfitsend" }); await tick(60);
  t.deepEqual(bbids(b)[0].body.rounds, [{ round: 1, picks: [pick("90001", 1000, active()[4].id)] }], "only group 1 is posted");
  t.match(text(b.html()), /Group 1 · confirmed on MFL\. Group 2 · NOT sent\. It stays here as a draft\./, "group 1 is on MFL; groups 2 and 3 stay drafts, marked Not sent");
  t.deepEqual(Object.keys(JSON.parse(b.storage[KEY]).rounds), ["2", "3"]);
  // the first group blocked: NOTHING is sent, even though group 2 would fit on its own
  const c = boot({ deadline: POST, storage: seed({ 1: [pick("90001")], 2: [pick("90002", 1000, active()[4].id)] }) }); await tick(80);
  await c.click({ "data-act": "mksubmit" }); await tick(20);
  t.match(pop(c), /Group 1 needs an active player to drop/); t.match(pop(c), /Group 2 \. Held to keep its order\. Group 1 isn’t being sent/); t.match(pop(c), /Nothing would be sent\./);
  t.doesNotMatch(pop(c), /Submit group|Submit anyway/); t.equal(c.W.posts.length, 0);
});

// Keith 2026-12-10 (DR-BIDGROUPS-SHAREDDROP-01, replacing "a shared drop frees only one spot"): MFL drops a player once and SKIPS a bid whose drop is already
// gone (MFL FAQ 537), so the same drop in two groups can't grow the roster, and only one of those bids can cost cap room. It is a note, never a block, and
// Submit sends every group with no question. The three scenarios are the ones the 2026-12-10 review reproduced (A: the owner's case, D, H).
const SHARED = /(\S.{0,40}?) is the drop for (.+?) \(group (\d)\) and (.+?) \(group (\d)\)\. MFL can drop him only once, so if one is awarded, the other is skipped\./;
test("A drop used in two groups (scenario D): allowed, with a note that the other bid is skipped; both groups are sent with no question", async () => {
  const a = boot({ deadline: POST }); await market(a);   // 30 of 30
  const d = active()[3].id;
  await build(a, ["90004", "90002"]);
  await a.change({ "data-act": "mkdrop", "data-i": "0" }, d);                                                                 // group 2 (open): the drop
  await a.click({ "data-act": "mkedit", "data-v": "1" }); await a.change({ "data-act": "mkdrop", "data-i": "0" }, d);         // group 1: the same drop
  const x = text(a.html());
  t.doesNotMatch(x, /would make 31/); t.doesNotMatch(x, /Not sent(?! yet)/); t.doesNotMatch(x, /can only be dropped once/, "the old block's words are gone");
  const m = x.match(SHARED); t.ok(m, "the shared-drop note");
  t.equal(m && m[2], "Ronnie Quiet"); t.equal(m && m[3], "1"); t.equal(m && m[4], "Brandon Aiyuk"); t.equal(m && m[5], "2");
  t.doesNotMatch(a.html(), /class="[^"]*\bwarn\b[^"]*mkshared|class="[^"]*mkshared[^"]*\bwarn\b/, "a note, not a warning");
  await a.click({ "data-act": "mksubmit" }); await tick(60);
  t.equal(pop(a), "", "no pop-up"); t.equal(bbids(a).length, 1);
  t.deepEqual(bbids(a)[0].body.rounds, [{ round: 1, picks: [pick("90004", 1000, d)] }, { round: 2, picks: [pick("90002", 1000, d)] }], "both groups, as built");
});

test("The owner's case (scenario A, 2026-12-10): group 1 saved on MFL with three bids and three drops; a new group 2 reuses group 1's third drop: it goes", async () => {
  const [d1, d2, d3] = [active()[3].id, active()[4].id, active()[5].id];
  const g1 = [pick("90001", 15000, d1), pick("90003", 15000, d2), pick("90004", 15000, d3)];
  const a = boot({ deadline: POST, rounds: [{ round: 1, picks: g1 }] }); await market(a);   // 30 of 30
  await a.click({ "data-act": "mkgo", "data-pid": "90002" }); await a.change({ "data-act": "mkwhere" }, "new"); await tick(10);
  await a.change({ "data-act": "mkdrop", "data-i": "0" }, d3);
  const x = text(a.html());
  t.doesNotMatch(x, /would make 31/, "the false 31st player is gone"); t.doesNotMatch(x, /Not sent(?! yet)/);
  const m = x.match(SHARED); t.ok(m, "the note names both bids");
  t.equal(m && m[2], "Ronnie Quiet"); t.equal(m && m[3], "1"); t.equal(m && m[4], "Brandon Aiyuk"); t.equal(m && m[5], "2");
  await a.click({ "data-act": "mksubmit" }); await tick(60);
  t.equal(pop(a), "", "no pop-up"); t.equal(bbids(a).length, 1);
  t.deepEqual(bbids(a)[0].body.rounds, [{ round: 2, picks: [pick("90002", 1000, d3)] }], "group 2 only; group 1 stays as MFL holds it");
  t.deepEqual(a.W.rounds.map((r) => r.picks.length), [3, 1], "MFL holds both groups");
});

test("Reversed (scenario H): group 1 is one bid dropping X; group 2 is three bids and one also drops X: the whole of group 2 goes", async () => {
  const [d1, d2, d3] = [active()[3].id, active()[4].id, active()[5].id];
  const g2 = [pick("90001", 15000, d1), pick("90003", 15000, d2), pick("90004", 15000, d3)];
  const a = boot({ deadline: POST, storage: seed({ 1: [pick("90002", 1000, d3)], 2: g2 }) }); await tick(80);
  t.doesNotMatch(text(a.html()), /Not sent(?! yet)|would make 31/);
  await a.click({ "data-act": "mksubmit" }); await tick(60);
  t.equal(pop(a), "", "no pop-up"); t.equal(bbids(a).length, 1);
  t.deepEqual(bbids(a)[0].body.rounds, [{ round: 1, picks: [pick("90002", 1000, d3)] }, { round: 2, picks: g2 }], "both groups, every bid");
});

test("Cap with a shared drop: only one of the bids naming him can win, so the worst case counts one, not both", async () => {
  // $10,000 of room; two $10,000 bids naming the same drop. Either alone fits (his salary comes off); both together would be counted twice before
  const d = active().filter((p) => p.salary > 0 && p.salary < 10000 && p !== team(ME).players[0])[0];
  t.ok(d, "a cheap active player to drop");
  const a = boot({ deadline: POST, storage: seed({ 1: [pick("90001", 10000, d.id)], 2: [pick("90002", 10000, d.id)] }), rw: rwFor({ active: 30, room: 10000 }), pen: penRead() }); await tick(80);
  const x = text(a.html());
  t.doesNotMatch(x, /over the cap/); t.doesNotMatch(x, /Not sent(?! yet)/);
  await a.click({ "data-act": "mksubmit" }); await tick(60);
  t.equal(pop(a), "", "no pop-up"); t.deepEqual(bbids(a)[0].body.rounds.map((r) => r.round), [1, 2]);
  // the room is still counted: a $1,000 bump past what his salary frees is over, even shared
  const b = boot({ deadline: POST, storage: seed({ 1: [pick("90001", 10000 + d.salary + 1000, d.id)], 2: [pick("90002", 10000, d.id)] }), rw: rwFor({ active: 30, room: 10000 }), pen: penRead() }); await tick(80);
  t.match(text(b.html()), /\$1,000 over/, "group 1 alone is $1,000 over, shared drop or not");
});

test("A drop on IR or taxi frees no active spot: at 29 of 30 the group still counts as an add", async () => {
  for (const [label, who] of [["IR", irPlayer()], ["taxi", taxiPlayer()]]) {
    const a = boot({ deadline: POST, rw: rwFor({ active: 29 }) }); await market(a);
    await build(a, ["90004", "90002"]);
    await a.change({ "data-act": "mkdrop", "data-i": "0" }, who.id);   // group 2 drops an IR / taxi player
    t.match(text(a.html()), /Group 2 Not sent .{0,60}?If group 1 wins, you’d have 30 of 30 players\. Group 2 would make 31\./, label + " drop: still over");
    await a.click({ "data-act": "mksubmit" }); await tick(20); t.match(pop(a), /Group 2 could put you over the roster limit/, label); t.equal(a.W.posts.length, 0);
    await a.click({ "data-act": "mkfitback" }); await a.change({ "data-act": "mkdrop", "data-i": "0" }, active()[3].id);
    t.doesNotMatch(text(a.html()), /would make 31/, label + ": an active drop fixes it");
  }
});

test("A group already saved on MFL counts, and one that may not fit is shown as saved, with its own Withdraw (never sent from here)", async () => {
  // the owner's screenshot: 29 of 30, groups 1 and 2 each add a player with no drop, both saved on MFL
  const rounds = [{ round: 1, picks: [pick("90001", 2000)] }, { round: 2, picks: [pick("90002", 1000)] }];
  const a = boot({ deadline: POST, rw: rwFor({ active: 29 }), rounds }); await market(a);
  await a.click({ "data-act": "mksub", "data-v": "bids" }); await tick(40);
  const x = text(a.html());
  t.match(x, /Group 2 Edit Copy Delete group Saved on MFL, but it may not fit\. If group 1 wins, you’d have 30 of 30 players\. Group 2 would make 31\. MFL may reject it when waivers run\. Withdraw group 2/);
  t.doesNotMatch(x, /Group 1 Edit Copy Delete group Saved on MFL/, "group 1 fits");
  await a.click({ "data-act": "mkdelask", "data-v": "2" });
  t.match(text(a.html()), /Delete group 2 \(1 bid\) from MFL\? Delete group 2 Keep it/, "its own confirmation");
  t.equal(a.W.posts.length, 0, "nothing is withdrawn by the note");
  await a.click({ "data-act": "mkdelyes", "data-v": "2" }); await tick(60);
  t.deepEqual(bbids(a).map((p) => p.body.rounds), [[{ round: 2, picks: [] }]], "only group 2, and only after the confirmation");
});

test("A saved group counts for a new draft: group 1 on MFL, draft group 2 would be the 31st", async () => {
  const a = boot({ deadline: POST, rw: rwFor({ active: 29 }), rounds: [{ round: 1, picks: [pick("90001", 2000)] }] }); await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" }); await a.change({ "data-act": "mkwhere" }, "new"); await tick(10);
  await a.click({ "data-act": "mksubmit" }); await tick(20);
  const p = pop(a);
  t.match(p, /Group 2 could put you over the roster limit/); t.match(p, /If group 1 wins, you’d have 30 of 30 players\. Group 2 would make 31\./);
  t.match(p, /Nothing would be sent\./); t.doesNotMatch(p, /Submit group/, "no group fits: no Submit button");
  t.equal(a.W.posts.length, 0);
});

test("A draft that makes a saved group not fit: Submit sends the groups that fit; the saved group stays unless Withdraw is chosen and confirmed", async () => {
  // 29 of 30; group 2 is saved on MFL (fits alone: 30); the owner drafts a group 1 with no drop, which makes group 2 the 31st
  const a = boot({ deadline: POST, rw: rwFor({ active: 29 }), rounds: [{ round: 2, picks: [pick("90002", 1000)] }] }); await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" }); await a.change({ "data-act": "mkwhere" }, "new"); await tick(10);
  t.match(text(a.html()), /Group 2 .{0,60}?Saved on MFL\. If group 1 wins, you’d have 30 of 30 players\. Group 2 would make 31\./);
  await a.click({ "data-act": "mksubmit" }); await tick(20);
  const p = pop(a);
  t.match(p, /Group 2 \(saved on MFL\)\. If group 1 wins/); t.match(p, /Group 2 stays saved on MFL unless you withdraw it\./);
  t.match(p, /Submit group 1 Go back to editing .* Withdraw Group 2 from MFL…/); t.doesNotMatch(p, /Remove Group/, "a saved group isn't a draft to remove");
  await a.click({ "data-act": "mkfitwd", "data-v": "2" }); await tick(20);
  t.doesNotMatch(a.html(), /mkfitl/); t.equal(a.W.posts.length, 0, "nothing sent: it only asks");
  t.match(text(a.html()), /Delete group 2 \(1 bid\) from MFL\? Delete group 2 Keep it/, "on the Bids tab, on the group's own confirmation");
  t.match(text(a.html()), /Your bids aren’t on MFL yet · 1 group/, "the draft is kept");
});

test("Cap balance can't be read (Keith 2026-12-09): Try again first, then one Submit anyway that names the groups; it is the same as unreadable cut prices", async () => {
  const g = { 1: [pick("90001", 3000)], 2: [pick("90002", 2000, active()[4].id)] };
  const a = boot({ rw: "unreadable", storage: seed(g), pen: penRead() }); await tick(80);
  t.match(text(a.html()), /Couldn’t verify cap space\./, "said on the sheet before Submit");
  await a.click({ "data-act": "mksubmit" }); await tick(20);
  let x = text(a.html());
  t.match(x, /Couldn’t verify cap space\./); t.match(x, /Sends: Groups 1 and 2/); t.match(x, /Couldn’t verify cap space for this group\./);
  t.match(a.html(), /data-act="retrypen"/); t.match(x, /Try again Submit anyway: groups 1 and 2/);
  t.equal(a.W.posts.length, 0, "nothing is sent before the one confirmation");
  await a.click({ "data-act": "retrypen" }); await tick(40);
  t.match(text(a.html()), /Submit anyway: groups 1 and 2/, "Try again with the balance still unreadable: still asks");
  await a.click({ "data-act": "mkcapyes" }); await tick(60);
  t.deepEqual(bbids(a)[0].body.rounds.map((r) => r.round), [1, 2], "one confirmation, then both go");
  // with a known roster problem the override does not send that group, or any group after it
  const b = boot({ rw: "unreadable", deadline: POST, storage: seed({ 1: [pick("90001", 1000, active()[4].id)], 2: [pick("90002")] }), pen: penRead() }); await tick(80);
  await b.click({ "data-act": "mksubmit" }); await tick(20);
  t.match(pop(b), /Group 2 needs an active player to drop/); t.match(pop(b), /Submit anyway: group 1/); t.doesNotMatch(pop(b), /Submit anyway: groups/);
  await b.click({ "data-act": "mkfitany" }); await tick(60);
  t.deepEqual(bbids(b)[0].body.rounds.map((r) => r.round), [1], "Submit anyway sends only the group that fits");
});

test("The limit is by date: 35 before the contract deadline (the 36th is the problem), 30 after", async () => {
  const held = [1, 2, 3, 4, 5].map((r) => ({ round: r, picks: [pick("9100" + r)] }));   // 30 active + 5 adds = 35
  const a = boot({ rosterSize: 35, rounds: held }); await market(a);   // before the deadline (2099)
  await a.click({ "data-act": "mkgo", "data-pid": "90004" }); await a.change({ "data-act": "mkwhere" }, "new"); await tick(10);
  await a.click({ "data-act": "mksubmit" }); await tick(20);
  t.match(pop(a), /Group 6 could put you over the roster limit/); t.match(pop(a), /If groups 1–5 win, you’d have 35 of 35 players\. Group 6 would make 36\./);
  t.equal(a.W.posts.length, 0);
  const b = boot({ rosterSize: 35, rounds: held.slice(0, 4) }); await market(b);   // 34 with four saved groups: the fifth is the 35th and fits
  await b.click({ "data-act": "mkgo", "data-pid": "90004" }); await b.change({ "data-act": "mkwhere" }, "new"); await tick(10);
  t.doesNotMatch(text(b.html()), /would make 3\d/); await b.click({ "data-act": "mksubmit" }); await tick(60);
  t.doesNotMatch(b.html(), /mkfitl/); t.equal(bbids(b).length, 1, "35 of 35 is allowed before the deadline");
  const c = boot({ deadline: POST, rosterSize: 30, rw: rwFor({ active: 30 }), rounds: [] }); await market(c);   // after: 30 is the most
  t.equal(MK.bidMax({ intel: { lcal: { state: "ok", data: { events: [{ event: "ups_contract_deadline", date: POST }] } } } }), 30);
});

test("Cap: groups 1-4 fit and group 5 would be $2,000 over: Submit the 4 groups that fit; group 5 stays a draft marked Not sent", async () => {
  // $10,000 of room; groups of $3,000, $3,000, $2,000 and $2,000 use all of it; group 5's $2,000 is the $2,000 over
  const g = { 1: [pick("90001", 3000)], 2: [pick("90002", 3000)], 3: [pick("90003", 2000)], 4: [pick("90004", 2000)], 5: [pick("91005", 2000)] };
  const a = boot({ storage: seed(g), rw: rwFor({ active: 30, room: 10000 }), pen: penRead() }); await tick(80);
  t.match(text(a.html()), /These bids were never sent to MFL/);
  t.match(text(a.html()), /Group 5 Not sent .{0,60}?If groups 1–4 win, group 5 would put you \$2,000 over the cap\./, "said on the group before Submit is tapped");
  t.match(text(a.html()), /Submit to MFL \(4 of 5 groups\)/);
  await a.click({ "data-act": "mksubmit" }); await tick(20);
  const p = pop(a);
  t.match(p, /Group 5 could put you \$2,000 over the cap/); t.match(p, /Group 5 \. If groups 1–4 win, group 5 would put you \$2,000 over the cap\./);
  t.match(p, /Submit groups 1–4 Go back to editing .* Remove Group 5/);
  t.doesNotMatch(p, /Submit anyway/); t.equal(a.W.posts.length, 0);
  t.match(p, /Sends: Groups 1–4 Group 1 · .*\$3K · no drop.{0,90}? Group 2 · .*\$3K · no drop.{0,90}? Group 3 · .*\$2K · no drop.{0,90}? Group 4 · .*\$2K · no drop.{0,90}? Stays here as drafts, Not sent: Group 5 Group 5 · .*\$2K · no drop If groups 1–4 win, group 5 would put you \$2,000 over the cap\./, "four groups listed as sent, group 5 as staying");
  await a.click({ "data-act": "mkfitsend" }); await tick(80);
  t.equal(bbids(a).length, 1); t.deepEqual(bbids(a)[0].body.rounds.map((r) => r.round), [1, 2, 3, 4]);
  t.match(text(a.html()), /Group 5 · NOT sent\. It stays here as a draft\./);
  t.deepEqual(Object.keys(JSON.parse(a.storage[KEY]).rounds), ["5"]);
  await a.click({ "data-act": "resultok" });
  t.doesNotMatch(text(a.html()), /These bids were never sent to MFL/, "four groups went: the 'never sent' banner no longer applies");
  t.match(text(a.html()), /Group 5 Not sent 91005 \$2K/); t.match(a.html(), /data-act="mkedit" data-v="5"/);
  // lowering group 5 to $1,000 would be $1,000 over? No: the room is used up. Remove it instead
  await a.click({ "data-act": "mksubmit" }); await tick(20); t.match(pop(a), /Group 5 could put you \$2,000 over the cap/);
  await a.click({ "data-act": "mkfitrm", "data-v": "5" }); await tick(20);
  t.equal(a.storage[KEY], "", "removed: nothing kept"); t.equal(bbids(a).length, 1, "and nothing more was sent");
});

test("Cap: the amount to the dollar, and lowering the bid fixes it (the pop-up goes, Submit sends)", async () => {
  const g = { 1: [pick("90001", 3000)], 2: [pick("90002", 3500)] };
  const a = boot({ storage: seed(g), rw: rwFor({ active: 30, room: 6000 }), pen: penRead() }); await tick(80);
  await a.click({ "data-act": "mksubmit" }); await tick(20);
  t.match(pop(a), /Group 2 could put you \$500 over the cap/);
  await a.click({ "data-act": "mkfitback" }); await tick(20); t.match(a.html(), /aria-label="Edit group 2"/);
  await a.click({ "data-act": "mkamt", "data-i": "0", "data-v": "-1" }); await tick(20);
  t.doesNotMatch(text(a.html()), /over the cap/); await a.click({ "data-act": "mksubmit" }); await tick(60);
  t.deepEqual(bbids(a)[0].body.rounds.map((r) => r.picks[0].bid_dollars), [3000, 2500]);
});

test("Cap states stay apart: loading is not over; over is verified; couldn't verify asks once and is not over", async () => {
  const d1 = active().find((p) => p.salary === 5000), d2 = active().find((p) => p.salary === 8000);   // two drops with modest salaries
  const groups = (bid2) => ({ 1: [pick("90001", 9000, d1.id)], 2: [pick("90002", bid2, d2.id)] });   // $10K of room
  // loading: the cut prices aren't in; nothing says over, Submit waits
  let open; const gate = new Promise((r) => { open = r; });
  const a = boot({ storage: seed(groups(9000)), rw: rwFor({ active: 30, room: 10000 }), pen: penRead(), penGate: gate }); await tick(80);
  t.match(text(a.html()), /Checking cap space…/); t.doesNotMatch(text(a.html()), /over the cap/); t.match(a.html(), /data-act="mksubmit" disabled/);
  await a.click({ "data-act": "mksubmit" }); await tick(20); t.doesNotMatch(a.html(), /mkfitl|mkcapask/); t.equal(a.W.posts.length, 0);
  a.W.penOpen = true; open(); await tick(80);   // $9K + $9K, less the two drops' salaries: it fits
  t.doesNotMatch(a.html(), /data-act="mksubmit" disabled/); t.doesNotMatch(text(a.html()), /Checking cap space/);
  // verified over: group 2's $18K fits alone (its own drop's $8K comes off) but not after group 1's $9K less its drop's $5K
  const over = 9000 + 18000 - d1.salary - d2.salary - 10000;
  const b = boot({ storage: seed(groups(18000)), rw: rwFor({ active: 30, room: 10000 }), pen: penRead() }); await tick(80);
  await b.click({ "data-act": "mksubmit" }); await tick(20);
  t.match(pop(b), new RegExp("Group 2 could put you " + MK.usd(over).replace("$", "\\$") + " over the cap"), "the exact dollars after both drops: " + MK.usd(over));
  // couldn't verify: the prices can't be read; not called over, asked once, nothing sent without the answer
  const c = boot({ storage: seed(groups(18000)), rw: rwFor({ active: 30, room: 10000 }), pen: penRead(), penFail: true }); await tick(80);
  t.match(text(c.html()), /Couldn’t verify cap space/); t.doesNotMatch(text(c.html()), /over the cap/);
  await c.click({ "data-act": "mksubmit" }); await tick(20);
  t.doesNotMatch(c.html(), /mkfitl/, "no pop-up for a figure that can't be had");
  t.match(text(c.html()), /Couldn’t verify cap space\. If more than one group wins, MFL may skip a win that no longer fits\. .*Sends: Groups 1 and 2 .*Try again Submit anyway: groups 1 and 2 Go back/, "Try again first, then Submit anyway, with what goes spelled out");
  t.equal(c.W.posts.length, 0);
  await c.click({ "data-act": "mkcapyes" }); await tick(80); t.equal(bbids(c).length, 1, "after the one confirmation, as before");
});

test("An edit to an earlier group re-judges the later ones at once (group 1's drop)", async () => {
  // 29 of 30: group 1 swaps an active player (29 stays 29), so group 2's add fits (30)
  const a = boot({ deadline: POST, rw: rwFor({ active: 29 }), storage: seed({ 1: [pick("90004", 1000, active()[3].id)], 2: [pick("90002")] }) }); await tick(80);
  t.doesNotMatch(text(a.html()), /would make 3\d/);
  await a.click({ "data-act": "mkedit", "data-v": "1" }); await tick(10);
  await a.change({ "data-act": "mkdrop", "data-i": "0" }, irPlayer().id);   // group 1's drop is now on IR: it adds one, so group 2 is the 31st
  t.match(text(a.html()), /Group 2 Not sent .{0,60}?If group 1 wins, you’d have 30 of 30 players\. Group 2 would make 31\./, "group 2 flagged while group 1 is still open");
  await a.change({ "data-act": "mkdrop", "data-i": "0" }, active()[5].id);   // an active one again
  t.doesNotMatch(text(a.html()), /would make 31/, "and clear again");
  await a.change({ "data-act": "mkdrop", "data-i": "0" }, "");   // no drop: 30, then group 2 is the 31st
  t.match(text(a.html()), /Group 2 Not sent .{0,60}?If group 1 wins/);
});

test("Blocked MIDDLE group: groups are judged in order; group 2 over the cap is blocked, group 3 is held to keep its order; only group 1 is sent", async () => {
  // $10,000 of room: group 1 $3,000, group 2 $9,000 (fits alone, $2,000 over after group 1), group 3 $2,000 (would fit on its own, but MFL numbers groups by position)
  const a = boot({ storage: seed({ 1: [pick("90004", 3000)], 2: [pick("90002", 9000)], 3: [pick("90003", 2000)] }), rw: rwFor({ active: 30, room: 10000 }), pen: penRead() }); await tick(80);
  t.match(text(a.html()), /Submit to MFL \(1 of 3 groups\)/);
  t.match(text(a.html()), /Group 2 Not sent .{0,60}?If group 1 wins, group 2 would put you \$2,000 over the cap\./);
  t.match(text(a.html()), /Group 3 Not sent .{0,40}?Held to keep its order\. Group 2 isn’t being sent, so group 3 waits behind it\./, "group 3 says why it waits");
  await a.click({ "data-act": "mksubmit" }); await tick(20);
  t.match(pop(a), /Group 2 could put you \$2,000 over the cap/, "the title names the cause, not 2 groups");
  t.match(pop(a), /Sends: Group 1 .*Stays here as drafts, Not sent: Groups 2 and 3 Group 2 · .*\$9K · no drop If group 1 wins, group 2 would put you \$2,000 over the cap\. Group 3 · .*\$2K · no drop Held to keep its order\. Group 2 isn’t being sent, so group 3 waits behind it\./);
  t.match(pop(a), /Submit group 1 Go back/); t.equal(a.W.posts.length, 0);
  await a.click({ "data-act": "mkfitsend" }); await tick(80);
  t.equal(bbids(a).length, 1); t.deepEqual(bbids(a)[0].body.rounds, [{ round: 1, picks: [pick("90004", 3000)] }], "group 1 only: a consecutive group from the start");
  t.deepEqual(a.W.rounds.map((r) => r.round), [1], "MFL holds group 1 and nothing else");
  t.deepEqual(Object.keys(JSON.parse(a.storage[KEY]).rounds), ["2", "3"], "groups 2 and 3 are both still drafts, in their own numbers");
  // fix group 2 ($7,000 after group 1's $3,000 is the $10,000): it fits, and group 3 is no longer held
  await a.click({ "data-act": "resultok" }); await a.click({ "data-act": "mkedit", "data-v": "2" }); await a.click({ "data-act": "mkamt", "data-i": "0", "data-v": "-1" }); await a.click({ "data-act": "mkamt", "data-i": "0", "data-v": "-1" });
  t.doesNotMatch(text(a.html()), /Held to keep its order/); t.doesNotMatch(text(a.html()), /Group 2 Not sent (?!yet)/);
  t.match(text(a.html()), /Group 3 .{0,60}?If groups 1 and 2 win, group 3 would put you \$2,000 over the cap\./, "and group 3 is judged on its own now");
});

test("Blocked FIRST group: nothing is sent, and the groups behind it say they are held to keep their order", async () => {
  // group 1 can never fit; groups 2 and 3 would fit by themselves
  const a = boot({ storage: seed({ 1: [pick("90001", 15000)], 2: [pick("90002", 1000)], 3: [pick("90003", 1000)] }), rw: rwFor({ active: 25, room: 10000 }), pen: penRead() }); await tick(80);
  t.match(text(a.html()), /Nothing fits yet/);
  await a.click({ "data-act": "mksubmit" }); await tick(20);
  const p = pop(a);
  t.match(p, /Group 1 can never fit your cap/); t.match(p, /Group 2 \. Held to keep its order\. Group 1 isn’t being sent, so group 2 waits behind it\./);
  t.match(p, /Group 3 \. Held to keep its order\. Group 1 isn’t being sent, so group 3 waits behind it\./); t.match(p, /Nothing would be sent\./);
  t.doesNotMatch(p, /Submit group|Submit anyway|Sends:/); t.equal(a.W.posts.length, 0, "nothing is sent");
  t.deepEqual(Object.keys(JSON.parse(a.storage[KEY]).rounds), ["1", "2", "3"], "all three stay drafts");
});

test("An empty group before a draft: MFL would renumber the draft, so it is held (groups 1 and 3, no group 2)", async () => {
  const a = boot({ storage: seed({ 1: [pick("90001", 1000)], 3: [pick("90003", 1000)] }), rw: rwFor({ active: 25, room: 10000 }), pen: penRead() }); await tick(80);
  t.match(text(a.html()), /Submit to MFL \(1 of 2 groups\)/);
  await a.click({ "data-act": "mksubmit" }); await tick(20);
  const p = pop(a);
  t.match(p, /Group 3 would be renumbered by MFL/); t.match(p, /Group 2 has no bids, and MFL numbers groups by position: it would hold this as group 2, not group 3\./);
  t.match(p, /Sends: Group 1 .*Not sent: Group 3/); await a.click({ "data-act": "mkfitsend" }); await tick(80);
  t.deepEqual(bbids(a)[0].body.rounds, [{ round: 1, picks: [pick("90001", 1000)] }], "only group 1; group 3 is never sent as round 3");
  t.deepEqual(Object.keys(JSON.parse(a.storage[KEY]).rounds), ["3"]);
});

test("Move the bid into another group as an alternative: only one bid in a group can win, so the group still adds one", async () => {
  const a = boot({ deadline: POST, rw: rwFor({ active: 29 }) }); await market(a);
  await build(a, ["90004", "90002"]);   // group 2 (open) would be the 31st
  t.match(a.html(), /data-act="mkmove"/, "the bid offers to move");
  t.match(a.html(), /<option value="1">Group 1 · as an alternative<\/option>/); t.doesNotMatch(a.html(), /<option value="new">/, "a group's only bid has no new group to go to");
  await a.change({ "data-act": "mkmove", "data-i": "0" }, "1"); await tick(20);
  let x = text(a.html());
  t.match(x, /Edit group 1/); t.match(x, /1\. Ronnie Quiet.*2\. Brandon Aiyuk/, "group 1 holds both bids, in order");
  t.doesNotMatch(x, /Group 2/, "group 2 is empty and gone"); t.doesNotMatch(x, /would make 31/);
  await a.click({ "data-act": "mksubmit" }); await tick(60);
  t.deepEqual(bbids(a)[0].body.rounds, [{ round: 1, picks: [pick("90004"), pick("90002")] }]);
});

test("A bid that can never fit blocks ITS group, and the groups behind it wait (2026-12-04, changed 2026-12-09 for MFL's order): the group says why; only the groups before it go", async () => {
  const g = { 1: [pick("90001", 3000)], 2: [pick("90002", 15000)], 3: [pick("90003", 2000)] };   // $10,000 of room: group 2's $15,000 is $5,000 over on its own
  const a = boot({ storage: seed(g), rw: rwFor({ active: 25, room: 10000 }), pen: penRead() }); await tick(80);
  let x = text(a.html());
  t.match(x, /1 bid can never fit your cap\./);
  t.match(x, /Group 2 Not sent .{0,60}?would be \$5,000 over your \$10,000 cap room even on its own, with no drop\. MFL wouldn’t award it\./);
  t.match(x, /Group 3 Not sent .{0,40}?Held to keep its order\. Group 2 isn’t being sent, so group 3 waits behind it\./);
  t.match(x, /Submit to MFL \(1 of 3 groups\)/); t.doesNotMatch(a.html(), /data-act="mksubmit" disabled/, "Submit is not blocked");
  await a.click({ "data-act": "mksubmit" }); await tick(20);
  const p = pop(a);
  t.match(p, /Group 2 can never fit your cap/); t.match(p, /would be \$5,000 over your \$10,000 cap room even on its own/);
  t.match(p, /Sends: Group 1 Group 1 · .*\$3K · no drop.{0,90}? Stays here as drafts, Not sent: Groups 2 and 3 Group 2 · .*\$15K · no drop .*Group 3 · .*\$2K · no drop Held to keep its order/);
  t.equal(a.W.posts.length, 0);
  await a.click({ "data-act": "mkfitsend" }); await tick(80);
  t.equal(bbids(a).length, 1); t.deepEqual(bbids(a)[0].body.rounds.map((r) => r.round), [1], "only the group before the blocked one went");
  t.deepEqual(Object.keys(JSON.parse(a.storage[KEY]).rounds), ["2", "3"], "groups 2 and 3 are drafts on the phone");
  // every group never fits: nothing to send, no Submit button in the pop-up
  const b = boot({ storage: seed({ 1: [pick("90002", 15000)] }), rw: rwFor({ active: 25, room: 10000 }), pen: penRead() }); await tick(80);
  t.match(text(b.html()), /Nothing fits yet/); await b.click({ "data-act": "mksubmit" }); await tick(20);
  t.match(pop(b), /Group 1 can never fit your cap/); t.match(pop(b), /Nothing would be sent\./); t.doesNotMatch(pop(b), /Submit group|Submit anyway/); t.equal(b.W.posts.length, 0);
  // with a drop together: group 1 fits; group 2 can't fit even with its drop's relief; group 3 (with a drop, relief counted) would fit but waits behind group 2
  const d1 = active().find((q) => q.salary === 5000), d2 = active().find((q) => q.salary === 8000);
  const e = boot({ storage: seed({ 1: [pick("90001", 3000)], 2: [pick("90004", 20000, d2.id)], 3: [pick("90003", 2000, d1.id)] }), rw: rwFor({ active: 30, room: 10000 }), pen: penRead() }); await tick(80);
  await e.click({ "data-act": "mksubmit" }); await tick(20);
  const q = pop(e);
  t.match(q, /Ronnie Quiet would be \$2,000 over your \$10,000 cap room even on its own, with .+’s drop/, "group 2: its drop's $8,000 is counted and it still can't fit");
  t.match(q, /Sends: Group 1 .*Not sent: Groups 2 and 3/);
  await e.click({ "data-act": "mkfitsend" }); await tick(80);
  t.deepEqual(bbids(e)[0].body.rounds, [{ round: 1, picks: [pick("90001", 3000)] }]);
  // the bid with a drop: the drop's relief is counted, and said ("even with X's drop")
  const d = active().find((q) => q.salary === 5000), c = boot({ storage: seed({ 1: [pick("90002", 20000, d.id)] }), rw: rwFor({ active: 25, room: 10000 }), pen: penRead() }); await tick(80);
  t.match(text(c.html()), /would be \$5,000 over your \$10,000 cap room even on its own, with .+’s drop\./);
});

test("Not a prefix any more: groups 1 and 3 fit but group 2 doesn't, so ONLY group 1 is sent; group 3 waits (MFL would have held it as group 2)", async () => {
  // 29 of 30. Group 1 adds one (30). Group 2 (no drop) would be the 31st. Group 3 swaps an active player, so it would fit by itself.
  const swap = active()[3].id, g = { 1: [pick("90001")], 2: [pick("90002")], 3: [pick("90003", 1000, swap)] };
  const a = boot({ deadline: POST, storage: seed(g), rw: rwFor({ active: 29, room: 20000 }), pen: penRead() }); await tick(80);
  t.match(text(a.html()), /Submit to MFL \(1 of 3 groups\)/); t.match(text(a.html()), /Not sent: groups 2 and 3\. Tap Submit to see why\./);
  await a.click({ "data-act": "mksubmit" }); await tick(20);
  const p = pop(a);
  t.match(p, /Group 2 could put you over the roster limit/, "the title names the group that doesn't fit");
  t.match(p, /Sends: Group 1 Group 1 · .*\$1K · no drop.{0,90}? Stays here as drafts, Not sent: Groups 2 and 3 Group 2 · .*\$1K · no drop If group 1 wins, you’d have 30 of 30 players\. Group 2 would make 31\. Group 3 · .*\$1K · drop .+ Held to keep its order\. Group 2 isn’t being sent, so group 3 waits behind it\./);
  t.match(p, /Group 1 · .*\$1K · no drop 30 of 30 players after this group \(it adds one\)\./, "without a drop: said that it adds one");
  t.match(p, /Submit group 1 Go back to editing .* Remove Group 2 Remove Group 3/); t.equal(a.W.posts.length, 0);
  await a.click({ "data-act": "mkfitsend" }); await tick(80);
  t.deepEqual(bbids(a)[0].body.rounds, [{ round: 1, picks: [pick("90001")] }], "group 1 only: the real MFL would have held a lone group 3 as its group 2");
  t.equal(bbids(a).length, 1, "one request");
  t.deepEqual(a.W.rounds, [{ round: 1, picks: [pick("90001")] }], "MFL holds exactly group 1");
  t.deepEqual(Object.keys(JSON.parse(a.storage[KEY]).rounds), ["2", "3"]);
  t.match(text(a.html()), /Group 1 · confirmed on MFL\. Group 2 · NOT sent\. It stays here as a draft\./);
});

test("An already-saved MFL round is never silently replaced: group 2 already on MFL, its edit blocked; group 1 is sent, the older group 2 stays active, groups 3 and 4 wait", async () => {
  // 28 of 30, $5,000 of room. MFL holds group 1 (Rudolph $1K) and group 2 (Larry Linebacker $1K). The owner drafts: group 1 raised to $2K (fits), group 2 changed to
  // Quiet $5K (that is $2,000 over after group 1), group 3 (Aiyuk $1K, no drop) and group 4 (a swap, $1K), which would each fit but must not move up.
  const swap = active()[3].id, held1 = [pick("90001", 1000)], held2 = [pick("90003", 1000)];
  const g = { 1: [pick("90001", 2000)], 2: [pick("90004", 5000)], 3: [pick("90002")], 4: [pick("90005", 1000, swap)] };
  const a = boot({ deadline: POST, rw: rwFor({ active: 28, room: 5000 }), pen: penRead(), rounds: [{ round: 1, picks: held1 }, { round: 2, picks: held2 }], storage: seed(g, { 1: held1, 2: held2 }) }); await tick(80);
  await a.click({ "data-act": "mksubmit" }); await tick(20);
  const p = pop(a);
  t.match(p, /Group 2 \(saved on MFL; your change is not\)\. If group 1 wins, group 2 would put you \$2,000 over the cap\./);
  t.match(p, /The older version stays active on MFL \(Larry Linebacker \$1K\)\. Your edit stays unsent\./, "the pop-up says the older version stays active while the edit is unsent");
  t.match(p, /Group 3 \. Held to keep its order\. Group 2 isn’t being sent, so group 3 waits behind it\./); t.match(p, /Group 4 \. Held to keep its order\. Group 2 isn’t being sent, so group 4 waits behind it\./);
  t.match(p, /Sends: Group 1 .*Stays here as drafts, Not sent: Groups 2–4/); t.match(p, /Submit group 1 Go back to editing .* Undo my changes to Group 2 Remove Group 3 Remove Group 4/);
  t.equal(a.W.posts.length, 0);
  await a.click({ "data-act": "mkfitsend" }); await tick(80);
  // the request carries ONLY group 1, under its own number: nothing is renumbered, shifted into group 2's place, or sent empty
  t.deepEqual(bbids(a)[0].body.rounds, [{ round: 1, picks: [pick("90001", 2000)] }], "exactly group 1");
  t.equal(bbids(a).length, 1, "one request, no follow-up write for group 2");
  t.deepEqual(a.W.rounds, [{ round: 1, picks: [pick("90001", 2000)] }, { round: 2, picks: held2 }], "MFL holds the new group 1 and the OLDER group 2, unchanged: no saved claim was replaced");
  t.deepEqual(Object.keys(JSON.parse(a.storage[KEY]).rounds), ["2", "3", "4"], "the edit to group 2 and groups 3 and 4 stay drafts");
  // a group already saved on MFL as round 2 is not replaced by a NEW draft in round 2: the draft is an explicit edit of that group, and the app says so
  const b = boot({ deadline: POST, rw: rwFor({ active: 28, room: 20000 }), pen: penRead(), rounds: [{ round: 1, picks: held1 }, { round: 2, picks: held2 }], storage: seed({ 2: [pick("90004", 1000)] }, { 2: held2 }) }); await tick(80);
  t.match(text(b.html()), /Group 2 .{0,40}?Quiet|Group 2 .*Larry Linebacker/, "the draft is shown as a change to the group MFL holds");
  await b.click({ "data-act": "mksubmit" }); await tick(60);
  t.deepEqual(bbids(b)[0].body.rounds, [{ round: 2, picks: [pick("90004", 1000)] }], "only after the owner taps Submit does the edit replace group 2, and it is the edit of the group they opened");
  t.deepEqual(b.W.rounds, [{ round: 1, picks: held1 }, { round: 2, picks: [pick("90004", 1000)] }], "group 1 untouched");
  // once group 2 is gone, an empty round 2 holds group 3 (MFL would renumber it)
  const c = boot({ deadline: POST, rw: rwFor({ active: 28, room: 5000 }), pen: penRead(), storage: seed({ 1: [pick("90001")], 3: [pick("90002")] }) }); await tick(80);
  t.match(text(c.html()), /Group 3 Not sent .{0,80}?Group 2 has no bids/, "a gap holds the group after it");
});

test("Cap can't be verified: 'Couldn't verify cap space', Try again first, Submit anyway behind one confirmation; a group that doesn't fit is still not sent", async () => {
  // $10,000 of room. Group 1 fits. Group 2 ($8,000 with a drop whose cut price can't be read) can't be verified. Group 3 ($15,000) can never fit.
  const d = active()[10].id, g = { 1: [pick("90001", 3000)], 2: [pick("90003", 8000, d)], 3: [pick("90002", 15000)] };   // (a player the 25-active roster still has)
  const a = boot({ storage: seed(g), rw: rwFor({ active: 25, room: 10000 }), pen: penRead(), penFail: true }); await tick(80);
  await a.click({ "data-act": "mksubmit" }); await tick(20);
  const p = pop(a);
  t.match(p, /Group 3 can never fit your cap/);
  t.match(p, /Couldn’t verify cap space for group 2\. If more than one group wins, MFL may skip a win that no longer fits\. A group that doesn’t fit is still not sent\./);
  t.match(p, /Sends: Groups 1 and 2 .*Couldn’t verify cap space for this group\. Stays here as drafts, Not sent: Group 3 Group 3 · .*\$15K · no drop/);
  t.match(p, /Group 1 · .*\$3K · no drop 26 of \d+ players after this group \(it adds one\)\..*Group 2 · .*\$8K · drop .+ 26 of \d+ players after this group \(its drop frees a spot, so it adds none\)\./, "with and without a drop, counted in the fit");
  t.match(p, /Try again Submit anyway: groups 1 and 2 Go back to editing/, "Try again comes first");
  t.doesNotMatch(p, /Submit groups 1 and 2 Go back/, "there is no plain Submit while the cap can't be verified");
  t.equal(a.W.posts.length, 0, "nothing sent yet");
  await a.click({ "data-act": "retrypen" }); await tick(80);   // Try again: the read fails again here
  t.match(pop(a), /Couldn’t verify cap space for group 2/, "still asks");
  t.equal(a.W.posts.length, 0);
  await a.click({ "data-act": "mkfitany" }); await tick(80);
  t.equal(bbids(a).length, 1); t.deepEqual(bbids(a)[0].body.rounds.map((r) => r.round), [1, 2], "the override sends the unverified group, never the one that doesn't fit");
  t.deepEqual(Object.keys(JSON.parse(a.storage[KEY]).rounds), ["3"], "group 3 is still a draft marked Not sent");
  // with no confirmed problem the same question is the sheet's own card; Try again, Submit anyway and Go back
  const b = boot({ storage: seed({ 1: [pick("90001", 3000)], 2: [pick("90003", 8000, d)] }), rw: rwFor({ active: 25, room: 10000 }), pen: penRead(), penFail: true }); await tick(80);
  await b.click({ "data-act": "mksubmit" }); await tick(20);
  t.doesNotMatch(b.html(), /mkfitl/); t.match(text(b.html()), /Couldn’t verify cap space\. .*Sends: Groups 1 and 2 .*Try again Submit anyway: groups 1 and 2 Go back/);
  t.equal(b.W.posts.length, 0); await b.click({ "data-act": "mkcapyes" }); await tick(80); t.deepEqual(bbids(b)[0].body.rounds.map((r) => r.round), [1, 2]);
});

test("A group that already doesn't fit (roster) is not also a question about the cap: only groups that could go are asked about", async () => {
  // 29 of 30, post deadline, cut prices unreadable. Group 1 fits (30). Group 2 (a drop on IR frees no active spot) is the 31st, and its cap can't be verified either.
  const ir = irPlayer(), g = { 1: [pick("90001", 1000)], 2: [pick("90002", 10000, ir.id)] };
  const a = boot({ deadline: POST, storage: seed(g), rw: rwFor({ active: 29, room: 10000 }), pen: penRead(), penFail: true }); await tick(80);
  await a.click({ "data-act": "mksubmit" }); await tick(20);
  const p = pop(a);
  t.match(p, /Group 2 could put you over the roster limit/); t.doesNotMatch(p, /Couldn’t verify cap space for group/, "group 2 is not going, so its cap is not asked about");
  t.match(p, /Submit group 1 Go back to editing/); t.doesNotMatch(p, /Try again|Submit anyway/);
  await a.click({ "data-act": "mkfitsend" }); await tick(80); t.deepEqual(bbids(a)[0].body.rounds.map((r) => r.round), [1]);
});

await run();
