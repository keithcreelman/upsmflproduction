// UPS 2.0 Beta: cap in every money decision in Market (site review B-04 and B-02, Keith 2026-12-04 "Go"), in the real app against a fake worker.
//   B-04  the bid sheet shows cap space now and after each bid wins (canon §A4: the bid becomes his salary this season), and the worst case
//         if every group wins its biggest bid; the add sheet the same for its $1K. The cap figure is the Contracts screen's own (lib/trades.js
//         capRoom); a drop is never netted in: its cut price is its own line, with the season it is charged to (the worker's answer)
//   B-02  the drop picker uses the profile's drop check: each choice with its cut price, a refused one (locked, cut price not confirmed) can't
//         be chosen and says why, sorted by position then salary; the 27-player minimum is not a reason (a drop with an add is a swap)
//   node tests/mobile2027_market_cap.test.mjs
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
    loseReply: 0, dropWrite: 0, sneak: null, refuse: null, penFail: !!opts.penFail };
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
    if (p === "/api/waivers/availability") return answer(200, { ok: true, next_run_unix: Math.floor(Date.now() / 1000) + 5 * 3600, players: {}, by_team: {}, no_game: { code: W.mode === "fcfs" ? "available_now" : "waivers", badge: "", headline: "Waivers — next run: Saturday" } });
    if (p === "/api/waivers/pending") { if (W.pendDown) return answer(502, { ok: false }); if (W.sneak) { W.rounds = W.sneak; W.sneak = null; } return answer(200, { ok: true, franchise_id: ME, known: true, rounds: W.rounds }); }
    if (p === "/api/hot-cold") return answer(200, { ok: true, hot: { known: true, players: HOT }, cold: { known: true, players: [] } });
    if (p === "/api/waivers/bbid-plan") {
      if (W.refuse) return answer(502, { ok: false, error: "mfl_reject", mfl_response: W.refuse });
      for (const r of b.rounds) { W.rounds = W.rounds.filter((x) => x.round !== r.round); if (r.picks.length) W.rounds.push({ round: r.round, picks: r.picks.map((x) => ({ ...x })) }); }
      W.rounds.sort((a, c) => a.round - c.round);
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
    if (p === "/roster-workbench") return answer(200, opts.rw || FX.roster_workbench);
    if (p === "/api/current-lineup-week") return answer(200, FX.current_lineup_week);
    if (p === "/api/cap-penalty/preview") { if (opts.penGate && !W.penOpen) await opts.penGate; if (W.penFail) return answer(503, { ok: false }); return answer(200, opts.pen || FX.cap_penalty); }
    // the sample team is 30 of 30: these run before the contract deadline (35 allowed) unless a test says otherwise (decision N5)
    if (p === "/api/league-events") return answer(200, { ok: true, events: [{ event: "ups_contract_deadline", date: opts.deadline || "2099-09-06" }] });
    if (T === "league") return answer(200, FX.league);
    if (T === "weeklyResults") return answer(200, FX.weekly_results);
    return answer(404, {});
  };
  const listeners = {}, storage = opts.signedOut ? {} : { ups_mfl_user_id: "owner-token" };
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
  return { W, calls, click, change, type, html: () => appEl.innerHTML };
}
async function market(a) { await tick(60); await a.click({ "data-act": "nav", "data-v": "market" }); await tick(60); }

// the roster read with the cap summary the live worker sends (salary_cap_dollars; each team's cap_total_dollars and adjustments)
function capRead(capTotalMe, capLimit) {
  const rw = JSON.parse(JSON.stringify(FX.roster_workbench));
  rw.salary_cap_dollars = capLimit;
  rw.teams.forEach((tm) => { const hits = tm.players.reduce((s, p) => s + (p.is_taxi ? 0 : p.is_ir ? (p.salary || 0) / 2 : p.salary || 0), 0);
    tm.summary = { cap_total_dollars: tm.franchise_id === ME && capTotalMe != null ? capTotalMe : hits, salary_adjustment_total_dollars: 0, cap_unresolved: [] }; });
  return rw;
}
const myHits = () => { const tm = team(ME); return tm.players.reduce((s, p) => s + (p.is_taxi ? 0 : p.is_ir ? (p.salary || 0) / 2 : p.salary || 0), 0); };
// the cut-price answer as the live worker sends it (2026-12-04: drops now are charged to the 2027 cap)
function penRead() { const p = JSON.parse(JSON.stringify(FX.cap_penalty)); p.charge = { ok: true, applies_to_season: 2027, bucket: "post_auction_next_season", reason: "" }; return p; }
const k = (n) => { const v = Math.round(Number(n) || 0); return v < 1000 ? "$" + v : "$" + String(Math.round(v / 100) / 10).replace(/\.0$/, "") + "K"; };   // market.js k$

test("B-04: the bid sheet shows cap space now and if each bid wins, and the worst case over every group", async () => {
  const hits = myHits(), limit = hits + 10000;   // $10K of room
  const a = boot({ rw: capRead(null, limit), pen: penRead(), rounds: [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 4000, drop_pid: "" }, { add_pid: "90002", bid_dollars: 7000, drop_pid: "" }] }] });
  await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" }); await a.change({ "data-act": "mkwhere" }, "new"); await tick(20);
  const x = text(a.html());
  t.match(x, new RegExp("Cap space \\$10K → \\$9K if this wins"), "the new $1K bid: $10K → $9K");
  t.match(x, /Worst case, if every group wins: cap space \$2K/, "group 1's costliest ($7K) + the new $1K = $8K; $10K - $8K = $2K");
  // over the cap: raise the new bid to $12K
  await a.change({ "data-act": "mkamtin", class: "mkamtin", "data-i": "0" }, "12"); await tick(20);
  const y = a.html();
  t.match(text(y), /Cap space \$10K → −\$2K if this wins · over the cap/, "over the cap is said");
  t.match(y, /<div class="mu sm warn">Cap space \$10K → −\$2K if this wins · over the cap<\/div>/, "in the warning style");
});

test("Keith 2026-12-04: the drop comes off this season's cap: his cap hit is freed, and his cut counts only when it is charged to this season", async () => {
  const tm = team(ME), act = tm.players.filter((p) => !p.is_ir && !p.is_taxi && p.salary >= 5000).sort((a, b) => b.salary - a.salary)[0];
  const ir = tm.players.find((p) => p.is_ir && p.salary >= 2000), pen = penRead();
  [act, ir].forEach((p) => { pen.players[p.id] = Object.assign({}, pen.players[p.id] || { franchise_id: ME }, { penalty: 3000, exempt: false, needs_review: false }); });
  const a = boot({ rw: capRead(null, myHits() + 1000), pen });   // $1K of room
  await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" }); await a.change({ "data-act": "mkwhere" }, "new"); await tick(20);
  await a.change({ "data-act": "mkdrop", "data-i": "0" }, act.id); await tick(20);
  const name = (p) => p.name.split(", ").reverse().join(" "), K = (n) => k(n).replace(/[$.]/g, "\\$&");
  // charged to 2027 (the worker today): $1K - $1K bid + his full salary
  t.match(text(a.html()), new RegExp("Cap space \\$1K → " + K(act.salary) + " if this wins \\(" + name(act) + "’s " + K(act.salary) + " off\\)"), "active: his whole salary comes off this season");
  await a.change({ "data-act": "mkdrop", "data-i": "0" }, ir.id); await tick(20);
  t.match(text(a.html()), new RegExp("Cap space \\$1K → " + K(ir.salary / 2) + " if this wins \\(" + name(ir) + "’s " + K(ir.salary / 2) + " off\\)"), "IR: half his salary (his cap hit) comes off");
  // charged to this season: the cut counts against it
  const pen26 = JSON.parse(JSON.stringify(pen)); pen26.charge.applies_to_season = 2026;
  const b = boot({ rw: capRead(null, myHits() + 1000), pen: pen26 });
  await market(b);
  await b.click({ "data-act": "mkgo", "data-pid": "90004" }); await b.change({ "data-act": "mkwhere" }, "new"); await tick(20);
  await b.change({ "data-act": "mkdrop", "data-i": "0" }, act.id); await tick(20);
  t.match(text(b.html()), new RegExp("Cap space \\$1K → " + K(act.salary - 3000) + " if this wins \\(" + name(act) + "’s " + K(act.salary) + " off, plus a \\$3K cap adjustment\\)"), "a cut charged this season counts");
});

test("Codex round 4: a drop that isn't on the roster any more is never treated as no drop: no amount is given", async () => {
  const a = boot({ rw: capRead(null, myHits() + 10000), pen: penRead(), rounds: [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 2000, drop_pid: "99999" }] }] });
  await market(a);
  await a.click({ "data-act": "mkedit", "data-v": "1" }); await tick(20);
  const x = text(a.html());
  t.match(x, /Couldn’t verify cap space\./);
  t.doesNotMatch(x, /→|Worst case, if every group wins: cap space|over the cap/, "no figure is made from a drop that can't be counted");
});

test("B-04: the add sheet (first come, first served) shows the same line for its $1K", async () => {
  const a = boot({ mode: "fcfs", rw: capRead(null, myHits() + 10000), pen: penRead() });
  await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" }); await tick(20);
  t.match(text(a.html()), /Add · Ronnie Quiet/); t.match(text(a.html()), /Cap space \$10K → \$9K after this add/);
});

// ---- roadmap item 3 (Keith 2026-12-06): a legal result, cap space before and after, the confirmed balance ----
const ACTIVE = () => team(ME).players.filter((p) => !p.is_ir && !p.is_taxi);
const addHtml = (a) => { const h = a.html(); return h.slice(h.indexOf('data-act="mkadddrop"')); };

test("item 3: at a full roster Add now is held until an active player is the drop; IR and taxi players can't be it", async () => {
  t.equal(ACTIVE().length, 30, "the fixture team is full");
  const a = boot({ mode: "fcfs", rw: capRead(null, myHits() + 10000), pen: penRead(), capAfter: { known: true, room: 27500 } });
  await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" }); await tick(40);
  let h = addHtml(a);
  t.match(h, /data-act="mkaddsend" disabled/); t.match(h, /<option value="">Choose who to drop<\/option>/);
  t.match(text(a.html()), /over the 30-player limit without a drop Cap space \$10K → \$9K after this add Pick an active player to drop\./);
  const ir = team(ME).players.find((p) => p.is_ir), taxi = team(ME).players.find((p) => p.is_taxi);
  for (const p of [ir, taxi]) t.match(h, new RegExp('<option value="' + p.id + '" disabled>[^<]*opens no spot<'), p.name);
  // a forged tap, and an IR drop forced past the list: nothing is sent
  await a.click({ "data-act": "mkaddsend" }); await a.change({ "data-act": "mkadddrop" }, ir.id); await a.click({ "data-act": "mkaddsend" }); await tick(20);
  t.equal(a.W.posts.filter((x) => x.path === "/api/waivers/fcfs").length, 0, "nothing sent");
  t.match(addHtml(a), /data-act="mkaddsend" disabled/);
  const pick = [...addHtml(a).matchAll(/<option value="(\d+)"( selected)?( disabled)?>/g)].filter((m) => !m[3]).map((m) => m[1]).find((id) => ACTIVE().some((p) => p.id === id));
  await a.change({ "data-act": "mkadddrop" }, pick); await tick(20);
  t.doesNotMatch(addHtml(a), /data-act="mkaddsend" disabled/); t.match(text(a.html()), /A drop can’t be undone\./);
  await a.click({ "data-act": "mkaddsend" }); await tick(40);
  t.equal(a.W.posts.filter((x) => x.path === "/api/waivers/fcfs").length, 1);
  t.match(text(a.html()), /confirmed on MFL\. Cap space \$27\.5K\./, "the worker's confirmed balance");
});

test("item 3: with an open spot but no cap room, Add now is held", async () => {
  const rw = capRead(null, myHits());   // $0 of room
  const tm = rw.teams.find((x) => x.franchise_id === ME), out = tm.players.findIndex((p) => !p.is_ir && !p.is_taxi);
  tm.players.splice(out, 1); tm.summary.cap_total_dollars = rw.salary_cap_dollars;
  const a = boot({ mode: "fcfs", rw, pen: penRead() });
  await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" }); await tick(40);
  t.match(text(a.html()), /Not enough cap room for this add\./); t.match(addHtml(a), /data-act="mkaddsend" disabled/);
});

test("item 3: the drop confirm shows cap space before and after and that it's final; the result shows the confirmed balance, or no number", async () => {
  // an IR player (no kickoff lock): half his salary is what counts against the cap, so half comes off; his penalty is 2027's
  const pen = penRead(), p = team(ME).players.find((x) => x.is_ir && x.salary >= 2000);
  pen.players[p.id] = Object.assign({}, pen.players[p.id] || { franchise_id: ME }, { penalty: 3000, exempt: false, needs_review: false });
  for (const [capAfter, want] of [[{ known: true, room: 12000 }, /Confirmed on MFL\. Cap space \$12K\./], [{ known: false }, /Confirmed on MFL\.(?! Cap)/]]) {
    const a = boot({ rw: capRead(null, myHits() + 10000), pen, capAfter });
    await market(a);
    await a.click({ "data-act": "card", "data-pid": p.id }); await tick(60);
    await a.click({ "data-act": "move", "data-v": "drop_player" }); await tick(20);
    const sheet = text(a.html().slice(a.html().indexOf('id="mv-t"')));
    t.ok(sheet.includes("Cap space $10K → " + k(10000 + p.salary / 2) + " Can’t be undone."), sheet.slice(0, 200));
    await a.click({ "data-act": "moveconfirm" }); await tick(40);
    t.match(text(a.html()), want);
  }
});

test("B-04: no cap figure is drawn when the league's cap or the team's cap total isn't known", async () => {
  const a = boot({ pen: penRead() });   // the plain roster read: no cap summary
  await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" }); await a.change({ "data-act": "mkwhere" }, "new"); await tick(20);
  t.doesNotMatch(text(a.html()), /Cap space/, "never a guessed cap");
});

test("B-02: the drop picker shows each player's cut price, sorted by position then salary; a refused one can't be chosen and says why", async () => {
  const pen = penRead(), tm = team(ME);
  const rev = tm.players.find((p) => !p.is_taxi && !p.is_ir && pen.players[p.id] && !pen.players[p.id].needs_review).id;
  pen.players[rev] = Object.assign({}, pen.players[rev], { needs_review: true });   // one cut price not confirmed yet
  const a = boot({ rw: capRead(null, myHits() + 10000), pen });
  await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" }); await a.change({ "data-act": "mkwhere" }, "new"); await tick(40);
  const h = a.html(), sel = h.slice(h.indexOf('data-act="mkdrop"'), h.indexOf("</select>", h.indexOf('data-act="mkdrop"')));
  const opts = [...sel.matchAll(/<option value="(\d+)"( disabled)?>Drop ([^<]+?) (QB|RB|WR|TE|K|P|DL|LB|DB|DE|DT|CB|S)( \((?:IR|TAXI)\))? · ([^<]+)<\/option>/g)].map((m) => ({ id: m[1], off: !!m[2], name: m[3], pos: m[4], tail: m[6] }));
  t.ok(opts.length >= tm.players.length - 2, "every player on the roster is a choice (" + opts.length + ")");
  const on = opts.filter((o) => !o.off), off = opts.filter((o) => o.off);
  t.ok(on.length > 3 && off.length >= 1, "some can be chosen, some can't");
  for (const o of on) { const r = pen.players[o.id]; t.equal(o.tail, "cut " + (r.exempt ? "$0" : k(Number(r.penalty))), o.name + ": its cut price from the worker"); }
  const revO = opts.find((o) => o.id === rev); t.equal(revO.off, true); t.equal(revO.tail, "Cut price not confirmed yet", "a refused one is disabled and says why");
  t.ok(off.every((o) => /^(Locked: his game has started|Cut price not confirmed yet|No cut price yet)$/.test(o.tail)), "every refusal says why");
  const ORDER = { QB: 1, RB: 2, WR: 3, TE: 4, K: 5, P: 6, DL: 7, DE: 7, DT: 7, LB: 8, DB: 9, CB: 9, S: 9 };
  for (let n = 1; n < opts.length; n++) t.ok((ORDER[opts[n - 1].pos] || 99) <= (ORDER[opts[n].pos] || 99), "by position: " + opts[n - 1].pos + " then " + opts[n].pos);
  // the chosen drop: its cut price and the season it is charged to
  const pick = on.find((o) => /\$[1-9]/.test(o.tail)) || on[0];
  await a.change({ "data-act": "mkdrop", "data-i": "0" }, pick.id); await tick(20);
  t.match(text(a.html()), new RegExp("Dropping " + pick.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + " results in a " + pick.tail.replace(/^cut /, "").replace(/[$.]/g, "\\$&") + " cap adjustment to 2027"), "Dropping " + pick.name + " results in a " + pick.tail.replace(/^cut /, "") + " cap adjustment to 2027");
});

test("Codex: dropping an IR or taxi player frees no active spot, so the add still raises the active count", async () => {
  const tm = team(ME), irP = tm.players.find((p) => p.is_ir) || tm.players.find((p) => p.is_taxi), actP = tm.players.find((p) => !p.is_ir && !p.is_taxi);
  t.ok(irP && actP, "the fixture has an IR or taxi player and an active one");
  const a = boot({ mode: "fcfs", rw: capRead(null, myHits() + 10000), pen: penRead() });
  await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" }); await tick(20);
  const n = (a.html().match(/Roster goes to (\d+)/) || [])[1];
  t.ok(n, "without a drop the roster goes up by one");
  await a.change({ "data-act": "mkadddrop" }, irP.id); await tick(20);
  t.match(text(a.html()), new RegExp("Roster goes to " + n + " \\(his IR or taxi spot isn’t an active one\\)"), "an IR/taxi drop: still +1 active");
  await a.change({ "data-act": "mkadddrop" }, actP.id); await tick(20);
  t.match(text(a.html()), /Roster stays at \d+/, "an active drop: the count stays");
});

// Keith 2026-12-10 (DR-BIDGROUPS-SHAREDDROP-01) replaced Codex round 2's "frees one spot, not two": MFL skips a bid whose drop is already gone, so a shared
// drop never adds a player. It is a note, not a warning.
test("The same active drop in two groups adds no player: MFL skips the bid whose drop is gone (a note, not a block)", async () => {
  const act = team(ME).players.filter((p) => !p.is_ir && !p.is_taxi)[0].id;
  const a = boot({ rw: capRead(null, myHits() + 10000), pen: penRead(), rounds: [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 1000, drop_pid: act }] }, { round: 2, picks: [{ add_pid: "90002", bid_dollars: 1000, drop_pid: act }] }] });
  await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" }); await a.change({ "data-act": "mkwhere" }, "new"); await tick(20);
  await a.change({ "data-act": "mkdrop", "data-i": "0" }, team(ME).players.filter((p) => !p.is_ir && !p.is_taxi)[1].id); await tick(20);
  const x = text(a.html()), m = x.match(/If every group wins: (\d+) (?:of \d+ )?players/), now = Number((x.match(/(\d+) now/) || [])[1]);
  t.ok(m && now, "the worst case is drawn");
  t.equal(Number(m[1]), now, "groups 1 and 2 share one drop: neither adds a player (one wins with the drop, the other is skipped)");
  t.match(x, /is the drop for Mason Rudolph \(group 1\) and Brandon Aiyuk \(group 2\)\. MFL can drop him only once, so if one is awarded, the other is skipped\./, "the note names both bids");
  t.doesNotMatch(x, /can only be dropped once/);
});

test("B-02: at the 27-player minimum a drop with a bid is still allowed (a swap keeps the count); the profile's own Drop still refuses it", () => {
  const src = read("lib/views.js");
  t.match(src, /function dropCheck\(S, p, swap\) \{/); t.match(src, /if \(!swap && p\.status === "active" && tm && tm\.counts\.active <= ROSTER_MIN\) return/);
  t.match(read("lib/market.js"), /dc = chk \? chk\(S, p, true\) : null;/, "Market asks as a swap");
  t.match(src, /var dc = dropCheck\(S, p\); out\.push\(\{ act: "drop_player"/, "the profile's Drop asks without it (the minimum applies)");
});

// Keith 2026-12-04 ruling (#1503): a bid that can never fit blocks Submit. Keith 2026-12-09: a group that fits alone but not if the groups before it win
// is the won't-fit pop-up (it replaces the one-time "Submit anyway" question for a cap that is verified over; that question stays for a cap that can't be verified).
test("Cap: a bid that can never fit is blocked (red, by how much); a group over the cap only if the groups before it win opens the pop-up, and sends once it fits", async () => {
  const limit = myHits() + 10000;   // $10K of room
  const a = boot({ rw: capRead(null, limit), pen: penRead(), rounds: [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 4000, drop_pid: "" }, { add_pid: "90002", bid_dollars: 7000, drop_pid: "" }] }] });
  await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" }); await a.change({ "data-act": "mkwhere" }, "new"); await tick(20);
  await a.change({ "data-act": "mkamtin", class: "mkamtin", "data-i": "0" }, "12"); await tick(20);
  const x = text(a.html());
  t.match(x, /Can’t fit: \$2K over your cap room\. MFL wouldn’t award it\./, "the bid's own red line");
  t.match(x, /1 bid can never fit your cap\. Ronnie Quiet \(group 2\): \$2K over your \$10K cap room with no drop\. Lower the bid or choose a bigger drop\. MFL wouldn’t award it\./);
  t.doesNotMatch(a.html(), /data-act="mksubmit" disabled/, "Keith 2026-12-09: the bid blocks its own group, not Submit");
  await a.click({ "data-act": "mksubmit" }); await tick(20); t.equal(a.W.posts.length, 0, "nothing sent");
  t.match(text(a.html()), /Group 2 can never fit your cap/); t.match(text(a.html()), /would be \$2,000 over your \$10,000 cap room even on its own, with no drop\. MFL wouldn’t award it\./);
  t.match(text(a.html()), /Nothing would be sent\./, "group 1 is already on MFL: with group 2 blocked there is nothing to send");
  await a.click({ "data-act": "mkfitback" }); await tick(20);
  t.match(a.html(), /class="mkamtin"[^>]*value="12"/, "Go back: the bid to fix is open on the sheet");
  // lowered to $9K: fits alone; with group 1's $7K the worst case is $16K, $6,000 over the $10K: the pop-up, the exact dollars, no "Submit anyway"
  await a.change({ "data-act": "mkamtin", class: "mkamtin", "data-i": "0" }, "9"); await tick(20);
  t.doesNotMatch(text(a.html()), /can never fit/); t.doesNotMatch(a.html(), /data-act="mksubmit" disabled/);
  await a.click({ "data-act": "mksubmit" }); await tick(20);
  t.match(text(a.html()), /Group 2 could put you \$6,000 over the cap/);
  t.match(text(a.html()), /If group 1 wins, group 2 would put you \$6,000 over the cap\./);
  t.doesNotMatch(text(a.html()), /Submit anyway|mkcapask/); t.doesNotMatch(a.html(), /data-act="mkfitsend"/, "no group fits: nothing to submit");
  t.equal(a.W.posts.length, 0, "asked before anything is sent");
  await a.click({ "data-act": "mkfitback" }); t.doesNotMatch(a.html(), /mkfitl/);
  await a.click({ "data-act": "mksubmit" }); await tick(20); t.match(text(a.html()), /over the cap/, "asked again");
  await a.change({ "data-act": "mkamtin", class: "mkamtin", "data-i": "0" }, "8"); await tick(20);
  t.doesNotMatch(a.html(), /mkfitl/, "a change clears the pop-up");
  await a.change({ "data-act": "mkamtin", class: "mkamtin", "data-i": "0" }, "3"); await tick(20);   // $7K + $3K = the $10K of room
  await a.click({ "data-act": "mksubmit" }); await tick(40);
  const sent = a.W.posts.filter((p) => p.path === "/api/waivers/bbid-plan");
  t.equal(sent.length, 1); t.deepEqual(sent[0].body.rounds, [{ round: 2, picks: [{ add_pid: "90004", bid_dollars: 3000, drop_pid: "" }] }]);
});

test("Cap: a bid is judged after its own drop; within the cap there is no question; an unreadable cap asks (Try again, then one Submit anyway)", async () => {
  const tm = team(ME), act = tm.players.filter((p) => !p.is_ir && !p.is_taxi && p.salary >= 5000).sort((a, b) => b.salary - a.salary)[0];
  const a = boot({ rw: capRead(null, myHits() + 1000), pen: penRead() });   // $1K of room
  await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" }); await a.change({ "data-act": "mkwhere" }, "new"); await tick(20);
  await a.change({ "data-act": "mkamtin", class: "mkamtin", "data-i": "0" }, "4"); await tick(20);
  t.match(text(a.html()), /Can’t fit: \$3K over your cap room\./, "$4K with $1K of room and no drop");
  await a.change({ "data-act": "mkdrop", "data-i": "0" }, act.id); await tick(20);
  t.doesNotMatch(text(a.html()), /Can’t fit/, "his salary comes off this season (cut charged to 2027): it fits");
  await a.click({ "data-act": "mksubmit" }); await tick(40);
  t.doesNotMatch(text(a.html()), /Submit anyway/, "one group within the cap: no question");
  t.equal(a.W.posts.filter((p) => p.path === "/api/waivers/bbid-plan").length, 1);
  const b = boot({ pen: penRead() }); await market(b);   // no cap summary: cap room unknown
  await b.click({ "data-act": "mkgo", "data-pid": "90004" }); await b.change({ "data-act": "mkwhere" }, "new");
  await b.change({ "data-act": "mkamtin", class: "mkamtin", "data-i": "0" }, "99"); await tick(20);
  t.match(text(b.html()), /Couldn’t verify cap space\. Try again Submit asks you to confirm first\./, "Keith 2026-12-09: a cap balance that can't be read is a cap that can't be verified (it used to say nothing is blocked)");
  t.doesNotMatch(b.html(), /data-act="mksubmit" disabled/);
});

test("Codex (cap) MAT-1: the cap is checked again with MFL's groups as read right before sending; a group number MFL already holds is flagged, nothing sent", async () => {
  const src = fs.readFileSync(path.join(SRC, "app.js"), "utf8");
  t.match(src, /var sent0 = rounds\.map\(function \(rd\) \{ return \{ round: rd, picks: M\.draftOf\(S, rd\)\.work \}; \}\), cc = M\.capCheck\(S, sent0, M\.planWithSheet\(S, rounds\)\);\n      if \(cc\.blocked\.length\) \{/, "never-fit is judged again with MFL's groups as just read");
  t.match(src, /var fit2 = M\.fitAll\(S, rounds\)/, "and so is every group against the groups before it (the won't-fit pop-up)");
  const limit = myHits() + 10000;
  const a = boot({ rw: capRead(null, limit), pen: penRead(), rounds: [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 7000, drop_pid: "" }] }] });
  a.W.pendDown = true;   // MFL's bids can't be read while the sheet is built: the sheet doesn't know group 1
  await market(a);
  await a.click({ "data-act": "mkgo", "data-pid": "90004" }); await tick(20);
  await a.change({ "data-act": "mkamtin", class: "mkamtin", "data-i": "0" }, "9"); await tick(20);
  a.W.pendDown = false;   // the read right before sending works and shows group 1
  await a.click({ "data-act": "mksubmit" }); await tick(40);
  t.equal(a.W.posts.filter((p) => p.path === "/api/waivers/bbid-plan").length, 0, "nothing sent");
  t.match(text(a.html()), /Changed on MFL since you started it\. Review before you submit\./, "the group number MFL already holds is flagged");
});

// ---- Keith 2026-12-08 (M4): Bids never says "over the cap" from figures that haven't arrived ----
// $10K of room; two groups of $9K each, each with the same active player as its drop: fits only once his salary is counted
function plan(extra) {
  const [d1, d2] = team(ME).players.filter((p) => !p.is_ir && !p.is_taxi && p.salary >= 5000).sort((a, b) => b.salary - a.salary);
  return { after: 10000 - 18000 + d1.salary + d2.salary, rw: capRead(null, myHits() + 10000), pen: penRead(), rounds: [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 9000, drop_pid: d1.id }] }, { round: 2, picks: [{ add_pid: "90002", bid_dollars: 9000, drop_pid: d2.id }] }], ...extra };
}
async function bids(a) { await market(a); await a.click({ "data-act": "mksub", "data-v": "bids" }); await tick(40); }
const penReads = (a) => a.calls.filter((c) => c.path === "/api/cap-penalty/preview").length;

test("M4: while cut prices load, Bids says Checking cap space; when they arrive it gives the result from the complete figures", async () => {
  let open; const gate = new Promise((r) => { open = r; });
  const a = boot(plan({ penGate: gate }));
  await bids(a);
  let x = text(a.html());
  t.match(x, /Checking cap space…/);
  t.doesNotMatch(x, /over the cap|Worst case|aren’t known|Couldn’t verify/);
  t.doesNotMatch(a.html(), /class="mkchk warn"/, "no warning box for a figure that isn't in yet");
  t.equal(penReads(a), 1, "Bids asks for the prices itself");
  open(); await tick(60);
  x = text(a.html());
  t.match(x, new RegExp("Worst case, if every group wins: cap space " + k(plan({}).after).replace("$", "\\$")), "both drops counted: " + k(plan({}).after));
  t.ok(plan({}).after > 0, "the plan fits");
  t.doesNotMatch(x, /over the cap|Checking cap space/);
});

test("M4: a plan that really is over the cap still says so once the prices are in", async () => {
  const p = plan({}); p.rounds = [{ round: 1, picks: [{ add_pid: "90001", bid_dollars: 9000, drop_pid: "" }] }, { round: 2, picks: [{ add_pid: "90002", bid_dollars: 9000, drop_pid: "" }] }];
  const a = boot(p); await bids(a);
  t.match(text(a.html()), /Worst case, if every group wins: cap space −\$8K, over the cap/);
  t.match(a.html(), /class="mkchk warn"/);
  t.equal(penReads(a), 0, "no drop named: no prices needed, the figure is already complete");
});

test("M4: when the prices can't be loaded Bids says it couldn't verify, gives no figure, and Try again reads them", async () => {
  const a = boot(plan({ penFail: true })); await bids(a);
  let x = text(a.html());
  t.match(x, /Couldn’t verify cap space\. Try again/);
  t.doesNotMatch(x, /over the cap|Worst case|Checking cap space/);
  t.equal(penReads(a), 1, "a failed read is not repeated on its own");
  a.W.penFail = false; await a.click({ "data-act": "retrypen" }); await tick(60);
  x = text(a.html());
  t.match(x, /Worst case, if every group wins: cap space \$/); t.doesNotMatch(x, /Couldn’t verify/);
});

test("M4: the bid sheet and its Submit follow the same three states; what blocks or asks is unchanged", async () => {
  // loading (group 2 edited: it is the group being judged): no amount anywhere on the sheet, and Submit waits; it is on again once the plan is known to fit
  let open; const gate = new Promise((r) => { open = r; });
  const a = boot(plan({ penGate: gate })); await bids(a);
  await a.click({ "data-act": "mkedit", "data-v": "2" }); await tick(20);
  await a.change({ "data-act": "mkamtin", class: "mkamtin", "data-i": "0" }, "8"); await tick(20);
  t.match(text(a.html()), /Checking cap space…/); t.doesNotMatch(text(a.html()), /over the cap|if this wins|Worst case|couldn’t be checked/);
  t.match(a.html(), /data-act="mksubmit" disabled/, "Submit waits for the cut prices (Keith 2026-12-09: loading is not a verified result)");
  await a.click({ "data-act": "mksubmit" }); await tick(20);
  t.doesNotMatch(a.html(), /mkcapask|mkfitl/, "loading asks nothing and says nothing is over");
  t.equal(a.W.posts.length, 0, "nothing sent");
  open(); await tick(60);
  t.doesNotMatch(a.html(), /mkcapask|mkfitl/, "it fits: nothing left to ask"); t.doesNotMatch(a.html(), /data-act="mksubmit" disabled/, "Submit is on");
  t.match(text(a.html()), /Cap space \$10K → \$[0-9.]+K if this wins/);
  // failed: the question stays, without an amount
  const b = boot(plan({ penFail: true })); await bids(b);
  await b.click({ "data-act": "mkedit", "data-v": "2" }); await tick(20);
  await b.change({ "data-act": "mkamtin", class: "mkamtin", "data-i": "0" }, "8"); await tick(20);
  await b.click({ "data-act": "mksubmit" }); await tick(20);
  t.match(text(b.html()), /Couldn’t verify cap space\. If more than one group wins, MFL may skip a win that no longer fits\. .*Try again Submit anyway: group 2 Go back/, "Keith 2026-12-09: Try again first, then Submit anyway, with what goes spelled out");
  t.doesNotMatch(b.html(), /mkfitl/, "couldn't verify is not a verified over: no pop-up");
  t.doesNotMatch(text(b.html()), /Worst case, if every group wins: cap space/);
  t.equal(b.W.posts.length, 0);
});

await run();
